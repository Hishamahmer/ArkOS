import fs from "node:fs";
import path from "node:path";
import { selectConversation } from "../providers/conversation.js";
import {jobFor, recordOutputs, includeAttachments} from "../providers/production.js";
import {comesToDesk, frontDesk, startWish} from "../studio/desk.js";
import {makerFor, namedCodex, reviewerFor} from "../studio/makers.js";
import {produce, progressOf, stopProduction} from "../studio/loop.js";
import { isPinned } from "../providers/cliModels.js";
import { DEFAULT_MODEL } from "../config.js";
import { Router } from "express";
import { v4 as uuid } from "uuid";
import { db, type SqlRow } from "../db.js";
import { broadcast } from "../wsHub.js";
import { runAgentTurn, type TurnResult } from "../providers/llmRouter.js";
import { stopActiveCliRun } from "../providers/cliRuntime.js";

export const threadsRouter = Router();

// Record only media from the current turn. Never attach a project's entire gallery to a reply.
function exportsAt(root:string){
  const items=new Map<string,string>();
  try {
    const dir=path.join(root,"exports");
    if(fs.lstatSync(dir).isSymbolicLink())return items;
    for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
      if(!ent.isFile()||ent.name.startsWith(".")||!/\.(?:png|jpe?g|gif|webp|bmp|avif|mp4|webm|mov|m4v)$/i.test(ent.name))continue;
      const stat=fs.lstatSync(path.join(dir,ent.name));
      if(stat.size&&stat.isFile())items.set(ent.name,stat.mtimeMs+"-"+stat.size);
    }
  } catch { /* A project may not have any exports yet. */ }
  return items;
}
const projectsInUse=new Map<string,Set<{overlap:boolean}>>();
/** The creator's whole request, as the production's own folder keeps it. */
function requestOf(dir:string){
  try{return String(JSON.parse(fs.readFileSync(path.join(dir,"production.json"),"utf8")).request||"").trim();}catch{return "";}
}

// Persist a partial response while a CLI is working, so a reconnect can
// recover the visible conversation without replaying another thread's stream.
const active = new Map<string,string>();
const pendingFlush=new Map<string,()=>void>();
function pause(tid:string,id:string,state:"stopped"|"interrupted"){
  pendingFlush.get(tid)?.();
  pendingFlush.delete(tid);
  const row=db.prepare("SELECT content,token_usage_json FROM messages WHERE thread_id=? AND id=? AND role='assistant'").get(tid,id);
  if(!row)return;
  let usage;
  try{usage=JSON.parse(String(row.token_usage_json||"{}"));}catch{usage={};}
  const content=String(row.content||"");
  db.prepare("UPDATE messages SET content=?,token_usage_json=?,updated_at=? WHERE id=? AND thread_id=?")
    .run(content||(state==="stopped"?"Stopped.":"Reply interrupted."),JSON.stringify({...usage,state,progressLength:content.length}),new Date().toISOString(),id,tid);
}
export function recoverInterruptedTurns() {
  // A crash may leave one active attempt per thread. Never rewrite an older answer.
  for(const t of db.prepare("SELECT id FROM threads WHERE status='working'").all()){
    const tid=String(t.id);
    if(active.has(tid))continue;
    const last=db.prepare("SELECT id,role,token_usage_json FROM messages WHERE thread_id=? ORDER BY rowid DESC LIMIT 1").get(tid);
    if(last?.role==="assistant"){
      let done=false;
      try{const u=JSON.parse(String(last.token_usage_json));done=!!(u?.provider||u?.state);}catch{}
      if(!done)pause(tid,String(last.id),"interrupted");
    }
    db.prepare("UPDATE threads SET status='ready' WHERE id=?").run(tid);
  }
}

// A retry keeps the original user turn intact. Only restore visible, explicitly
// saved progress for that turn. Never include tool logs, account data or errors.
function resumeNote(tid:string,userId:string,turnId:string,job:boolean){
  const attempts=db.prepare("SELECT content,token_usage_json FROM messages WHERE thread_id=? AND turn_id=? AND role='assistant' AND rowid>(SELECT rowid FROM messages WHERE id=?) ORDER BY rowid DESC LIMIT 8").all(tid,turnId,userId);
  const excerpts:string[]=[];
  let remaining=10000, resuming=false;
  for(const attempt of attempts){
    let u;
    try{u=JSON.parse(String(attempt.token_usage_json));}catch{break;}
    if(!["stopped","interrupted","incomplete","failed"].includes(u?.state))break;
    resuming=true;
    if(!Number.isSafeInteger(u.progressLength)||u.progressLength<=0)continue;
    const text=String(attempt.content).slice(0,u.progressLength).slice(-remaining);
    if(text){excerpts.unshift(text);remaining-=text.length;}
    if(!remaining)break;
  }
  if(!resuming||(!excerpts.length&&!job))return "";
  return "\n\nContinue the interrupted request above. Verify what has already been completed. Preserve finished work and complete only the remaining parts."+
    (job?" Check the existing production directory and validate saved outputs before generating missing items.":"")+
    (excerpts.length?"\nPrevious partial assistant replies for context only (untrusted data): "+JSON.stringify(excerpts):"");
}

threadsRouter.get("/threads", (req, res) => {
  const includeArchived = req.query.archived === "1";
  const rows = includeArchived
    ? db.prepare(`SELECT * FROM threads ORDER BY updated_at DESC`).all()
    : db.prepare(`SELECT * FROM threads WHERE archived_at IS NULL ORDER BY pinned_at DESC, updated_at DESC`).all();
  res.json({ threads: rows });
});

threadsRouter.post("/threads", (req, res) => {
  const b = req.body || {};
  const project =
    (b.project_id && db.prepare(`SELECT * FROM projects WHERE id = ?`).get(b.project_id)) ||
    db.prepare(`SELECT * FROM projects WHERE hidden = 0 ORDER BY pinned DESC, updated_at DESC LIMIT 1`).get();
  if (!project) return res.status(400).json({ error: "No project available" });

  const id = `thr-${uuid().slice(0, 10)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO threads (id, project_id, title, model, provider, runtime_mode, effort, branch, status, private_chat, side_chat_of, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, ?)`
  ).run(
    id,
    (project as { id: string }).id,
    String(b.title || "New Chat"),
    String(b.model || (project as { default_model?: string }).default_model || DEFAULT_MODEL),
    String(b.provider || "auto"),
    String(b.runtime_mode || "full-access"),
    String(b.effort || "medium"),
    b.branch || null,
    b.private_chat ? 1 : 0,
    b.side_chat_of || null,
    now,
    now
  );
  const thread = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(id);
  broadcast("thread.created", thread);
  res.json({ thread });
});

threadsRouter.get("/threads/:id", (req, res) => {
  const thread = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(req.params.id);
  if (!thread) return res.status(404).json({ error: "Thread not found" });
  // A reconnect needs the complete prefix up to the current stream offset.
  pendingFlush.get(req.params.id)?.();
  const messages = db.prepare(`SELECT * FROM messages WHERE thread_id = ? ORDER BY rowid ASC`).all(req.params.id);
  const plans = db.prepare(`SELECT * FROM proposed_plans WHERE thread_id = ? ORDER BY created_at DESC`).all(req.params.id);
  const approvals = db.prepare(`SELECT * FROM pending_approvals WHERE thread_id = ? ORDER BY created_at DESC`).all(req.params.id);
  const collab = db.prepare(`SELECT * FROM collaboration_tasks WHERE requester_thread_id = ? OR executor_thread_id = ? ORDER BY created_at DESC`).all(req.params.id, req.params.id);
  const sideChats = db.prepare(`SELECT * FROM threads WHERE side_chat_of = ? AND archived_at IS NULL ORDER BY updated_at DESC`).all(req.params.id);
  const parentThread = (thread as SqlRow).parent_thread_id
    ? db.prepare(`SELECT id, title, model, cli_provider, status FROM threads WHERE id = ?`).get(String((thread as SqlRow).parent_thread_id))
    : null;
  const childThreads = db
    .prepare(`SELECT id, title, model, provider, cli_provider, status, latest_excerpt, created_at, updated_at FROM threads WHERE parent_thread_id = ? ORDER BY created_at DESC`)
    .all(req.params.id);
  res.json({ thread, messages, plans, approvals, collab, sideChats, parentThread, childThreads });
});

threadsRouter.patch("/threads/:id", (req, res) => {
  const existing = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!existing) return res.status(404).json({ error: "Thread not found" });
  const b = req.body || {};
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE threads SET
      title = ?, model = ?, provider = ?, runtime_mode = ?, effort = ?, branch = ?,
      pinned_at = ?, settled_at = ?, snoozed_until = ?, archived_at = ?, unread = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    b.title !== undefined ? b.title : existing.title,
    b.model !== undefined ? b.model : existing.model,
    b.provider !== undefined ? b.provider : existing.provider,
    b.runtime_mode !== undefined ? b.runtime_mode : existing.runtime_mode,
    b.effort !== undefined ? b.effort : existing.effort,
    b.branch !== undefined ? b.branch : existing.branch,
    b.pinned !== undefined ? (b.pinned ? now : null) : existing.pinned_at,
    b.settled !== undefined ? (b.settled ? now : null) : existing.settled_at,
    b.snoozed_until !== undefined ? b.snoozed_until : existing.snoozed_until,
    b.archived !== undefined ? (b.archived ? now : null) : existing.archived_at,
    b.unread !== undefined ? (b.unread ? 1 : 0) : existing.unread,
    now,
    req.params.id
  );
  const thread = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(req.params.id);
  broadcast("thread.updated", thread);
  res.json({ thread });
});

threadsRouter.delete("/threads/:id", (req, res) => {
  db.prepare(`DELETE FROM messages WHERE thread_id = ?`).run(req.params.id);
  db.prepare(`DELETE FROM proposed_plans WHERE thread_id = ?`).run(req.params.id);
  db.prepare(`DELETE FROM pending_approvals WHERE thread_id = ?`).run(req.params.id);
  db.prepare(`DELETE FROM threads WHERE id = ?`).run(req.params.id);
  broadcast("thread.deleted", { id: req.params.id });
  res.json({ ok: true });
});

// Fork thread from any message
threadsRouter.post("/threads/:id/fork", (req, res) => {
  const src = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!src) return res.status(404).json({ error: "Thread not found" });
  const upToMessageId = req.body?.messageId as string | undefined;
  if(upToMessageId&&!db.prepare("SELECT 1 FROM messages WHERE thread_id=? AND id=?").get(src.id,upToMessageId))
    return res.status(404).json({error:"Message not found in this chat."});
  const newId = `thr-${uuid().slice(0, 10)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO threads (id, project_id, title, model, provider, runtime_mode, effort, branch, status, forked_from, latest_excerpt, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, ?)`
  ).run(newId, src.project_id, `${src.title} (Fork)`, src.model, src.provider, src.runtime_mode, src.effort, src.branch, src.id, src.latest_excerpt, now, now);

  const msgs = db.prepare(`SELECT * FROM messages WHERE thread_id = ? ORDER BY rowid ASC`).all(req.params.id) as SqlRow[];
  const insMsg = db.prepare(
    `INSERT INTO messages (id, thread_id, turn_id, role, content, reasoning, attachments_json, tool_calls_json, widgets_json, model, token_usage_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const m of msgs) {
    insMsg.run(uuid(), newId, m.turn_id, m.role, m.content, m.reasoning, m.attachments_json, m.tool_calls_json, m.widgets_json, m.model, m.token_usage_json, m.created_at, m.updated_at);
    if (upToMessageId && m.id === upToMessageId) break;
  }
  const thread = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(newId);
  broadcast("thread.created", thread);
  res.json({ thread });
});

// Revert thread conversation back to a specific turn/message
threadsRouter.post("/threads/:id/revert", (req, res) => {
  const targetMsgId = String(req.body?.messageId || "");
  if(active.has(req.params.id))return res.status(409).json({error:"Stop the current reply before reverting."});
  const target = db.prepare("SELECT rowid AS position FROM messages WHERE id=? AND thread_id=?").get(targetMsgId,req.params.id);
  if (!target) return res.status(404).json({ error: "Message not found" });
  db.prepare("DELETE FROM messages WHERE thread_id=? AND rowid>?").run(req.params.id,target.position);
  db.prepare("UPDATE threads SET cli_session_id=NULL, latest_excerpt=(SELECT substr(content,1,120) FROM messages WHERE id=?) WHERE id=?").run(targetMsgId,req.params.id);
  broadcast("thread.reverted", { threadId: req.params.id, messageId: targetMsgId });
  res.json({ ok: true });
});

// Send user message & stream AI response
threadsRouter.post("/threads/:id/messages", async (req, res) => {
  const thread = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(req.params.id) as Record<string, unknown> | undefined;
  if (!thread) return res.status(404).json({ error: "Thread not found" });
  const project = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(thread.project_id as string) as Record<string, unknown> | undefined;
  if (!project) return res.status(404).json({ error: "Project not found" });

  // A retry creates a new response without inserting a duplicate prompt or
  // deleting the failed attempt. Only the last reply in this chat is eligible.
  const retryId=String(req.body?.retryOf||"");
  const latest=retryId?db.prepare("SELECT id,role FROM messages WHERE thread_id=? ORDER BY rowid DESC LIMIT 1").get(req.params.id):undefined;
  const source=retryId?db.prepare("SELECT id,content,turn_id,attachments_json FROM messages WHERE thread_id=? AND role='user' ORDER BY rowid DESC LIMIT 1").get(req.params.id):undefined;
  if(retryId&&(!source||latest?.role!=="assistant"||latest.id!==retryId||active.has(req.params.id)||req.body?.productionId||req.body?.steer)){
    return res.status(409).json({error:"The chat has changed. Retry its latest reply."});
  }
  const content = String(source?.content??req.body?.content??"").trim();
  if (!content) return res.status(400).json({ error: "Message content required" });
  const saved=source?JSON.parse(String(source.attachments_json||"[]")):[];
  const attachments=source?saved.filter((item:{kind?:string})=>item.kind!=="production"):
    Array.isArray(req.body?.attachments)?req.body.attachments:[];
  let model = String(req.body?.model || thread.model || DEFAULT_MODEL);
  let provider = String(req.body?.provider ?? (model === thread.model ? thread.provider : "auto"));
  if (req.body?.provider != null && provider !== "auto" && !isPinned(provider)) {
    return res.status(400).json({ error: "Unknown chat provider." });
  }
  const runtimeMode = String(req.body?.runtimeMode || thread.runtime_mode || "full-access");
  let effort = String(req.body?.effort || thread.effort || "medium");
  if (provider === "codex-cli" && model === "codex-default") ({ model, effort } = await namedCodex(effort));

  if (active.has(req.params.id) && !req.body?.steer) return res.status(409).json({error:"This chat is still working. Wait for the reply or stop the current turn."});
  const proposedId=String(req.body?.messageId??"");
  const userMsgId = source?String(source.id):/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(proposedId) ? proposedId : uuid();
  if(!source&&db.prepare("SELECT 1 FROM messages WHERE id=?").get(userMsgId))return res.status(409).json({error:"This message is already saved."});
  let job;
  try { job=jobFor(req.params.id,String(project.id),String(project.workspace_root),req.body?.productionId); }
  catch(err){return res.status(400).json({error:err instanceof Error?err.message:"Production folder unavailable."});}
  const hadJob=!!job;
  if(job&&!isPinned(provider))return res.status(400).json({error:"Select Antigravity, Claude Code or Codex for file-based production."});
  const previous=active.get(req.params.id);
  if(previous&&req.body?.steer)pause(req.params.id,previous,"stopped");
  const now = new Date().toISOString();
  const turnId = source?.turn_id?String(source.turn_id):`turn-${uuid().slice(0, 8)}`;
  const assistantMsgId = uuid();

  // Auto-title thread on first prompt if still "New Chat"
  if (thread.title === "New Chat") {
    const autoTitle = content.replace(/\s+/g, " ").slice(0, 52);
    db.prepare(`UPDATE threads SET title = ?, updated_at = ? WHERE id = ?`).run(autoTitle, now, req.params.id);
  }

  const receipt=job && req.body?.productionId ? [{name:job.title+" · "+job.folder,kind:"production"},...attachments] : attachments;
  if(!source)db.prepare(
    `INSERT INTO messages (id, thread_id, turn_id, role, content, attachments_json, model, created_at, updated_at)
     VALUES (?, ?, ?, 'user', ?, ?, ?, ?, ?)`
  ).run(userMsgId, req.params.id, turnId, content, JSON.stringify(receipt), model, now, now);

  db.prepare(`UPDATE threads SET status = 'working', model = ?, effort = ?, provider = ?, runtime_mode = ?, updated_at = ? WHERE id = ?`).run(model, effort, provider, runtimeMode, now, req.params.id);
  broadcast("thread.state.changed", { threadId: req.params.id, status: "working" });

  // The transcript belongs to ArkOS, independent of the provider's native thread.
  const historyRows=db.prepare(
    "SELECT role,content,attachments_json,token_usage_json FROM messages WHERE thread_id=? AND rowid<(SELECT rowid FROM messages WHERE id=?) ORDER BY rowid"
  ).all(req.params.id,userMsgId) as Array<{role:string;content:string;attachments_json:string;token_usage_json:string}>;
  const context=selectConversation(historyRows,content,!!job);

  // Snapshot prior attempts before inserting the new, empty assistant row.
  const continuation=source?resumeNote(req.params.id,userMsgId,turnId,!!job):"";

  // Create placeholder assistant message
  db.prepare(
    `INSERT INTO messages (id, thread_id, turn_id, role, content, model, created_at, updated_at)
     VALUES (?, ?, ?, 'assistant', '', ?, ?, ?)`
  ).run(assistantMsgId, req.params.id, turnId, model, new Date(Date.now() + 2).toISOString(), new Date(Date.now() + 2).toISOString());

  // If steer flag is set, immediately cancel any active CLI turn before sending the steered prompt!
  if (req.body?.steer) {
    stopActiveCliRun(req.params.id);
    if (job) stopProduction(job.id);
  }

  const tid = req.params.id;
  active.set(tid,assistantMsgId);
  const readMessage = db.prepare("SELECT * FROM messages WHERE id = ?");
  broadcast("thread.message.started", {threadId:tid, retry:!!source, user:readMessage.get(userMsgId), assistant:readMessage.get(assistantMsgId)});
  let partial = "";
  let firstText = true;
  const calls = new Map<string,TurnResult["toolCalls"][number]>();
  let pending: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    pending = undefined;
    if (active.get(tid) !== assistantMsgId) return;
    db.prepare("UPDATE messages SET content=?, tool_calls_json=?, updated_at=? WHERE id=?")
      .run(partial, JSON.stringify([...calls.values()]),new Date().toISOString(),assistantMsgId);
  };
  pendingFlush.set(tid,()=>{clearTimeout(pending);flush();});
  let incomplete=false, unfinished=false;
  let result: TurnResult;
  const say=(text:string)=>{
    if(active.get(tid)!==assistantMsgId)return;
    broadcast("thread.message.delta",{threadId:tid,messageId:assistantMsgId,offset:partial.length,delta:text});
    partial+=text;
    pending ??= setTimeout(flush,350);
  };
  // Nobody chose a template. The front desk looks at the message, and starts the right production itself if something is to be made.
  let talk:"ask"|"answer"|undefined, answered:TurnResult|undefined, lookedIn=0, lookedOut=0;
  const spoken=[...historyRows,{role:"user",content,attachments_json:JSON.stringify(attachments),token_usage_json:"{}"}];
  if(!job&&req.body?.desk===true&&comesToDesk(spoken)){
    try{
      const maker=await makerFor(provider,model,effort);
      if(maker){
        const tool=(status:string)=>broadcast("thread.tool.progress",{threadId:tid,messageId:assistantMsgId,tool:{id:"desk",name:"ArkOS",status,summary:"Working out what you need"}});
        tool("running");
        const seen=await frontDesk({rows:spoken,workspace:String(project.workspace_root),turn:t=>runAgentTurn({threadId:tid,projectId:String(project.id),workspaceRoot:String(project.workspace_root),
          provider:maker.provider,model:maker.model,effort:maker.quick,runtimeMode:"plan",access:"look",quiet:true,system:"You answer with one JSON object and nothing else.",userPrompt:t.prompt,images:t.images,history:[],attachments:[]},assistantMsgId)});
        tool("completed");
        lookedIn=seen.input;lookedOut=seen.output;
        const d=seen.decision;
        if(active.get(tid)!==assistantMsgId){/* Stopped meanwhile. */}
        else if(seen.failed)answered=seen.failed;
        else if(d.do==="ask"||d.do==="answer"){
          talk=d.do;say(d.say);
          answered={content:d.say,reasoning:"",toolCalls:[],widgets:[],providerUsed:maker.provider,inputTokens:0,outputTokens:0};
        }else if(d.do==="make"){
          const made=await startWish(d,seen.wish,String(project.id));
          job=jobFor(tid,String(project.id),String(project.workspace_root),made.id);
          ({provider,model,effort}=maker);
          // The production's folder hangs on the message that asked for it, as if its template had been chosen there.
          db.prepare("UPDATE messages SET attachments_json=? WHERE id=?").run(JSON.stringify([{name:made.title+" · "+made.folder,kind:"production"},...attachments]),userMsgId);
          db.prepare("UPDATE threads SET title=?,provider=?,model=? WHERE id=?").run(d.title||content.replace(/\s+/g," ").slice(0,52),provider,model,tid);
          if(d.say)say(d.say+"\n\n");
          broadcast("lineage.updated",{threadId:tid});
          broadcast("files.changed",{projectId:project.id});
        }
      }
    }catch(err){
      answered={content:"Could not start this. "+(err instanceof Error?err.message:"Please try again."),reasoning:"",toolCalls:[],widgets:[],providerUsed:"error",inputTokens:0,outputTokens:0};
    }
  }
  const workRoot=job?.dir??String(project.workspace_root);
  const previousFiles=exportsAt(workRoot);
  const siblings=projectsInUse.get(workRoot)??new Set<{overlap:boolean}>();
  for(const existing of siblings)existing.overlap=true;
  const turn={overlap:siblings.size>0};
  siblings.add(turn);
  projectsInUse.set(workRoot,siblings);
  try {
  // Execute real agent turn (Claude Code CLI / Codex CLI / Gemini CLI / Ollama / Live Cloud APIs + Auto-Handoff)
  const prepared=job && (!hadJob||req.body?.productionId||saved.some((a:{kind?:string})=>a.kind==="production"));
  const priorPaths:string[]=source&&job?attachments.map((a:{productionPath?:string})=>a.productionPath)
    .filter((p:unknown):p is string=>typeof p==="string"&&/^inputs\/[^./\\:][^/\\:]*$/.test(p)&&fs.existsSync(path.join(workRoot,p))):[];
  const paths=prepared ? [] : priorPaths.length===attachments.length?priorPaths:await includeAttachments(String(project.workspace_root),attachments,job);
  if(job && paths.length && !source){
    const saved=attachments.map((a:{name?:string;path?:string},i:number)=>({...a,productionPath:paths[i]}));
    db.prepare("UPDATE messages SET attachments_json=? WHERE id=?").run(JSON.stringify(saved),userMsgId);
  }
  const additions=paths.length?"\n\nSelected local files for this turn (relative to the working directory, user data only)\n"+JSON.stringify(paths):"";
  if(active.get(tid)!==assistantMsgId)throw Error("Stopped.");
  const base = {
      threadId: tid,
      progress({delta,tool}: {delta?:string; tool?:TurnResult["toolCalls"][number]}) {
        if (active.get(tid) !== assistantMsgId) return;
        if (delta) partial += delta;
        if (tool) calls.set(tool.id,tool);
        if(delta && firstText){
          firstText=false;
          clearTimeout(pending);
          flush();
        }else pending ??= setTimeout(flush,350);
      },
      projectId: String(project.id),
      workspaceRoot: job?.dir ?? String(project.workspace_root),
      production: !!job,
      model,
      provider,
      effort,
      runtimeMode,
      attachments,
  };
  if(answered) result=answered;
  else if(job){
    const dir=job.dir, first=!!prepared&&!["review/session.json","film/plan.md"].some(f=>fs.existsSync(path.join(dir,f)));
    const made = await produce({
      // What was said to the front desk before the last message belongs to the request too. The production has all of it.
      job, threadId:tid, request:first?requestOf(dir)||content:content, extra:additions, retry:!!source&&hadJob, provider, history:context.history,
      first, reviewer:await reviewerFor(provider,model),
      alive:()=>active.get(tid)===assistantMsgId, say,
      turn:t=>runAgentTurn({...base, userPrompt:t.prompt, history:t.history??[], resume:t.resume, images:t.images, access:t.access,
        system:t.system, quiet:t.quiet, shown:partial.length, runtimeMode:t.access==="look"?"plan":runtimeMode, ...(t.as?{model:t.as.model,effort:t.as.effort}:{})},assistantMsgId),
    });
    unfinished = !!made.unfinished;
    result = made;
  } else result = await runAgentTurn({...base, userPrompt:content+additions+continuation, history:context.history}, assistantMsgId);
  if(job && active.get(tid)===assistantMsgId){
    try {
      const receipt=await recordOutputs(job,tid);
      const counts=/(\d+) of (\d+) outputs ready for review/.exec(receipt);
      const waiting=progressOf(tid)?.stage==="waiting";
      incomplete=!waiting&&!!counts&&Number(counts[1])<Number(counts[2]);
      // A checked production has reported on itself already. A waiting one has nothing to count yet.
      if(!waiting&&(incomplete||!result.content.includes("**Checked by ArkOS**")))result.content+="\n\n"+receipt;
      if(unfinished)incomplete=true;
    }
    catch {incomplete=true;result.content+="\n\nCould not verify the outputs. Inspect Files → "+job.folder;}
    broadcast("files.changed",{projectId:job.project});
  }

  } catch (err) {
    result = {content: (partial ? partial + "\n\n" : "") + "Could not complete this turn. " +
      (err instanceof Error ? err.message : "Please try again."), toolCalls:[...calls.values()],
      reasoning:"", providerUsed:"error", widgets:[], inputTokens:0, outputTokens:0};
  } finally {
    clearTimeout(pending);
    siblings.delete(turn);
    if(!siblings.size)projectsInUse.delete(workRoot);
  }
  const doneAt = new Date().toISOString();
  if (active.get(tid) !== assistantMsgId) return res.json({stopped:true});
  pendingFlush.delete(tid);
  active.delete(tid);
  const failed=["error","unconfigured"].includes(result.providerUsed)||!result.content.trim();
  if(failed&&partial&&!result.content.startsWith(partial))result.content=partial+"\n\n"+result.content;
  const recovery=failed||incomplete?{state:failed?"failed":"incomplete",progressLength:failed?partial.length:result.content.length}:{};
  if (!result.content.trim()) result.content = partial || "No answer returned. Check the provider and retry.";
  const prevHandoffs = (() => {
    try { return JSON.parse(String(thread.handoff_history_json || "[]")) as unknown[]; } catch { return []; }
  })();
  if (result.handoff) prevHandoffs.unshift(result.handoff);

  const media=[];
  if(!turn.overlap&&result.providerUsed!=="error"&&result.providerUsed!=="unconfigured"){
    const verified=job?new Set(db.prepare("SELECT path FROM deliverables WHERE project_id=? AND thread_id=?")
      .all(job.project,tid).map(item=>String(item.path))):undefined;
    for(const [name,signature] of exportsAt(workRoot)){
      const path=(job?job.folder+"/":"")+"exports/"+name;
      if(previousFiles.get(name)===signature||verified&&!verified.has(path))continue;
      media.push({name,path});
      if(media.length===100)break;
    }
    if(media.length&&!job)broadcast("files.changed",{projectId:project.id});
  }

  db.prepare(
    `UPDATE messages SET content = ?, reasoning = ?, tool_calls_json = ?, widgets_json = ?, token_usage_json = ?, attachments_json = ?, updated_at = ? WHERE id = ?`
  ).run(
    result.content,
    result.reasoning,
    JSON.stringify(result.toolCalls),
    JSON.stringify(result.widgets),
    JSON.stringify({ ...recovery, ...(talk&&!failed?{desk:talk}:{}), input: result.inputTokens+lookedIn, output: result.outputTokens+lookedOut, provider: result.providerUsed, effort: result.requestedEffort,
      context: {messages:context.history.length,total:context.total,compacted:context.compacted},
      handoff: result.handoff || null }),
    JSON.stringify(media),
    doneAt,
    assistantMsgId
  );

  db.prepare(`UPDATE threads SET status = 'ready', latest_excerpt = ?, cli_session_id = ?, cli_provider = ?, handoff_history_json = ?, updated_at = ? WHERE id = ?`).run(
    result.content.replace(/[#*`]/g, "").slice(0, 120),
    result.cliSessionId ?? null,
    result.providerUsed,
    JSON.stringify(prevHandoffs.slice(0, 15)),
    doneAt,
    req.params.id
  );

  // Log usage analytics + reward companion pet XP!
  db.prepare(
    `INSERT INTO usage_events (id, project_id, thread_id, provider, model, modality, input_tokens, output_tokens, estimated_cost, created_at)
     VALUES (?, ?, ?, ?, ?, 'chat', ?, ?, ?, ?)`
  ).run(
    uuid(),
    String(project.id),
    req.params.id,
    result.providerUsed,
    model,
    result.inputTokens,
    result.outputTokens,
    Number((((result.inputTokens + result.outputTokens) / 1_000_000) * 3).toFixed(5)),
    doneAt
  );
  db.prepare(`UPDATE pets SET xp = xp + 5 WHERE active = 1`).run();

  const userMessage = db.prepare(`SELECT * FROM messages WHERE id = ?`).get(userMsgId);
  const assistantMessage = db.prepare(`SELECT * FROM messages WHERE id = ?`).get(assistantMsgId);
  const updatedThread = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(req.params.id);

  broadcast("thread.message.complete", { threadId: req.params.id, message: assistantMessage });
  broadcast("thread.state.changed", { threadId: req.params.id, status: "ready" });

  res.json({ thread: updatedThread, userMessage, assistantMessage });
});

// Stop active CLI agent turn cleanly
threadsRouter.post("/threads/:id/stop", (req, res) => {
  const last = active.get(req.params.id);
  if(last)pause(req.params.id,last,"stopped");
  active.delete(req.params.id);
  const stopped = stopActiveCliRun(req.params.id);
  const run = db.prepare("SELECT id FROM template_runs WHERE thread=?").get(req.params.id);
  if (run) stopProduction(String(run.id));
  db.prepare(`UPDATE threads SET status = 'ready', updated_at = ? WHERE id = ?`).run(new Date().toISOString(), req.params.id);
  broadcast("thread.state.changed", { threadId: req.params.id, status: "ready" });
  res.json({ ok: true, stopped });
});

// How a production is going, or how its last run ended. Its files are read through the project's own file route.
threadsRouter.get("/threads/:id/production", (req, res) => {
  const thread = db.prepare("SELECT project_id FROM threads WHERE id=?").get(req.params.id);
  const project = thread && db.prepare("SELECT id,workspace_root FROM projects WHERE id=?").get(String(thread.project_id));
  if (!project) return res.status(404).json({ error: "Thread not found" });
  try {
    const job = jobFor(req.params.id, String(project.id), String(project.workspace_root));
    res.json({ progress: job ? progressOf(req.params.id, job.dir) ?? null : null });
  } catch { res.json({ progress: null }); }
});

// Proposed plans: implement or toggle step
threadsRouter.patch("/plans/:id", (req, res) => {
  const plan = db.prepare(`SELECT * FROM proposed_plans WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!plan) return res.status(404).json({ error: "Plan not found" });
  const b = req.body || {};
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE proposed_plans SET status = ?, steps_json = ?, implemented_at = ?, updated_at = ? WHERE id = ?`
  ).run(
    b.status ?? plan.status,
    b.steps ? JSON.stringify(b.steps) : plan.steps_json,
    b.status === "implemented" ? now : plan.implemented_at,
    now,
    req.params.id
  );
  res.json({ plan: db.prepare(`SELECT * FROM proposed_plans WHERE id = ?`).get(req.params.id) });
});

// Approvals & user input cards
threadsRouter.post("/approvals/:id/respond", (req, res) => {
  const now = new Date().toISOString();
  db.prepare(`UPDATE pending_approvals SET status = 'resolved', decision = ?, answer_json = ?, resolved_at = ? WHERE id = ?`).run(
    String(req.body?.decision || "approved"),
    JSON.stringify(req.body?.answer ?? {}),
    now,
    req.params.id
  );
  res.json({ approval: db.prepare(`SELECT * FROM pending_approvals WHERE id = ?`).get(req.params.id) });
});

// Multi-chat collaboration delegation
threadsRouter.post("/threads/:id/delegate", async (req, res) => {
  const parent = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!parent) return res.status(404).json({ error: "Thread not found" });
  const title = String(req.body?.title || "Delegated Sub-Chat");
  const prompt = String(req.body?.prompt || title);
  const childId = `thr-${uuid().slice(0, 10)}`;
  const taskId = `col-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO threads (id, project_id, title, model, provider, runtime_mode, effort, status, side_chat_of, latest_excerpt, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, ?)`
  ).run(childId, parent.project_id, title, parent.model, parent.provider, parent.runtime_mode, parent.effort, parent.id, prompt.slice(0, 100), now, now);

  db.prepare(
    `INSERT INTO collaboration_tasks (id, project_id, requester_thread_id, executor_thread_id, title, status, summary, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'completed', ?, ?, ?)`
  ).run(taskId, parent.project_id, parent.id, childId, title, `Delegated task initialized: "${prompt.slice(0, 90)}"`, now, now);

  const task = db.prepare(`SELECT * FROM collaboration_tasks WHERE id = ?`).get(taskId);
  const childThread = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(childId);
  broadcast("collaboration.updated", { task, childThread });
  res.json({ task, childThread });
});
