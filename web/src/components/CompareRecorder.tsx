import {useEffect, useRef, useState} from "react";
import {Circle, Download, Square} from "lucide-react";

export function duration(ms:number) {
  const sec=Math.floor(Math.max(0,ms)/1000);
  return Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0");
}

// Keep captures on the user's device. No camera, microphone or recording upload.
export function CompareRecorder({error}:{error:(s:string)=>void}) {
  const active=useRef<MediaRecorder|null>(null);
  const mounted=useRef(false);
  const last=useRef("");
  const [busy,busySet]=useState(false);
  const [since,startTime]=useState(0);
  const [now,tick]=useState(0);
  const [saved,save]=useState<{url:string;name:string}>();
  useEffect(()=>{
    mounted.current=true;
    const guard=(e:BeforeUnloadEvent)=>{
      if(active.current){e.preventDefault();e.returnValue=true;}
    };
    window.addEventListener("beforeunload",guard);
    return ()=>{
      mounted.current=false;
      window.removeEventListener("beforeunload",guard);
      if(active.current?.state==="recording")active.current.stop();
      if(last.current)URL.revokeObjectURL(last.current);
    };
  },[]);
  useEffect(()=>{
    if(!since)return;
    const timer=setInterval(()=>tick(Date.now()),500);
    return ()=>clearInterval(timer);
  },[since]);
  async function record(){
    if(active.current){
      if(active.current.state==="recording"){busySet(true);active.current.stop();}
      return;
    }
    error("");
    if(!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder){
      error("Window capture is unavailable here. Use your desktop recorder to capture ArkOS.");
      return;
    }
    busySet(true);
    let stream:MediaStream|undefined;
    try{
      stream=await navigator.mediaDevices.getDisplayMedia({
        video:{frameRate:{ideal:30,max:30},displaySurface:"window"},audio:false,
      });
      const screen=stream;
      if(!mounted.current){screen.getTracks().forEach(t=>t.stop());return;}
      const mimeType=["video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
      if(!mimeType)throw Error("Unsupported format");
      const recorder=new MediaRecorder(screen,{mimeType,videoBitsPerSecond:8_000_000});
      const chunks:Blob[]=[];
      const time=Date.now();
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      recorder.onerror=()=>error("Recording was interrupted. Any captured portion will be saved.");
      recorder.onstop=()=>{
        screen.getTracks().forEach(t=>t.stop());
        active.current=null;
        startTime(0);busySet(false);
        if(!chunks.length){error("The recorder returned no video. Try choosing the ArkOS window again.");return;}
        const url=URL.createObjectURL(new Blob(chunks,{type:"video/webm"}));
        const name="ArkOS-Compare-"+new Date(time).toISOString().slice(0,19).replaceAll(":","-")+".webm";
        if(last.current)URL.revokeObjectURL(last.current);
        last.current=url;
        if(mounted.current)save({url,name});
        else setTimeout(()=>URL.revokeObjectURL(url),60000);
        const link=document.createElement("a");
        link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
      };
      screen.getVideoTracks()[0].onended=()=>{if(recorder.state==="recording")recorder.stop();};
      recorder.start(2000);
      active.current=recorder;
      tick(time);startTime(time);
    }catch(e){
      stream?.getTracks().forEach(t=>t.stop());
      error(e instanceof DOMException && e.name==="NotAllowedError"
        ?"Recording cancelled. Select the ArkOS window when you’re ready."
        :"Couldn’t capture this window. Use your desktop recorder or open ArkOS in a compatible browser.");
    }finally{busySet(false);}
  }
  return <>
    {saved&&!since&&<a className="cmp-action cmp-download" download={saved.name} href={saved.url} aria-label="Save recording again" title="Save the last WebM recording again"><Download size={16}/><span>Save again</span></a>}
    <button type="button" className="cmp-action cmp-record" aria-pressed={!!since} disabled={busy} onClick={()=>void record()}
      title={since?"Stop and save the recording":"Record the ArkOS window as a silent WebM on this device"}>
      {since?<Square size={12} fill="currentColor"/>:<Circle size={11} fill="currentColor"/>}
      {since?"Stop recording "+duration(now-since):"Record"}
    </button>
  </>;
}
