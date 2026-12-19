import {useEffect,useRef,useState} from "react";
import {ArrowRight,Download,Expand,Play,X} from "lucide-react";
import type {PageRoute} from "../types";
import {ReelPreview} from "../components/ReelPreview";
import {workRoute} from "../templateStudio/WorkflowPicker";
import {demoStage} from "../../../server/src/saasStage";
import {saveFile} from "../templateStudio/library";
import {runningApp} from "./exampleScreens";

const samples=[
  {id:"saas",name:"App demo ads",summary:"Use a screen recording to make 11 versions of an ad with AI.",
    supply:"A recording of your app and a sentence about the feature.",
    get:"ArkOS picks out screens and builds an editable demo. A connected AI tool can make 11 versions of the ad. Each starts differently and keeps the same demo and ending.",
    caption:"This preview shows the demo portion only, using a sample running app.",
    action:"Use my recording"},
  {id:"white",name:"Animated explainer",summary:"Turn a topic into an AI video with moving text and objects.",
    supply:"A topic, such as why a camera lens goes out of focus.",
    get:"ArkOS gives your connected AI tool a reference video, editable project files and editing instructions to make a new reel about your topic.",
    caption:"Style reference from the ArkOS library.",
    action:"Use this style"},
  {id:"overlay",name:"Branded video",summary:"Put a logo or screenshot on a clip and export an MP4.",
    supply:"An MP4 or WebM up to 60 seconds and a logo or screenshot.",
    get:"Place and resize the image, then export a finished MP4 on this device. No AI connection needed.",
    caption:"Placement example. Switch the logo off to see the original clip.",
    action:"Brand my video"},
  {id:"phone",name:"App promo graphic",summary:"Turn a screenshot and headline into a downloadable PNG.",
    supply:"One app screenshot and a headline.",
    get:"ArkOS frames the screenshot in a phone and adds your text and colors. Download the PNG without connecting an AI tool.",
    caption:"Created in ArkOS with a sample running app.",
    action:"Use my screenshot"},
] as const;
type Sample=typeof samples[number];
type Results=Awaited<ReturnType<typeof runningApp>>;

function OrbitMark(){
  return <span className="orbit-mark" aria-hidden="true">
    <svg viewBox="0 0 20 20" width="15" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="10" cy="10" r="6"/><ellipse cx="10" cy="10" rx="10" ry="2.8" transform="rotate(-33 10 10)"/>
    </svg>ORBIT
  </span>;
}

function Media({item,frames,poster,failed,open,logo=true}:{
  item:Sample;frames?:string[];poster:string;failed:boolean;open?:boolean;logo?:boolean;
}){
  const {id}=item;
  if(id==="white"||id==="overlay"){
    const base="/showcase/"+(id==="white"?"cut-the-rest":"artemis-ii")+"/";
    return <>{open?<video muted autoPlay={!document.documentElement.hasAttribute("data-reduce-motion")&&!matchMedia("(prefers-reduced-motion:reduce)").matches} aria-label={item.name+" example"} controls playsInline preload="metadata"
        poster={base+"poster.jpg"} src={base+"preview.mp4"}/>:
        <ReelPreview poster={base+"poster.jpg"} video={base+"preview.mp4"}/>}
      {id==="overlay"&&logo&&<OrbitMark/>}</>;
  }
  if(failed)return <span className="art-status">Example unavailable</span>;
  if(!frames||!poster)return <span className="art-status">Loading example...</span>;
  if(id==="phone")return <img src={poster} className="example-poster" alt="Every mile counts, a promotional graphic for a running app"/>;
  return open?<Demo frames={frames}/>:<div className="app-stack" aria-hidden="true">
    <img src={frames[1]} alt=""/><img src={frames[0]} alt=""/>
  </div>;
}

function Demo({frames}:{frames:string[]}){
  // Use the editor's own demo player with local, fixed sample screens.
  const [doc]=useState(()=>demoStage([{focus:{x:.49,y:.34}},{focus:{x:.5,y:.3}},{focus:{x:.5,y:.67}}],"9:16",15,"#589e75",frames));
  const [poster,setPoster]=useState(()=>document.documentElement.hasAttribute("data-reduce-motion")&&!matchMedia("(prefers-reduced-motion:reduce)").matches);
  if(poster)return <button type="button" className="app-stack" onClick={()=>setPoster(false)} aria-label="Play sample demo">
    <img src={frames[1]} alt=""/><img src={frames[0]} alt=""/><span className="preview-label"><Play size={14}/>Play</span>
  </button>;
  return <iframe sandbox="allow-scripts" title="Example app demo" srcDoc={doc}/>;
}

export function Examples({go}:{go:(page:PageRoute)=>void}){
  const [data,setData]=useState<Results>();
  const [failed,setFailed]=useState(false);
  const [poster,setPoster]=useState("");
  const [selected,select]=useState<Sample>();
  const [logo,showLogo]=useState(true);
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    let url="",alive=true;
    void runningApp().then(value=>{
      if(alive){url=URL.createObjectURL(value.poster);setPoster(url);setData(value);}
    }).catch(()=>{if(alive)setFailed(true);});
    return ()=>{alive=false;if(url)URL.revokeObjectURL(url);};
  },[]);
  useEffect(()=>{
    if(selected&&!dialog.current?.open)dialog.current?.showModal();
  },[selected]);
  const media={poster,failed,frames:data?.frames};
  return <>
    <div className="examples-grid">
      {samples.map(item=><article key={item.id}>
        <button type="button" data-example={item.id} className="example-preview" aria-label={"Preview "+item.name}
          aria-haspopup="dialog" onClick={()=>{showLogo(true);select(item);}}>
          <span className={"example-art example-"+item.id}>
            <Media item={item} {...media}/>
            <span className="preview-label">{item.id==="phone"?<Expand size={13}/>:<Play size={12} fill="currentColor"/>}Preview</span>
          </span>
        </button>
        <h2>{item.name}</h2><p>{item.summary}</p>
        <button type="button" className="example-start" onClick={()=>go(workRoute(item.id))}>
          {item.action}<ArrowRight size={14}/>
        </button>
      </article>)}
    </div>
    <dialog ref={dialog} className="example-dialog" aria-labelledby="example-title"
      onClose={()=>select(undefined)} onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}>
      {selected&&<div className="example-detail">
        <button type="button" className="example-close" aria-label="Close example" onClick={()=>dialog.current?.close()}><X size={18}/></button>
        <div className={"example-player example-"+selected.id}>
          <Media item={selected} {...media} logo={logo} open/>
        </div>
        <div className="example-info">
          <h2 id="example-title">{selected.name}</h2>
          <h3>What you provide</h3><p>{selected.supply}</p>
          <h3>What you get</h3><p>{selected.get}</p>
          <small>{selected.caption}</small>
          {selected.id==="overlay"&&<label><input type="checkbox" checked={logo} onChange={e=>showLogo(e.target.checked)}/>Show sample logo</label>}
          <div className="example-actions">
            <button type="button" className="example-go" onClick={()=>{dialog.current?.close();go(workRoute(selected.id));}}>
              {selected.action}<ArrowRight size={15}/>
            </button>
            {selected.id==="phone"&&data&&<button type="button" onClick={()=>saveFile(data.poster,"running-app-example.png")}>
              <Download size={15}/>Download sample PNG
            </button>}
          </div>
        </div>
      </div>}
    </dialog>
  </>;
}
