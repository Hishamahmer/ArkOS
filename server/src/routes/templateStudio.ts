import {attachProduction} from "../providers/production.js";
import {attachSaaSScan} from "./saasScan.js";
import {checkSaaS} from "../saas.js";
import { attachWalkthroughAI } from "./walkthroughAI.js";
import express, { Router, type Response } from "express";
import { createHash, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { APP_ROOT, DATA_DIR } from "../config.js";
import { db } from "../db.js";
import { attachRemakeRoute } from "./studioRemake.js";
import { getActivationState } from "../providers/activation.js";

// Assets belong to the activated local profile, not a project. Never put originals or
// library blobs in the publicly served /media directory. Only the confirmed crop is saved.
export const templateStudioRouter = Router();
const router = templateStudioRouter;
const execute = promisify(execFile);
const profileId = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
const fail = (res: Response, message: string, status = 400) => res.status(status).json({error:message});
const clean = (s: unknown, max: number) => typeof s === "string" ? s.trim().replace(/[\u0000-\u001f]+/g," ").slice(0,max) : "";
const categories = new Set(["Screen","Logo","Button","Card","Icon","Other"]);

db.exec(
  "CREATE TABLE IF NOT EXISTS template_assets (" +
  "id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, brand TEXT NOT NULL, kind TEXT NOT NULL, " +
  "width INTEGER NOT NULL, height INTEGER NOT NULL, png BLOB NOT NULL, created TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);" +
  "CREATE INDEX IF NOT EXISTS template_assets_owner ON template_assets(owner, archived, created);" +
  "CREATE TABLE IF NOT EXISTS template_presets (" +
  "id TEXT PRIMARY KEY, owner TEXT NOT NULL, project_id TEXT NOT NULL, name TEXT NOT NULL, settings TEXT NOT NULL, created TEXT NOT NULL);" +
  "CREATE INDEX IF NOT EXISTS template_presets_owner ON template_presets(owner, project_id, created);"
);

router.use((req,res,next)=>{
  const user = getActivationState();
  const origin = req.get("origin");
  res.set("Cache-Control","private, no-store");
  res.set("X-Content-Type-Options","nosniff");
  res.removeHeader("Access-Control-Allow-Origin");
  const local = ["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress || "");
  if (!local || !["127.0.0.1","localhost","[::1]"].includes(req.hostname) ||
      (origin && !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(origin)) ||
      ["cross-site","same-site"].includes(req.get("sec-fetch-site") || "")) {
    return fail(res,"Use Template Studio in the local desktop app.",403);
  }
  if (!user.activated || !user.email?.trim()) return fail(res,"Activate a profile to use your private library.",403);
  const owner = profileId(user.email);
  // A stale window must never write to the next activated profile.
  if (req.get("X-Arkos-Profile") !== owner) return fail(res,"The active profile changed. Reload ArkOS.",403);
  res.locals.owner=owner;
  next();
});

db.exec("CREATE TABLE IF NOT EXISTS template_brands (id TEXT PRIMARY KEY, owner TEXT NOT NULL, payload TEXT NOT NULL, updated TEXT NOT NULL);"+
  "CREATE INDEX IF NOT EXISTS template_brands_owner ON template_brands(owner,updated);");
router.get("/brands",(_req,res)=>{
  res.json(db.prepare("SELECT payload FROM template_brands WHERE owner=? ORDER BY updated DESC").all(res.locals.owner).map(r=>JSON.parse(String(r.payload))));
});
router.post("/brands",(req,res)=>{
  const b=req.body||{},owner=res.locals.owner;
  const id=clean(b.id,50)||randomUUID();
  if(b.id&&!db.prepare("SELECT 1 FROM template_brands WHERE id=? AND owner=?").get(id,owner))return fail(res,"Brand unavailable.",404);
  for(const key of ["logoId","productId"]){
    if(b[key]&&!db.prepare("SELECT 1 FROM template_assets WHERE id=? AND owner=? AND archived=0").get(String(b[key]),owner))
      return fail(res,"Choose an available logo and product image.");
  }
  const brand={id,name:clean(b.name,60),website:clean(b.website,240),message:clean(b.message,180),product:clean(b.product,1100),
    audience:clean(b.audience,300),proof:clean(b.proof,600),cta:clean(b.cta,80),tone:clean(b.tone,500),motion:clean(b.motion,500),
    font:clean(b.font,80),primary:clean(b.primary,7),accent:clean(b.accent,7),logoId:clean(b.logoId,50),productId:clean(b.productId,50)};
  if(!brand.name||![brand.primary,brand.accent].every(c=>/^#[a-fA-F0-9]{6}$/.test(c)))return fail(res,"Enter a name and two valid colors.");
  db.prepare("INSERT INTO template_brands(id,owner,payload,updated) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated=excluded.updated WHERE owner=excluded.owner")
    .run(id,owner,JSON.stringify(brand),new Date().toISOString());
  res.json(brand);
});

const fields = "id, name, brand, kind, width, height, created, archived";
router.get("/assets",(_req,res)=>{
  const assets=db.prepare("SELECT "+fields+" FROM template_assets WHERE owner=? ORDER BY created DESC, rowid DESC").all(res.locals.owner);
  res.json(assets);
});
router.get("/assets/:id",(req,res)=>{
  const asset=db.prepare("SELECT png FROM template_assets WHERE id=? AND owner=?").get(req.params.id,res.locals.owner);
  if(!asset) return fail(res,"Asset unavailable.",404);
  res.type("image/png").send(Buffer.from(asset.png as Uint8Array));
});
router.post("/assets",express.raw({type:"image/png",limit:"12mb"}),(req,res)=>{
  const data=req.body;
  const name=clean(req.query.name,72),brand=clean(req.query.brand,60),kind=clean(req.query.kind,20);
  if(!name||!categories.has(kind)) return fail(res,"Name the selection and choose a valid asset type.");
  if(!Buffer.isBuffer(data)||data.length<57||data.subarray(0,8).toString("hex")!=="89504e470d0a1a0a"||
     data.toString("ascii",12,16)!=="IHDR"||data.toString("ascii",data.length-8,data.length-4)!=="IEND")
    return fail(res,"Save a complete PNG selection.");
  const width=data.readUInt32BE(16),height=data.readUInt32BE(20);
  if(!width||!height||width>8192||height>8192||width*height>24_000_000) return fail(res,"Choose a smaller image.");
  const id=randomUUID(), created=new Date().toISOString();
  db.prepare("INSERT INTO template_assets(id,owner,name,brand,kind,width,height,png,created) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(id,res.locals.owner,name,brand,kind,width,height,data,created);
  res.status(201).json({id,name,brand,kind,width,height,created,archived:0});
});
router.patch("/assets/:id",(req,res)=>{
  const {archived}=req.body||{};
  if(typeof archived!=="boolean") return fail(res,"Choose archive or restore.");
  const result=db.prepare("UPDATE template_assets SET archived=? WHERE id=? AND owner=?").run(+archived,req.params.id,res.locals.owner);
  if(!result.changes) return fail(res,"Asset unavailable.",404);
  res.json({ok:true});
});

router.get("/presets/:project",(req,res)=>{
  const rows=db.prepare("SELECT id, name, settings, created FROM template_presets WHERE owner=? AND project_id=? ORDER BY created DESC, rowid DESC")
    .all(res.locals.owner,req.params.project);
  res.json(rows.map(r=>({...r,settings:JSON.parse(String(r.settings))})));
});
router.post("/presets/:project",(req,res)=>{
  const {settings}=req.body||{},name=clean(req.body?.name,72);
  if(!name||!settings||typeof settings!=="object"||JSON.stringify(settings).length>60000||settings.version!==1)
    return fail(res,"Check the preset name and settings.");
  if(!db.prepare("SELECT 1 FROM projects WHERE id=? AND hidden=0").get(req.params.project)) return fail(res,"Choose an available project.",404);
  if(settings.recipe==="saas"){
    try{checkSaaS(settings.saas,settings.lines,settings.detail);}catch(e){return fail(res,(e as Error).message);}
    for(const screen of settings.saas.screens){
      if(!db.prepare("SELECT 1 FROM template_assets WHERE id=? AND owner=? AND archived=0").get(screen.id,res.locals.owner))
        return fail(res,"Replace unavailable screens before saving the preset.");
    }
  }
  if(settings.assetId&&!db.prepare("SELECT 1 FROM template_assets WHERE id=? AND owner=? AND archived=0").get(String(settings.assetId),res.locals.owner))
    return fail(res,"Select an active asset from your library.");
  if(settings.kit?.logoId&&!db.prepare("SELECT 1 FROM template_assets WHERE id=? AND owner=? AND archived=0").get(String(settings.kit.logoId),res.locals.owner))
    return fail(res,"Select an active logo from your library.");
  const id=randomUUID(), created=new Date().toISOString();
  db.prepare("INSERT INTO template_presets(id,owner,project_id,name,settings,created) VALUES (?,?,?,?,?,?)")
    .run(id,res.locals.owner,req.params.project,name,JSON.stringify(settings),created);
  res.status(201).json({id,name,settings,created});
});

// Lightweight editing of a user-supplied clip only. No generation service, upload
// path, executable, filter or shell command comes from the caller.
let editing=false;
router.post("/overlay/:id",express.raw({type:["video/mp4","video/webm"], limit:"80mb"}),async(req,res)=>{
  if(editing) return fail(res,"Finish the current clip before starting another.",409);
  const a=db.prepare("SELECT png FROM template_assets WHERE id=? AND owner=? AND archived=0").get(req.params.id,res.locals.owner);
  if(!a) return fail(res,"Select a saved, active asset.",404);
  const data=req.body;
  const webm=req.is("video/webm");
  if(!Buffer.isBuffer(data)||data.length<16||(webm?data.subarray(0,4).toString("hex")!=="1a45dfa3":data.toString("ascii",4,8)!=="ftyp"))
    return fail(res,"Use an MP4 or WebM clip.");
  const pos=String(req.query.position), pct=Number(req.query.width);
  if(!["top","center","bottom"].includes(pos)||!Number.isInteger(pct)||pct<10||pct>85) return fail(res,"Check position and size.");
  let dir="";
  editing=true;
  try {
    dir=await mkdtemp(path.join(DATA_DIR,"studio-edit-"));
    const src=path.join(dir,webm?"source.webm":"source.mp4"),png=path.join(dir,"asset.png"),out=path.join(dir,"output.mp4");
    await Promise.all([writeFile(src,data),writeFile(png,a.png as Uint8Array)]);
    const input=["-protocol_whitelist","file","-f",webm?"matroska":"mov","-i",src];
    const {stdout}=await execute("ffprobe",["-v","error",...input,"-select_streams","v:0","-show_entries","stream=width,height:stream_side_data=rotation:format=duration","-of","json"],{timeout:12000,windowsHide:true});
    const probe=JSON.parse(stdout), track=probe.streams?.[0],duration=Number(probe.format?.duration);
    if(!track||!Number.isFinite(duration)||duration<=0||duration>60.05||!(track.width*track.height<=4096*2160))
      return fail(res,"Use a video up to 60 seconds and 4K with a known duration.");
    const rotate=Number(track.side_data_list?.find((s:{rotation?:number})=>s.rotation)?.rotation||0)%180!==0;
    const w=rotate?track.height:track.width,h=rotate?track.width:track.height;
    const y=pos==="top"?"H*0.06":pos==="bottom"?"H*0.94-h":"(H-h)/2";
    const filter="[1:v]scale="+Math.round(w*pct/100)+":"+Math.round(h*.8)+":force_original_aspect_ratio=decrease:flags=lanczos,format=rgba[ui];"+
      "[0:v][ui]overlay=(W-w)/2:"+y+":format=auto:repeatlast=1,pad=ceil(iw/2)*2:ceil(ih/2)*2,format=yuv420p[v]";
    await execute("ffmpeg",["-hide_banner","-v","error","-nostdin",...input,"-i",png,"-filter_complex",filter,"-map","[v]","-map","0:a:0?",
      "-map_metadata","-1","-c:v","libx264","-crf","18","-preset","fast","-threads","2","-c:a","aac","-b:a","192k","-movflags","+faststart","-t","60.05",out],
      {timeout:180000,windowsHide:true});
    const file=await readFile(out);
    res.type("video/mp4").attachment("overlay.mp4").send(file);
  }catch(error){
    const missing=(error as NodeJS.ErrnoException).code==="ENOENT";
    return fail(res,missing?"FFmpeg and FFprobe must be on the desktop PATH.":"Clip edit failed. Check the video and try a shorter MP4.",422);
  }finally{
    editing=false;
    if(dir) await rm(dir,{recursive:true,force:true}).catch(()=>undefined);
  }
});
// The audit program is bundled with the app. It accepts a short MP4 only and
// never uses a user-supplied filename or a script from a downloaded pack.
attachWalkthroughAI(router,()=>profileId(getActivationState().email||""));
attachRemakeRoute(router,()=>editing,v=>{editing=v;},()=>profileId(getActivationState().email||""));
const auditProgram=path.join(APP_ROOT,"resources","template-studio","clip_audit.py");
router.get("/asmr/checker",async(_req,res)=>{
  res.type("text/plain").attachment("clip_audit.py").send(await readFile(auditProgram));
});

async function auditPython(){
  const configured=process.env.ARKOS_AUDIT_PYTHON;
  const candidates=configured?[configured]:process.platform==="win32"?
    ["python.exe",...["Python313","Python312","Python311"].map(v=>path.join(process.env.LOCALAPPDATA||"","Programs","Python",v,"python.exe"))]:
    ["python3"];
  for(const interpreter of candidates){
    try{
      await execute(interpreter,["-I","-B","-c","import cv2, PIL.Image, numpy"],{timeout:8000,windowsHide:true});
      return interpreter;
    }catch{ /* Try another installed interpreter. Nothing is installed here. */ }
  }
}

router.post("/asmr/review",express.raw({type:"video/mp4",limit:"40mb"}),async(req,res)=>{
  if(editing) return fail(res,"Finish the current clip before starting another.",409);
  if(!Buffer.isBuffer(req.body)||req.body.length<16||req.body.toString("ascii",4,8)!=="ftyp")
    return fail(res,"Select an MP4 take.");
  let dir="";
  editing=true;
  try {
    const python=await auditPython();
    if(!python)return fail(res,"ASMR review needs Python with NumPy, Pillow and OpenCV. Set ARKOS_AUDIT_PYTHON to a compatible interpreter.",422);
    dir=await mkdtemp(path.join(DATA_DIR,"studio-review-"));
    const src=path.join(dir,"take.mp4");
    await writeFile(src,req.body);
    await execute(python,["-I","-B","-X","utf8",auditProgram,src,"--out",dir,"--json"],
      {timeout:150000,windowsHide:true,cwd:dir,maxBuffer:1024*1024});
    const report=JSON.parse(await readFile(path.join(dir,"audit.json"),"utf8"));
    const sheets=await Promise.all(["sheet","change","tail"].map(async key=>{
      const bytes=await readFile(path.join(dir,key+".jpg"));
      return {key,src:"data:image/jpeg;base64,"+bytes.toString("base64")};
    }));
    if(profileId(getActivationState().email||"")!==res.locals.owner)return fail(res,"The active profile changed. Reload ArkOS.",403);
    res.json({report,sheets});
  }catch(error){
    const err=error as {stderr?:string};
    return fail(res,err.stderr?.includes("FileNotFoundError")?"Check that FFprobe and FFmpeg are installed on PATH.":
      "Review needs a readable MP4, 1–12 seconds, up to 1080p and 10–36 fps.",422);
  }finally{
    editing=false;
    if(dir)await rm(dir,{recursive:true,force:true}).catch(()=>undefined);
  }
});

attachSaaSScan(router,()=>profileId(getActivationState().email||""));
attachProduction(router);

router.use((err: {status?:number},_req:express.Request,res:Response,_next:express.NextFunction)=>{
  if(err.status===413) return fail(res,"This file is too large. Reduce the file size and retry.",413);
  return fail(res,"Template Studio could not process this request.",500);
});

