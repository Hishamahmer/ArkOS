import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Check, Download, Play, RefreshCw, Search, X } from "lucide-react";
import type { DropCatalogItem } from "../types";
import { api } from "../api";
import { ReelPreview } from "../components/ReelPreview";

interface DropsPageProps {
  activeProjectId: string | null;
  onRefreshProStatus: () => Promise<void>;
  onReloadSkills: () => Promise<void>;
  onUsePromptInChat: (prompt: string, item: DropCatalogItem) => void;
  onNotify: (title: string, type?: "info" | "success" | "warning" | "error", description?: string) => void;
}
const kinds = {all:"All drops",template:"Templates",skill:"Skills",style:"Video styles",workflow:"Workflows",installed:"Installed"};
const singular={template:"Template",skill:"Skill",style:"Video style",workflow:"Workflow"};
type Filter=keyof typeof kinds;
type Drop=DropCatalogItem;
const reason=(e:unknown)=>e instanceof Error?e.message:"Couldn’t open this drop. Please try again.";

function runtime(seconds?: number) {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return "";
  return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
}

function Details({drop,close,children}:{drop:Drop;close:()=>void;children:React.ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  const player=useRef<HTMLVideoElement>(null);
  const [failed, setFailed]=useState(false);
  useEffect(()=>{
    const modal=ref.current!;
    modal.showModal();
    const video=player.current;
    // Opening a card is an explicit play action. Keep controls available if
    // the platform requires a second gesture before playing with sound.
    if(video)void video.play().catch(()=>{});
    return ()=>{video?.pause();modal.close();};
  },[]);
  return <dialog ref={ref} className="drop-detail" data-wide={!!drop.landscape} aria-labelledby="drop-title" onCancel={close} onClick={e=>{if(e.target===ref.current)close();}}>
    <div className="drop-detail-content">
      <button className="desk-icon drop-dismiss" aria-label="Close preview" onClick={close}><X size={17}/></button>
      <div className="drop-media">
        {drop.previewVideo?<video ref={player} aria-label={drop.title} src={drop.previewVideo}
          controls playsInline poster={drop.previewImage} preload="metadata"
          onError={()=>setFailed(true)} onLoadedData={()=>setFailed(false)}/>:
          <img src={drop.previewImage} alt=""/>}
        {failed&&<div className="drop-playback-error" role="alert">Video unavailable.
          <button onClick={()=>{setFailed(false);player.current?.load();void player.current?.play().catch(()=>{});}}>Retry</button>
        </div>}
      </div>
      <section>
        <h2 id="drop-title">{drop.title}</h2><p>{drop.description}</p>
        <h3>Included</h3>
        <ul>{drop.includedItems.map((item,i)=><li key={i}><Check size={15}/>{item}</li>)}</ul>
        {children}
      </section>
    </div>
  </dialog>;
}

export function DropsPage({activeProjectId,onRefreshProStatus,onReloadSkills,onUsePromptInChat,onNotify}:DropsPageProps){
  const [drops,setDrops]=useState<Drop[]>([]);
  const [loading,setLoading]=useState(true),[error,setError]=useState("");
  const [filter,setFilter]=useState<Filter>("all"),[query,setQuery]=useState("");
  const [detail,setDetail]=useState(""),[busy,setBusy]=useState("");
  const selected=drops.find(d=>d.id===detail);
  const version=useRef(0);
  const refresh=useCallback(async()=>{
    const id=++version.current;
    setLoading(true);setError("");
    try{
      const data=await api.get<{drops:Drop[]}>("/api/pro/drops");
      if(id===version.current)setDrops(data.drops);
    }catch(e){if(id===version.current)setError(reason(e));}
    finally{if(id===version.current)setLoading(false);}
  },[]);
  useEffect(()=>{void refresh();return ()=>{version.current++;};},[refresh]);
  const visible=useMemo(()=>{
    const term=query.trim().toLowerCase();
    return drops.filter(d=>(filter==="all"||(filter==="installed"?d.installed:filter===d.kind))&&
      [d.title,d.category,d.tagline,d.description,...d.tags].join(" ").toLowerCase().includes(term));
  },[drops,query,filter]);
  async function useDrop(drop:Drop){
    if(busy)return;
    setBusy(drop.id);setError("");
    const ticket=version.current;
    try{
      if(drop.installed){
        const result=await api.post<{composerPrompt:string}>("/api/pro/drops/"+encodeURIComponent(drop.id)+"/use",{});
        if(ticket===version.current){setDetail("");onUsePromptInChat(result.composerPrompt,drop);}
        return;
      }
      if(!drop.canInstallNow)throw Error("Reopen ArkOS to finish updating the catalog.");
      const result=await api.post<{drop:Drop}>("/api/pro/drops/"+encodeURIComponent(drop.id)+"/install",{projectId:activeProjectId});
      if(ticket===version.current){
        setDrops(list=>list.map(d=>d.id===drop.id?result.drop:d));
        onNotify(drop.title+" installed","success");
      }
      await Promise.allSettled([onRefreshProStatus(),onReloadSkills()]);
    }catch(e){setError(reason(e));onNotify(reason(e),"error");}
    finally{setBusy("");}
  }
  const action=(d:Drop)=><button className={"studio-btn "+(d.installed?"studio-btn-primary":"studio-btn-outline")}
    disabled={!!busy||loading} onClick={()=>void useDrop(d)}>
    {d.installed?<ArrowUpRight size={14}/>:<Download size={14}/>}
    {busy===d.id?(d.installed?"Opening…":"Installing…"):d.installed?"Use in chat":"Install"}
  </button>;
  return <div className="desk-page drops-page">
    <div className="desk-content">
      <header className="desk-heading">
        <div><h1>Style library</h1>
          <p>Preview a style or workflow, then add it to your workspace.</p></div>
        <button className="desk-icon" title="Refresh styles" aria-label="Refresh styles" disabled={loading||!!busy} onClick={()=>void refresh()}>
          <RefreshCw size={16} className={loading?"animate-spin":""}/>
        </button>
      </header>
      <div className="drops-toolbar">
        <nav className="desk-tabs" aria-label="Filter styles">
          {(Object.keys(kinds) as Filter[]).map(k=><button key={k} aria-pressed={k===filter} onClick={()=>setFilter(k)}>
            {kinds[k]}{k==="installed"&&<span aria-hidden>{drops.filter(d=>d.installed).length}</span>}</button>)}
        </nav>
        <label className="desk-search"><Search size={15}/><input type="search" aria-label="Search styles" value={query}
          placeholder="Search styles" onChange={e=>setQuery(e.target.value)}/></label>
      </div>
      {error&&<div role="alert" className="desk-empty">{error}<button className="studio-btn studio-btn-outline" onClick={refresh}>Retry</button></div>}
      {loading&&!drops.length?<div className="desk-empty" role="status">Loading styles…</div>:
        !visible.length&&!error?<div className="desk-empty"><strong>{filter==="installed"&&!query?"Your installed styles will appear here.":"No matching styles"}</strong>
          <button className="studio-btn studio-btn-outline" onClick={()=>{setFilter("all");setQuery("");}}>Show all styles</button></div>:
        <div className="drops-grid">{visible.map((d,index)=><article className="drop-item" key={d.id}>
          <button className="drop-preview" onClick={()=>setDetail(d.id)}
            title={d.previewVideo ? "Play video " + runtime(d.durationSeconds) : d.title}
            aria-label={"Preview "+d.title+" "+runtime(d.durationSeconds)}>
            <div className="drop-frame">
              <ReelPreview poster={d.previewImage} video={selected ? undefined : d.previewVideo} deferPoster={index>=10}/>
              {d.previewVideo&&<span className="drop-play" aria-hidden>
                <Play size={12} fill="currentColor"/>{runtime(d.durationSeconds)}
              </span>}
            </div>
            <strong>{d.title}</strong>
          </button>
          <div className="drop-info"><span>{singular[d.kind]}</span>
            {d.installed&&<span><Check size={12}/>Installed</span>}{action(d)}</div>
        </article>)}</div>}
      {selected&&<Details drop={selected} close={()=>setDetail("")}>{action(selected)}</Details>}
    </div>
  </div>;
}
