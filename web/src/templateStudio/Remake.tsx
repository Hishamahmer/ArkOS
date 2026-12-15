import { useEffect, useRef, useState } from "react";
import { Film, Plus } from "lucide-react";
import { useBlobUrl } from "./assets";
import { imageFrom, message, png, saveFile, slug, type Beat, type Library, type Settings } from "./library";
import { heights, timing } from "./outputs";
import { shotsFor, type Analysis } from "./recipes";

type Shot=ReturnType<typeof shotsFor>[number];
const ink=(hex:string)=>{
  const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  return r*.299+g*.587+b*.114>153?"#11131b":"#ffffff";
};
async function graphic(s:Settings,shot:Shot,last:boolean,logo?:Blob,product?:Blob){
  await document.fonts.ready;
  const canvas=document.createElement("canvas"),w=canvas.width=1080,h=canvas.height=heights[s.ratio];
  const ctx=canvas.getContext("2d")!,accent=s.kit?.accent||"#ffffff",primary=s.color;
  const family='"'+(s.kit?.font||"Inter").replace(/[^\p{L}\p{N} -]/gu,"")+'", Inter, sans-serif';
  const rect=(x:number,y:number,a:number,b:number,r:number,c:string)=>{
    ctx.fillStyle=c;ctx.beginPath();ctx.roundRect(x,y,a,b,r);ctx.fill();
  };
  async function fit(b:Blob,x:number,y:number,mw:number,mh:number){
    const im=await imageFrom(b);
    try{
      const scale=Math.min(mw/im.width,mh/im.height);
      ctx.drawImage(im,x-im.width*scale/2,y-im.height*scale/2,im.width*scale,im.height*scale);
    }finally{im.close();}
  }
  const top=Math.round(h*.075);
  ctx.textBaseline="middle";ctx.textAlign="left";ctx.font="650 33px "+family;
  if(s.brand||logo){
    const textW=Math.min(640,ctx.measureText(s.brand).width);
    rect(64,top,Math.ceil(textW)+(logo?130:60),84,42,"#fffffff2");
    if(logo)await fit(logo,111,top+42,64,64);
    ctx.fillStyle="#151620";ctx.fillText(s.brand,logo?156:94,top+43,640);
  }
  if(shot.showProduct&&product){
    ctx.save();ctx.shadowColor="rgba(0,0,0,.3)";ctx.shadowBlur=40;ctx.shadowOffsetY=10;
    await fit(product,w/2,h*.432,695,h*.32);ctx.restore();
  }
  const copy=shot.overlay.trim();
  if(copy){
    const bg=last?accent:primary,fg=ink(bg);
    let size=64,lines:string[]=[];
    for(;size>=30;size-=2){
      ctx.font="700 "+size+"px "+family;
      lines=[];
      for(const word of copy.split(/\s+/)){
        const j=lines.length-1;
        if(j<0||ctx.measureText(lines[j]+" "+word).width>820)lines.push(word);else lines[j]+=" "+word;
      }
      if(lines.length<=3&&lines.every(line=>ctx.measureText(line).width<=820))break;
    }
    if(lines.length>3||lines.some(line=>ctx.measureText(line).width>820))throw new Error("Shorten the caption for the shot at "+shot.start+" s.");
    const bh=lines.length*size*1.14+54,y=Math.round(h*.845-bh);
    rect(82,y,916,bh,30,bg);rect(104,y+24,8,bh-48,4,last?primary:accent);
    ctx.fillStyle=fg;ctx.textAlign="center";
    lines.forEach((v,i)=>ctx.fillText(v,w/2+6,y+bh*.5+(i-(lines.length-1)/2)*size*1.14,820));
  }
  return png(canvas);
}

interface Props {
  s:Settings;analysis:Analysis;cuts:string;angle:string;patch:(p:Partial<Settings>)=>void;
  lib:Library;logo?:Blob;product?:Blob;reference?:File;seek:(time:number)=>void;
  run:(label:string,fn:()=>Promise<void>)=>Promise<void>;
}
export function Remake({analysis,cuts,...props}:Props){
  let a:Analysis;
  try{a=timing(analysis,cuts);}catch(e){return <p role="alert">{message(e)}</p>;}
  return <Editor {...props} analysis={a} cuts={cuts}/>;
}
function Editor({s,analysis:a,angle,patch,lib,logo,product,reference,seek,run}:Props){
  const [files,setFiles]=useState<File[]>([]),[selected,setSelected]=useState(0);
  const [mapping,setMapping]=useState<Record<string,{index:number;from:number}>>({});
  const [result,setResult]=useState<Blob>(),[overlay,setOverlay]=useState<Blob>(),[issue,error]=useState("");
  const picker=useRef<HTMLInputElement>(null),preview=useRef<HTMLVideoElement>(null);
  const shots=shotsFor(s,a,angle),i=Math.min(shots.length-1,selected),shot=shots[i],key=String(shot.start);
  const source=(j:number,start:number)=>mapping[String(start)]||
    (files.length>1&&files[j]?{index:j,from:0}:{index:0,from:start});
  const src=source(i,shot.start),video=useBlobUrl(files[src.index]),layer=useBlobUrl(overlay),finished=useBlobUrl(result);
  const timingKey=a.candidates.join(",")+"-"+a.duration;
  useEffect(()=>{setResult(undefined);},[s,files,mapping,timingKey,logo,product]);
  useEffect(()=>{
    let current=true;error("");setOverlay(undefined);
    const timer=setTimeout(()=>graphic(s,shot,i===shots.length-1,logo,product).then(v=>{if(current)setOverlay(v);},
      e=>{if(current)error(message(e));}),120);
    return ()=>{current=false;clearTimeout(timer);};
  },[s,angle,i,timingKey,product,logo]);
  useEffect(()=>{if(preview.current){preview.current.pause();preview.current.currentTime=src.from;}},[video,src.from,i]);
  function change(v:Partial<Beat>){patch({beats:{...s.beats,[key]:{...s.beats?.[key],...v}}});}
  function add(list:FileList|null){
    if(!list?.length)return;
    const chosen=Array.from(list);
    if(chosen.length>8||chosen.some(f=>f.type!=="video/mp4"||f.size>80*1024*1024)||chosen.reduce((n,f)=>n+f.size,0)>116*1024*1024){
      error("Select up to eight MP4s under 80 MB each and 116 MB together.");return;
    }
    if(reference&&chosen.some(f=>f.size===reference.size&&f.name===reference.name&&f.lastModified===reference.lastModified)){
      error("Select your own footage for the new ad. The reference is for timing.");return;
    }
    error("");setMapping({});setFiles(chosen);
  }
  async function render(){
    const form=new FormData();
    const cuts=shots.map(({start,end},j)=>{const c=source(j,start);return {source:c.index,from:c.from,end};});
    form.append("edit",JSON.stringify({cuts,ratio:s.ratio}));
    files.forEach((f,j)=>form.append("footage",f,"source-"+j+".mp4"));
    for(const [j,beat] of shots.entries())form.append("graphic",await graphic(s,beat,j===shots.length-1,logo,product),"shot-"+j+".png");
    const out=await lib.remake(form);setResult(out);saveFile(out,slug(s.brand)+"-creative.mp4");
  }
  const disabled=!files.length||!s.brand.trim()||!angle||shots.length>20||!!issue||!!(s.kit?.logoId&&!logo)||!!(s.assetId&&!product);
  return <section className="ts-stack ts-panel">
    <div className="ts-row ts-wrap"><h2>Build your version</h2><span className="ts-tag">{shots.length} shots · {a.duration}s</span></div>
    <p>Keep the timing. Write your own copy and replace the footage. Only your clips and their audio go into the edit.</p>
    <div className="ts-row ts-shots">
      {shots.map((v,j)=><button key={v.start} className={i===j?"ts-action":""} aria-pressed={j===i}
        onClick={()=>{setSelected(j);seek(v.start);}}>{j+1} · {v.start}s – {v.end}s</button>)}
    </div>
    <div className="ts-layout">
      <div className="ts-stack">
        <div className="ts-row"><label>Shot role<input maxLength={60} value={shot.beat} onChange={e=>change({role:e.target.value})}/></label>
          <label>Aspect ratio<select aria-label="Aspect ratio" value={s.ratio} onChange={e=>patch({ratio:e.target.value as Settings["ratio"]})}>
            <option>9:16</option><option>4:5</option><option>1:1</option></select></label></div>
        <label>On-screen message<input maxLength={150} value={shot.overlay} onChange={e=>change({caption:e.target.value})}/></label>
        <label>Replacement shot<textarea aria-label="Replacement shot" rows={2} maxLength={1200} value={shot.originalReplacement} onChange={e=>change({visual:e.target.value})}/></label>
        <label>Camera and motion notes<textarea aria-label="Camera and motion notes" rows={2} maxLength={600} value={shot.camera} onChange={e=>change({camera:e.target.value})}/></label>
        {s.assetId&&<label className="ts-toggle"><input type="checkbox" checked={shot.showProduct} onChange={e=>change({showProduct:e.target.checked})}/>Show product or app UI</label>}
        <div className="ts-row ts-wrap"><button onClick={()=>{const beats={...s.beats};delete beats[key];patch({beats});}}>Reset this shot</button>
          <button onClick={()=>picker.current?.click()}><Plus size={14}/>{files.length?"Replace clips":"Add your footage"}</button></div>
        <input hidden ref={picker} type="file" accept="video/mp4" multiple aria-label="Replacement clips" onChange={e=>{add(e.target.files);e.target.value="";}}/>
        {files.length>0&&<div className="ts-row">
          <label>Your clip<select aria-label="Your clip" value={src.index} onChange={e=>setMapping({...mapping,[key]:{index:+e.target.value,from:0}})}>
            {files.map((f,j)=><option key={j} value={j}>{f.name}</option>)}</select></label>
          <label>Start in clip (s)<input type="number" step={.01} min={0} max={180} value={src.from} onChange={e=>setMapping({...mapping,[key]:{...src,from:+e.target.value}})}/></label>
        </div>}
        <small>One MP4 can cover the full timeline. Select up to eight to assign each shot separately. The editor center-crops and exports at 24 fps without enlarging the source.</small>
      </div>
      <div className="ts-stack ts-preview">
        <strong>{finished?"Edited ad":"Shot "+(i+1)+" · "+shot.beat}</strong>
        {finished?<video className="ts-take" controls src={finished}/>:<div className="ts-creative" style={{aspectRatio:"1080 / "+heights[s.ratio]}}>
          {video&&<video muted ref={preview} src={video} onLoadedMetadata={e=>{e.currentTarget.currentTime=src.from;}}/>}
          {layer&&<img alt="Branded graphics" src={layer}/>}
        </div>}
        {issue&&<p role="alert">{issue}</p>}
        <button className="ts-action" disabled={disabled} onClick={()=>run("Editing your creative…",render)}><Film size={15}/>Export branded MP4</button>
        {finished&&<button onClick={()=>setResult(undefined)}>Return to shot editor</button>}
        <small>{!files.length?"Add your own footage for MP4 export. You can export a shot plan first.":!s.brand.trim()||!angle?"Set a brand and enter a product angle.":shots.length>20?"Use up to 20 shots for MP4 export.":"The MP4 uses the first angle. The ZIP includes a shot plan for every angle. Check framing, claims and sound before delivery."}</small>
      </div>
    </div>
  </section>;
}
