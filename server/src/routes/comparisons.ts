import {listProjectSources} from "../providers/projectSources.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {randomUUID} from "node:crypto";
import type {Router} from "express";
import {db} from "../db.js";
import {jobFor, briefFor, packageList, recordOutputs} from "../providers/production.js";
import {runAgentTurn} from "../providers/llmRouter.js";
import {checkedLevel, isPinned} from "../providers/cliModels.js";
import {detectCliRuntimes} from "../providers/cliRuntime.js";
import {broadcast} from "../wsHub.js";

type Side = "kit" | "plain";
type Job = NonNullable<ReturnType<typeof jobFor>>;
type Match = {
  id:string; project:string; title:string; brief:string; model:string; provider:string;
  effort:string; mode:string; started:number; folder:string; inventory:string;
};
type Session = {
  id:string; side:Side; state:"running"|"checking"|"done"|"failed"|"stopped"|"interrupted";
  text:string; tools:string[]; ended:number|null; input:number|null; output:number|null;
  notice:string; report:string; started?:number; attempt?:number;
};
type Live = {session:Session; controller:AbortController; stop:()=>void};
const running = new Map<string,Live>();
const emptySession = (side:Side):Session => ({
  id:randomUUID(),side,state:"running",text:"",tools:[],ended:null,input:null,output:null,notice:"",report:"",attempt:1,
});

// Only display known failure categories. A CLI diagnostic can contain paths or user input.
function failureHint(error:unknown) {
  const msg=error instanceof Error?error.message:"";
  if (/unknown (configuration field|feature|flag|argument|option)|invalid (setting|argument)|unexpected argument|unrecognized option/i.test(msg))
    return "The CLI rejected a launch setting. Check for updates to ArkOS and the CLI.";
  if (/quota|rate.limit|overloaded|usage limit|too many requests|\b429\b/i.test(msg))
    return "The provider reached a usage limit. Wait for the limit to reset before retrying.";
  if (/unauthorized|authenticat|sign.in|login|not logged in|invalid.api.key|\b401\b/i.test(msg))
    return "The CLI needs you to sign in again. Check Apps & Models.";
  if (/reasoning[_ ]effort|reasoning (level|variant)/i.test(msg))
    return "This model rejected the reasoning level. Start a new comparison with a supported level.";
  if (/model.{0,90}(not found|unavailable|does not exist|not supported|access)|unsupported model|model_not_found|not supported/i.test(msg))
    return "The selected model is unavailable. Check access in Apps & Models or choose another model for a new comparison.";
  if (/not installed|ENOENT|EACCES|EPERM/i.test(msg))
    return "ArkOS could not start the CLI. Check its installation in Apps & Models.";
  if (/connect|timeout|timed out|network|disconnected|failed to send|error sending|ENOTFOUND|ECONN/i.test(msg))
    return "The CLI lost its connection. Check your network and try again.";
  if (/no text response/i.test(msg)) return "The provider finished without a text reply. Try again.";
  const code=msg.match(/CLI exited \((\d+)\)/i)?.[1];
  return "The CLI stopped before finishing"+(code && code!=="0"?" (exit "+code+")":"")+". Check Apps & Models and try again.";
}

function freshFolder(workspace:string) {
  const root=fs.realpathSync(workspace);
  const temp=fs.realpathSync(os.tmpdir());
  const rel=path.relative(root,temp);
  if(!rel.startsWith(".."+path.sep) && rel!==".." && !path.isAbsolute(rel))
    throw Error("Choose a project outside the system temp folder.");
  return fs.mkdtempSync(path.join(temp,"arkos-plain-"));
}

async function checkModel(provider:string,model:string,effort:string) {
  const runtime=(await detectCliRuntimes()).find(r=>r.id+"-cli"===provider);
  const choice=runtime?.modelOptions?.find(o=>o.id===model);
  if(!runtime?.installed||!choice)throw Error("Choose an installed CLI and a listed model.");
  checkedLevel(choice,effort);
  if(provider==="codex-cli"&&(model==="codex-default"||!/^(?:gpt-|o[1-9]|codex-)[a-z0-9._-]*$/i.test(model)))
    throw Error("Choose a named Codex model for this comparison.");
}

function persist(session:Session) {
  db.prepare("UPDATE comparison_sessions SET payload=? WHERE id=?").run(JSON.stringify(session),session.id);
}
function lookup(id:string,owner:string) {
  return db.prepare("SELECT id,project,title,brief,model,provider,effort,mode,started,folder,inventory FROM comparisons WHERE id=? AND owner=?").get(id,owner) as Match | undefined;
}
function snapshot(match:Match, progressOnly=false) {
  const rows=db.prepare("SELECT id,payload FROM comparison_sessions WHERE pair=? ORDER BY side").all(match.id);
  const sides=rows.map(r=>{
    const live=running.get(String(r.id));
    if(live)return live.session;
    const s=JSON.parse(String(r.payload)) as Session;
    if(!s.ended) {
      s.state="interrupted"; s.ended=Date.now(); s.notice="The app closed during this session.";
      persist(s);
    }
    return s;
  });
  const exports=db.prepare("SELECT name,kind,url FROM deliverables WHERE thread_id=? AND project_id=? ORDER BY name")
    .all(sides[0].id,match.project);
  if(progressOnly)return {id:match.id,sides,exports};
  const receipt=JSON.parse(match.inventory);
  const expected=receipt.files.filter((f:{name:string})=>f.name.startsWith("jobs/")).length;
  const previous=db.prepare("SELECT payload FROM comparison_attempts WHERE pair=? ORDER BY rowid DESC").all(match.id)
    .map(row=>JSON.parse(String(row.payload)) as Session);
  return {...match,inventory:receipt,sides,exports,expected,previous};
}

function start(match:Match,s:Session,context:{job:Job}|{empty:string}) {
  const plain="empty" in context;
  const ctrl=new AbortController();
  const seenTools=new Set<string>();
  let pending:ReturnType<typeof setTimeout> | undefined;
  function close(state:Session["state"],notice=""){
    if(s.ended)return;
    clearTimeout(pending);
    s.ended=Date.now();s.state=state;s.notice=notice;
    running.delete(s.id);
    persist(s);
  }
  const stop=()=>{if(s.state==="running"){close("stopped","Stopped by you.");ctrl.abort();}};
  running.set(s.id,{session:s,controller:ctrl,stop});
  const run=async()=>{
    try{
      const result=await runAgentTurn({
        threadId:s.id, comparison:s.side, signal:ctrl.signal,
        projectId:plain?"":match.project,workspaceRoot:plain?context.empty:context.job.dir,production:!plain,
        provider:match.provider,model:match.model,effort:match.effort,runtimeMode:plain?"plan":match.mode,
        userPrompt:plain?match.brief:briefFor(context.job,match.brief),history:[],attachments:[],
        progress({delta,tool}){
          if(s.ended)return;
          if(plain && tool){
            close("failed","The provider attempted a tool. This comparison is invalid.");ctrl.abort();return;
          }
          if(delta)s.text+=delta;
          if(tool&&!seenTools.has(tool.id)){seenTools.add(tool.id);s.tools.push(tool.name);}
          pending??=setTimeout(()=>{pending=undefined;if(!s.ended)persist(s);},500);
        },
      },s.id);
      if(s.ended)return;
      if(result.providerUsed!==match.provider || (plain && result.toolCalls.length)){
        close("failed","The provider changed or used a tool. This comparison is invalid.");return;
      }
      s.text=result.content;
      s.tools=result.toolCalls.map(t=>t.name);
      s.input=result.inputTokens||null;
      s.output=result.outputTokens||null;
      db.prepare("INSERT INTO usage_events(id,project_id,thread_id,provider,model,modality,input_tokens,output_tokens,created_at) VALUES(?,?,?,?,?,'chat',?,?,?)")
        .run(randomUUID(),match.project,s.id,result.providerUsed,match.model,result.inputTokens,result.outputTokens,new Date().toISOString());
      if(!plain){
        s.state="checking";persist(s);
        s.report=(await recordOutputs(context.job,s.id)).replace(/^\*\*(.+?)\*\*/, "$1");
        broadcast("files.changed",{projectId:match.project});
      }
      close("done");
    }catch(error){
      close("failed",s.state==="checking"?"Output checks failed. Review the production folder.":failureHint(error));
    }finally{
      // Remove only an empty, per-turn scratch directory. Never traverse its contents.
      if(plain)void fs.promises.rmdir(context.empty).catch(()=>{});
    }
  };
  void run();
}

export function attachComparisons(router:Router){
  db.exec(`
    CREATE TABLE IF NOT EXISTS comparisons(
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, project TEXT NOT NULL, title TEXT NOT NULL,
      brief TEXT NOT NULL, model TEXT NOT NULL, provider TEXT NOT NULL, effort TEXT NOT NULL,
      mode TEXT NOT NULL, started INTEGER NOT NULL, folder TEXT NOT NULL, inventory TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS comparison_sessions(
      id TEXT PRIMARY KEY, pair TEXT NOT NULL, side TEXT NOT NULL, payload TEXT NOT NULL, UNIQUE(pair,side)
    );
    CREATE TABLE IF NOT EXISTS comparison_attempts(
      id TEXT PRIMARY KEY, pair TEXT NOT NULL, payload TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS prior_attempts ON comparison_attempts(pair);
    CREATE INDEX IF NOT EXISTS comparison_history ON comparisons(owner,project,started);
  `);
  router.get("/compare",(req,res)=>{
    const list=db.prepare("SELECT id,title,model,started,substr(brief,1,72) AS brief FROM comparisons WHERE owner=? AND project=? ORDER BY started DESC LIMIT 50")
      .all(String(res.locals.owner),String(req.query.project||""));
    res.json({list,packages:packageList()});
  });
  router.get("/compare/project/sources",async(req,res)=>{
    const project=db.prepare("SELECT workspace_root FROM projects WHERE id=?").get(String(req.query.project||""));
    if(!project)return res.status(400).json({error:"Select a project first."});
    try{res.json(await listProjectSources(String(project.workspace_root)));}
    catch(err){res.status(400).json({error:err instanceof Error && !("code" in err)?err.message:"Could not read project sources."});}
  });
  router.get("/compare/:id",(req,res)=>{
    const match=lookup(req.params.id,String(res.locals.owner));
    if(!match)return res.status(404).json({error:"Comparison unavailable in this profile."});
    res.json(snapshot(match,req.query.progress==="1"));
  });
  router.post("/compare/:id/stop",(req,res)=>{
    const match=lookup(req.params.id,String(res.locals.owner));
    if(!match)return res.status(404).json({error:"Comparison unavailable in this profile."});
    const row=db.prepare("SELECT id FROM comparison_sessions WHERE pair=? AND side=?").get(match.id,String(req.body.side));
    if(!row)return res.status(400).json({error:"Choose a session to stop."});
    if(req.body.sessionId && req.body.sessionId!==row.id)return res.status(409).json({error:"This session has changed. Reopen it in History."});
    running.get(String(row.id))?.stop();
    res.json(snapshot(match));
  });
  router.post("/compare/:id/retry-plain",async(req,res)=>{
    const match=lookup(req.params.id,String(res.locals.owner));
    if(!match)return res.status(404).json({error:"Comparison unavailable in this profile."});
    const project=db.prepare("SELECT workspace_root FROM projects WHERE id=?").get(match.project);
    if(!project)return res.status(400).json({error:"The original project is unavailable."});
    let empty="";
    try{
      await checkModel(match.provider,match.model,match.effort);
      // Compare and swap the exact attempt the user saw. Never rerun the production.
      const old=snapshot(match,true).sides.find(s=>s.side==="plain");
      if(!old||old.id!==req.body?.sessionId||!old.ended||!["failed","interrupted","stopped"].includes(old.state))
        return res.status(409).json({error:"This attempt cannot be retried. Reopen the comparison in History."});
      const next=emptySession("plain");
      next.started=Date.now();
      next.attempt=(old.attempt||1)+1;
      empty=freshFolder(String(project.workspace_root));
      db.exec("BEGIN IMMEDIATE");
      try{
        const result=db.prepare("UPDATE comparison_sessions SET id=?,payload=? WHERE id=? AND pair=? AND side='plain'")
          .run(next.id,JSON.stringify(next),old.id,match.id);
        if(result.changes!==1)throw Error("Session changed. Reopen the comparison in History.");
        db.prepare("INSERT INTO comparison_attempts(id,pair,payload) VALUES(?,?,?)").run(old.id,match.id,JSON.stringify(old));
        db.exec("COMMIT");
      }catch(err){db.exec("ROLLBACK");throw err;}
      start(match,next,{empty});
      empty="";
      res.json(snapshot(match));
    }catch(err){
      if(empty)void fs.promises.rmdir(empty).catch(()=>{});
      res.status(400).json({error:err instanceof Error && !("code" in err)?err.message:"Could not start a fresh prompt-only session."});
    }
  });
  router.post("/compare",async(req,res)=>{
    const body=req.body||{};
    const owner=String(res.locals.owner);
    const id=String(body.productionId||"");
    const project=String(body.project||"");
    const model=String(body.model||"");
    const provider=String(body.provider||"");
    const effort=String(body.effort||"default");
    const mode=["plan","approval-required","full-access"].includes(body.runtimeMode)?String(body.runtimeMode):"approval-required";
    const brief=String(body.content||"").trim();
    if(!id||!project||!brief||!isPinned(provider)||model==="codex-default")
      return res.status(400).json({error:"Choose a named CLI model, a project and a shared brief."});
    const existing=lookup(id,owner);
    if(existing)return res.json(snapshot(existing));
    const row=db.prepare("SELECT workspace_root FROM projects WHERE id=?").get(project);
    if(!row)return res.status(400).json({error:"Choose an existing project."});
    const workspace=String(row.workspace_root);
    try{
      await checkModel(provider,model,effort);
      const duplicate=lookup(id,owner);
      if(duplicate)return res.json(snapshot(duplicate));
      // Bind the production and both sessions in a single transaction before either CLI starts.
      const kit=emptySession("kit"),plain=emptySession("plain");
      let job:Job, match:Match, empty="";
      db.exec("BEGIN IMMEDIATE");
      try{
        const prepared=jobFor(kit.id,project,workspace,id);
        if(!prepared || prepared.owner!==owner)throw Error("Choose this profile's production.");
        job=prepared;
        const manifest=JSON.parse(fs.readFileSync(path.join(job.dir,"production.json"),"utf8"));
        if(String(manifest.request).trim()!==brief)throw Error("The brief changed. Prepare both sessions again.");
        const inventory=fs.readFileSync(path.join(job.dir,"resources.json"),"utf8");
        const entries=JSON.parse(inventory).files as Array<{name:string;bytes:number}>;
        if(!entries.length || !entries.every(entry=>{
          const file=fs.realpathSync(path.join(job.dir,entry.name));
          const rel=path.relative(job.dir,file);
          return rel && !rel.startsWith("..") && !path.isAbsolute(rel) && fs.statSync(file).size===entry.bytes;
        }))throw Error("Production files changed. Attach the template again.");
        empty=freshFolder(workspace);
        match={id,project,title:job.title,brief,model,provider,effort,mode,started:Date.now(),folder:job.folder,inventory};
        db.prepare("INSERT INTO comparisons(id,owner,project,title,brief,model,provider,effort,mode,started,folder,inventory) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
          .run(id,owner,project,match.title,brief,model,provider,effort,mode,match.started,match.folder,inventory);
        for(const s of [kit,plain])db.prepare("INSERT INTO comparison_sessions(id,pair,side,payload) VALUES(?,?,?,?)")
          .run(s.id,id,s.side,JSON.stringify(s));
        db.exec("COMMIT");
      }catch(error){
        db.exec("ROLLBACK");
        if(empty)void fs.promises.rmdir(empty).catch(()=>{});
        throw error;
      }
      start(match,kit,{job});
      start(match,plain,{empty});
      res.json(snapshot(match));
    }catch(error){
      res.status(400).json({error:error instanceof Error && !("code" in error)?error.message:"Could not open the comparison. Check the project files and try again."});
    }
  });
}
