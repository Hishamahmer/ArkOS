import {Examples} from "./Examples";
import {useState} from "react";
import {ArrowLeft,Clapperboard,Film,Scissors,PanelsTopLeft,ChevronRight,ImagePlus,ScanLine,Search,SlidersHorizontal,X} from "lucide-react";
import type {InspirationItem,PageRoute} from "../types";
import {ReelPreview,styleNames,styleKey} from "../components/ReelPreview";
import {examples,groups,matches,purpose,tasks,titleFor,workRoute} from "../templateStudio/WorkflowPicker";
import "./create.css";

type Props={page:PageRoute;go:(page:PageRoute)=>void;inspirations:InspirationItem[];style:(item:InspirationItem)=>void};
const shortcuts=[
  {route:"capture",label:"Capture app screens",hint:"Save images from a screen recording",icon:ScanLine,terms:"screenshots extract ui assets upload recording"},
  {route:"media",label:"Generate media",hint:"Create an image, video or audio clip",icon:ImagePlus,terms:"photos voice music sound speech"},
] as const;

const categories={ads:Clapperboard,video:Film,edit:Scissors,graphics:PanelsTopLeft};

export function CreatePage({page,go,inspirations,style}:Props){
  const [query,setQuery]=useState("");
  const group=groups.find(g=>g.route===page);
  const results=tasks.filter(t=>matches(query,t.words));
  const tools=shortcuts.filter(t=>matches(query,[t.label,t.hint,t.terms].join(" ").toLowerCase()));
  const row=(id:string,visual=false)=>{
    const sample=visual&&examples[id];
    return <button type="button" key={id} data-recipe={id} className={sample?"make-sample":"make-task"}
        onClick={()=>go(workRoute(id))}>
      {sample&&<ReelPreview poster={"/showcase/"+sample+"/poster.jpg"} video={"/showcase/"+sample+"/preview.mp4"}/>}
      <span><strong>{titleFor(id)}</strong><small>{purpose[id]}</small></span>
      {!sample&&<ChevronRight size={16}/>}
    </button>;
  };
  if(group)return <div className="make-page">
    <button className="make-link" onClick={()=>go("create")}><ArrowLeft size={16}/>Create</button>
    <h1>{group.label}</h1>
    {group.sections.map(section=><section key={section.title}>
      <h2>{section.title}</h2>
      <div className={examples[section.ids[0]]?"make-examples":"make-list"}>
        {section.ids.map(id=>row(id,true))}
      </div>
    </section>)}
    {group.kind==="edit"&&<button className="make-link" onClick={()=>go("techniques")}><SlidersHorizontal size={16}/>Browse editing techniques</button>}
    {group.kind==="video"&&<button className="make-link" onClick={()=>go("drops")}>See all video styles<ChevronRight size={15}/></button>}
    {group.kind==="graphics"&&<button className="make-link" onClick={()=>go("capture")}><ScanLine size={16}/>Capture app screens</button>}
  </div>;
  const searching=!!query.trim();
  return <div className="make-page make-below">
    <div className="make-heading">
      <h2>Or start from an example</h2>
      <div className="make-search"><Search size={16}/>
        <input type="search" aria-label="Find a task" placeholder="Find a task, e.g. podcast" value={query}
          onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
            if(e.key==="Escape")setQuery("");
            if(e.key==="Enter"&&!e.nativeEvent.isComposing&&results.length+tools.length===1)
              go(tools[0]?.route??workRoute(results[0].id));
          }}/>
        {query&&<button aria-label="Clear search" onClick={()=>setQuery("")}><X size={15}/></button>}
      </div>
    </div>
    {!searching&&<><Examples go={go}/><h2 className="make-browse-heading">More things to make</h2></>}
    {(!searching||!!tools.length)&&<div className="make-tools">
      {!searching&&groups.map(g=>{
        const Icon=categories[g.kind];
        return <button type="button" key={g.route} data-group={g.kind} onClick={()=>go(g.route)}>
          <Icon size={20}/><span><strong>{g.label}</strong><small>{g.hint}</small></span><ChevronRight size={15}/>
        </button>;
      })}
      {tools.map(t=><button key={t.route} onClick={()=>go(t.route)}>
        <t.icon size={20}/><span><strong>{t.label}</strong><small>{t.hint}</small></span><ChevronRight size={15}/>
      </button>)}
    </div>}
    {searching?<section><h2 role="status">{results.length? "Matching tasks":tools.length?"":"No matching tasks. Try a shorter search."}</h2>
      <div className="make-list">{results.map(t=>row(t.id))}</div></section>:<>
      {!!inspirations.length&&<section>
        <div className="make-sub"><h2>Start with a video style</h2><button className="make-link" onClick={()=>go("drops")}>View all<ChevronRight size={15}/></button></div>
        <div className="make-shelf">{inspirations.slice(0,6).map(item=><button key={item.id} onClick={()=>style(item)}>
          <ReelPreview poster={item.poster} video={item.preview}/><strong>{styleNames[styleKey(item)]||item.title}</strong>
        </button>)}</div>
      </section>}
    </>}
  </div>;
}
