import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Check, Film, ImagePlus, RefreshCw, Scan, X } from "lucide-react";
import { crop, imageFrom, message, png, type Asset, type Box, type CreativeBrand, type Library } from "./library";
import { analysisCopy, sample, sampleCount, showcase, timeLabel, type Walk, type Frame } from "./frames";
import "./walkthrough.css";

type Suggestions=Awaited<ReturnType<Library["suggest"]>>;
type Connections=Awaited<ReturnType<Library["connections"]>>;
export interface EditorProps {
  src:ImageBitmap;lib:Library;close:()=>void;saved:(a:Asset,open:boolean)=>void;
  initialName:string;assigned:string;suggestions?:Suggestions;
}
interface Props {
  ads?:(ids:string[],brand?:CreativeBrand)=>void;
  lib:Library;kits:CreativeBrand[];active?:string;manage?:()=>void;
  Editor:ComponentType<EditorProps>;saved:EditorProps["saved"];children:ReactNode;
}
const names:Record<string,string>={codex:"Codex CLI",gemini:"Gemini CLI",openai:"OpenAI · GPT Image",fal:"fal · FLUX",huggingface:"Hugging Face · FLUX"};
const full=(src:ImageBitmap):Box=>({x:0,y:0,w:src.width,h:src.height});

export function Walkthrough({lib,kits,active,manage,Editor,saved,children,ads}:Props){
  const video=useRef<HTMLInputElement>(null),image=useRef<HTMLInputElement>(null),canvas=useRef<HTMLCanvasElement>(null);
  const [walk,setWalk]=useState<Walk>(),[frame,setFrame]=useState<Frame>(),[current,setCurrent]=useState<ImageBitmap>();
  const [busy,setBusy]=useState(""),[count,setCount]=useState(0),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [picker,setPicker]=useState(false),[all,setAll]=useState(false),[checked,setChecked]=useState<number[]>([]);
  const [kitId,setKitId]=useState(active||""),[label,setLabel]=useState(""),[present,setPresent]=useState(false);
  const [suggestions,setSuggestions]=useState<Suggestions>(),[background,setBackground]=useState<ImageBitmap>();
  const [connections,setConnections]=useState<Connections>(),[model,setModel]=useState(""),[reader,setReader]=useState("");
  const [checking,setChecking]=useState(false),[problem,setProblem]=useState("");
  const controller=useRef<AbortController | undefined>(undefined),version=useRef(0);
  const kit=kits.find(k=>k.id===kitId);
  const brand=kit?.name||"";
  useEffect(()=>()=>{version.current++;controller.current?.abort();},[]);
  useEffect(()=>()=>current?.close(),[current]);
  useEffect(()=>()=>background?.close(),[background]);
  useEffect(()=>()=>walk?.close(),[walk]);
  async function check(refresh=false){
    const v=++version.current;
    setChecking(true);setProblem("");
    try{
      const c=await lib.connections(refresh);
      if(v!==version.current)return;
      setConnections(c);setReader(c.readers[0]||"");setModel(c.images[0]||"");
    }catch(e){if(v===version.current){setProblem(message(e));setConnections(undefined);setReader("");setModel("");}}
    finally{if(v===version.current)setChecking(false);}
  }
  useEffect(()=>{void check();},[lib]);
  useEffect(()=>{
    const c=canvas.current;
    if(!current||!c||picker)return;
    const result=present?showcase(current,kit,background):current;
    c.width=result.width;c.height=result.height;
    c.getContext("2d")!.drawImage(result,0,0);
  },[current,kit,present,background,picker]);

  function reset(){
    controller.current?.abort();setBusy("");setCount(0);setError("");setFrame(undefined);setWalk(undefined);
    setPicker(false);setCurrent(undefined);setChecked([]);setAll(false);setLabel("");setSuggestions(undefined);
    setPresent(false);setBackground(undefined);
  }
  async function task(title:string,work:()=>Promise<void>){
    const token=controller.current;
    setError("");setNotice("");setBusy(title);
    try{await work();}catch(e){if(!token?.signal.aborted)setError(message(e));}
    finally{if(token===controller.current)setBusy("");}
  }
  function show(f:Frame,src:ImageBitmap){
    setFrame(f);setCurrent(src);setSuggestions(undefined);setLabel("Screen "+String(f.index+1).padStart(2,"0"));
  }
  function load(file?:File){
    if(!file||busy)return;
    reset();const ac=new AbortController();controller.current=ac;
    if(file.type.startsWith("image/")){
      void task("Opening image",async()=>{
        if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>20*1024*1024)
          throw Error("Choose a PNG, JPEG or WebP up to 20 MB.");
        const bitmap=await imageFrom(file);
        if(ac.signal.aborted){bitmap.close();return;}
        setCurrent(bitmap);setPicker(true);
      });return;
    }
    void task("Reading walkthrough",async()=>{
      const result=await sample(file,ac.signal,setCount);
      try{
        const f=result.picks[0],src=await result.capture(f);
        if(ac.signal.aborted){src.close();result.close();return;}
        setWalk(result);show(f,src);
      }catch(e){result.close();throw e;}
    });
  }
  async function approve(){
    if(!walk||!frame||!current||!label.trim()||!canvas.current)return;
    const data=await png(canvas.current);
    const a=await lib.save(label.trim(),brand,present?"Other":"Screen",data);
    saved(a,false);setNotice("Saved "+a.name+" to My library.");
    setChecked(ids=>ids.filter(id=>id!==frame.index));
  }
  async function approveBatch(useForAds=false){
    if(!walk)return;
    if(useForAds&&checked.length>24)throw Error("Choose up to 24 screens for one campaign.");
    const done:string[]=[];
    for(const id of [...checked].sort((a,b)=>a-b)){
      if(controller.current?.signal.aborted)return;
      setBusy("Saving "+(done.length+1)+" of "+checked.length);
      const src=await walk.capture(walk.frames[id]);
      try{
        const data=await png(crop(src,full(src)));
        if(controller.current?.signal.aborted)return;
        const a=await lib.save("Screen "+String(id+1).padStart(2,"0"),brand,"Screen",data);
        done.push(a.id);saved(a,false);
        setChecked(ids=>ids.filter(i=>i!==id));
      }finally{src.close();}
    }
    if(useForAds)ads?.(done,kit);
    else setNotice("Saved "+done.length+" original "+(done.length===1?"screen":"screens")+" to My library.");
  }

  if(picker&&current)return <Editor src={current} lib={lib} assigned={brand} suggestions={suggestions} initialName={suggestions?.screen||label}
    close={()=>{if(walk)setPicker(false);else reset();}} saved={saved}/>;

  const connectionRow=<div className="ts-row ts-wrap wt-connections">
    <small aria-live="polite">{checking?"Checking connections…":problem||[
      reader?names[reader]+(reader==="codex"?" signed in":" configured"):"Connect Codex or Gemini CLI",
      model?model==="codex"?"Image generation enabled":names[model]+" configured":"Connect an image model"
    ].join(" · ")}</small>
    <button type="button" aria-label="Check connections" title="Check connections" disabled={checking||!!busy} onClick={()=>check(true)}><RefreshCw size={14}/></button>
    {manage&&!walk&&<button onClick={manage}>Apps &amp; Models</button>}
  </div>;

  if(!walk||!current||!frame)return <div className="ts-stack">
    <input hidden type="file" ref={video} aria-label="Walkthrough file" accept="video/mp4,video/webm,video/quicktime,.mov,.m4v" onChange={e=>{load(e.target.files?.[0]);e.target.value="";}}/>
    <input hidden type="file" ref={image} aria-label="Existing image" accept="image/png,image/jpeg,image/webp" onChange={e=>{load(e.target.files?.[0]);e.target.value="";}}/>
    <section className="wt-intake" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();load(e.dataTransfer.files[0]);}}>
      {busy?<div className="wt-progress">
        <strong role="status">{busy}…</strong><progress value={count} max={sampleCount}/><button onClick={reset}>Cancel</button>
      </div>:<>
        <div><h2>Extract screens from a recording</h2>
          <p>Drop a recording here to pick out screens, buttons or icons.</p>
          <small>MP4, MOV or WebM · Your recording stays on this device.</small></div>
        <div className="wt-actions"><button className="ts-action" onClick={()=>video.current?.click()}><Film size={16}/>Choose recording</button>
          <button onClick={()=>image.current?.click()}><ImagePlus size={15}/>Add an image</button>
        </div>
      </>}
    </section>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {children}
  </div>;

  const list=all?walk.frames:walk.picks;
  return <div className="ts-stack">
    <div className="ts-row ts-wrap"><h2>Review screens</h2><small>{walk.width} × {walk.height}</small>
      <button className="ts-right" disabled={!!busy} onClick={reset}><X size={15}/>Finish review</button></div>
    <fieldset disabled={!!busy} className="ts-stack">
      <div className="ts-row ts-wrap">
        <button aria-pressed={!all} onClick={()=>setAll(false)}>Suggested ({walk.picks.length})</button>
        <button aria-pressed={all} onClick={()=>setAll(true)}>All frames ({walk.frames.length})</button>
        {checked.length>0&&<><button className="ts-right" onClick={()=>setChecked([])}>Clear selection</button>
          <button onClick={()=>task("Saving originals",approveBatch)}>Approve {checked.length} original{checked.length===1?"":"s"}</button>
          {ads&&<button className="ts-action" onClick={()=>task("Saving originals",()=>approveBatch(true))}>Use in product ad</button>}</>}
      </div>
      <div className="wt-strip" aria-label="Walkthrough frames">
        {list.map(f=><div key={f.index}>
          <button aria-label={"View frame "+(f.index+1)} aria-current={f===frame} onClick={()=>task("Opening screen",async()=>show(f,await walk.capture(f)))}>
            <img alt="" src={f.preview}/><span>{timeLabel(f)}</span></button>
          <input type="checkbox" aria-label={"Select original "+(f.index+1)} checked={checked.includes(f.index)}
            onChange={e=>setChecked(e.target.checked?[...checked,f.index]:checked.filter(i=>i!==f.index))}/>
        </div>)}
      </div>
      <div className="ts-layout">
        <div className="wt-view"><canvas ref={canvas} aria-label="Asset preview"/></div>
        <section className="ts-stack wt-review">
          <div className="ts-row ts-wrap"><button aria-pressed={!present} onClick={()=>setPresent(false)}>Original</button>
            <button aria-pressed={present} onClick={()=>setPresent(true)}>Studio backdrop</button></div>
          <label>Brand kit<select aria-label="Brand kit" value={kitId} onChange={e=>{setKitId(e.target.value);setBackground(undefined);}}>
            <option value="">No brand</option>{kits.map(k=><option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
          <label>Image name<input value={label} maxLength={72} onChange={e=>setLabel(e.target.value)}/></label>
          <small>{present?"The full screen sits above the backdrop. Switch to Original to save at native size.":"Check for private details. Select thumbnails to approve several original screens together."}</small>
          <div className="ts-row ts-wrap">
            <button className="ts-action" disabled={!label.trim()} onClick={()=>task("Saving preview",approve)}><Check size={15}/>Save image</button>
            <button onClick={()=>setPicker(true)}><Scan size={15}/>Extract elements</button>
          </div>
          <details className="wt-ai"><summary>AI suggestions &amp; backgrounds</summary>
            <div className="ts-stack">
              {connectionRow}
              {connections&&connections.readers.length>1&&<label>Analyze with<select value={reader} onChange={e=>setReader(e.target.value)}>
                {connections.readers.map(id=><option key={id} value={id}>{names[id]}</option>)}</select></label>}
              <small>Send a reduced copy of this frame to {names[reader]||"your CLI"} for labels and suggested crops. Model usage may cost credits.</small>
              <button disabled={!reader||checking} onClick={()=>task("Finding elements",async()=>{
                const result=await lib.suggest(reader,await analysisCopy(current));setSuggestions(result);setPicker(true);
              })}>Send frame for suggestions</button>
              {connections&&connections.images.length>1&&<label>Image model<select value={model} onChange={e=>setModel(e.target.value)}>
                {connections.images.map(id=><option key={id} value={id}>{id==="codex"?"Image generation enabled":names[id]}</option>)}</select></label>}
              <small>Generate a backdrop using only the palette and a studio lighting prompt. The image provider may charge for one image.</small>
              <button disabled={!model||!reader||checking} onClick={()=>task("Generating a background",async()=>{
                const bg=await imageFrom(await lib.backdrop(reader,model,kit?.primary||"#15161b",kit?.accent||"#96a4c0"));
                setBackground(bg);setPresent(true);
              })}>Generate background</button>
              {background&&<button onClick={()=>setBackground(undefined)}>Remove generated background</button>}
            </div>
          </details>
          {busy&&<p role="status">{busy}…</p>}{notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
        </section>
      </div>
    </fieldset>
  </div>;
}
