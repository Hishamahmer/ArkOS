export const kinds = ["Screen","Logo","Button","Card","Icon","Other"] as const;
export type AssetKind = typeof kinds[number];
export interface Asset {
  id:string; name:string; brand:string; kind:AssetKind;
  width:number; height:number; created:string; archived:number;
}
export interface Box { x:number; y:number; w:number; h:number }
export interface CreativeBrand {
  id:string; name:string; website:string; message:string; product:string; audience:string; proof:string;
  cta:string; tone:string; motion:string; font:string; primary:string; accent:string; logoId:string; productId:string;
}
export const blankBrand=():CreativeBrand=>({id:"",name:"",website:"",message:"",product:"",audience:"",proof:"",
  cta:"",tone:"",motion:"",font:"Inter",primary:"#4f46e5",accent:"#bef264",logoId:"",productId:""});
export interface Beat {role:string;caption:string;visual:string;camera:string;showProduct:boolean}
export interface Settings {
  saas?:import("../../../server/src/saas").SaaSOptions;
  kit?:CreativeBrand; beats?:Record<string,Partial<Beat>>;
  timeline?:{duration:number;candidates:number[];width:number;height:number};
  version:1; recipe:string; brand:string; assetId:string; lines:string; detail:string;
  /** The frame picked in the chat for a film. Without it the template decides. */
  shape?:"9:16"|"4:5"|"1:1"|"16:9";
  color:string; ratio:"9:16"|"1:1"|"4:5"; position:"top"|"center"|"bottom"; size:number;
}
export interface TakeReview {
  report:{info:{width:number;height:number;seconds:number;fps:number;audio:boolean};machine_verdict:string;
    checks:Record<string,{state:string;detail:string}>;settle_frame:number|null};
  sheets:{key:string;src:string}[];
}
export interface Preset { id:string; name:string; created:string; settings:Settings }
export const message=(e:unknown)=>e instanceof Error?e.message:"Could not finish. Try again.";
export function libraryFor(email:string){
  const profile=crypto.subtle.digest("SHA-256",new TextEncoder().encode(email.trim().toLowerCase()))
    .then(d=> Array.from(new Uint8Array(d), n=>n.toString(16).padStart(2,"0")).join(""));
  async function call<T>(path:string,init:RequestInit={},binary=false):Promise<T>{
    const headers=new Headers(init.headers);
    headers.set("X-Arkos-Profile",await profile);
    const response=await fetch("/api/template-studio/"+path,{...init,headers,cache:"no-store"});
    if(!response.ok){
      const err=await response.json().catch(()=>null);
      throw new Error(err?.error || "Studio request failed ("+response.status+").");
    }
    return binary?await response.blob() as T:response.json();
  }
  const json=(method:string,data:unknown)=>({method,headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  return {
    production:(key:string)=>call<{title:string;style:string;files:string[];checks:string[];recipe:string}>("production/"+encodeURIComponent(key)),
    prepare:(body:FormData)=>call<{id:string;folder:string;title:string;count:number;format:string}>("production",{method:"POST",body}),
    connections:(refresh=false)=>call<{readers:string[];images:string[]}>("walkthrough/connections"+(refresh?"?refresh=1":"")),
    suggest:(reader:string,body:Blob)=>call<{screen:string;regions:(Box&{name:string;kind:AssetKind})[]}>(
      "walkthrough/regions?"+new URLSearchParams({reader}),{method:"POST",body,headers:{"Content-Type":"image/png","X-Arkos-Approve":"regions"}}),
    backdrop:(reader:string,model:string,primary:string,accent:string)=>call<Blob>("walkthrough/background?"+new URLSearchParams({reader}),{
      method:"POST",body:JSON.stringify({model,primary,accent}),headers:{"Content-Type":"application/json","X-Arkos-Approve":"background"}},true),
    brands:()=>call<CreativeBrand[]>("brands"),
    saveBrand:(kit:CreativeBrand)=>call<CreativeBrand>("brands",json("POST",kit)),
    remake:(body:FormData)=>call<Blob>("remake",{method:"POST",body},true),
    checker:()=>call<Blob>("asmr/checker",{},true),
    review:(body:File)=>call<TakeReview>("asmr/review",{method:"POST",body,headers:{"Content-Type":"video/mp4"}}),
    assets:()=>call<Asset[]>("assets"),
    scanApp:(file:File,signal:AbortSignal)=>call<{frames:number;fps:number;ticks:number[];focus:({x:number;y:number}|null)[]}>("saas/scan",{
      method:"POST",body:file,signal,headers:{"Content-Type":/\.webm$/i.test(file.name)?"video/webm":/\.mov$/i.test(file.name)?"video/quicktime":"video/mp4"}}),
    asset:(id:string)=>call<Blob>("assets/"+encodeURIComponent(id),{},true),
    save:(name:string,brand:string,kind:AssetKind,body:Blob)=>call<Asset>("assets?"+new URLSearchParams({name,brand,kind}),{method:"POST",body}),
    archive:(id:string,archived:boolean)=>call("assets/"+encodeURIComponent(id),json("PATCH",{archived})),
    presets:(pid:string)=>call<Preset[]>("presets/"+encodeURIComponent(pid)),
    preset:(pid:string,name:string,settings:Settings)=>call<Preset>("presets/"+encodeURIComponent(pid),json("POST",{name,settings})),
    overlay:(s:Settings,body:File)=>call<Blob>("overlay/"+encodeURIComponent(s.assetId)+"?position="+s.position+"&width="+s.size,
      {method:"POST",body,headers:{"Content-Type":body.type}},true),
  };
}
export type Library=ReturnType<typeof libraryFor>;
export const slug=(s:string)=>s.normalize("NFKD").replace(/[^a-zA-Z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60).toLowerCase()||"asset";
export function saveFile(blob:Blob,name:string){
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export async function imageFrom(b:Blob){
  const img=await createImageBitmap(b);
  if(img.width>8192||img.height>8192||img.width*img.height>24e6){img.close();throw new Error("Choose a image under 24 megapixels and 8192 px per side.");}
  return img;
}
export async function png(canvas:HTMLCanvasElement){
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Image export failed.")),"image/png"));
}
export function crop(src:ImageBitmap,b:Box,radius=0){
  const out=document.createElement("canvas");out.width=b.w;out.height=b.h;
  const ctx=out.getContext("2d")!;
  if(radius){ctx.beginPath();ctx.roundRect(0,0,b.w,b.h,Math.min(radius,b.h/2,b.w/2));ctx.clip();}
  ctx.drawImage(src,b.x,b.y,b.w,b.h,0,0,b.w,b.h);
  return out;
}

// Connected components against each row's border color. Only the detector uses
// a reduced copy. Crops always keep the original image's pixel coordinates.
export function detectRegions(src:ImageBitmap):Box[]{
  const scale=Math.min(1,450/src.width,900/src.height),canvas=document.createElement("canvas");
  const w=canvas.width=Math.max(1,Math.round(src.width*scale)),h=canvas.height=Math.max(1,Math.round(src.height*scale));
  const c=canvas.getContext("2d",{willReadFrequently:true})!;
  c.drawImage(src,0,0,w,h);
  const pixels=c.getImageData(0,0,w,h).data,bits=new Uint8Array(w*h);
  for(let y=0;y<h;y++){
    const ref=4*(y*w+Math.min(3,Math.floor(w/10)));
    for(let x=0;x<w;x++){
      const i=y*w+x,k=4*i;
      if(Math.abs(pixels[k]-pixels[ref])+Math.abs(pixels[k+1]-pixels[ref+1])+Math.abs(pixels[k+2]-pixels[ref+2])>66 && pixels[k+3]>80)bits[i]=1;
    }
  }
  const q=new Int32Array(w*h),boxes:Box[]=[];
  for(let i=0;i<bits.length;i++){
    if(!bits[i])continue;
    q[0]=i;bits[i]=0;
    let n=1,x1=w,x2=0,y1=h,y2=0;
    for(let j=0;j<n;j++){
      const p=q[j],x=p%w,y=Math.floor(p/w);
      x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);
      for(const z of [p-w,p+w,x>0?p-1:-1,x+1<w?p+1:-1]){
        if(bits[z]){bits[z]=0;q[n++]=z;}
      }
    }
    const dx=x2-x1+1,dy=y2-y1+1;
    if(dx<w*.075||dy<Math.max(8,h*.018)||dx*dy>w*h*.8||n<dx*dy*.25)continue;
    const x=Math.round(x1*src.width/w),y=Math.round(y1*src.height/h);
    boxes.push({x,y,w:Math.round((x2+1)*src.width/w)-x,h:Math.round((y2+1)*src.height/h)-y});
  }
  return boxes.sort((a,b)=>b.w*b.h-a.w*a.h).slice(0,12).sort((a,b)=>a.y-b.y);
}
