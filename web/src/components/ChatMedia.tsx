import {useEffect, useRef, useState} from "react";
import {Download,Expand,FileText,FolderOpen,Paperclip,Play,X} from "lucide-react";
import "./chat-media.css";

export type FileRef={name:string;kind?:string;path?:string;mime?:string;url?:string};
export type Scope={project:string|null;root?:string;folder?:string};
const video=/\.(mp4|webm|m4v|mov|ogv)$/i;
const image=/\.(png|jpeg|jpg|webp|gif|avif|bmp)$/i;

export function projectFile(scope:Scope,raw:string){
  if(!scope.project||!raw)return;
  let rel=raw.trim().replaceAll("\\","/");
  const root=scope.root?.replaceAll("\\","/").replace(/\/+$/,"");
  const prefix="/api/projects/"+encodeURIComponent(scope.project)+"/raw?path=";
  const absolute=rel.startsWith(prefix);
  if(absolute)rel=rel.slice(prefix.length);
  try{rel=decodeURIComponent(rel);}catch{return;}
  rel=rel.replace(/^file:\/\/\/(?=[a-z]:)/i,"").replace(/^file:\/\//i,"").replaceAll("\\","/");
  const rooted=root&&rel.toLowerCase().startsWith(root.toLowerCase()+"/");
  if(rooted)rel=rel.slice(root.length+1);
  rel=rel.replace(/^\.\/+/,"");
  if(!absolute&&!rooted&&scope.folder&&!rel.startsWith("Productions/"))rel=scope.folder+"/"+rel;
  if(!rel||rel.length>1200||/[<>"|?*:\u0000-\u001f]/.test(rel)||rel.split("/").some(p=>!p||p.startsWith(".")))return;
  const kind=video.test(rel)?"video":image.test(rel)?"image":undefined;
  if(!kind&&!/\.(?:md|txt|json|csv|pdf|srt|wav|mp3|zip|vvideo|vdesign|vdaw)$/i.test(rel))return;
  return {name:rel.split("/").at(-1)!,path:rel,kind,url:prefix+encodeURIComponent(rel)};
}

// Only local files owned by this project can create previews. Never fetch model-provided remote images.
const links=/!?\[([^\]\n]+)\]\((<[^>\n]+>|(?:[^()\n]|\([^()\n]*\))+)\)/g;
export function localLinks(line:string,scope:Scope){
  const items:{text:string;file?:ReturnType<typeof projectFile>;web?:string}[]=[];
  let end=0;
  for(const m of line.matchAll(links)){
    const file=projectFile(scope,m[2].replace(/^<|>$/g,""));
    let web:string|undefined;
    if(!file&&!m[0].startsWith("!")&&/^https?:\/\/[^\s<>]+$/i.test(m[2])){
      try{const u=new URL(m[2]);if(!u.username&&!u.password)web=u.href;}catch{ /* Render as plain text. */ }
    }
    if(!file&&!web)continue;
    if(m.index>end)items.push({text:line.slice(end,m.index)});
    items.push({text:m[1],file,web});
    end=m.index+m[0].length;
  }
  if(end<line.length)items.push({text:line.slice(end)});
  return items;
}
export function messageFiles(scope:Scope,files:FileRef[],text:string){
  const list=new Map<string,FileRef>();
  for(const file of files){
    const ref=projectFile({project:scope.project,root:scope.root},file.path||file.url||"");
    list.set(ref?.url||file.name,ref?{...ref,name:file.name}:{name:file.name,kind:file.kind==='production'?'production':undefined});
  }
  if(text){
    for(const item of localLinks(text,scope)){
      if(item.file?.kind&&!list.has(item.file.url))list.set(item.file.url,item.file);
    }
    for(const m of text.matchAll(/\x60([^\x60\n]+)\x60|(?:^|\s)((?:\.\/)?(?:exports|outputs|uploads)\/[^\s\x60<>)]*?\.(?:mp4|webm|mov|m4v|jpg|jpeg|png|webp|avif|gif))(?=\s|$|[.,)])/gim)){
      const token=m[1]||m[2];
      if(!/[\\/]/.test(token))continue;
      const file=projectFile(scope,token);
      if(file?.kind&&!list.has(file.url))list.set(file.url,file);
    }
  }
  return [...list.values()];
}

function MediaItem({file,small,remove}:{file:FileRef;small:boolean;remove?:()=>void}){
  const [failed,fail]=useState(false);
  const ref=useRef<HTMLDialogElement>(null);
  const player=useRef<HTMLVideoElement>(null);
  const isVideo=file.kind==="video";
  const supported=file.url&&(isVideo||file.kind==="image");
  const open=()=>{player.current?.pause();ref.current?.showModal();};
  useEffect(()=>fail(false),[file.url]);
  const x=remove&&<button type="button" className="chat-remove" aria-label={"Remove "+file.name} onClick={remove}><X size={14}/></button>;
  if(!supported||failed)return <span className="chat-file" title={file.name}>
    {file.kind==="production"?<FolderOpen size={15}/>:failed?<FileText size={15}/>:<Paperclip size={15}/>}
    {file.url&&!failed?<a href={file.url} download={file.name}>{file.name}</a>:<span>{file.name}</span>}
    {failed&&<small>Preview unavailable</small>}
    {failed&&file.url&&<a href={file.url} download={file.name} aria-label={"Download "+file.name}><Download size={16}/></a>}{x}
  </span>;
  return <figure className="chat-media-item" title={file.name}>
    {isVideo&&!small?
      <video ref={player} controls playsInline preload="metadata" aria-label={file.name} src={file.url+"#t=0.01"} onError={()=>fail(true)}/>:
      <button type="button" className="chat-visual" onClick={open} aria-label={(isVideo?"Play ":"Preview ")+file.name}>
        {isVideo?<><video muted playsInline preload="metadata" src={file.url+"#t=0.01"} onError={()=>fail(true)}/><Play size={23} fill="currentColor"/></>:
          <img loading="lazy" src={file.url} alt={file.name} onError={()=>fail(true)}/>}
      </button>}
    {x}
    {!small&&<figcaption><span>{file.name}</span>
      <button type="button" onClick={open} aria-label={"Enlarge "+file.name}><Expand size={16}/></button>
      <a href={file.url} download={file.name} aria-label={"Download "+file.name}><Download size={17}/></a>
    </figcaption>}
    <dialog className="chat-viewer" ref={ref} onClick={e=>{if(e.target===e.currentTarget)ref.current?.close();}}
      onClose={e=>e.currentTarget.querySelector("video")?.pause()} aria-label={file.name}>
      <div><strong>{file.name}</strong>
        <a href={file.url} download={file.name} aria-label="Save media"><Download size={19}/></a>
        <button type="button" onClick={()=>ref.current?.close()} aria-label="Close preview"><X size={20}/></button>
      </div>
      {isVideo?<video controls playsInline preload="none" src={file.url}/>:<img loading="lazy" src={file.url} alt={file.name}/>}
    </dialog>
  </figure>;
}

export function ChatMedia({files,remove,compact=false}:{files:FileRef[];remove?:(i:number)=>void;compact?:boolean}){
  if(!files.length)return null;
  return <div className="chat-media" data-small={compact}>
    {files.map((file,i)=><MediaItem key={(file.url||file.name)+i} file={file} small={compact} remove={remove?()=>remove(i):undefined}/>)}
  </div>;
}
