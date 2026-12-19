import { useState } from "react";
import { Plus, Palette } from "lucide-react";
import type { BrandKit } from "../types";
import { blankBrand, type Asset, type Library, type CreativeBrand } from "./library";
import { useAsset, useBlobUrl } from "./assets";

export function fromLibrary(b:BrandKit):CreativeBrand{
  const kit={...blankBrand(),name:b.name,message:b.tagline,website:b.website,tone:b.voice_tone,motion:b.motion_notes};
  try{
    const colors=JSON.parse(b.colors_json);
    for(const [key,i] of [["primary",0],["accent",1]] as const){
      const c=colors.find((x:{role?:string})=>x.role===key)||colors[i],hex=typeof c==="string"?c:c?.hex;
      if(/^#[a-f0-9]{6}$/i.test(hex))kit[key]=hex;
    }
    kit.font=String(JSON.parse(b.fonts_json)?.display||"Inter").slice(0,80);
  }catch{ /* Retain the default palette for older kits with missing fields. */ }
  return kit;
}
export function BrandKits({standalone,lib,kits,legacy,assets,save,kit,set,choose}:{standalone?:boolean;lib:Library;kits:CreativeBrand[];legacy:BrandKit[];assets:Asset[];
  save:()=>void;kit:CreativeBrand;set:(b:CreativeBrand)=>void;choose:(k:"logoId"|"productId")=>void}){
  const [copy,setCopy]=useState("");
  const logo=useBlobUrl(useAsset(lib,kit.logoId).blob),product=useBlobUrl(useAsset(lib,kit.productId).blob);
  const field=(key:keyof CreativeBrand,label:string,limit:number,hint:string,multi=false)=>{
    const props={value:kit[key],placeholder:hint,maxLength:limit};
    return <label>{label}{multi?<textarea {...props} rows={3} onChange={e=>set({...kit,[key]:e.target.value})}/>:
      <input {...props} onChange={e=>set({...kit,[key]:e.target.value})}/>}</label>;
  };
  const pick=(key:"logoId"|"productId",label:string)=><div className="ts-row ts-bottom">
    <label>{label}<select aria-label={label} value={kit[key]} onChange={e=>set({...kit,[key]:e.target.value})}>
      <option value="">None</option>
      {kit[key]&&!assets.some(a=>a.id===kit[key])&&<option value={kit[key]}>Unavailable · select again</option>}
      {assets.map(a=><option value={a.id} key={a.id}>{[a.brand,a.name].filter(Boolean).join(" / ")}</option>)}
    </select></label><button onClick={()=>choose(key)}><Plus size={14}/>Add image</button>
  </div>;
  return <div className="ts-stack">
    <div className="ts-row ts-wrap ts-bottom">
      {kits.length>0&&<label>Saved brands<select aria-label="Saved brands" value={kit.id} onChange={e=>set(kits.find(k=>k.id===e.target.value)||blankBrand())}>
        <option value="">New brand</option>{kits.map(k=><option value={k.id} key={k.id}>{k.name}</option>)}</select></label>}
      {legacy.length>0&&<label>Copy project guidelines<select aria-label="Copy project guidelines" value={copy} onChange={e=>{
        const b=legacy.find(v=>v.id===e.target.value);if(b)set(fromLibrary(b));setCopy("");
      }}><option value="">Choose a kit…</option>{legacy.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
      {kit.id&&<button onClick={()=>set(blankBrand())}><Plus size={15}/>New brand</button>}
    </div>
    <div className="ts-layout">
      <section className="ts-panel ts-stack">
        <h2>What your brand says</h2>
        <div className="ts-row">{field("name","Brand name",60,"Brand or product")}{field("website","Website",240,"example.com")}</div>
        {field("message","Main message",180,"What changes for your customer?")}
        {field("cta","Call to action",80,"Start a trial")}
        <details><summary>Audience, product and writing style</summary><div className="ts-stack">
        {field("product","About your product",1100,"What it does, what makes it different and how it works",true)}
        {field("audience","Audience",300,"Who is watching?")}
        {field("proof","Approved claims and evidence",600,"Only include claims you can support",true)}
        {field("tone","Tone of voice",500,"How should the message sound?")}
        {field("motion","Motion direction",500,"Camera, beat, transitions and type treatment")}
        </div></details>
      </section>
      <div className="ts-stack">
        <section className="ts-panel ts-stack">
          <div className="ts-row"><Palette size={18}/><h2>Visual identity</h2></div>
          <div className="ts-brand-sample" style={{background:kit.primary}}>
            {logo&&<img src={logo} alt="Logo"/>}
            <strong>{kit.name||"Your brand"}</strong>
            <span>{kit.message||"Your main message"}</span>
            <i style={{background:kit.accent}}/>
            {product&&<img src={product} alt="Product preview"/>}
          </div>
          <div className="ts-row">
            {(["primary","accent"] as const).map(key=><label key={key}>{key==="primary"?"Primary":"Accent"} · {kit[key]}
              <input type="color" aria-label={key} value={kit[key]} onChange={e=>set({...kit,[key]:e.target.value})}/></label>)}
          </div>
          {field("font","Display font",80,"Inter")}
          {pick("logoId","Brand logo")}{pick("productId","Product image or screenshot")}
        </section>
      </div>
    </div>
    <div className="ts-row ts-wrap">
      <small>Use this brand across projects. Only the name is required.</small>
      <button className="ts-action ts-right" disabled={!kit.name.trim()} onClick={save}>{standalone?(kit.id?"Update brand":"Save brand"):kit.id?"Update & use kit":"Save & use kit"}</button>
    </div>
  </div>;
}
