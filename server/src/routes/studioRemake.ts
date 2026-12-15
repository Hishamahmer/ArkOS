import type {Router} from "express";
import multer from "multer";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {mkdtemp,readFile,writeFile,rm} from "node:fs/promises";
import path from "node:path";
import {DATA_DIR} from "../config.js";

const exec=promisify(execFile);
const maxBytes=120*1024*1024;
const upload=multer({storage:multer.memoryStorage(),limits:{files:28,fields:1,fileSize:80*1024*1024,fieldSize:16000}})
  .fields([{name:"footage",maxCount:8},{name:"graphic",maxCount:20}]);
interface Cut {source:number;from:number;end:number}
const ratios:Record<string,[number,number]>={"9:16":[9,16],"4:5":[4,5],"1:1":[1,1]};

// The client submits only user-selected replacement footage, transparent PNG
// graphics and numeric edit decisions. The reference never enters this route.
export function attachRemakeRoute(router:Router,busy:()=>boolean,setBusy:(v:boolean)=>void,owner:()=>string){
  router.post("/remake",(req,res,next)=>{
    const bytes=Number(req.get("content-length"));
    if(!Number.isSafeInteger(bytes)||bytes<1||bytes>maxBytes)return res.status(413).json({error:"Keep all replacement clips and graphics under 120 MB."});
    if(busy())return res.status(409).json({error:"A video job is already running."});
    upload(req,res,err=>err?res.status(400).json({error:"Use 1–8 MP4 clips up to 80 MB each and at most 20 shots."}):next());
  },async(req,res)=>{
    const fail=(error:string)=>res.status(422).json({error});
    if(busy())return fail("A video job is already running.");
    let dir="";
    setBusy(true);
    try{
      const files=req.files as Record<string,Express.Multer.File[]>;
      const clips=files?.footage,graphics=files?.graphic;
      const {cuts,ratio}=JSON.parse(req.body.edit||"{}") as {cuts:Cut[];ratio:string};
      if(!clips?.length||!Array.isArray(cuts)||!cuts.length||graphics?.length!==cuts.length||!Object.hasOwn(ratios,ratio))
        return fail("Choose your replacement footage and check the shot list.");
      const [rw,rh]=ratios[ratio];
      dir=await mkdtemp(path.join(DATA_DIR,"studio-ad-"));
      const args=["-v","error","-nostdin","-filter_complex_threads","2"];
      const sources:{duration:number;audio:boolean}[]=[];
      let units=Math.floor(1080/rw);
      for(const [i,clip] of clips.entries()){
        if(clip.mimetype!=="video/mp4"||clip.buffer.toString("ascii",4,8)!=="ftyp")return fail("Use MP4 replacement files.");
        const target=path.join(dir,"input"+i+".mp4");await writeFile(target,clip.buffer);
        const input=["-protocol_whitelist","file","-f","mov","-i",target];
        const {stdout}=await exec("ffprobe",["-v","error",...input,"-show_entries","stream=codec_type,width,height,duration:stream_side_data=rotation:format=duration","-of","json"],{windowsHide:true,timeout:12000});
        const meta=JSON.parse(stdout);
        const video=meta.streams.find((v:{codec_type:string})=>v.codec_type==="video");
        const duration=Number(video?.duration||meta.format?.duration);
        if(!video||!Number.isFinite(duration)||duration<=0||duration>180||!(video.width*video.height<=4096*2160))return fail("Choose a readable clip up to 3 minutes and 4K.");
        const rotate=Number(video.side_data_list?.find((v:{rotation?:number})=>v.rotation)?.rotation||0)%180!==0;
        const w=rotate?video.height:video.width,h=rotate?video.width:video.height;
        units=Math.min(units,Math.floor(w/rw),Math.floor(h/rh));
        sources.push({duration,audio:meta.streams.some((v:{codec_type:string})=>v.codec_type==="audio")});
        args.push("-threads","2",...input);
      }
      units-=units%2;
      if(units<6)return fail("Use larger replacement clips.");
      const w=rw*units,h=rh*units,filters:string[]=[],segments:string[]=[];
      const audio=cuts.some(c=>sources[c.source]?.audio);
      let frame=0;
      for(const [i,cut] of cuts.entries()){
        const {source,from,end}=cut,last=Math.round(end*24),frames=last-frame;
        if(!Number.isInteger(source)||!sources[source]||!Number.isFinite(from)||from<0||!Number.isFinite(end)||frames<1||last>1442)
          return fail("Check the source and cut times for shot "+(i+1)+". Each shot needs at least one frame.");
        if(from+frames/24>sources[source].duration+.045)return fail("Shot "+(i+1)+" needs more footage. Move its start earlier or use a longer clip.");
        const png=graphics[i].buffer;
        if(png.length<57||png.subarray(0,8).toString("hex")!=="89504e470d0a1a0a"||
           png.readUInt32BE(16)!==1080||png.readUInt32BE(20)!==1080*rh/rw)return fail("Rebuild the graphics and try again.");
        const target=path.join(dir,"graphic"+i+".png");await writeFile(target,png);
        args.push("-threads","1","-f","png_pipe","-i",target);
        const start=from.toFixed(5),duration=(frames/24).toFixed(6);
        filters.push("["+source+":v:0]trim=start="+start+":duration="+duration+",setpts=PTS-STARTPTS,fps=24,scale="+w+":"+h+
          ":force_original_aspect_ratio=increase:flags=lanczos,crop="+w+":"+h+",setsar=1,tpad=stop_mode=clone:stop_duration=0.1,trim=end_frame="+frames+"[base"+i+"]");
        filters.push("["+(clips.length+i)+":v:0]scale="+w+":"+h+":flags=lanczos,format=rgba[fg"+i+"]");
        filters.push("[base"+i+"][fg"+i+"]overlay=0:0:repeatlast=1,format=yuv420p[v"+i+"]");
        if(audio){
          const sound=sources[source].audio?"["+source+":a:0]atrim=start="+start+":duration="+duration+
            ",asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,apad":"anullsrc=r=48000:cl=stereo";
          filters.push(sound+",atrim=duration="+duration+"[a"+i+"]");
        }
        segments.push("[v"+i+"]"+(audio?"[a"+i+"]":""));frame=last;
      }
      filters.push(segments.join("")+"concat=n="+cuts.length+":v=1:a="+(audio?"1[v][a]":"0[v]"));
      const out=path.join(dir,"creative.mp4");
      args.push("-filter_complex",filters.join(";"),"-map","[v]");
      if(audio)args.push("-map","[a]","-c:a","aac","-b:a","192k");
      args.push("-map_metadata","-1","-threads","2","-c:v","libx264","-preset","fast","-crf","18","-r","24","-frames:v",String(frame),"-movflags","+faststart",out);
      await exec("ffmpeg",args,{timeout:210000,windowsHide:true});
      if(owner()!==res.locals.owner)return fail("The active profile changed. Reload ArkOS.");
      res.type("video/mp4").attachment("creative.mp4").send(await readFile(out));
    }catch(e){
      return fail((e as NodeJS.ErrnoException).code==="ENOENT"?"Install FFmpeg and FFprobe to edit footage.":"Could not assemble the edit. Check the replacement clips, durations and cut times.");
    }finally{
      setBusy(false);
      if(dir)await rm(dir,{recursive:true,force:true}).catch(()=>undefined);
    }
  });
}
