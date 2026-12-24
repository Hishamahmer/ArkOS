import {useEffect, useMemo, useState, type ReactNode} from "react";
import {ChevronDown, FolderOpen, X} from "lucide-react";
import {libraryFor, type Asset, type CreativeBrand, type Settings} from "../templateStudio/library";
import {recipes, initial, documentFor, linesFor} from "../templateStudio/recipes";

export type ProductionDraft = { fromStudio?:boolean; sources?:Array<{name:string;path:string;url:string;mime:string}>; key:string; title:string; settings?:Settings; clip?:File; project:string|null };
type Info={title:string;recipe:string;files:string[];style:string;checks:string[];shapes?:{own:string;choices:string[]}};
const SHAPES:Record<string,string>={"9:16":"Vertical 9:16","4:5":"Portrait 4:5","1:1":"Square 1:1","16:9":"Wide 16:9"};
export type Prepared={id:string;title:string;folder:string;count:number;format:string};
export async function prepare(email:string, draft:ProductionDraft, project:string,content:string,attachments:unknown[],projectSources:string[]=[]){
 if(project!==draft.project)throw Error("Select the original project or attach the template again.");
 const settings=draft.settings;
 const r=recipes.find(item=>item.id===settings?.recipe);
 const plans=settings&&r&&r.mode!=="saas" ? linesFor(settings).map(line=>documentFor(r,settings,line,settings.timeline)) : [];
 const form=new FormData();
 form.append("request",JSON.stringify({project,content,key:draft.key,settings,plans,attachments,projectSources}));
 if(draft.clip)form.append("clip",draft.clip);
 return libraryFor(email).prepare(form);
}
export function ProductionCard({value,email,change,templateControl}:{templateControl?:ReactNode;value:ProductionDraft;email:string;change:(v?:ProductionDraft)=>void}){
 const lib=useMemo(()=>libraryFor(email),[email]);
 const [info,setInfo]=useState<Info>(),[error,setError]=useState("");
 const [brands,setBrands]=useState<CreativeBrand[]>([]),[assets,setAssets]=useState<Asset[]>([]);
 useEffect(()=>{
  let live=true;setError("");setInfo(undefined);
  Promise.all([lib.production(value.key),lib.brands(),lib.assets()]).then(([detail,kits,items])=>{
    if(live){setInfo(detail);setBrands(kits);setAssets(items.filter(x=>!x.archived));}
  }).catch(e=>{if(live)setError(e.message);});
  return ()=>{live=false;};
 },[lib,value.key]);
 const settings=value.settings||initial(info?.recipe||value.key);
 const update=(patch:Partial<Settings>)=>change({...value,settings:{...settings,...patch}});
 const options=settings.saas;
 const n=options?Math.max(1,linesFor(settings).length)*(1+options.hooks):linesFor(settings).length;
 return <div className="production-context">
  <div className="production-main">
    {templateControl?null:info?.style?<a href={"/showcase/"+info.style+"/full.mp4"} target="_blank" rel="noreferrer" title="Watch full reference">
      <img src={"/showcase/"+info.style+"/poster.jpg"} alt="Watch reference"/></a>:<FolderOpen size={20}/>}
    <div>{templateControl??<strong>{value.title}</strong>}
    <div className="production-summary">{error || (!info?"Reading package…":
      [settings.shape?SHAPES[settings.shape]:"",info.style&&!templateControl?"Full reference":"",info.files.length?info.files.length+" source files":"Production guide",settings.kit?.name,
      options?options.screens.length+" screens":settings.assetId?"Saved image":"",value.clip?.name,n>1?n+" versions":""].filter(Boolean).join(" · "))}</div>
    </div>
    {!templateControl&&<button type="button" onClick={()=>change()} aria-label="Remove setup"><X size={16}/></button>}
  </div>
  {info&&<details>
   <summary>{info.shapes?.choices.length&&!options?"Format, brand and source files":"Brand and source files"} <ChevronDown size={14}/></summary>
   <div className="production-selects">
    {!options&&!!info.shapes?.choices.length&&<label>Format<select value={settings.shape||""} onChange={e=>update({shape:(e.target.value||undefined) as Settings["shape"]})}>
      <option value="">{info.shapes.own?SHAPES[info.shapes.own]:"Same as the reference"}</option>{info.shapes.choices.map(k=><option key={k} value={k}>{SHAPES[k]}</option>)}
    </select></label>}
    <label>Brand kit<select value={settings.kit?.id||""} onChange={e=>{
      const kit=brands.find(b=>b.id===e.target.value);
      update({kit,brand:kit?.name||"",assetId:options?"":kit?.productId||"",color:kit?.primary||"#4f46e5"});
    }}><option value="">{settings.kit&&!settings.kit.id?"Imported kit":"No saved brand"}</option>{brands.map(k=><option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
    {options?<p>{options.seconds}s · {options.style} · {options.hooks} extra openings per feature. The demo and ending stay the same.</p>:<label>Saved image<select value={settings.assetId||""} onChange={e=>update({assetId:e.target.value})}>
      <option value="">No image</option>{assets.map(a=><option value={a.id} key={a.id}>{[a.brand,a.name].filter(Boolean).join(" / ")}</option>)}
    </select></label>}
   </div>
   <p>Your project keeps the source files. The selected assistant uses them when you send your request.</p>
   <p>{info.checks.join(" ")}</p>
   {info.files.length>0&&<ul>{info.files.map(f=><li key={f}>{f}</li>)}</ul>}
  </details>}
 </div>;
}
