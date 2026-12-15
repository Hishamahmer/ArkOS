import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, Bookmark, Check, ChevronRight, ImagePlus, Layers, ScanLine } from "lucide-react";
import type { BrandKit, Project } from "../types";
import { BrandKits } from "../templateStudio/BrandKits";
import { Remake } from "../templateStudio/Remake";
import { Assets, useAsset, useBlobUrl } from "../templateStudio/assets";
import { blankBrand, type CreativeBrand, libraryFor, message, saveFile, slug, type Asset, type Preset, type Settings } from "../templateStudio/library";
import { initial, recipes, linesFor, type Analysis } from "../templateStudio/recipes";
import { artwork, bundle, heights, readPack, scan, timing } from "../templateStudio/outputs";
import { TakeAudit } from "../templateStudio/TakeAudit";
import "../templateStudio/studio.css";

interface Props {
  metaRequest?:number;
  onProduce?:(draft:import("../components/ProductionCard").ProductionDraft,content:string)=>void;
  manageConnections?:()=>void; brandKits?:BrandKit[]; email:string; project:Project|null; projects:Project[]; selectProject:(id:string)=>void;
}
const tabs=["Templates","Brand kits","UI assets","Saved presets"] as const;
const families=[...new Set(recipes.map(r=>r.family))];

export function TemplateStudio({email,metaRequest,onProduce,project,projects,selectProject,manageConnections,brandKits=[]}:Props){
  const lib=useMemo(()=>libraryFor(email),[email]);
  const scrollArea=useRef<HTMLDivElement>(null);
  const [tab,go]=useState<typeof tabs[number]>("Templates"),[assets,setAssets]=useState<Asset[]>([]);
  useEffect(()=>{scrollArea.current?.scrollTo({top:0});},[tab]);
  const [brands,setBrands]=useState<CreativeBrand[]>([]),[kit,setKit]=useState(blankBrand);
  const [picking,setPicking]=useState<"logoId"|"productId">();
  const refVideo=useRef<HTMLVideoElement>(null);
  const [presets,setPresets]=useState<Preset[]>([]),[refresh,setRefresh]=useState(0);
  const [error,setError]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState("");
  const [draftId,setDraftId]=useState(0);
  const [s,set]=useState(()=>initial("phone")),[name,setName]=useState("");
  const [clip,setClip]=useState<File>(),[rendered,setRendered]=useState<Blob>(),[info,setInfo]=useState<Analysis>(),[cuts,setCuts]=useState("");
  const [preview,setPreview]=useState<Blob>(),[idx,setIdx]=useState(0),[search,setSearch]=useState("");
  const r=recipes.find(item=>item.id===s.recipe)!,rows=linesFor(s),rowIndex=Math.min(idx,Math.max(0,rows.length-1));
  const art=r.mode==="art",edit=r.mode==="edit",reference=r.mode==="reference",video=edit||reference;
  const active=assets.filter(a=>!a.archived),selected=active.find(a=>a.id===s.assetId);
  const element=useAsset(lib,selected?.id||"");
  const logo=useAsset(lib,active.find(a=>a.id===s.kit?.logoId)?.id||"");
  const elementUrl=useBlobUrl(element.blob),previewUrl=useBlobUrl(preview),clipUrl=useBlobUrl(rendered||clip);
  const reload=useCallback(()=>setRefresh(n=>n+1),[]);
  const pid=project?.id;
  const filePicker=useRef<HTMLInputElement>(null),importPicker=useRef<HTMLInputElement>(null);
  const [incoming,setIncoming]=useState<Awaited<ReturnType<typeof readPack>>>();
  const incomingUrl=useBlobUrl(incoming?.asset);
  const incomingLogo=useBlobUrl(incoming?.logo);
  async function importPack(withAsset:boolean){
    if(!incoming)return;
    const s=incoming.settings;
    const asset=withAsset&&incoming.asset?await lib.save(incoming.title,s.brand,s.recipe==="phone"?"Screen":"Other",incoming.asset):null;
    if(asset)reload();
    const importedLogo=withAsset&&incoming.logo?await lib.save(incoming.title+" logo",s.brand,"Logo",incoming.logo):null;
    if(importedLogo)reload();
    open({...s,assetId:asset?.id||"",kit:s.kit?{...s.kit,id:"",productId:asset?.id||"",logoId:importedLogo?.id||""}:undefined});setSearch("");setIncoming(undefined);
    setStatus("Loaded "+incoming.title+". Edit the inputs or save a project preset.");
  }
  useEffect(()=>{
    let current=true;
    setPresets([]);
    Promise.all([lib.assets(),lib.brands(),pid?lib.presets(pid):Promise.resolve([])]).then(([a,b,p])=>{
      if(current){setAssets(a);setBrands(b);setPresets(p);}
    },e=>{if(current)setError(message(e));});
    return ()=>{current=false;};
  },[lib,pid,refresh]);
  useEffect(()=>{
    let current=true;
    const source=element.blob;
    if(!art||!source){setPreview(undefined);return;}
    const id=setTimeout(()=>artwork(s,rows[rowIndex]||r.example,source,logo.blob)
      .then(b=>{if(current)setPreview(b);},e=>{if(current)setError(message(e));}),140);
    return ()=>{current=false;clearTimeout(id);};
  },[s,element.blob,logo.blob,rowIndex,art,r.example]);
  function clear(){setStatus("");setError("");}
  function patch(v:Partial<Settings>){clear();setRendered(undefined);set({...s,...v});}
  function attach(file?:File){
    clear();setRendered(undefined);setInfo(undefined);setCuts("");setClip(undefined);
    if(file&&(!["video/mp4","video/webm"].includes(file.type)||file.size>80*1024*1024)){
      setError("Select an MP4 or WebM up to 80 MB.");return;
    }
    setClip(file);
  }
  function open(next:Settings,title=""){
    if(!recipes.some(v=>v.id===next.recipe)){setError("This preset needs a newer template version.");return;}
    setSearch("");setDraftId(n=>n+1);attach();setInfo(next.timeline);setCuts(next.timeline?.candidates.join(", ")||"");set(next);setIdx(0);setName(title);go("Templates");
  }
  const lastMeta=useRef(0);
  useEffect(()=>{
    if(!metaRequest||lastMeta.current===metaRequest)return;
    lastMeta.current=metaRequest;
    if(s.recipe!=="reference") open({...initial("reference"),kit:s.kit,brand:s.brand,color:s.color,assetId:s.assetId,lines:s.kit?.message||"",detail:s.kit?.proof||""});
    else {go("Templates");setSearch("");}
    scrollArea.current?.scrollTo({top:0});
  },[metaRequest]);
  function produce(){
    const settings={...s,timeline:info?timing(info,cuts):undefined};
    onProduce?.({key:r.id,title:r.name,project:pid||null,settings,clip:video?clip:undefined},
      "Create "+(rows.length>1?rows.length+" versions with ":"")+r.name+". "+(rows.length===1?rows[0]:rows.length?"Follow the attached list in order.":"Use the attached project settings.")+" "+s.detail);
  }
  function useKit(b:CreativeBrand){
    const v={brand:b.name,kit:b,color:b.primary,assetId:b.productId};
    if(r.mode==="asmr")open({...initial("reference"),...v,lines:b.message,detail:b.proof});
    else {
      const automaticLine=!s.lines.trim()||s.lines===s.kit?.message;
      const automaticDetail=!s.detail.trim()||s.detail===s.kit?.proof||s.detail===s.kit?.cta.slice(0,36);
      patch({...v,lines:(art||reference)&&automaticLine?b.message:s.lines,
        detail:automaticDetail?(reference?b.proof:art?b.cta.slice(0,36):s.detail):s.detail});
    }
    setKit(b);go("Templates");
  }
  function pick(id:string){
    if(picking){setKit({...kit,[picking]:id});setPicking(undefined);go("Brand kits");return;}
    const a=assets.find(x=>x.id===id);
    if(r.mode==="asmr"){open({...initial("phone"),assetId:id,brand:a?.brand||""});return;}
    patch({assetId:id,brand:s.brand||a?.brand||""});go("Templates");
  }
  async function run(label:string,fn:()=>Promise<void>){
    clear();setBusy(label);
    try{await fn();}catch(e){setError(message(e));}finally{setBusy("");}
  }
  function save(){
    if(!pid)return;
    void run("Saving…",async()=>{
      await lib.preset(pid,name.trim()||r.name,{...s,timeline:info?timing(info,cuts):undefined});reload();setStatus("Saved in "+project!.title+". Open Saved presets to reuse it.");
    });
  }
  const missing=((art||edit||s.assetId)&&!element.blob)||(s.kit?.logoId&&!logo.blob);
  const problem=missing?(!s.assetId?"Choose a UI asset to start.":!selected?"Choose an available asset or restore it from the archive.":s.kit?.logoId&&!logo.blob?"Check the logo in Brand kits.":"Loading asset…"):!edit&&!rows.length?"Add at least one input.":rows.length>100?"Split this list into groups of up to 100.":
    art&&rows.some(l=>l.length>84)?"Keep each headline under 85 characters.":(edit&&!clip)||(reference&&!clip&&!info)?"Select a video first.":reference&&!info?"Scan the clip to find candidate cuts.":
    r.mode==="presenter"&&!s.detail.trim()?"Enter the shared script before exporting.":"";
  function exportWork(single=false){
    if(problem){setError(problem);return;}
    void run(edit?"Editing video…":"Preparing…",async()=>{
      const title=slug(s.brand||r.name);
      if(edit){
        const video=rendered||await lib.overlay(s,clip!);
        setRendered(video);saveFile(video,title+"-overlay.mp4");setStatus("MP4 ready. Review the edit in the player.");return;
      }
      if(single){
        saveFile(await artwork(s,rows[rowIndex],element.blob!,logo.blob),title+"-"+(rowIndex+1)+".png");setStatus("PNG exported.");return;
      }
      const pack=await bundle(r,s,rows,element.blob,info?timing(info,cuts):undefined,setBusy,r.mode==="asmr"?await lib.checker():undefined,logo.blob);
      saveFile(pack,title+"-"+rows.length+".zip");setStatus(rows.length+" "+(reference?"shot plans":r.output.toLowerCase())+" exported with settings and review steps.");
    });
  }

  const visible=recipes.filter(v=>(v.family+" "+v.name+" "+v.output+(v.id==="reference"?" meta ads copy competitor competitor ad remake create ads facebook instagram":"")+(v.id==="white"?" cut the rest kinetic typography":"")).toLowerCase().includes(search.trim().toLowerCase()));
  return <div className="ts-root" ref={scrollArea}><div className="ts-body ts-stack">
    <header className="ts-row ts-wrap">
      <div><h1>{tab==="Templates"&&reference?"Meta ads":"Template Studio"}</h1><p>{tab==="Templates"&&reference?"Use a competitor’s timing with your own message, brand and footage.":"Create with a template or pick up a saved preset."}</p></div>
      <div className="ts-right ts-project"><small>Project</small>
        <select aria-label="Project" disabled={!!busy||!projects.length} value={pid||""} onChange={e=>selectProject(e.target.value)}>
          {!pid&&<option disabled value="">Choose a project</option>}
          {projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select>
      </div>
    </header>
    <nav className="ts-row">{tabs.map(t=><button key={t} aria-pressed={t===tab} disabled={!!busy} onClick={()=>{clear();setPicking(undefined);go(t);}}>{t}
      {t!=="Templates"&&<span>{t==="UI assets"?active.length:t==="Brand kits"?brands.length:presets.length}</span>}</button>)}
      <button className="ts-right" disabled={!!busy} onClick={()=>importPicker.current?.click()}>Open ZIP</button>
      <input hidden ref={importPicker} aria-label="Open template ZIP" type="file" accept=".zip,application/zip" onChange={e=>{
        const file=e.target.files?.[0];e.target.value="";setIncoming(undefined);
        if(file)void run("Reading package…",async()=>setIncoming(await readPack(file)));
      }}/>
    </nav>
    {incoming&&<section className="ts-panel ts-stack">
      <strong>{incoming.title} · {linesFor(incoming.settings).length} inputs</strong>
      <p>This replaces the current draft. Your saved presets stay in this project.</p>
      {incomingLogo&&<div className="ts-checker"><img src={incomingLogo} alt="Included logo"/></div>}
      {incomingUrl&&<div className="ts-checker"><img src={incomingUrl} alt="Included UI element"/></div>}
      <div className="ts-row ts-wrap">
        {(incoming.asset||incoming.logo)&&<button disabled={!!busy} className="ts-action" onClick={()=>run("Saving selection…",()=>importPack(true))}>Open &amp; save asset</button>}
        <button disabled={!!busy} onClick={()=>run("Opening…",()=>importPack(false))}>Open settings only</button>
        <button disabled={!!busy} onClick={()=>setIncoming(undefined)}>Cancel</button>
      </div>
    </section>}
    {(error||element.error)&&<p role="alert">{error||element.error}</p>}
    {busy&&<p role="status" className="ts-progress">{busy}</p>}
    {status&&<p role="status"><Check size={15}/>{status}</p>}
    {tab==="Brand kits"?<fieldset disabled={!!busy}><BrandKits lib={lib} kit={kit} set={setKit} kits={brands} legacy={brandKits} assets={active}
      choose={key=>{setPicking(key);go("UI assets");}} save={()=>run("Saving brand…",async()=>{
        const b=await lib.saveBrand(kit);useKit(b);reload();setStatus("Saved "+b.name+" for this profile.");
      })}/></fieldset>:tab==="UI assets"?<Assets lib={lib} kits={brands} active={kit.id||s.kit?.id} manage={manageConnections} assets={assets} onPick={pick} refresh={reload}/>:tab==="Saved presets"?
      <div className="ts-stack ts-presets">
        <p>{pid?"Saved for "+project.title+". Original videos stay on your device. Reattach a clip when you reopen a preset.":"Choose a project to store reusable settings."}</p>
        {!presets.length&&<button className="ts-drop" onClick={()=>go("Templates")}><Bookmark size={23}/>Save a setup from Templates</button>}
        {presets.map(p=><button key={p.id} className="ts-preset" onClick={()=>open(p.settings,p.name)}>
          <Bookmark size={17}/><div><strong>{p.name}</strong><small>{recipes.find(r=>r.id===p.settings.recipe)?.name} · {new Date(p.created).toLocaleString()}</small></div>
          <ChevronRight className="ts-right" size={16}/></button>)}
      </div>:
    <fieldset className="ts-stack ts-editor" disabled={!!busy}>
      <div className="ts-row ts-chooser">
        <label>Find a template<input type="search" placeholder={"Search "+recipes.length+" templates"} value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <label>Template<select aria-label="Template" value={r.id} onChange={e=>{open({...initial(e.target.value),brand:e.target.value==="asmr"?"":s.brand,assetId:e.target.value==="asmr"?"":s.assetId,kit:e.target.value==="asmr"?undefined:s.kit,color:s.color,lines:["reference","phone","callout"].includes(e.target.value)?s.kit?.message||"":"",detail:e.target.value==="reference"?s.kit?.proof||"":["phone","callout"].includes(e.target.value)?s.kit?.cta.slice(0,36)||"":""});setSearch("");}}>
          {!visible.includes(r)&&<option value={r.id} disabled>{visible.length?"Choose a match":"No matches"}</option>}
          {families.map(f=>visible.some(v=>v.family===f)?<optgroup key={f} label={f}>{visible.filter(v=>v.family===f).map(v=><option value={v.id} key={v.id}>{v.name} · {v.output}</option>)}</optgroup>:null)}
        </select></label>
        {!!presets.length&&<label>Saved preset<select aria-label="Load preset" value={presets.find(v=>v.name===name&&v.settings.recipe===s.recipe)?.id||""}
          onChange={e=>{const p=presets.find(v=>v.id===e.target.value);if(p){setSearch("");open(p.settings,p.name);}}}>
          <option value="" disabled>Choose a preset</option>
          {presets.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>}
      </div>
      <div className="ts-layout">
        <section className="ts-panel ts-stack">
          <div className="ts-row ts-wrap"><h2>{r.name}</h2><span className="ts-tag">{r.output}</span></div>
          {!(art||edit)&&<p>{reference?"Choose a brand, then scan a competitor ad. Edit each shot and add your own footage to make a new ad.":"Create with your connected CLI or export the inputs and checklist as a ZIP."}</p>}
          {r.mode!=="asmr"&&<div className="ts-row ts-bottom">
            <label>Brand kit<select aria-label="Brand kit" value={s.kit?.id||""} onChange={e=>{
              const b=brands.find(k=>k.id===e.target.value);
              if(b)useKit(b);else patch({kit:undefined,brand:"",assetId:"",color:initial(r.id).color});
            }}>
              <option value="">{s.kit&&!s.kit.id?"Imported settings":"Custom brand"}</option>
              {brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
            </select></label><button onClick={()=>{setKit(s.kit||blankBrand());go("Brand kits");}}>{s.kit?"Edit kit":"Create kit"}</button>
          </div>}
          {s.kit&&<div className="ts-row ts-wrap"><i className="ts-dot" style={{background:s.color}}/><i className="ts-dot" style={{background:s.kit.accent}}/>
            <small>{[s.kit.font,s.kit.message,s.kit.cta].filter(Boolean).join(" · ")}</small></div>}
          {r.mode!=="asmr"&&<div className="ts-row">
            <label>Brand (optional)<input maxLength={60} value={s.brand} placeholder="Your brand" onChange={e=>patch({brand:e.target.value})}/></label>
            {!video&&<label>Format<select aria-label="Format" value={s.ratio} onChange={e=>patch({ratio:e.target.value as Settings["ratio"]})}>{Object.keys(heights).map(v=><option key={v}>{v}</option>)}</select></label>}
          </div>}
          {r.mode!=="asmr"&&<div className="ts-row ts-bottom">
            <label>UI asset{!edit&&!art?" (optional)":""}<select aria-label="UI asset" value={s.assetId} onChange={e=>pick(e.target.value)}>
              <option value="">Choose an element</option>
              {s.assetId&&!selected&&<option value={s.assetId}>Unavailable · replace or restore</option>}
              {active.map(a=><option key={a.id} value={a.id}>{[a.brand,a.name].filter(Boolean).join(" / ")}</option>)}
            </select></label>
            <button onClick={()=>go("UI assets")}><ImagePlus size={15}/>Library</button>
          </div>}
          {video&&<>
            <input hidden type="file" accept="video/mp4,video/webm" ref={filePicker} onChange={e=>{if(e.target.files?.length){attach(e.target.files[0]);set({...s,beats:undefined,timeline:undefined});}e.target.value="";}}/>
            <div className="ts-row ts-wrap"><button onClick={()=>filePicker.current?.click()}>{clip?"Change clip":reference?"Choose competitor ad":"Choose clip"}</button>
              {reference&&<button disabled={!clip} onClick={()=>run("Scanning…",async()=>{
                const a=await scan(clip!,setBusy);setInfo(a);setCuts(a.candidates.join(", "));
              })}><ScanLine size={15}/>Scan cuts</button>}</div>
            <small>{clip?.name||"MP4 or WebM · 60 seconds · 80 MB maximum"}</small>
            {info&&<label>Cut times in seconds · {info.duration}s total<input value={cuts} placeholder="No cuts detected" onChange={e=>{clear();setCuts(e.target.value);}}/>
              <small>Suggested at 0.25 s intervals. Check motion and correct the times with commas.</small></label>}
          </>}
          {edit?<div className="ts-row"><label>Position<select aria-label="Position" value={s.position} onChange={e=>patch({position:e.target.value as Settings["position"]})}>
            <option value="top">Top</option><option value="center">Center</option><option value="bottom">Bottom</option></select></label>
            <label>Width · {s.size}%<input type="range" min={10} max={85} value={s.size} onChange={e=>patch({size:+e.target.value})}/></label></div>:<>
            <label>{r.label}<textarea rows={3} maxLength={36000} placeholder={r.example} value={s.lines} onChange={e=>{setIdx(0);patch({lines:e.target.value});}}/>
              <small>One per line · {rows.length} / 100</small></label>
            {art?<div className="ts-row ts-bottom"><label>{r.detail}<input value={s.detail} maxLength={36} onChange={e=>patch({detail:e.target.value})} placeholder="Try it today"/></label>
              <label className="ts-color">Color<input type="color" value={s.color} onChange={e=>patch({color:e.target.value})}/></label></div>:
              <label>{r.detail}<textarea rows={3} value={s.detail} maxLength={10000} onChange={e=>patch({detail:e.target.value})}/></label>}
          </>}
          <div className="ts-row ts-wrap">
            {onProduce&&!art&&!edit&&<button className="ts-action" disabled={!!problem||!pid} onClick={produce}>Create with agent</button>}
            <button className={art||edit?"ts-action":""} disabled={!!problem} onClick={()=>exportWork()}><ArrowDownToLine size={16}/>{busy||(edit?(rendered?"Download MP4":"Export MP4"):rows.length?"Export ZIP · "+rows.length:"Export ZIP")}</button>
            {art&&<button disabled={!!problem} onClick={()=>exportWork(true)}>Download PNG</button>}
          </div>
          {problem&&<small>{problem}</small>}
        </section>
        <div className="ts-stack ts-right-col">
          <section className="ts-preview ts-stack">
            <div className="ts-row"><strong>{art?"Preview":video?(rendered?"Edited clip":"Source preview"):"Production steps"}</strong>
              <small className="ts-right">{art?"1080 × "+heights[s.ratio]:r.mode==="asmr"?"10 seconds · 9:16":r.output}</small></div>
            {art&&previewUrl?<img className="ts-output" src={previewUrl} alt="Ad preview"/>:video&&clipUrl?
              <div className="ts-player"><video ref={refVideo} controls playsInline src={clipUrl}/>
                {edit&&elementUrl&&!rendered&&<img src={elementUrl} alt="Placement" style={{width:s.size+"%",objectPosition:"center "+s.position,top:s.position==="top"?"6%":s.position==="bottom"?"14%":"10%"}}/>}
              </div>:(art||edit)&&!selected?<button className="ts-drop" onClick={()=>go("UI assets")}><ImagePlus size={26}/>
                <strong>Choose a UI asset</strong><small>Select a saved screen or import a walkthrough.</small></button>:
              <ol>{r.steps.map(t=><li key={t}>{t}</li>)}</ol>}
            {art&&rows.length>1&&<div className="ts-row ts-pagination"><button disabled={!rowIndex} onClick={()=>setIdx(rowIndex-1)}>Previous</button>
              <small>{rowIndex+1} of {rows.length}</small><button disabled={rowIndex===rows.length-1} onClick={()=>setIdx(rowIndex+1)}>Next</button></div>}
            <details><summary>Quality checklist</summary><ul>{r.review.map(t=><li key={t}>{t}</li>)}</ul></details>
          </section>
          <div className="ts-row ts-bottom">
            <label>Reuse this setup<input maxLength={72} value={name} placeholder={r.name} onChange={e=>setName(e.target.value)}/></label>
            <button disabled={!pid||!!(s.assetId&&!selected)} onClick={save}><Layers size={15}/>Save preset</button>
          </div>
          {!pid&&<small>Choose a project to save a preset.</small>}
        </div>
      </div>
      {reference&&info&&<Remake key={draftId} s={s} analysis={info} cuts={cuts} angle={rows[0]||""} patch={patch} lib={lib} run={run}
        product={element.blob} logo={logo.blob} reference={clip} seek={time=>{if(refVideo.current){refVideo.current.pause();refVideo.current.currentTime=time;}}}/>}
      {r.mode==="asmr"&&<TakeAudit lib={lib} run={run}/>}
    </fieldset>}
  </div></div>;
}
