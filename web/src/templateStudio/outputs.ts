import { blankBrand, crop, imageFrom, png, slug, type Settings } from "./library";
import { documentFor, initial, portableBrand, recipes, type Recipe, type Analysis } from "./recipes";

export const heights={"9:16":1920,"4:5":1350,"1:1":1080};
export async function artwork(settings:Settings,line:string,selection:Blob,logo?:Blob){
  const image=await imageFrom(selection);
  try{
    const family=settings.kit?.font.trim();
    const font=family&&/^[\p{L}\p{N} ._-]{1,80}$/u.test(family)
      ? ' "'+family+'", Inter, Arial, sans-serif' : " Inter, Arial, sans-serif";
    await document.fonts.load("700 72px"+font).catch(()=>[]);
    const out=document.createElement("canvas"),w=out.width=1080,h=out.height=heights[settings.ratio];
    const ctx=out.getContext("2d")!,mid=w/2, phone=settings.recipe==="phone";
    ctx.imageSmoothingQuality="high";
    const bg=ctx.createLinearGradient(0,0,w*.8,h);
    bg.addColorStop(0,"#0e1018");bg.addColorStop(.63,settings.color);bg.addColorStop(1,"#11121b");
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    ctx.fillStyle="rgba(4,5,15,.35)";ctx.fillRect(0,0,w,h);
    const cy=h*.55;
    for(let i=0;i<5;i++){
      ctx.strokeStyle="rgba(255,255,255,"+(.24-i*.04)+")";ctx.lineWidth=2;
      ctx.beginPath();ctx.ellipse(mid,cy,420+i*80,h*.255+i*32,-.28,0,Math.PI*2);ctx.stroke();
    }
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff";ctx.font="600 31px"+font;
    if(logo){
      const mark=await imageFrom(logo);
      try{
        const k=Math.min(400/mark.width,h*.058/mark.height);
        ctx.drawImage(mark,mid-mark.width*k/2,h*.066-mark.height*k/2,mark.width*k,mark.height*k);
      }finally{mark.close();}
    }else if(settings.brand)ctx.fillText(settings.brand,mid,h*.066,880);
    // Balance the headline around its nearest word boundary and reserve a clear safe area.
    const title=line.trim(), center=title.length/2;
    const split=Array.from(title.matchAll(/\s+/g),m=>m.index!).sort((a,b)=>Math.abs(a-center)-Math.abs(b-center))[0];
    ctx.font="700 "+Math.round(Math.min(94,h*.076))+"px"+font;
    const lines=ctx.measureText(title).width>922&&split?[title.slice(0,split),title.slice(split+1)]:[title];
    const y=h*(settings.brand?.155:.125);
    lines.forEach((t,i)=>ctx.fillText(t,mid,y+(i-(lines.length-1)/2)*Math.min(99,h*.082),938));
    const k=Math.min((phone?756:888)/image.width,h*(phone?.56:.45)/image.height);
    const iw=Math.round(image.width*k),ih=Math.round(image.height*k),x=Math.round(mid-iw/2),top=Math.round(cy-ih/2);
    ctx.save();ctx.shadowColor="rgba(2,4,12,.5)";ctx.shadowBlur=76;ctx.shadowOffsetY=34;
    if(phone){
      ctx.fillStyle="#101117";ctx.strokeStyle="rgba(255,255,255,.6)";ctx.lineWidth=3;
      ctx.beginPath();ctx.roundRect(x-17,top-17,iw+34,ih+34,26);ctx.fill();ctx.stroke();ctx.restore();
    }
    ctx.drawImage(image,x,top,iw,ih);if(!phone)ctx.restore();
    if(settings.detail.trim()){
      ctx.font="700 36px"+font;
      const width=Math.min(896,Math.max(240,ctx.measureText(settings.detail).width+104));
      const pos=h*.919;
      ctx.beginPath();ctx.roundRect(mid-width/2,pos-48,width,96,48);const accent=settings.kit?.accent||"#ffffff";
      ctx.fillStyle=accent;ctx.fill();
      const [r,g,b]=[1,3,5].map(i=>parseInt(accent.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      ctx.fillStyle=settings.kit?(.2126*r+.7152*g+.0722*b>.179?"#000000":"#ffffff"):"#161620";
      ctx.fillText(settings.detail.trim(),mid,pos,width-82);
    }
    return await png(out);
  }finally{image.close();}
}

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
    if(["settings.json","manifest.json","assets/element.png","assets/logo.png"].includes(key)){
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
    const logoEntry=entries.get("assets/logo.png");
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
  return {settings:s,asset,logo,title:recipe.name};
}
