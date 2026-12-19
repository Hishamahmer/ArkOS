import {spawn} from "node:child_process";
import {createWriteStream} from "node:fs";
import {mkdtemp,rm} from "node:fs/promises";
import {pipeline} from "node:stream/promises";
import {Transform} from "node:stream";
import path from "node:path";
import type {Router} from "express";
import {DATA_DIR} from "../config.js";

const w=96,h=54,pixels=w*h,limit=60*20*60;
type State={tick:number;start:number;length:number;frame:Buffer};
// Notice small changes (e.g. one newly opened control) as well as page changes.
function difference(a:Buffer,b:Buffer){
  let sum=0,peak=0;
  for(let y=0;y<h;y+=9)for(let x=0;x<w;x+=12){
    let local=0;
    for(let j=0;j<9;j++){
      const left=(y+j)*w+x;
      for(let k=left;k<left+12;k++)local+=Math.abs(a[k]-b[k]);
    }
    peak=Math.max(local,peak);sum+=local;
  }
  return Math.max(sum/pixels,peak/(108*5));
}
// Draw attention to the part of a stable screen that changed. Return no
// suggestion after whole-page changes or when the source is in motion.
function focusPoint(before:Buffer,after:Buffer){
  let x=0,y=0,total=0,changed=0;
  for(let i=0;i<pixels;i++){
    const d=Math.abs(before[i]-after[i]);
    if(d<28)continue;
    changed++;x+=(i%w+.5)*d;y+=(Math.floor(i/w)+.5)*d;total+=d;
  }
  return changed<10||changed>pixels*.32?null:{x:x/(w*total),y:y/(h*total)};
}
export function screenStates(){
  let n=0,anchor:Buffer|undefined,start=0,last:Buffer|undefined;
  const states:State[]=[];
  function finish(){
    const length=n-start;
    if(!anchor||length<5)return;
    const state={start,tick:start+Math.floor(length*.6),length,frame:Buffer.from(anchor)};
    const same=states.findIndex(s=>difference(s.frame,state.frame)<1.8);
    if(same<0)states.push(state);
    else if(length>states[same].length*2)states[same]=state;
    if(states.length>96)states.splice(states.reduce((min,s,i)=>s.length<states[min].length?i:min,0),1);
  }
  return {
    feed(frame:Buffer){
      if(!anchor||difference(anchor,frame)>1.8){
        finish();anchor=Buffer.from(frame);start=n;
      }
      last=frame;n++;
    },
    result(){
      if(!last)throw Error("This file has no readable video frames.");
      if(n>limit)throw Error("Split recordings longer than 20 minutes before scanning.");
      finish();
      // Even during a continuous scroll, offer frames across the whole recording.
      if(!states.length){
        for(let i=0;i<Math.min(n,6);i++)states.push({tick:Math.floor(n*(i+.5)/Math.min(n,6)),length:0,start:0,frame:last});
      }
      states.sort((a,b)=>a.tick-b.tick);
      const picks=states.length<=12?states:Array.from({length:12},(_,i)=>{
        const bin=states.slice(Math.floor(i*states.length/12),Math.floor((i+1)*states.length/12));
        return bin.reduce((a,b)=>a.length>=b.length?a:b);
      });
      return {frames:n,fps:60,ticks:picks.map(f=>f.tick),focus:picks.map((p,i)=>
        i&&p.length?focusPoint(picks[i-1].frame,p.frame):null)};
    }
  };
}
export async function scanRecording(file:string,webm:boolean,signal:AbortSignal){
  // Only the small analysis frames go through the pipe. The client captures the
  // approved moments from the original recording at its full resolution.
  const ff=spawn("ffmpeg",["-nostdin","-loglevel","error","-protocol_whitelist","file",
    "-f",webm?"matroska":"mov","-threads","2","-i",file,"-map","0:v:0","-an","-sn","-dn",
    "-filter_threads","2","-vf","setpts=PTS-STARTPTS,fps=60:start_time=0,scale=96:54:flags=area,format=gray",
    "-frames:v",String(limit+1),"-threads","1","-f","rawvideo","pipe:1"],
    {signal,windowsHide:true,timeout:600000,stdio:["ignore","pipe","ignore"]});
  const ended=new Promise<number|null>((ok,fail)=>{
    ff.once("error",fail);ff.once("close",ok);
  });
  const scan=screenStates();
  let remaining=Buffer.alloc(0);
  ff.stdout.on("data",(part:Buffer)=>{
    const all=remaining.length?Buffer.concat([remaining,part]):part;
    let at=0;
    for(;at+pixels<=all.length;at+=pixels)scan.feed(all.subarray(at,at+pixels));
    remaining=Buffer.from(all.subarray(at));
  });
  if(await ended!==0||remaining.length)throw Error("Could not decode the whole video. Try an H.264 MP4 or WebM.");
  return scan.result();
}

export function attachSaaSScan(router:Router,owner:()=>string){
  let scanning=false;
  router.post("/saas/scan",async(req,res)=>{
    if(scanning)return res.status(409).json({error:"Another recording is being scanned. Try again shortly."});
    const webm=req.is("video/webm");
    if(!webm&&!req.is("video/mp4")&&!req.is("video/quicktime"))
      return res.status(400).json({error:"Choose a playable MP4, MOV or WebM recording."});
    const max=512*1024*1024;
    if(Number(req.get("content-length"))>max)return res.status(413).json({error:"Use recordings up to 512 MB each."});
    const stop=new AbortController();
    res.on("close",()=>{if(!res.writableEnded)stop.abort();});
    scanning=true;
    let folder="",bytes=0;
    try{
      folder=await mkdtemp(path.join(DATA_DIR,"saas-scan-"));
      const file=path.join(folder,webm?"walk.webm":"walk.mp4");
      await pipeline(req,new Transform({transform(part,_,done){
        bytes+=part.length;
        done(bytes>max?Error("Too large"):null,part);
      }}),createWriteStream(file,{flags:"wx",mode:0o600}),{signal:stop.signal});
      const result=await scanRecording(file,!!webm,stop.signal);
      if(owner()!==res.locals.owner)return res.sendStatus(403);
      res.json(result);
    }catch(e){
      const reason=(e as Error).message;
      if(!res.destroyed)res.status(400).json({error:(e as NodeJS.ErrnoException).code==="ENOENT"?
        "The walkthrough scan needs FFmpeg on PATH. You can still use approved UI assets.":
        /^(This file|Could not decode|Split recordings)/.test(reason)?reason:"Could not scan this recording. Check its size and format."});
    }finally{
      if(folder)await rm(folder,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
      scanning=false;
    }
  });
}

