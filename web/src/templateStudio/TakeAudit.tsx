import { useRef, useState } from "react";
import { ArrowDownToLine, ScanLine } from "lucide-react";
import { message, saveFile, type Library, type TakeReview } from "./library";
import { useBlobUrl } from "./assets";
import { Archive, json } from "./outputs";

const captions:Record<string,string>={sheet:"Every half second",change:"Biggest change",tail:"Last two seconds"};
export function TakeAudit({lib,run}:{lib:Library;run:(label:string,fn:()=>Promise<void>)=>Promise<void>}){
  const [take,setTake]=useState<File>(),[review,setReview]=useState<TakeReview>(),[note,setNote]=useState("");
  const [verdict,setVerdict]=useState("Pending review"),[error,setError]=useState(""),[frame,setFrame]=useState("");
  const src=useBlobUrl(take),input=useRef<HTMLInputElement>(null),player=useRef<HTMLVideoElement>(null);
  const report=review?.report;
  function select(file?:File){
    setError("");setReview(undefined);setNote("");setFrame("");setVerdict("Pending review");setTake(undefined);
    if(!file)return;
    if(file.type!=="video/mp4"||file.size>40*1024*1024){setError("Select an MP4 up to 40 MB.");return;}
    setTake(file);
  }
  async function exportReview(){
    if(!review||!report)return;
    const pack=new Archive();
    for(const sheet of review.sheets){
      const bytes=Uint8Array.from(atob(sheet.src.split(",")[1]),c=>c.charCodeAt(0));
      await pack.add(sheet.key+".jpg",new Blob([bytes],{type:"image/jpeg"}));
    }
    await pack.add("audit.json",json({...report,review:{decision:verdict,frame:frame===""?null:Number(frame),notes:note}}));
    saveFile(pack.finish(),"take-review.zip");
  }
  const max=report?Math.max(0,Math.round(report.info.seconds*report.info.fps)-1):0;
  const frameValid=frame!==""&&Number.isInteger(+frame)&&+frame>=0&&+frame<=max;
  return <section className="ts-panel ts-stack ts-review">
    <div className="ts-row ts-wrap"><h2>Review a take</h2><span className="ts-tag">Local check</span></div>
    <p>Already have an opening? Check the cut, sound track and final hold before building gameplay. Your video stays on this device.</p>
    <div className="ts-row ts-wrap">
      <input ref={input} type="file" hidden accept="video/mp4" aria-label="ASMR take" onChange={e=>{select(e.target.files?.[0]);e.target.value="";}}/>
      <button onClick={()=>input.current?.click()}>{take?"Change take":"Choose a take"}</button>
      <button className="ts-action" disabled={!take} onClick={()=>run("Checking take…",async()=>{
        setError("");
        try{
          const data=await lib.review(take!);setReview(data);
          setFrame(data.report.settle_frame==null?"":String(data.report.settle_frame));
          setVerdict("Pending review");
        }catch(e){setError(message(e));}
      })}><ScanLine size={15}/>Run checks</button>
      <small>{take?.name||"MP4 · 1–12 seconds · up to 1080p / 40 MB"}</small>
    </div>
    {error&&<p role="alert">{error}</p>}
    {take&&<div className="ts-layout">
      <video ref={player} className="ts-take" controls playsInline src={src}/>
      <div className="ts-stack">{report?<><strong>Machine review · {report.machine_verdict}</strong>
        {Object.entries(report.checks).map(([key,result])=><div key={key}>
          <strong>{key} · {result.state}</strong><small>{result.detail}</small></div>)}
        <small>Check the movement and sound yourself before accepting a take.</small>
      </>:<p>The checker measures format, cuts, bands, stutter and end motion. It also prepares close-ups for visual review.</p>}</div>
    </div>}
    {report&&review&&<>
      <small>Scroll each strip horizontally to see every frame. Review the final hold at full size in the player.</small>
      {review.sheets.map(sheet=><details key={sheet.key} open={sheet.key==="tail"}>
        <summary>{captions[sheet.key]}</summary>
        <div className="ts-strip"><img src={sheet.src} alt={captions[sheet.key]}/></div>
      </details>)}
      <div className="ts-row ts-bottom ts-wrap">
        <label>Handoff frame<input type="number" min={0} max={max} value={frame} onChange={e=>setFrame(e.target.value)}/></label>
        <button disabled={!frameValid} onClick={()=>{if(player.current){player.current.pause();player.current.currentTime=(+frame+.2)/report.info.fps;}}}>Show frame</button>
        <label>Decision<select aria-label="Decision" value={verdict} onChange={e=>setVerdict(e.target.value)}>
          {["Pending review","Use","Repair","Retake"].map(v=><option key={v}>{v}</option>)}</select></label>
      </div>
      <label>Review notes<textarea rows={2} maxLength={3000} placeholder="What should stay or change in the next take?" value={note} onChange={e=>setNote(e.target.value)}/></label>
      <div><button disabled={(!frameValid&&frame!=="")||(!frameValid&&verdict==="Use")} onClick={()=>run("Packaging review…",exportReview)}><ArrowDownToLine size={16}/>Download review</button></div>
    </>}
  </section>;
}
