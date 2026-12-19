import {useEffect,useRef,useState} from "react";
import {ArrowDownToLine, ChevronLeft, ChevronRight, Film, FolderOpen, Layers, LockKeyhole, Plus, X} from "lucide-react";
import {checkSaaS,defaultSaaS,featureList,maxScreens,saasSeconds,saasStyles,type SaaSOptions,type SaaSScreen} from "../../../server/src/saas";
import {sample} from "./frames";
import {demoStage} from "../../../server/src/saasStage";
import {crop,imageFrom,png,saveFile,slug,type Asset,type CreativeBrand,type Library,type Settings} from "./library";
import {useAsset,useBlobUrl} from "./assets";
import {saasBundle} from "./outputs";
import "./saas.css";

export type ScreenDraft={id:string;original?:Blob;replacement?:Blob;model?:string;name:string;skip?:boolean;useOriginal?:boolean;saved?:string};
export type ScreenBank=Map<string,ScreenDraft>;
type Props={
  cancel:{current:AbortController|undefined};
  s:Settings;patch:(v:Partial<Settings>)=>void;lib:Library;assets:Asset[];bank:ScreenBank;
  library:()=>void;brands:CreativeBrand[];useKit:(kit:CreativeBrand)=>void;editKit:()=>void;
  run:(label:string,fn:()=>Promise<void>)=>void;busy:string;project?:string;
  initialVideos?:File[];started?:()=>void;
  onCreate?:(settings:Settings,prompt:string)=>void;refresh:()=>void;onSaved:(title:string)=>void;name:string;setName:(v:string)=>void;
};
function when(tick:number){
  const seconds=tick/60;
  return Math.floor(seconds/60)+":"+(seconds%60).toFixed(2).padStart(5,"0");
}
function Picture({lib,draft,label}:{lib:Library;draft:ScreenDraft;label:string}){
  const local=draft.useOriginal?undefined:draft.replacement;
  const {blob,error}=useAsset(lib,(local||draft.original)?"":draft.id);
  const url=useBlobUrl(local||draft.original||blob);
  return url?<img src={url} alt={label} decoding="async"/>:<small>{error?"Unavailable":"Loading…"}</small>;
}
export function SaaSAds({s,patch,lib,assets,bank,library,brands,useKit,editKit,run,busy,project,onCreate,refresh,onSaved,name,setName,cancel,initialVideos,started}:Props){
  const opts=s.saas||defaultSaaS();
  const [index,show]=useState(0),[progress,report]=useState(""),[dragging,drag]=useState(false);
  const picker=useRef<HTMLInputElement>(null),replace=useRef<HTMLInputElement>(null);
  const [custom,setCustom]=useState(opts.hooks!==0&&opts.hooks!==10);
  const [advanced,setAdvanced]=useState(!!s.lines||!!opts.cta||opts.style!=="Auto");
  const [stage,setStage]=useState(""),dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>()=>cancel.current?.abort(),[cancel]);
  const screens=opts.screens,at=Math.min(index,Math.max(0,screens.length-1));
  function draft(item:SaaSScreen):ScreenDraft{
    const a=assets.find(v=>v.id===item.id);
    return bank.get(item.id)||{id:item.id,name:a?.name||"Missing screen",saved:a?.id};
  }
  const active=screens[at],focus=active&&draft(active),chosen=screens.filter(item=>!draft(item).skip);
  const bases=Math.max(1,featureList(s.lines).length),total=bases*(opts.hooks+1);
  const update=(fields:Partial<SaaSOptions>)=>patch({saas:{...opts,...fields}});
  const change=(item:SaaSScreen,fields:Partial<ScreenDraft>)=>{
    bank.set(item.id,{...draft(item),...fields});update({});
  };
  const available=(item:SaaSScreen)=>!!bank.get(item.id)?.original||assets.some(a=>a.id===item.id);
  const dataFor=(item:SaaSScreen)=>{
    const d=draft(item);
    return (!d.useOriginal&&d.replacement)||d.original||lib.asset(item.id);
  };
  const chosenOptions={...opts,screens:chosen.map(item=>{
    const d=draft(item);
    return {...item,model:d.replacement&&!d.useOriginal?d.model:item.model};
  })};
  let problem="";
  try{checkSaaS(chosenOptions,s.lines,s.detail);}catch(e){problem=(e as Error).message;}
  if(chosen.some(item=>!available(item)))problem="Remove or restore the missing screens.";
  if(s.kit?.logoId&&!assets.some(a=>a.id===s.kit?.logoId))problem="Restore the brand logo or change your kit.";
  async function scan(files:File[]){
    if(!files.length||busy)return;
    const ac=new AbortController();cancel.current=ac;
    let count=Math.max(0,...screens.map(f=>f.recording||0));
    const found:SaaSScreen[]=[];
    try{
      for(const file of files){
        ac.signal.throwIfAborted();
        if(!/\.(mp4|mov|webm|m4v)$/i.test(file.name)||!file.size||file.size>512*1024*1024)throw Error("Choose MP4, WebM or MOV recordings up to 512 MB each.");
        if(found.length+screens.length>=maxScreens)throw Error("Remove a screen before adding another recording.");
        count++;
        report("Scanning recording "+count+" at 60 fps…");
        const result=await lib.scanApp(file,ac.signal);
        const walk=await sample(file,ac.signal,n=>report("Preparing screen "+n+" of "+result.ticks.length),result.ticks.map(t=>t/60));
        try{
          if(screens.length+found.length+walk.frames.length>maxScreens)
            throw Error("This recording adds "+walk.frames.length+" screens. Remove some earlier screens to fit "+maxScreens+".");
          for(const frame of walk.frames){
            const image=await walk.capture(frame);
            try{
              const original=await png(crop(image,{x:0,y:0,w:image.width,h:image.height}));
              if(original.size>12*1024*1024)throw Error("A screen exceeds 12 MB. Try a smaller capture.");
              const id=crypto.randomUUID(),tick=result.ticks[frame.index];
              bank.set(id,{id,original,name:"Recording "+count+" · "+when(tick)});
              found.push({id,tick,recording:count,focus:result.focus?.[frame.index]||undefined});
            }finally{image.close();}
          }
          report(result.frames.toLocaleString()+" frames scanned at 60 fps · "+walk.frames.length+" screens found");
        }finally{walk.close();}
      }
    }catch(e){report("");if(!ac.signal.aborted)throw e;}
    finally{
      cancel.current=undefined;
      if(found.length&&!ac.signal.aborted){update({screens:[...screens,...found]});show(screens.length);}
      if(ac.signal.aborted){for(const x of found)bank.delete(x.id);report("");}
    }
  }
  async function saveChoices(){
    const fixed:SaaSScreen[]=[];
    for(const item of chosenOptions.screens){
      const d=draft(item);
      if(!d.saved){
        const result=await lib.save(d.name,s.brand,"Screen",await dataFor(item));
        bank.set(item.id,{...d,saved:result.id});
        fixed.push({...item,id:result.id});
      }else fixed.push({...item,id:d.saved});
    }
    refresh();
    return {...s,assetId:"",saas:{...chosenOptions,screens:fixed}};
  }
  const load=(files:File[])=>run("Reading app screens…",()=>scan(files));
  useEffect(()=>{
    if(!initialVideos?.length||busy)return;
    const timer=window.setTimeout(()=>{started?.();void load(initialVideos);},0);
    return ()=>window.clearTimeout(timer);
  },[initialVideos,busy]);
  const prompt="Make "+(bases===1?"one video ad":bases+" video ads, one per feature")+
    " for "+(s.brand||"this app")+" using the selected screens. "+s.detail.trim()+
    (s.lines.trim()?"\nFeatures\n"+s.lines.trim():"")+
    (opts.hooks?"\nMake "+opts.hooks+" more version"+(opts.hooks===1?"":"s")+(bases>1?" per feature":"")+
      " by changing only the opening. Keep the demo and ending identical. Deliver "+total+" videos in total.":"");
  const remove=()=>{
    bank.delete(active.id);update({screens:screens.filter(item=>item.id!==active.id)});show(Math.max(0,at-1));report("");
  };
  const move=(by:number)=>{
    const next=[...screens];next.splice(at,1);next.splice(at+by,0,active);update({screens:next});show(at+by);
  };
  function aim(focus?:SaaSScreen["focus"]){
    update({screens:screens.map(item=>item===active?{...item,focus}:item)});
  }
  async function preview(){
    const frames:string[]=[];
    for(const shot of chosen){
      const bitmap=await imageFrom(await dataFor(shot));
      try{
        const k=Math.min(1,960/Math.max(bitmap.width,bitmap.height));
        const canvas=document.createElement("canvas");
        canvas.width=Math.max(1,Math.round(bitmap.width*k));canvas.height=Math.max(1,Math.round(bitmap.height*k));
        canvas.getContext("2d")!.drawImage(bitmap,0,0,canvas.width,canvas.height);
        frames.push(canvas.toDataURL("image/png"));
      }finally{bitmap.close();}
    }
    setStage(demoStage(chosen,s.ratio,opts.seconds,s.color,frames));
    dialog.current?.showModal();
  }
  return <div className="saas-work">
    <dialog ref={dialog} className="saas-dialog" onClose={()=>setStage("")} aria-label="Demo preview">
      <div className="ts-row"><strong>Demo preview</strong><button aria-label="Close preview" className="ts-right" onClick={()=>dialog.current?.close()}><X size={16}/></button></div>
      {stage&&<iframe srcDoc={stage} title="Demo motion" sandbox="allow-scripts"/>}
      <small>Click to pause or play. The agent adds the opening, audio and call to action.</small>
    </dialog>
    <div className="saas-source ts-stack">
      <div className="ts-row ts-wrap"><h2>{screens.length?"Choose your screens":"Screen recording"}</h2>
        <button className="ts-right" onClick={library}><FolderOpen size={15}/>Saved screens</button>
        {!!screens.length&&<button onClick={()=>picker.current?.click()}><Plus size={15}/>Add recording</button>}
      </div>
      <input hidden ref={picker} type="file" accept="video/mp4,video/webm,video/quicktime,.m4v" multiple aria-label="App recordings" onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value="";if(files.length)load(files);}}/>
      <div className="saas-stage" data-over={dragging} onDragOver={e=>{e.preventDefault();drag(true);}} onDragLeave={()=>drag(false)}
        onDrop={e=>{e.preventDefault();drag(false);if(!busy)load(Array.from(e.dataTransfer.files));}}>
        {focus?<div className="saas-shot" title="Click a control to focus on it in the demo" onClick={e=>{
          const img=e.currentTarget.querySelector("img");if(!img)return;
          const rect=img.getBoundingClientRect();
          const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;
          if(x>=0&&x<=1&&y>=0&&y<=1)aim({x,y});
        }}>
          <Picture key={active.id} lib={lib} draft={focus} label={focus.name}/>
          {active.focus&&<i style={{left:active.focus.x*100+"%",top:active.focus.y*100+"%"}}/>}
        </div>:<button className="saas-drop" onClick={()=>picker.current?.click()}>
          <Film size={29} strokeWidth={1.4}/><strong>Choose screen recordings</strong>
          <small>Drop MP4, MOV or WebM files here</small>
          <small>Up to 20 min and 512 MB per file</small>
        </button>}
      </div>
      {progress&&<div className="ts-row"><small aria-live="polite">{progress}</small></div>}
      {focus&&<>
        <div className="saas-strip" aria-label="Captured screens">{screens.map((item,i)=>{
          const d=draft(item);
          return <button key={item.id} aria-label={"Preview screen "+(i+1)} aria-pressed={i===at} data-omit={!!d.skip} onClick={()=>show(i)}>
            <Picture draft={d} lib={lib} label={d.name}/><span>{d.skip?"–":i+1}</span>
          </button>;
        })}</div>
        <div className="ts-row ts-wrap saas-controls">
          <label className="ts-toggle"><input type="checkbox" checked={!focus.skip} onChange={e=>change(active,{skip:!e.target.checked})}/>{focus.name}</label>
          <button aria-label="Move screen earlier" disabled={!at} onClick={()=>move(-1)}><ChevronLeft size={16}/></button>
          <button aria-label="Move screen later" disabled={at>=screens.length-1} onClick={()=>move(1)}><ChevronRight size={16}/></button>
          <button aria-label="Remove screen" onClick={remove}><X size={16}/></button>
        </div>
        <div className="ts-row ts-wrap saas-controls">
          <button disabled={!chosen.length||chosen.some(item=>!available(item))} onClick={()=>run("Preparing preview…",preview)}>Preview demo</button>
          {active.focus&&<button onClick={()=>aim()}>Clear focus</button>}
          <button disabled={!available(active)} onClick={()=>run("Saving screen…",async()=>saveFile(await dataFor(active),"screen-"+(at+1)+".png"))}>Save PNG</button>
          <button onClick={()=>replace.current?.click()}>Import edited screen</button>
          <input ref={replace} hidden type="file" aria-label="Edited screen" accept="image/png,image/jpeg,image/webp" onChange={e=>{
            const file=e.target.files?.[0];e.target.value="";if(!file)return;
            void run("Checking screen…",async()=>{
              if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>12000000)throw Error("Use a PNG, JPEG or WebP under 12 MB.");
              const bitmap=await imageFrom(file);
              try{
                const replacement=await png(crop(bitmap,{x:0,y:0,w:bitmap.width,h:bitmap.height}));
                if(replacement.size>12*1024*1024)throw Error("Use a smaller screen.");
                change(active,{replacement,model:"imported",useOriginal:false,saved:undefined});
              }finally{bitmap.close();}
            });
          }}/>
          {focus.replacement&&<button onClick={()=>change(active,{useOriginal:!focus.useOriginal,saved:undefined})}>{focus.useOriginal?"Use edit":"Use original"}</button>}
          <small className="ts-right">{chosen.length} of {screens.length} selected</small>
        </div>
      </>}
      <small>{focus?"Click a control on the screen to focus the camera. Check for private details before sharing selected screens.":"ArkOS finds the screens on your device. You choose which ones to include."}</small>
    </div>
    <div className="saas-brief ts-stack">
      <h2>Your ad</h2>
      <label>What does the app help people do?<textarea rows={3} maxLength={4000} value={s.detail}
        placeholder="Our app turns a meeting recording into assigned tasks. Show how a manager follows up." onChange={e=>patch({detail:e.target.value})}/></label>
      <div className="saas-count" role="group" aria-label="Ad versions">
        <div>{bases>1?"Versions per feature":"How many versions?"}</div>
        <div className="ts-row">
          <button type="button" aria-pressed={!custom&&opts.hooks===0} onClick={()=>{setCustom(false);update({hooks:0});}}>One ad</button>
          <button type="button" aria-pressed={!custom&&opts.hooks===10} onClick={()=>{setCustom(false);update({hooks:10});}}>11 ads</button>
          <button type="button" aria-pressed={custom} onClick={()=>setCustom(true)}>Custom</button>
        </div>
        {custom&&<label>Extra openings per ad<input type="number" min={0} max={99} value={opts.hooks} onChange={e=>update({hooks:Number(e.target.value)})}/></label>}
      </div>
      <details open={advanced} onToggle={e=>setAdvanced(e.currentTarget.open)}><summary>Customize brand, features and format</summary><div className="ts-stack">
      <div className="ts-row ts-bottom"><label>Brand kit<select aria-label="Brand kit" value={s.kit?.id||""} onChange={e=>{
        const kit=brands.find(b=>b.id===e.target.value);
        if(kit)useKit(kit);else patch({kit:undefined,brand:"",color:"#4f46e5",assetId:""});
      }}>
        <option value="">{s.kit?"Imported brand":"Use my brief"}</option>
        {brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <button onClick={editKit}>{s.kit?"Edit kit":"Create kit"}</button>
      </div>
      <div className="ts-row">
        <label>Ad length<select value={opts.seconds} onChange={e=>update({seconds:+e.target.value})}>
          {saasSeconds.map(n=><option key={n} value={n}>{n} sec</option>)}</select></label>
        <label>Format<select value={s.ratio} onChange={e=>patch({ratio:e.target.value as Settings["ratio"]})}>
          {["9:16","4:5","1:1"].map(r=><option key={r}>{r}</option>)}</select></label>
      </div>
        <label>One base ad per feature<textarea rows={2} maxLength={10000} value={s.lines} onChange={e=>patch({lines:e.target.value})}
          placeholder={"Assign action items\nSend a meeting recap"}/><small>One feature per line. Leave blank for one base from your brief.</small></label>
        <label>Story format<select value={opts.style} onChange={e=>update({style:e.target.value as SaaSOptions["style"]})}>
          {saasStyles.map(style=><option key={style}>{style}</option>)}</select></label>
        <label>Call to action<input maxLength={160} value={opts.cta} placeholder={s.kit?.cta||"Use the brief"} onChange={e=>update({cta:e.target.value})}/></label>
      </div></details>
      <div className="saas-summary">
        <div className="ts-row ts-wrap"><strong>{total} video{total===1?"":"s"}</strong>
          <small className="ts-right">{opts.seconds} sec each · {s.ratio}</small>
        </div>
        {opts.hooks>0&&<>
          <div className="saas-track"><span>Opening</span><span><LockKeyhole size={13}/>Demo</span><span><LockKeyhole size={13}/>Call to action</span></div>
          <small>{bases===1?"One ad":"One ad per feature"} plus {opts.hooks} alternate opening{opts.hooks===1?"":"s"}. The demo and ending stay the same.</small>
        </>}
      </div>
        {onCreate&&<button className="ts-action" disabled={!project||!!problem} onClick={()=>run("Preparing ad brief…",async()=>onCreate(await saveChoices(),prompt))}>Review in chat</button>}
      {(problem||!project)&&<small aria-live="polite">{problem||"Choose a project to continue."}</small>}
      <details className="saas-save"><summary>Save or export setup</summary><div className="ts-stack">
        <button disabled={!!problem} onClick={()=>run("Assembling source pack...",async()=>{
          const pack=await saasBundle({...s,saas:chosenOptions},async id=>dataFor(chosen.find(x=>x.id===id)!),s.kit?.logoId?await lib.asset(s.kit.logoId):undefined);
          saveFile(pack,slug(s.brand||"saas")+"-ads.zip");
        })}><ArrowDownToLine size={15}/>Export ZIP</button>
      <div className="ts-row ts-bottom"><label>Reuse this setup<input maxLength={72} value={name} placeholder="SaaS Ad Engine" onChange={e=>setName(e.target.value)}/></label>
        <button disabled={!project||!!problem} onClick={()=>run("Saving setup…",async()=>{
          const title=name.trim()||s.brand||"SaaS Ad Engine";
          await lib.preset(project!,title,await saveChoices());refresh();onSaved(title);
        })}><Layers size={15}/>Save setup</button>
      </div>
      </div></details>
    </div>
  </div>;
}

