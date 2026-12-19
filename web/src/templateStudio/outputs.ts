/// <reference types="vite/client" />
import { blankBrand, crop, imageFrom, png, slug, type Settings } from "./library";
import {checkSaaS,saasCampaign,screenPath,type SaaSOptions} from "../../../server/src/saas";
import {artwork,heights} from "./artwork";
export {artwork, heights} from "./artwork";
import saasSkill from "../../../resources/template-studio/production/saas/SKILL.md?raw";
import saasAssembler from "../../../resources/template-studio/production/saas/saas_batch.py?raw";
import {demoStage} from "../../../server/src/saasStage";
import { documentFor, initial, portableBrand, recipes, type Recipe, type Analysis } from "./recipes";

// Quarter-second samples are review markers, never an assertion of exact cut timing.
export async function scan(file:File,progress:(t:string)=>void):Promise<Analysis>{
  const clip=document.createElement("video"),url=URL.createObjectURL(file);
  const wait=(event:string)=>new Promise<void>((resolve,reject)=>{
    function stop(){clip.removeEventListener(event,ok);clip.removeEventListener("error",bad);clearTimeout(timer);}
    function ok(){stop();resolve();}
    function bad(){stop();reject(new Error("Could not decode this clip. Try an H.264 MP4."));}
    const timer=setTimeout(bad,10000);
    clip.addEventListener(event,ok);clip.addEventListener("error",bad);
  });
  try{
    clip.muted=true;clip.preload="auto";const ready=wait("loadeddata");clip.src=url;await ready;
    const duration=Math.round(clip.duration*1000)/1000;
    if(!Number.isFinite(duration)||duration<=0||duration>60.05)throw new Error("Use a clip up to 60 seconds with a known duration.");
    const canvas=document.createElement("canvas");canvas.width=64;canvas.height=36;
    const c=canvas.getContext("2d",{willReadFrequently:true})!,samples:number[]=[];
    let prev:Uint8ClampedArray|undefined;
    for(let t=0;t<duration-.02;t+=.25){
      if(t){const done=wait("seeked");clip.currentTime=t;await done;}
      c.drawImage(clip,0,0,64,36);
      const next=c.getImageData(0,0,64,36).data;
      let delta=0;
      if(prev)for(let i=0;i<next.length;i+=4)delta+=Math.abs(prev[i]-next[i])+Math.abs(prev[i+1]-next[i+1])+Math.abs(prev[i+2]-next[i+2]);
      samples.push(delta/(64*36*3));prev=next;
      progress("Scanning "+Math.round(100*t/duration)+"%");
    }
    const candidates:number[]=[];
    const median=[...samples].sort((a,b)=>a-b)[Math.floor(samples.length/2)]||0;
    samples.forEach((v,i)=>{if(v>Math.max(29,median*2.3)&&v>samples[i-1]&&v>=(samples[i+1]||0))candidates.push(i*.25);});
    return {duration,candidates,width:clip.videoWidth,height:clip.videoHeight};
  }finally{clip.removeAttribute("src");clip.load();URL.revokeObjectURL(url);}
}

export function timing(a:Analysis,cuts:string):Analysis {
  const candidates=cuts.trim()?cuts.trim().split(/[\s,]+/).map(Number):[];
  if(candidates.some((v,i)=>!Number.isFinite(v)||v<=0||v>=a.duration||(i>0&&v<=candidates[i-1])))throw new Error("Enter ascending cut times inside the clip, separated by commas.");
  return {...a,candidates};
}

// Portable, uncompressed ZIP. PNGs are already compressed. Keep a hard memory
// budget and never substitute a partial archive when the batch is too large.
const crcTable=Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;
  return n>>>0;
});
export class Archive {
  private entries:BlobPart[]=[];
  private directory:Blob[]=[];
  private offset=0;
  async add(name:string,data:Blob){
    if(this.offset+data.size>200*1024*1024)throw new Error("This batch exceeds 200 MB. Export fewer rows together.");
    const filename=new TextEncoder().encode(name),b=new Uint8Array(await data.arrayBuffer());
    let crc=-1;
    for(const value of b)crc=(crc>>>8)^crcTable[(crc^value)&255];
    const local=new DataView(new ArrayBuffer(30)),central=new DataView(new ArrayBuffer(46));
    local.setUint32(0,0x04034b50,true);local.setUint16(4,20,true);local.setUint16(6,0x800,true);
    local.setUint16(12,33,true);local.setUint32(14,~crc,true);local.setUint32(18,b.length,true);
    local.setUint32(22,b.length,true);local.setUint16(26,filename.length,true);
    central.setUint32(0,0x02014b50,true);central.setUint16(4,20,true);
    new Uint8Array(central.buffer,6,26).set(new Uint8Array(local.buffer,4,26));
    central.setUint32(42,this.offset,true);
    this.entries.push(local.buffer,filename,data);
    this.directory.push(new Blob([central.buffer,filename]));
    this.offset+=30+filename.length+data.size;
  }
  finish(){
    const d=new Blob(this.directory),end=new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);end.setUint16(8,this.directory.length,true);end.setUint16(10,this.directory.length,true);
    end.setUint32(12,d.size,true);end.setUint32(16,this.offset,true);
    return new Blob([...this.entries,d,end.buffer],{type:"application/zip"});
  }
}
export const json=(value:unknown)=>new Blob([JSON.stringify(value,null,2)+"\n"],{type:"application/json"});
export async function saasBundle(s:Settings,asset:(id:string)=>Promise<Blob>,logo?:Blob){
  const pack=new Archive(),options=s.saas!;
  const {plans,screens}=saasCampaign(options,s.lines,s.detail);
  const kit=portableBrand(s);
  if(kit)kit.logo=logo?"inputs/logo.png":null;
  const portable={...s,assetId:undefined,kit,saas:{...options,screens:options.screens.map(({recording,tick,model,focus},i)=>({file:screenPath(i),recording,tick,model,focus}))}};
  let bytes=0;
  for(const [i,item] of options.screens.entries()){
    const image=await asset(item.id);
    bytes+=image.size;
    if(bytes>180*1024*1024)throw Error("Reduce the screen selection to 180 MB or less.");
    await pack.add(screenPath(i),image);
  }
  await pack.add("ui-demo.html",new Blob([demoStage(screens,s.ratio,options.seconds,s.color)]));
  if(logo)await pack.add("inputs/logo.png",logo);
  const outputs=plans.map(plan=>plan.output);
  await pack.add("manifest.json",json({template:s.recipe,name:"SaaS Ad Engine",version:1,outputs}));
  await pack.add("settings.json",json(portable));
  await pack.add("production.json",json({recipe:s.recipe,version:1,settings:portable,screens,plans,outputs}));
  await pack.add("SKILL.md",new Blob([saasSkill]));
  await pack.add("saas_batch.py",new Blob([saasAssembler]));
  await pack.add("README.md",new Blob(["# SaaS Ad Engine\n\nOpen this ZIP in Template Studio to reuse the brief and approved screens. The original recordings stay separate. For production follow SKILL.md and the numbered output paths in production.json. The ZIP contains inputs and assembly tools. It contains no finished video.\n"]));
  return pack.finish();
}
export async function bundle(r:Recipe,s:Settings,rows:string[],element:Blob|undefined,analysis:Analysis|undefined,progress:(label:string)=>void,checker?:Blob,logo?:Blob){
  const pack=new Archive(),outputs:string[]=[];
  for(const [i,line] of rows.entries()){
    progress("Preparing "+(i+1)+" of "+rows.length);
    const name="outputs/"+String(i+1).padStart(3,"0")+"-"+slug(line)+(r.mode==="art"?".png":".json");
    const result=r.mode==="art"?await artwork(s,line,element!,logo):json(documentFor(r,s,line,analysis));
    await pack.add(name,result);outputs.push(name);
  }
  if(checker){
    await pack.add("tools/clip_audit.py",checker);
    await pack.add("tools/requirements.txt",new Blob(["numpy\nPillow\nopencv-python\n"]));
    await pack.add("REVIEW.md",new Blob([
      "# ASMR take review\n\nOpen ASMR game opening in Template Studio and choose Review a take. The clip stays local.\n\n",
      "For standalone use, run the command below from the extracted package with FFmpeg and FFprobe on PATH and Python with the packages listed in tools/requirements.txt.\n\n",
      "    python -I -B tools/clip_audit.py take.mp4 --out review-001 --json\n\n",
      "Use one output folder per take. Aim for 10 seconds of upright 9:16 MP4 video at 24–30 fps with audio.\n\n",
      "1. Review sheet.jpg every half second for continuity, cropping, hands, materials, legible controls and original artwork.\n",
      "2. Check change.jpg for cuts, dissolves, flashes and impossible changes. Play through the full movement with sound.\n",
      "3. Inspect tail.jpg for creeping camera movement, automatic moves and pieces that disappear. Check the reported frame at full size.\n",
      "4. Confirm a playable position, mark the last clean frame and match it exactly to the start of gameplay. Listen for contact timing. A present audio track alone is insufficient.\n",
      "5. Record the selected frame and one decision per take. Use, repair, or retake. Recheck any repaired take.\n"
    ]));
  }
  const asset=element?"assets/element.png":null;
  if(element)await pack.add(asset!,element);
  if(logo)await pack.add("assets/logo.png",logo);
  if(s.kit)await pack.add("brand.json",json(portableBrand(s)));
  await pack.add("manifest.json",json({template:r.id,version:s.version,name:r.name,output:r.mode==="reference"?"Timed shot plans":r.output,asset,outputs,checker:checker?"tools/clip_audit.py":undefined,steps:r.steps,review:r.review}));
  await pack.add("settings.json",json({...s,kit:portableBrand(s),timeline:undefined,assetId:undefined,asset,analysis}));
  await pack.add("README.md",new Blob(["# "+r.name+"\n\n"+r.output+" · "+rows.length+" items\n\n"+
    r.steps.map((t,i)=>(i+1)+". "+t).join("\n")+"\n\n## Review each item\n\n"+r.review.map(t=>"- [ ] "+t).join("\n")+
    (r.mode==="art"?"":"\n\nThese files are production inputs. No generation or rendering has run.")+"\n"]));
  return pack.finish();
}

// Read only the data entries produced by this version. Never extract paths,
// execute scripts, resolve local IDs, or import files from an external URL.
export async function readPack(file:File){
  const invalid=()=>new Error("Choose an original Template Studio ZIP with intact settings.");
  if(file.size>201*1024*1024||file.size<52)throw invalid();
  const bytes=async(start:number,n:number)=>new Uint8Array(await file.slice(start,start+n).arrayBuffer());
  const entries=new Map<string,Blob>();
  let at=0;
  for(let count=0;count<120;count++){
    const header=new DataView((await bytes(at,30)).buffer);
    if(header.byteLength!==30)throw invalid();
    if(header.getUint32(0,true)===0x02014b50)break;
    const size=header.getUint32(18,true),n=header.getUint16(26,true);
    if(header.getUint32(0,true)!==0x04034b50||header.getUint16(8,true)!==0||header.getUint32(22,true)!==size||n>260)throw invalid();
    const key=new TextDecoder().decode(await bytes(at+30,n));
    at+=30+n+header.getUint16(28,true);
    if(at+size>file.size)throw invalid();
    if(["settings.json","manifest.json","assets/element.png","assets/logo.png","inputs/logo.png"].includes(key)||/^inputs\/screen-\d{3}\.png$/.test(key)){
      if(entries.has(key)||size>(key.endsWith(".png")?12*1024*1024:220000))throw invalid();
      const data=await bytes(at,size);
      let crc=-1;
      for(const value of data)crc=(crc>>>8)^crcTable[(crc^value)&255];
      if((~crc>>>0)!==header.getUint32(14,true))throw invalid();
      entries.set(key,new Blob([data],{type:key.endsWith(".png")?"image/png":"application/json"}));
    }
    at+=size;
  }
  const tail=new DataView((await bytes(file.size-22,22)).buffer);
  if(tail.getUint32(0,true)!==0x06054b50||tail.getUint32(16,true)!==at)throw invalid();
  const settings=entries.get("settings.json"),manifest=entries.get("manifest.json");
  if(!settings||!manifest)throw invalid();
  const raw=JSON.parse(await settings.text()),meta=JSON.parse(await manifest.text());
  const recipe=recipes.find(r=>r.id===raw?.recipe);
  if(!recipe||meta?.template!==recipe.id||raw?.version!==1||meta.version!==1||recipe.mode==="edit")throw invalid();
  const s=initial(recipe.id);
  for(const key of ["brand","lines","detail","ratio","position","color"] as const){
    const v=raw[key];
    if(typeof v!=="string"||v.length>({brand:60,lines:36000,detail:10000,ratio:5,position:6,color:7})[key])throw invalid();
    Object.assign(s,{[key]:v});
  }
  if(!Object.hasOwn(heights,s.ratio)||!["top","bottom","center"].includes(s.position)||!/^#[a-fA-F0-9]{6}$/.test(s.color)||
      !Number.isInteger(raw.size)||raw.size<10||raw.size>85)throw invalid();
  s.size=raw.size;
  const entry=entries.get("assets/element.png");
  let asset:Blob|undefined;
  if(entry&&recipe.mode!=="asmr"){
    const image=await imageFrom(entry);
    try{asset=await png(crop(image,{x:0,y:0,w:image.width,h:image.height}));}finally{image.close();}
  }
  let logo:Blob|undefined;
  if(raw.kit&&recipe.mode!=="asmr"){
    const kit=blankBrand();
    for(const key of Object.keys(kit) as (keyof typeof kit)[]){
      if(key==="id"||key==="logoId"||key==="productId")continue;
      const v=raw.kit[key];
      if(typeof v!=="string"||v.length>1200)throw invalid();
      kit[key]=v;
    }
    if(!/^#[a-f0-9]{6}$/i.test(kit.accent))throw invalid();
    kit.primary=s.color;s.kit=kit;
    const logoEntry=entries.get(recipe.mode==="saas"?"inputs/logo.png":"assets/logo.png");
    if(logoEntry){
      const im=await imageFrom(logoEntry);
      try{logo=await png(crop(im,{x:0,y:0,w:im.width,h:im.height}));}finally{im.close();}
    }
  }
  if(recipe.mode==="reference"&&raw.analysis){
    const {duration,candidates,width,height}=raw.analysis;
    if(!Number.isFinite(duration)||duration<=0||duration>60.05||!Number.isInteger(width)||!Number.isInteger(height)||
       !Array.isArray(candidates)||candidates.length>240||candidates.some(v=>!Number.isFinite(v)))throw invalid();
    s.timeline=timing({duration,width,height,candidates},candidates.join(","));
    const beats:NonNullable<Settings["beats"]>={};
    for(const start of [0,...candidates]){
      const beat=raw.beats?.[String(start)];
      if(beat){
        const item:typeof beats[string]={};
        for(const field of ["role","caption","visual","camera"] as const){
          if(typeof beat[field]==="string")item[field]=beat[field].slice(0,1200);
        }
        if(typeof beat.showProduct==="boolean")item.showProduct=beat.showProduct;
        beats[String(start)]=item;
      }
    }
    s.beats=beats;
  }
  const screens:Blob[]=[];
  if(recipe.mode==="saas"){
    if(asset||!Array.isArray(raw.saas?.screens))throw invalid();
    const {style,hooks,seconds,cta}=raw.saas;
    const options:SaaSOptions={style,hooks,seconds,cta,screens:raw.saas.screens.map((v:any,i:number)=>{
      if(v?.file!==screenPath(i))throw invalid();
      return {id:screenPath(i),recording:v.recording,tick:v.tick,model:v.model,focus:v.focus};
    })};
    checkSaaS(options,s.lines,s.detail);
    for(const item of options.screens){
      const blob=entries.get(item.id);
      if(!blob)throw invalid();
      const image=await imageFrom(blob);
      try{screens.push(await png(crop(image,{x:0,y:0,w:image.width,h:image.height})));}finally{image.close();}
    }
    s.saas=options;
  }
  return {settings:s,asset,logo,screens,title:recipe.name};
}
