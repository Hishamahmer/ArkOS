import { png, type CreativeBrand } from "./library";

export const sampleCount=60;
export interface Frame {index:number;time:number;preview:string}
export interface Walk {frames:Frame[]; picks:Frame[]; width:number;height:number; capture:(frame:Frame)=>Promise<ImageBitmap>;close:()=>void}
export const timeLabel=(f:Frame)=>Math.floor(f.time/60)+":"+(f.time%60).toFixed(2).padStart(5,"0");

async function waitFor(video:HTMLVideoElement, event:"loadeddata"|"seeked", signal:AbortSignal, begin:()=>void){
  signal.throwIfAborted();
  return new Promise<void>((resolve,reject)=>{
    const timer=window.setTimeout(fail,20000);
    function cleanup(){
      clearTimeout(timer);video.removeEventListener(event,ready);
      video.removeEventListener("error",fail);signal.removeEventListener("abort",fail);
    }
    function ready(){cleanup();resolve();}
    function fail(){cleanup();reject(new Error("Couldn’t read this recording. Try an H.264 MP4 or WebM."));}
    video.addEventListener(event,ready); video.addEventListener("error",fail);
    signal.addEventListener("abort",fail,{once:true});
    try{begin();}catch{fail();}
  });
}

function distance(a:Uint8ClampedArray,b:Uint8ClampedArray){
  let sum=0;
  for(let i=0;i<a.length;i+=4){
    const delta=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
    sum+=Math.min(1,delta/180);
  }
  return sum/(a.length/4);
}

// Prefer stationary UI around taps and avoid recommending every step of a scroll.
// A recommendation never removes a captured sample from the manual strip.
function highlights(frames:Frame[],fingerprints:Uint8ClampedArray[]){
  const n=frames.length;
  const diff=(i:number,j:number)=>distance(fingerprints[i],fingerprints[j]);
  const scores=frames.map((_,i)=>{
    const prev=diff(i,Math.max(i-1,0)),next=diff(i,Math.min(n-1,i+1));
    return {i,motion:prev+next,still:Math.max(prev,next)<.035};
  });
  const chosen:number[]=[];
  for(const {i,still} of scores.sort((a,b)=>a.motion-b.motion)){
    if(chosen.some(j=>Math.abs(i-j)<2||diff(i,j)<(still?.039:.13)))continue;
    chosen.push(i);
    if(chosen.length===12)break;
  }
  return chosen.sort((a,b)=>a-b).map(i=>frames[i]);
}

export async function sample(file:File,signal:AbortSignal,progress:(count:number)=>void,times?:number[]):Promise<Walk>{
  if(!/\.(mp4|webm|mov|m4v)$/i.test(file.name)&&!/^video\/(mp4|webm|quicktime)$/.test(file.type))
    throw new Error("Choose an MP4, WebM or MOV recording.");
  const v=document.createElement("video"),url=URL.createObjectURL(file);
  v.muted=true;v.preload="auto";v.playsInline=true;
  let closed=false;
  const close=()=>{
    if(closed)return;closed=true;v.pause();v.removeAttribute("src");v.load();URL.revokeObjectURL(url);
    signal.removeEventListener("abort",close);
  };
  signal.addEventListener("abort",close,{once:true});
  try{
    await waitFor(v,"loadeddata",signal,()=>{v.src=url;});
    // MediaRecorder WebMs can lack a duration until the final cluster is read.
    if(!Number.isFinite(v.duration))await waitFor(v,"seeked",signal,()=>{v.currentTime=1e9;});
    const {duration,videoWidth:width,videoHeight:height}=v;
    if(!(duration>0&&Number.isFinite(duration)&&width&&height))throw new Error("This recording has no playable video. Export it as an MP4 and try again.");
    if(width>8192||height>8192||width*height>24e6)throw new Error("Choose a recording under 24 megapixels per frame.");
    const seek=async(t:number)=>{
      signal.throwIfAborted();
      if(closed)throw new Error("Upload the recording again to continue.");
      if(Math.abs(v.currentTime-t)>.000001)await waitFor(v,"seeked",signal,()=>{v.currentTime=t;});
      signal.throwIfAborted();
    };
    const thumb=document.createElement("canvas"),k=Math.min(1,240/width,320/height);
    thumb.width=Math.max(1,Math.round(width*k));thumb.height=Math.max(1,Math.round(height*k));
    const paint=thumb.getContext("2d")!,small=document.createElement("canvas");small.width=40;small.height=64;
    const sig=small.getContext("2d",{willReadFrequently:true})!;
    const frames:Frame[]=[],fingerprints:Uint8ClampedArray[]=[];
    for(let index=0;index<(times?.length??sampleCount);index++){
      const time=times?Math.min(times[index],Math.max(0,duration-.001)):(duration-Math.min(.02,duration/120))*index/(sampleCount-1);
      await seek(time);
      paint.drawImage(v,0,0,thumb.width,thumb.height);sig.drawImage(thumb,0,0,40,64);
      fingerprints.push(sig.getImageData(0,0,40,64).data);
      frames.push({time,index,preview:thumb.toDataURL("image/jpeg",.86)});progress(index+1);
    }
    return {frames,picks:highlights(frames,fingerprints),width,height,close,capture:async f=>{
      await seek(f.time);
      // Decode from the original again. Only thumbnails and this active frame are held in memory.
      const c=document.createElement("canvas");c.width=width;c.height=height;
      c.getContext("2d")!.drawImage(v,0,0,width,height);
      return createImageBitmap(c);
    }};
  }catch(e){close();throw e;}
}

export async function analysisCopy(src:ImageBitmap){
  const c=document.createElement("canvas"),k=Math.min(1,1152/Math.max(src.width,src.height));
  c.width=Math.max(1,Math.round(src.width*k));c.height=Math.max(1,Math.round(src.height*k));
  c.getContext("2d")!.drawImage(src,0,0,c.width,c.height);
  return png(c);
}

export function showcase(src:ImageBitmap,kit?:CreativeBrand,background?:ImageBitmap){
  const c=document.createElement("canvas");
  const portrait=src.height>=src.width,w=c.width=portrait?1080:1920,h=c.height=portrait?1920:1080;
  const g=c.getContext("2d")!,primary=kit?.primary||"#15161b",accent=kit?.accent||"#96a4c0";
  if(background){
    const f=Math.max(w/background.width,h/background.height);
    g.drawImage(background,(w-background.width*f)/2,(h-background.height*f)/2,background.width*f,background.height*f);
  }else{
    g.fillStyle=primary;g.fillRect(0,0,w,h);
    const light=g.createRadialGradient(w*.18,h*.18,0,w*.18,h*.18,Math.max(w,h)*.71);
    light.addColorStop(0,accent+"a6");light.addColorStop(1,accent+"00");g.fillStyle=light;g.fillRect(0,0,w,h);
    const floor=g.createLinearGradient(0,h*.64,0,h);
    floor.addColorStop(0,"#00000000");floor.addColorStop(1,"#00000066");g.fillStyle=floor;g.fillRect(0,0,w,h);
  }
  const k=Math.min(.84*w/src.width,.84*h/src.height);
  const iw=Math.round(src.width*k),ih=Math.round(src.height*k),x=Math.round((w-iw)/2),y=Math.round((h-ih)/2);
  g.save();g.shadowColor="#00000077";g.shadowBlur=76;g.shadowOffsetY=42;
  g.fillStyle="#101116";g.strokeStyle="#e7e8eeaa";g.lineWidth=3;
  g.beginPath();g.roundRect(x-18,y-18,iw+36,ih+36,21);g.fill();g.stroke();g.restore();
  // The generated layer stays underneath the complete frame. Never paint over the app.
  g.imageSmoothingQuality="high";g.drawImage(src,x,y,iw,ih);
  return c;
}
