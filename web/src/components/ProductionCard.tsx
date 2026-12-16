import {useEffect, useMemo, useState, type ReactNode} from "react";
import {ChevronDown, FolderOpen, X} from "lucide-react";
import {libraryFor, type Asset, type CreativeBrand, type Settings} from "../templateStudio/library";
import {recipes, initial, documentFor, linesFor} from "../templateStudio/recipes";

export type ProductionDraft = { key:string; title:string; settings?:Settings; clip?:File; project:string|null };
type Info={title:string;recipe:string;files:string[];style:string;checks:string[]};
export type Prepared={id:string;title:string;folder:string;count:number;format:string};
export async function prepare(email:string, draft:ProductionDraft, project:string,content:string,attachments:unknown[],projectSources:string[]=[]){
 if(project!==draft.project)throw Error("Select the original project or attach the template again.");
 const settings=draft.settings;
 const r=recipes.find(item=>item.id===settings?.recipe);
 const plans=settings&&r ? linesFor(settings).map(line=>documentFor(r,settings,line,settings.timeline)) : [];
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
 const n=linesFor(settings).length;
 return <div className="production-context">
  <div className="production-main">
    {info?.style?<a href={"/showcase/"+info.style+"/full.mp4"} target="_blank" rel="noreferrer" title="Watch full reference">
      <img src={"/showcase/"+info.style+"/poster.jpg"} alt="Watch reference"/></a>:<FolderOpen size={20}/>}
    <div>{templateControl??<strong>{value.title}</strong>}
    <div className="production-summary">{error || (!info?"Reading package…":
      [info.style?"Full reference":"",info.files.length?info.files.length+" source files":"Production guide",settings.kit?.name,
      settings.assetId?"UI asset":"",value.clip?.name,n>1?n+" versions":""].filter(Boolean).join(" · "))}</div>
    </div>
    {!templateControl&&<button type="button" onClick={()=>change()} aria-label="Remove production template"><X size={16}/></button>}
  </div>
  {info&&<details>
   <summary>Resources and brand <ChevronDown size={14}/></summary>
   <div className="production-selects">
    <label>Brand kit<select value={settings.kit?.id||""} onChange={e=>{
      const kit=brands.find(b=>b.id===e.target.value);
      update({kit,brand:kit?.name||"",assetId:kit?.productId||"",color:kit?.primary||"#4f46e5"});
    }}><option value="">{settings.kit&&!settings.kit.id?"Imported kit":"No saved brand"}</option>{brands.map(k=><option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
    <label>Approved UI<select value={settings.assetId||""} onChange={e=>update({assetId:e.target.value})}>
      <option value="">No element</option>{assets.map(a=><option value={a.id} key={a.id}>{[a.brand,a.name].filter(Boolean).join(" / ")}</option>)}
    </select></label>
   </div>
   <p>{templateControl?"Run both":"Send"} creates an editable folder in this project and passes the selected files to your CLI. Some jobs require footage or an authorized generation connection.</p>
   <p>{info.checks.join(" ")}</p>
   {info.files.length>0&&<ul>{info.files.map(f=><li key={f}>{f}</li>)}</ul>}
  </details>}
 </div>;
}
