import { Walkthrough, type EditorProps } from "./Walkthrough";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Archive, ArchiveRestore, Crop, Download, Scan, X } from "lucide-react";
import { crop, detectRegions, type CreativeBrand, kinds, message, png, saveFile, slug, type Library, type Asset, type AssetKind, type Box } from "./library";

export function useBlobUrl(blob?:Blob){
  const [url,set]=useState("");
  useEffect(()=>{
    if(!blob){set("");return;}
    const u=URL.createObjectURL(blob);set(u);
    return ()=>URL.revokeObjectURL(u);
  },[blob]);
  return url;
}

export function useAsset(lib:Library,id:string){
  const [state,set]=useState<{id:string;blob?:Blob;error?:string}>({id:""});
  useEffect(()=>{
    let current=true;
    if(id)lib.asset(id).then(blob=>{if(current)set({id,blob});},err=>{if(current)set({id,error:message(err)});});
    return ()=>{current=false;};
  },[id,lib]);
  return id&&state.id===id?state:{id,blob:undefined,error:undefined};
}

function Tile({asset:a,lib,onPick,onRefresh,error}:{asset:Asset;lib:Library;onPick:(id:string)=>void;onRefresh:()=>void;error:(s:string)=>void}){
  const tile=useRef<HTMLElement>(null),[near,setNear]=useState(false);
  useEffect(()=>{
    const el=tile.current;
    if(!el)return;
    if(!window.IntersectionObserver){setNear(true);return;}
    const watch=new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting){setNear(true);watch.disconnect();}
    },{rootMargin:"260px"});
    watch.observe(el);
    return ()=>watch.disconnect();
  },[]);
  const {blob,error:issue}=useAsset(lib,near?a.id:""),url=useBlobUrl(blob);
  return <article ref={tile} onFocus={()=>setNear(true)} className="ts-tile" data-kind={a.kind}>
    <div className="ts-checker">{url?<img src={url} loading="lazy" decoding="async" width={a.width} height={a.height} alt={a.name}/>:issue||"Loading…"}</div>
    <div className="ts-tile-text"><strong title={a.name}>{a.name}</strong>
      <small>{[a.brand,a.kind,a.width+" × "+a.height].filter(Boolean).join(" · ")}</small></div>
    <div className="ts-row">
      {!a.archived?<button className="ts-action" onClick={()=>onPick(a.id)}>Use image</button>:null}
      <button title="Download PNG" aria-label={"Download "+a.name} disabled={!blob} onClick={()=>blob&&saveFile(blob,slug(a.name)+".png")}><Download size={15}/></button>
      <button title={a.archived?"Restore":"Archive"} aria-label={(a.archived?"Restore ":"Archive ")+a.name} onClick={async()=>{
        try{await lib.archive(a.id,!a.archived);onRefresh();}catch(e){error(message(e));}
      }}>{a.archived?<ArchiveRestore size={15}/>:<Archive size={15}/>}</button>
    </div>
  </article>;
}

function Picker({src,lib,close,saved,assigned,initialName,suggestions}:EditorProps){
  const [box,setBox]=useState<Box>({x:0,y:0,w:src.width,h:src.height});
  const [kind,setKind]=useState<AssetKind>("Screen"),[name,setName]=useState(initialName),[brand,setBrand]=useState(assigned);
  const [radius,setRadius]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const candidates=useMemo(()=>detectRegions(src),[src]);
  const base=useRef<HTMLCanvasElement>(null),preview=useRef<HTMLCanvasElement>(null),start=useRef<{x:number;y:number} | null>(null);
  useEffect(()=>{const c=base.current!;c.width=src.width;c.height=src.height;c.getContext("2d")!.drawImage(src,0,0);},[src]);
  useEffect(()=>{
    const c=preview.current!,k=Math.min(1,480/box.w,400/box.h);
    c.width=Math.max(1,Math.round(box.w*k));c.height=Math.max(1,Math.round(box.h*k));
    const g=c.getContext("2d")!;
    g.beginPath();g.roundRect(0,0,c.width,c.height,Math.min(radius*k,c.height/2,c.width/2));g.clip();
    g.drawImage(src,box.x,box.y,box.w,box.h,0,0,c.width,c.height);
  },[src,box,radius]);
  const point=(e:PointerEvent<HTMLCanvasElement>)=>{
    const r=e.currentTarget.getBoundingClientRect();
    return {x:Math.max(0,Math.min(src.width,Math.round((e.clientX-r.left)*src.width/r.width))),
      y:Math.max(0,Math.min(src.height,Math.round((e.clientY-r.top)*src.height/r.height)))};
  };
  function select(b:Box,full=false){
    setBox(b);setKind(full?"Screen":b.w>b.h*3?"Button":"Card");setNotice("");
  }
  async function save(open:boolean){
    setBusy(true);setError("");setNotice("");
    try{
      const asset=await lib.save(name.trim(),brand.trim(),kind,await png(crop(src,box,radius)));
      saved(asset,open);setName("");setNotice("Saved "+asset.name+". Select another region or finish.");
    }catch(e){setError(message(e));}finally{setBusy(false);}
  }
  return <div className="ts-layout">
    <section className="ts-panel ts-import">
      <div className="ts-row"><Crop size={17}/><strong>Select an area</strong><button className="ts-right" onClick={()=>select({x:0,y:0,w:src.width,h:src.height},true)}>Full screen</button></div>
      <div className="ts-source"><div>
        <canvas ref={base} aria-label="Image selection" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);start.current=point(e);}}
          onPointerMove={e=>{
            if(!start.current)return;
            const p=point(e),a=start.current;
            if(p.x!==a.x&&p.y!==a.y)select({x:Math.min(a.x,p.x),y:Math.min(a.y,p.y),w:Math.abs(a.x-p.x),h:Math.abs(a.y-p.y)});
          }} onLostPointerCapture={()=>{start.current=null;}}/>
        <i style={{left:box.x/src.width*100+"%",top:box.y/src.height*100+"%",width:box.w/src.width*100+"%",height:box.h/src.height*100+"%"}}/>
      </div></div>
      {suggestions&&<div className="ts-row ts-wrap">
        <small>{suggestions.regions.length?"AI suggestions":"No clear regions found. Select an area below."}</small>
        {suggestions.regions.map((r,i)=><button key={i} onClick={()=>{
          const x=Math.min(src.width-1,Math.round(src.width*r.x)),y=Math.min(src.height-1,Math.round(src.height*r.y));
          select({x,y,w:Math.min(src.width-x,Math.max(1,Math.round(r.w*src.width))),h:Math.min(src.height-y,Math.max(1,Math.round(r.h*src.height)))});
          setKind(r.kind);setName(r.name);
        }}>{r.name}</button>)}
      </div>}
      <div className="ts-row ts-wrap"><Scan size={16}/><small>{candidates.length?"Suggested regions":"Select any area manually"}</small>
        {candidates.map((b,i)=><button key={i} onClick={()=>select(b)} title={b.w+" × "+b.h} className={b===box?"ts-action":""}>{i+1}</button>)}
      </div>
    </section>
    <section className="ts-panel ts-stack">
      <div className="ts-row"><strong>Review selection</strong><button className="ts-right" disabled={busy} onClick={close} aria-label="Close image"><X size={16}/></button></div>
      <div className="ts-checker ts-result"><canvas ref={preview}/></div>
      <div className="ts-row">{(["x","y","w","h"] as const).map(key=><label key={key}>{({x:"Left",y:"Top",w:"Width",h:"Height"})[key]}
        <input type="number" value={box[key]} min={key==="x"||key==="y"?0:1} max={{x:src.width-box.w,y:src.height-box.h,w:src.width-box.x,h:src.height-box.y}[key]}
          onChange={e=>{const a=e.target;setBox({...box,[key]:Math.round(Math.max(+a.min,Math.min(+a.max,Number(a.value))))});}}/></label>)}</div>
      <label>Image name<input maxLength={72} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Rewards button"/></label>
      <div className="ts-row"><label>Brand (optional)<input value={brand} maxLength={60} onChange={e=>setBrand(e.target.value)} placeholder="My app"/></label>
      <label>Type<select value={kind} onChange={e=>setKind(e.target.value as AssetKind)}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label></div>
      <label>Corner radius · {radius} px<input type="range" min={0} max={Math.floor(Math.min(box.w,box.h)/2)} value={radius} onChange={e=>setRadius(Number(e.target.value))}/></label>
      <small>Only the selected pixels are saved. Check for private details before approving.</small>
      {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
      <div className="ts-row ts-wrap"><button disabled={busy||!name.trim()} onClick={()=>save(false)}>Save and select another</button>
      <button className="ts-action" disabled={busy||!name.trim()} onClick={()=>save(true)}>Save and use</button></div>
    </section>
  </div>;
}

export function Assets({lib,assets,onPick,refresh,kits,active,manage,ads,view,afterSave,addScreen}:{
  addScreen:()=>void;
  view:"gallery"|"capture"|"picker";afterSave:(asset:Asset)=>void;
  ads?:(ids:string[],brand?:CreativeBrand)=>void;
  lib:Library;assets:Asset[];onPick:(id:string)=>void;refresh:()=>void;kits:CreativeBrand[];active?:string;manage?:()=>void;
}){
  const [error,setError]=useState(""),[search,setSearch]=useState(""),[archived,setArchived]=useState(false);
  const [filter,setFilter]=useState("");
  const visible=assets.filter(a=>!!a.archived===archived&&(!filter||filter===a.kind)&&
    [a.name,a.brand,a.kind].join(" ").toLowerCase().includes(search.toLowerCase().trim()));
  const grid=<>
    {error&&<p role="alert">{error}</p>}
    <div className="ts-row wt-search">
      <input type="search" aria-label="Search assets" placeholder="Find an asset or brand" value={search} onChange={e=>setSearch(e.target.value)}/>
      <select aria-label="Filter by type" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">All types</option>{kinds.map(k=><option key={k}>{k}</option>)}
      </select>
      <button onClick={()=>setArchived(!archived)}>{archived?"Active assets":"Archived"}</button>
    </div>
    <div className="ts-grid">{visible.map(a=><Tile key={a.id} asset={a} onPick={onPick} onRefresh={refresh} error={setError} lib={lib}/>)}</div>
    {!visible.length&&<small>{search||filter?"No matching assets.":archived?"No archived assets.":"Saved screens, logos and images will appear here. Add one to use it in any project."}</small>}
  </>;
  if(view==="gallery"&&!assets.length)return <button className="ts-drop" onClick={addScreen}>
    <strong>Save your first image</strong>
    <small>Add a logo or screenshot, or pick a screen from a recording.</small>
  </button>;
  if(view==="gallery")return grid;
  return <Walkthrough lib={lib} kits={kits} active={active} manage={manage} Editor={Picker} ads={ads}
    saved={(a,open)=>{
      refresh();
      if(open&&view==="capture")afterSave(a);
      else if(open)onPick(a.id);
      else {setSearch("");setFilter("");setArchived(false);}
    }}>
    {view==="picker"&&grid}
  </Walkthrough>;
}
