import { titleFor, parentFor, purpose, workRoute, examples, briefs } from "../templateStudio/WorkflowPicker";
import { useCallback, useEffect, useMemo, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, SlidersHorizontal, Archive, MonitorPlay, ArrowDownToLine, Bookmark, Check, ChevronRight, ImagePlus, Layers, ScanLine } from "lucide-react";
import type { ProductionDraft } from "../components/ProductionCard";
import { api } from "../api";
import type { BrandKit, Project, PageRoute } from "../types";
import { BrandKits } from "../templateStudio/BrandKits";
import { Remake } from "../templateStudio/Remake";
import { Assets, useAsset, useBlobUrl } from "../templateStudio/assets";
import { crop, imageFrom, png, blankBrand, type CreativeBrand, libraryFor, message, saveFile, slug, type Asset, type Preset, type Settings } from "../templateStudio/library";
import { initial, recipes, linesFor, type Analysis } from "../templateStudio/recipes";
import { artwork, bundle, heights, readPack, scan, timing } from "../templateStudio/outputs";
import { TakeAudit } from "../templateStudio/TakeAudit";
import { SaaSAds, type ScreenBank } from "../templateStudio/SaaSAds";
import { defaultSaaS,maxScreens } from "../../../server/src/saas";
import "../templateStudio/studio.css";

interface Props {
  page:PageRoute;
  navigate:(page:PageRoute)=>void;
  brief?:string;
  recordings?:File[];
  consumed?:()=>void;
  closeStudio?:()=>void;
  metaRequest?:number;
  saasRequest?:number;
  onProduce?:(draft:ProductionDraft,content:string)=>void;
  manageConnections?:()=>void; brandKits?:BrandKit[]; email:string; project:Project|null; projects:Project[]; selectProject:(id:string)=>void;
}
const collections=[
  ["screens","Screens & images"],["brands","Brand kits"],["saved","Saved setups"],["library-brand-kits","Project resources"],
] as const;
const tabs=["Templates","Brand kits","UI assets","Saved presets"] as const;

export function TemplateStudio({email,metaRequest,saasRequest,page,navigate,brief="",recordings,consumed,closeStudio,onProduce,project,projects,selectProject,manageConnections,brandKits=[]}:Props){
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
  const screenBank=useRef<ScreenBank>(new Map());
  const scanController=useRef<AbortController|undefined>(undefined);
  const [s,set]=useState(()=>initial("phone")),[name,setName]=useState("");
  const [clip,setClip]=useState<File>(),[rendered,setRendered]=useState<Blob>(),[info,setInfo]=useState<Analysis>(),[cuts,setCuts]=useState("");
  const [preview,setPreview]=useState<Blob>(),[idx,setIdx]=useState(0);
  const r=recipes.find(item=>item.id===s.recipe)!,rows=linesFor(s),rowIndex=Math.min(idx,Math.max(0,rows.length-1));
  const saas=r.mode==="saas";
  const art=r.mode==="art",edit=r.mode==="edit",reference=r.mode==="reference",video=edit||reference;
  const active=assets.filter(a=>!a.archived),selected=active.find(a=>a.id===s.assetId);
  const recording=(!edit&&parentFor(r.id).route==="create-edit")||r.id==="game-continuation";
  const [source,setSource]=useState<File>();
  const sourceUrl=useBlobUrl(source);
  const uploadedFiles=useRef(new WeakMap<File,{project:string;files:NonNullable<ProductionDraft["sources"]>}>());
  const currentRoute=useRef({page,project:project?.id});
  useLayoutEffect(()=>{currentRoute.current={page,project:project?.id};},[page,project?.id]);
  function addSource(file?:File){
    if(busy||!file)return;
    if(!/^(video|audio)\//.test(file.type)||file.size>512*1024*1024){
      setError("Choose a video or audio file up to 512 MB.");return;
    }
    clear();setSource(file);
  }
  const [chosen,choose]=useState<Asset>();
  const gallery=page==="screens",capturing=page==="capture";
  const library=gallery||page==="brands"||page==="saved";
  const savedDrafts=useRef(new Map<string,{settings:Settings;clip?:File;source?:File;info?:Analysis;cuts:string;name:string;bank:ScreenBank}>());
  const element=useAsset(lib,selected?.id||"");
  const logo=useAsset(lib,active.find(a=>a.id===s.kit?.logoId)?.id||"");
  const elementUrl=useBlobUrl(element.blob),previewUrl=useBlobUrl(preview),clipUrl=useBlobUrl(rendered||clip);
  const reload=useCallback(()=>setRefresh(n=>n+1),[]);
  const pid=project?.id;
  const filePicker=useRef<HTMLInputElement>(null),importPicker=useRef<HTMLInputElement>(null);
  const imagePicker=useRef<HTMLInputElement>(null);
  function addImage(file:File){
    return run("Adding image...",async()=>{
      if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>12000000)throw Error("Choose a PNG, JPEG or WebP image under 12 MB.");
      const img=await imageFrom(file);
      try{
        const data=await png(crop(img,{x:0,y:0,w:img.width,h:img.height}));
        if(data.size>12*1024*1024)throw Error("Choose a smaller image.");
        const title=file.name.replace(/\.[^.]+$/,"").slice(0,60)||"Screenshot";
        const asset=await lib.save(title,s.brand,"Screen",data);
        setAssets(prev=>[asset,...prev.filter(a=>a.id!==asset.id)]);
        patch({assetId:asset.id});
      }finally{img.close();}
    });
  }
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
    const campaign=s.saas?{...s.saas,screens:withAsset?s.saas.screens.map(item=>({...item,id:crypto.randomUUID()})):[]}:undefined;
    open({...s,saas:campaign,assetId:asset?.id||"",kit:s.kit?{...s.kit,id:"",productId:asset?.id||"",logoId:importedLogo?.id||""}:undefined});
    campaign?.screens.forEach((item,i)=>screenBank.current.set(item.id,{id:item.id,name:"Screen "+(i+1),original:incoming.screens[i]}));
    setIncoming(undefined);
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
    if(s.recipe!==next.recipe){
      savedDrafts.current.set(s.recipe,{settings:s,clip,source,info,cuts,name,bank:screenBank.current});
    }
    screenBank.current=new Map();
    setSource(undefined);choose(undefined);
    if(page!==workRoute(next.recipe))navigate(workRoute(next.recipe));
    if(next.recipe==="saas")next={...next,assetId:"",saas:next.saas||defaultSaaS()};
    setDraftId(n=>n+1);attach();setInfo(next.timeline);setCuts(next.timeline?.candidates.join(", ")||"");set(next);setIdx(0);setName(title);go("Templates");
  }
  const [more,setMore]=useState(false);
  const [pending,setPending]=useState<File[]>([]);
  const lastPage=useRef<PageRoute|undefined>(undefined), lastMeta=useRef(0),lastSaaS=useRef(0);
  useLayoutEffect(()=>{
    if(busy)return;
    if(!page.startsWith("work:")&&!library&&!capturing){
      lastPage.current=undefined;
      return;
    }
    const startAd=page==="work:saas"&&!!saasRequest&&lastSaaS.current!==saasRequest;
    const startRemake=page==="work:reference"&&!!metaRequest&&lastMeta.current!==metaRequest;
    if(lastPage.current===page&&!startAd&&!startRemake)return;
    lastPage.current=page;
    setMore(false);setPicking(undefined);choose(undefined);setIncoming(undefined);clear();
    scrollArea.current?.scrollTo({top:0});
    if(gallery||capturing)go("UI assets");
    else if(page==="brands")go("Brand kits");
    else if(page==="saved")go("Saved presets");
    else {
      go("Templates");
      const id=page.slice(5);
      if(startAd){
        lastSaaS.current=saasRequest;
        startSaaS([],s.kit,brief);
        if(recordings?.length){setPending(recordings);consumed?.();}
      }else if(startRemake){
        lastMeta.current=metaRequest;
        const lines=brief.trim().replace(/\s*\n\s*/g," ").slice(0,36000);
        if(s.recipe!=="reference")open({...initial(id),lines});
        else patch({...(lines?{lines}:{}),...(recordings?.length?{beats:undefined,timeline:undefined}:{})});
        if(recordings?.length){attach(recordings[0]);consumed?.();}
      }else if(id!==s.recipe){
        const old=savedDrafts.current.get(id);
        open(old?.settings||initial(id),old?.name);
        if(old){
          setClip(old.clip);setInfo(old.info);setCuts(old.cuts);setSource(old.source);
          screenBank.current=old.bank;
        }
      }
    }
  },[page,busy,saasRequest,metaRequest]);
  function produce(){
    if(!pid||problem||!onProduce)return;
    const settings={...s,timeline:info?timing(info,cuts):undefined};
    const task=reference?"Use my video as a timing reference for a new ad.":recording?"Edit the attached footage. "+purpose[r.id]:"Create "+r.name+".";
    const content=task+" "+(rows.length===1?rows[0]:"Make one version for each of the "+rows.length+" items in the attached list.")+" "+s.detail;
    const draft={key:r.id,title:titleFor(r.id),project:pid,settings,clip:video?clip:undefined};
    if(!recording||!source){onProduce(draft,content);return;}
    const prior=uploadedFiles.current.get(source);
    if(prior?.project===pid){onProduce({...draft,sources:prior.files},content);return;}
    void run("Adding footage to project...",async()=>{
      const form=new FormData();
      form.append("files",source);
      const result=await api.upload<{uploaded:Array<{name:string;path:string;url:string;mime:string}>}>("/api/projects/"+pid+"/files/upload",form);
      if(!result.uploaded?.length)throw Error("Could not attach this recording. Choose another file.");
      uploadedFiles.current.set(source,{project:pid,files:result.uploaded});
      if(currentRoute.current.page===page&&currentRoute.current.project===pid)
        onProduce({...draft,sources:result.uploaded},content);
    });
  }
  function useKit(b:CreativeBrand){
    const v={brand:b.name,kit:b,color:b.primary,assetId:b.productId};
    if(saas)patch({...v,assetId:""});
    else if(r.mode==="asmr")open({...initial("reference"),...v,lines:b.message,detail:b.proof});
    else {
      const automaticLine=!s.lines.trim()||s.lines===s.kit?.message;
      const automaticDetail=!s.detail.trim()||s.detail===s.kit?.proof||s.detail===s.kit?.cta.slice(0,36);
      patch({...v,lines:(art||reference)&&automaticLine?b.message:s.lines,
        detail:automaticDetail?(reference?b.proof:art?b.cta.slice(0,36):s.detail):s.detail});
    }
    setKit(b);go("Templates");
  }
  function startSaaS(ids:string[]=[],brand=s.kit,text=""){
    const config=saas?s.saas||defaultSaaS():defaultSaaS();
    const screens=[...config.screens,...ids.filter(id=>!config.screens.some(item=>item.id===id)).map(id=>({id}))];
    if(screens.length>maxScreens){setError("Use up to "+maxScreens+" screens per setup.");return;}
    const fields={...(text.trim()?{detail:text.trim().slice(0,4000)}:{}),saas:{...config,screens},kit:brand,brand:brand?.name||s.brand,color:brand?.primary||s.color,assetId:""};
    if(saas){patch(fields);go("Templates");if(page!=="work:saas")navigate("work:saas");}
    else open({...initial("saas"),...fields});
    setPicking(undefined);reload();
  }
  function pick(id:string){
    if(picking){setKit({...kit,[picking]:id});setPicking(undefined);go("Brand kits");return;}
    const a=assets.find(x=>x.id===id);
    if(gallery||capturing){choose(a);scrollArea.current?.scrollTo({top:0});return;}
    if(saas){startSaaS([id]);return;}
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
      await lib.preset(pid,name.trim()||r.name,{...s,timeline:info?timing(info,cuts):undefined});reload();setStatus("Saved in "+project!.title+". Find it in My library under Saved setups.");
    });
  }
  const missing=((art||edit||s.assetId)&&!element.blob)||(s.kit?.logoId&&!logo.blob);
  const problem=recording&&!source?"Add your recording to continue.":missing?(!s.assetId?"Choose a screenshot or image to start.":!selected?"Choose an available asset or restore it from the archive.":s.kit?.logoId&&!logo.blob?"Check the logo in Brand kits.":"Loading asset…"):!edit&&!rows.length?(reference?"Describe your product.":"Add "+r.label.toLowerCase()+" to continue."):rows.length>100?"Split this list into groups of up to 100.":
    art&&rows.some(l=>l.length>84)?"Keep each headline under 85 characters.":(edit&&!clip)||(reference&&!clip&&!info)?"Select a video first.":reference&&!info?"Select Find scene changes to match the timing.":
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

  const sample=examples[r.id], questions=briefs[r.id];
  const focused=tab==="Templates";
  const simple=focused&&!more;
  return <div className={"ts-root"+(simple?" ts-focused":"")} ref={scrollArea}><div className="ts-body ts-stack">
    <header className="ts-row ts-wrap">
      {!library&&<button className="ts-back" aria-label={picking?"Back to brand kit":focused||capturing?"Go back":"Return to "+titleFor(r.id)} onClick={()=>{
        if(focused||capturing)closeStudio?.();
        else {go(picking?"Brand kits":"Templates");setPicking(undefined);}
      }}><ArrowLeft size={18}/></button>}
      <div className="ts-task-title">
        <h1>{library?"My library":capturing?"Capture app screens":focused?titleFor(r.id):tab==="UI assets"?"Choose an image":tab}</h1>
        {focused&&<p>{purpose[r.id]}</p>}
      </div>
      {gallery&&<button className="ts-action ts-right" onClick={()=>navigate("capture")}><ImagePlus size={16}/>Add screens or images</button>}
      {capturing&&<button className="ts-right" onClick={()=>navigate("screens")}>Saved screens</button>}
      {focused&&<button type="button" className="ts-right" aria-expanded={more} onClick={()=>setMore(!more)}>
        <SlidersHorizontal size={15}/>{more?"Hide options":"More options"}
      </button>}
      {((focused&&(!simple||!pid))||page==="saved")&&<div className="ts-right ts-project"><small>Project</small>
        <select aria-label="Project" disabled={!!busy||!projects.length} value={pid||""} onChange={e=>selectProject(e.target.value)}>
          {!pid&&<option disabled value="">Choose a project</option>}
          {projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select>
      </div>}
    </header>
    {library&&<nav className="ts-row" aria-label="My library">{collections.map(([key,label])=>
      <button key={key} aria-pressed={key===page} onClick={()=>{setPicking(undefined);if(key===page&&picking)go("Brand kits");navigate(key);}}>{label}</button>)}
    </nav>}
    {picking&&library&&<button type="button" className="ts-cancel-pick" onClick={()=>{go("Brand kits");setPicking(undefined);}}><ArrowLeft size={15}/>Back to brand kit</button>}
    {chosen&&<div className="ts-row ts-wrap ts-use">
      <strong>Use {chosen.name} in</strong>
      {["saas","phone","callout","overlay"].map(id=><button key={id} onClick={()=>{
        if(id==="saas")startSaaS([chosen.id]);
        else open({...initial(id),assetId:chosen.id,brand:chosen.brand||""});
      }}>{id==="saas"?"Product ad":titleFor(id)}</button>)}
      <button onClick={()=>choose(undefined)}>Cancel</button>
    </div>}
    <div hidden={!(page==="saved"||(focused&&more))} className="ts-row ts-wrap">
      {page==="saved"&&<strong>Setups in this project</strong>}
      <button className="ts-right" disabled={!!busy} onClick={()=>importPicker.current?.click()}><Archive size={16} aria-hidden/>Open ZIP</button>
      <input hidden ref={importPicker} aria-label="Open template ZIP" type="file" accept=".zip,application/zip" onChange={e=>{
        const file=e.target.files?.[0];e.target.value="";setIncoming(undefined);
        if(file)void run("Reading package…",async()=>setIncoming(await readPack(file)));
      }}/>
    </div>
    {incoming&&<section className="ts-panel ts-stack">
      <strong>{incoming.title} · {incoming.settings.saas?incoming.screens.length+" screens":linesFor(incoming.settings).length+" inputs"}</strong>
      <p>This replaces the current draft. Your saved setups stay in this project.</p>
      {incomingLogo&&<div className="ts-checker"><img src={incomingLogo} alt="Included logo"/></div>}
      {incomingUrl&&<div className="ts-checker"><img src={incomingUrl} alt="Included UI element"/></div>}
      <div className="ts-row ts-wrap">
        {(incoming.asset||incoming.logo||incoming.screens.length>0)&&<button disabled={!!busy} className="ts-action" onClick={()=>run("Opening…",()=>importPack(true))}>{incoming.screens.length?"Open with screens":"Open & save asset"}</button>}
        <button disabled={!!busy} onClick={()=>run("Opening…",()=>importPack(false))}>Open settings only</button>
        <button disabled={!!busy} onClick={()=>setIncoming(undefined)}>Cancel</button>
      </div>
    </section>}
    {(error||element.error)&&<p role="alert">{error||element.error}</p>}
    {busy&&<div role="status" className="ts-progress ts-row">{busy}
      {saas&&scanController.current&&<button className="ts-right" onClick={()=>scanController.current?.abort()}>Cancel scan</button>}
    </div>}
    {status&&<p role="status"><Check size={15}/>{status}</p>}
    {tab==="Brand kits"?<fieldset disabled={!!busy}><BrandKits standalone={page==="brands"} lib={lib} kit={kit} set={setKit} kits={brands} legacy={brandKits} assets={active}
      choose={key=>{setPicking(key);go("UI assets");}} save={()=>run("Saving brand…",async()=>{
        const b=await lib.saveBrand(kit);if(page==="brands")setKit(b);else useKit(b);reload();setStatus("Saved "+b.name+" for this profile.");
      })}/></fieldset>:tab==="UI assets"?<Assets view={gallery?"gallery":capturing?"capture":"picker"} afterSave={asset=>choose(asset)} lib={lib} kits={brands} active={picking?kit.id:library||capturing?undefined:s.kit?.id} addScreen={()=>navigate("capture")} manage={manageConnections} assets={assets} onPick={pick} refresh={reload} ads={picking||(!capturing&&!saas)?undefined:startSaaS}/>:tab==="Saved presets"?
      <div className="ts-stack ts-presets">
        <p>{pid?"Saved for "+project.title+". Original videos stay on your device. Reattach a clip when you reopen a setup.":"Choose a project to store reusable settings."}</p>
        {!presets.length&&<button className="ts-drop" onClick={()=>navigate("create")}><Bookmark size={23}/>Create your first setup</button>}
        {presets.map(p=><button key={p.id} className="ts-preset" onClick={()=>open(p.settings,p.name)}>
          <Bookmark size={17}/><div><strong>{p.name}</strong><small>{recipes.find(r=>r.id===p.settings.recipe)?.name} · {new Date(p.created).toLocaleString()}</small></div>
          <ChevronRight className="ts-right" size={16}/></button>)}
      </div>:
    <fieldset className="ts-stack ts-editor" disabled={!!busy}>
      <div className="ts-row ts-chooser" hidden={simple||!presets.length}>
        {!simple&&!!presets.length&&<label>Saved setup<select aria-label="Load setup" value={presets.find(v=>v.name===name&&v.settings.recipe===s.recipe)?.id||""}
          onChange={e=>{const p=presets.find(v=>v.id===e.target.value);if(p){open(p.settings,p.name);}}}>
          <option value="" disabled>Choose a setup</option>
          {presets.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>}
      </div>
      {saas?<SaaSAds key={draftId} initialVideos={pending} started={()=>setPending([])} s={s} patch={patch} lib={lib} assets={active} bank={screenBank.current} cancel={scanController}
        brands={brands} useKit={useKit} editKit={()=>{setKit(s.kit||blankBrand());go("Brand kits");}}
        library={()=>go("UI assets")} run={run} busy={busy} project={pid} refresh={reload}
        onCreate={onProduce?(settings,content)=>onProduce({key:r.id,title:titleFor(r.id),project:pid||null,settings},content):undefined}
        name={name} setName={setName} onSaved={title=>{setName(title);setStatus("Saved "+title+" in My library under Saved setups.");}}/>:
      <div className="ts-layout" data-sample={sample||undefined}>
        <section className="ts-panel ts-stack">
          {recording&&<div className="ts-stack" onDragOver={e=>e.preventDefault()} onDrop={e=>{
            e.preventDefault();
            if(e.dataTransfer.files.length>1){setError("Choose one recording for this edit.");return;}
            addSource(e.dataTransfer.files[0]);
          }}>
            <input type="file" hidden aria-label="Source footage" ref={filePicker} accept="video/*,audio/*"
              onChange={e=>{addSource(e.target.files?.[0]);e.target.value="";}}/>
            {!source?<button type="button" className="ts-drop" onClick={()=>filePicker.current?.click()}>
              <MonitorPlay size={22}/>Choose a recording<small>Drop video or audio here, up to 512 MB</small>
            </button>:<>
              {source.type.startsWith("audio")?<audio controls src={sourceUrl}/>:<video controls playsInline className="ts-footage" src={sourceUrl}/>}
              <div className="ts-row ts-wrap"><small>{source.name}</small><button onClick={()=>filePicker.current?.click()}>Replace</button>
              <button onClick={()=>setSource(undefined)}>Remove</button></div>
            </>}
          </div>}
          {video&&<>
            <input hidden type="file" accept="video/mp4,video/webm" ref={filePicker} onChange={e=>{if(e.target.files?.length){attach(e.target.files[0]);set({...s,beats:undefined,timeline:undefined});}e.target.value="";}}/>
            <div className="ts-row ts-wrap"><button className={reference&&!clip?"ts-action":""} onClick={()=>filePicker.current?.click()}>{clip?"Change clip":reference?"Choose reference video":"Choose clip"}</button>
              {reference&&clip&&<button className={!info?"ts-action":""} onClick={()=>run("Scanning…",async()=>{
                const a=await scan(clip!,setBusy);setInfo(a);setCuts(a.candidates.join(", "));
              })}><ScanLine size={15}/>Find scene changes</button>}</div>
            <small>{clip?.name||"MP4 or WebM · 60 seconds · 80 MB maximum"}</small>
            {info&&<details><summary>Adjust scene timing</summary><label>Cut times in seconds · {info.duration}s total<input value={cuts} placeholder="No cuts detected" onChange={e=>{clear();setCuts(e.target.value);}}/>
              <small>Suggested at 0.25 s intervals. Check motion and correct the times with commas.</small></label></details>}
          </>}
          <div className="ts-stack" hidden={simple}>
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
            <label>Saved image{!edit&&!art?" (optional)":""}<select aria-label="Saved image" value={s.assetId} onChange={e=>pick(e.target.value)}>
              <option value="">Choose an image</option>
              {s.assetId&&!selected&&<option value={s.assetId}>Unavailable · replace or restore</option>}
              {active.map(a=><option key={a.id} value={a.id}>{[a.brand,a.name].filter(Boolean).join(" / ")}</option>)}
            </select></label>
            <button onClick={()=>go("UI assets")}><ImagePlus size={15}/>Library</button>
          </div>}
          </div>
          {simple&&(art||edit)&&<div className="ts-row ts-wrap">
            <input ref={imagePicker} hidden type="file" accept="image/png,image/jpeg,image/webp" aria-label="Image for design"
              onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void addImage(file);}}/>
            <button type="button" onClick={()=>imagePicker.current?.click()}><ImagePlus size={15}/>{selected?"Change image":"Upload image"}</button>
            <button type="button" onClick={()=>go("UI assets")}>Saved screens</button>
            {selected&&<small>{selected.name}</small>}
          </div>}
          {edit?<div className="ts-row"><label>Position<select aria-label="Position" value={s.position} onChange={e=>patch({position:e.target.value as Settings["position"]})}>
            <option value="top">Top</option><option value="center">Center</option><option value="bottom">Bottom</option></select></label>
            <label>Width · {s.size}%<input type="range" min={10} max={85} value={s.size} onChange={e=>patch({size:+e.target.value})}/></label></div>:<>
            <label>{reference?"What are you advertising?":questions?.[0]||r.label}<textarea rows={3} maxLength={36000} placeholder={questions?.[1]||r.example} value={s.lines} onChange={e=>{setIdx(0);patch({lines:e.target.value});}}/>
              <small>{reference?"One ad idea":"One version"} per line · {rows.length} / 100</small></label>
            {art?<div className="ts-row ts-bottom"><label>{r.detail}<input value={s.detail} maxLength={36} onChange={e=>patch({detail:e.target.value})} placeholder="Try it today"/></label>
              <label className="ts-color">Color<input type="color" value={s.color} onChange={e=>patch({color:e.target.value})}/></label></div>:
              <label>{reference?"What should the ad say? (optional)":questions?questions[2]+" (optional)":r.mode==="brief"?"Who is it for? Any details to include? (optional)":r.detail}<textarea rows={3} value={s.detail} maxLength={10000} onChange={e=>patch({detail:e.target.value})}/></label>}
          </>}
          <div className="ts-row ts-wrap">
            {onProduce&&!art&&!edit&&<button className="ts-action" disabled={!!problem||!pid} onClick={produce}>Review in chat</button>}
            <button hidden={simple&&!edit&&!(art&&rows.length>1)} className={edit||(art&&rows.length>1)?"ts-action":""} disabled={!!problem} onClick={()=>exportWork()}><ArrowDownToLine size={16}/>{busy||(edit?(rendered?"Download MP4":"Export MP4"):rows.length?"Export ZIP · "+rows.length:"Export ZIP")}</button>
            {art&&<button className={rows.length>1?"":"ts-action"} disabled={!!problem} onClick={()=>exportWork(true)}>Download PNG</button>}
          </div>
          {(problem||(!pid&&!edit&&!art))&&<small>{problem||"Choose a project above to continue."}</small>}
        </section>
        <div className="ts-stack ts-right-col">
          {simple&&sample&&<div className="ts-sample">
            <video key={sample} aria-label="Style preview" poster={"/showcase/"+sample+"/poster.jpg"} controls playsInline preload="none"
              src={"/showcase/"+sample+"/preview.mp4"}/>
            <small>Style preview</small>
          </div>}
          <section className="ts-preview ts-stack" hidden={simple&&!art&&!edit&&!clip}>
            <div className="ts-row"><strong>{art?"Preview":video?(rendered?"Edited clip":"Source preview"):"Production steps"}</strong>
              <small className="ts-right">{art?"1080 × "+heights[s.ratio]:r.mode==="asmr"?"10 seconds · 9:16":r.output}</small></div>
            {art&&previewUrl?<img className="ts-output" src={previewUrl} alt="Ad preview"/>:video&&clipUrl?
              <div className="ts-player"><video ref={refVideo} controls playsInline src={clipUrl}/>
                {edit&&elementUrl&&!rendered&&<img src={elementUrl} alt="Placement" style={{width:s.size+"%",objectPosition:"center "+s.position,top:s.position==="top"?"6%":s.position==="bottom"?"14%":"10%"}}/>}
              </div>:(art||edit)&&!selected?<button className="ts-drop" onClick={()=>simple?imagePicker.current?.click():go("UI assets")}
                onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const file=e.dataTransfer.files[0];if(file&&!busy)void addImage(file);}}><ImagePlus size={26}/>
                <strong>Drop an image here</strong><small>PNG, JPEG or WebP up to 12 MB</small></button>:
              <ol>{r.steps.filter(t=>!t.includes("SKILL.md")).map(t=><li key={t}>{t}</li>)}</ol>}
            {art&&rows.length>1&&<div className="ts-row ts-pagination"><button disabled={!rowIndex} onClick={()=>setIdx(rowIndex-1)}>Previous</button>
              <small>{rowIndex+1} of {rows.length}</small><button disabled={rowIndex===rows.length-1} onClick={()=>setIdx(rowIndex+1)}>Next</button></div>}
            <details hidden={simple}><summary>Quality checklist</summary><ul>{r.review.map(t=><li key={t}>{t}</li>)}</ul></details>
          </section>
          <div className="ts-row ts-bottom" hidden={simple}>
            <label>Reuse this setup<input maxLength={72} value={name} placeholder={r.name} onChange={e=>setName(e.target.value)}/></label>
            <button disabled={!pid||!!(s.assetId&&!selected)} onClick={save}><Layers size={15}/>Save setup</button>
          </div>
          {!pid&&<small>Choose a project to save a setup.</small>}
        </div>
      </div>
      }
      {reference&&info&&<Remake key={draftId} s={s} analysis={info} cuts={cuts} angle={rows[0]||""} patch={patch} lib={lib} run={run}
        product={element.blob} logo={logo.blob} reference={clip} seek={time=>{if(refVideo.current){refVideo.current.pause();refVideo.current.currentTime=time;}}}/>}
      {!simple&&r.mode==="asmr"&&<TakeAudit lib={lib} run={run}/>}
    </fieldset>}
  </div></div>;
}
