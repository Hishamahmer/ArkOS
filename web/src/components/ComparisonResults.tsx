import {memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode} from "react";
import {ArrowDown, Check, ChevronDown, CircleAlert, Copy, Download, FileText, FolderOpen, Layers, MessageSquare, RotateCcw, Square, Terminal} from "lucide-react";
import {duration} from "./CompareRecorder";

export type Entry={id:string;title:string;brief:string;model:string;started:number};
export type Session={
  started?:number;attempt?:number;
  id:string;side:"kit"|"plain";state:"running"|"checking"|"done"|"failed"|"stopped"|"interrupted";
  text:string;tools:string[];ended:number|null;input:number|null;output:number|null;notice:string;report:string;
};
export type Pair=Entry & {
  previous?:Session[];
  project:string;provider:string;effort:string;folder:string;mode:string;
  inventory:{files:{name:string;bytes:number;sha256:string}[];style:string;sourceCount:number;curatedSkill:boolean};
  sides:Session[];expected:number;exports:{name:string;url:string;kind:string}[];
};

const stateLabel={
  running:"Running",checking:"Checking files",done:"Finished",failed:"Failed",stopped:"Stopped",interrupted:"Interrupted",
};
export function fileSize(bytes:number){
  if(bytes<1024)return bytes+" B";
  return bytes<1048576?Math.ceil(bytes/1024)+" KB":(bytes/1048576).toFixed(1)+" MB";
}


export function SessionHeading({plain,children}:{plain?:boolean;children?:ReactNode}){
  return <header className="cmp-heading">
    <div className="cmp-identity">
      {plain?<MessageSquare size={20} aria-hidden/>:<Layers size={21} aria-hidden/>}
      <h2>{plain?"Prompt only":"ArkOS workflow"}</h2>
    </div>
    {children}
  </header>;
}

const SourceList=memo(function SourceList({title,folder,inventory}:Pick<Pair,"title"|"folder"|"inventory">){
  const {files,sourceCount,curatedSkill,style}=inventory;
  const [query,filter]=useState("");
  const matches=files.filter(f=>f.name.toLowerCase().includes(query.toLowerCase().trim()));
  return <details className="cmp-receipt">
    <summary>
      {style?<img src={"/showcase/"+style+"/poster.jpg"} alt=""/>:<FolderOpen size={19}/>}
      <span><strong>{title}</strong><small>{files.length} files · {fileSize(files.reduce((n,f)=>n+f.bytes,0))}</small></span>
      <span className="cmp-show-files"><span>View files</span><span>Back to reply</span></span><ChevronDown size={15}/>
    </summary>
    <div className="cmp-resources">
      <p>{sourceCount?sourceCount+" bundled sources":"No dedicated source pack"} · {curatedSkill?"Curated skill":"Recipe skill"}</p>
      <p className="cmp-path">{folder}/resources.json</p>
      {style&&<a className="cmp-link" href={"/showcase/"+style+"/full.mp4"} target="_blank" rel="noreferrer">Watch reference</a>}
      <input type="search" aria-label="Find a file" placeholder="Find a file…" value={query} onChange={e=>filter(e.target.value)}/>
      {!matches.length&&<p>No files match your search.</p>}
      <ul>{matches.map(f=><li key={f.name} title={"SHA-256 "+f.sha256}><span>{f.name}</span><span>{fileSize(f.bytes)}</span></li>)}</ul>
    </div>
  </details>;
});

// Keep generated text inert. Format common headings, emphasis and code without parsing HTML.
const ResponseText=memo(function ResponseText({text}:{text:string}){
  const mark=String.fromCharCode(96);
  function inline(line:string){
    return line.split(/(\*\*[^*\n]+\*\*|\x60[^\x60\n]+\x60)/g).map((s,i)=>{
      if(i%2===0)return s;
      return s.startsWith(mark)?<code key={i}>{s.slice(1,-1)}</code>:<strong key={i}>{s.slice(2,-2)}</strong>;
    });
  }
  const blocks:ReactNode[]=[];
  let lines:string[]=[],code=false;
  function flush(){
    if(!lines.length)return;
    const body=lines.join("\n");
    blocks.push(code?<pre key={blocks.length}><code>{body}</code></pre>:<p key={blocks.length}>{inline(body)}</p>);
    lines=[];
  }
  for(const line of text.split(/\r?\n/)){
    if(line.trimStart().startsWith(mark.repeat(3))){flush();code=!code;continue;}
    if(code){lines.push(line);continue;}
    if(!line.trim()){flush();continue;}
    const heading=line.match(/^#{1,6}\s+(.+)/);
    if(heading){flush();blocks.push(<h3 key={blocks.length}>{inline(heading[1])}</h3>);continue;}
    lines.push(line);
  }
  flush();
  return <div className="cmp-text">{blocks}</div>;
});

export function CopyReply({text,label="Copy reply"}:{text:string;label?:string}){
  const [status,setStatus]=useState(label);
  useEffect(()=>{
    if(status===label)return;
    const reset=setTimeout(()=>setStatus(label),2400);
    return ()=>clearTimeout(reset);
  },[status,label]);
  async function copy(){
    try{await navigator.clipboard.writeText(text);setStatus("Copied");}
    catch{setStatus("Select text to copy");}
  }
  return <button className="cmp-copy" onClick={()=>void copy()} aria-live="polite">
    {status==="Copied"?<Check size={14}/>:<Copy size={14}/>}{status}
  </button>;
}

function toolLabel(tool:string){
  const words=tool.replace(/[_-]+/g," ").trim();
  return words.charAt(0).toUpperCase()+words.slice(1);
}

type OutputProps={
  pair:Pair;side:Session;now:number;busy:boolean;stop:()=>void;retry:()=>void;
};
export function Output({pair,side,now,busy,stop,retry}:OutputProps){
  const plain=side.side==="plain";
  const active=!side.ended;
  const failed=side.state==="failed";
  const retriable=plain&&["failed","stopped","interrupted"].includes(side.state);
  const incomplete=!plain&&side.state==="done"&&pair.exports.length<pair.expected;
  const elapsed=duration((side.ended||now)-(side.started||pair.started));
  const counts=[side.input!=null?side.input.toLocaleString()+" in":"",side.output!=null?side.output.toLocaleString()+" out":""].filter(Boolean);
  const [following,follow]=useState(true);
  const scroll=useRef<HTMLDivElement>(null);
  const wasLive=useRef(active);
  useLayoutEffect(()=>{
    const el=scroll.current;
    if(el && wasLive.current && following)el.scrollTop=el.scrollHeight;
    wasLive.current=active;
  },[side.text,side.report,side.notice,following,active]);
  const previous=plain?pair.previous:undefined;
  return <section className="cmp-pane" data-side={side.side} aria-label={plain?"Prompt only":"ArkOS workflow"}>
    <SessionHeading plain={plain}>
      <div className="cmp-status">
        <span className="cmp-state" role="status" data-state={incomplete?"incomplete":side.state}>
          {side.state==="done"&&!incomplete&&<Check size={14}/>}
          {(incomplete||failed)&&<CircleAlert size={14}/>}
          {incomplete?"Incomplete":stateLabel[side.state]}
        </span>
        <time>{elapsed}</time>
        {side.state==="running"&&<button className="cmp-stop" onClick={stop} disabled={busy} title={plain?"Stop prompt only":"Stop ArkOS session"}>
          <Square size={10} fill="currentColor"/>Stop
        </button>}
      </div>
    </SessionHeading>
    <div className="cmp-context">
      {plain?<div className="cmp-isolated">
        <FileText size={19}/>
        <span><strong>Shared brief only</strong><small>0 files · No tools or chat history</small></span>
        {(side.attempt||1)>1&&<span className="cmp-attempt">Attempt {side.attempt}</span>}
      </div>:<SourceList title={pair.title} inventory={pair.inventory} folder={pair.folder}/>}
    </div>
    <div className="cmp-output" ref={scroll} tabIndex={0} aria-label={plain?"Prompt-only reply":"ArkOS reply"} onScroll={e=>{
      const el=e.currentTarget;follow(el.scrollHeight-el.clientHeight-el.scrollTop<48);
    }}>
      {side.text&&<ResponseText text={side.text}/>}
      {active&&<div className="cmp-working">
        <span className="cmp-pulse" aria-hidden/>
        {side.state==="checking"?"Checking output files…":side.tools.length?"Latest tool · "+toolLabel(side.tools[side.tools.length-1]):
          !side.text?"Waiting for the first reply…":"Waiting for the next update…"}
      </div>}
      {side.notice&&<div className="cmp-notice" data-failed={failed}>
        <p role="status">{side.notice}</p>
        {retriable&&<div className="cmp-retry">
          <button className="cmp-action" onClick={retry} disabled={busy}><RotateCcw size={14}/>Retry prompt only</button>
          <small>Uses one request. Your ArkOS work stays saved.</small>
        </div>}
      </div>}
      {side.report&&<div className="cmp-checks">{side.report}</div>}
      {!plain&&pair.exports.map(f=><figure key={f.url}>
        {f.kind==="video"?<video preload="metadata" playsInline controls src={f.url}/>:f.kind==="image"?<img src={f.url} alt={f.name}/>:null}
        <a className="cmp-link" href={f.url} download={f.name}><Download size={15}/>{f.name}</a>
      </figure>)}
      {!!previous?.length&&<details className="cmp-prior">
        <summary>Earlier attempts ({previous.length})</summary>
        {previous.map(s=><div key={s.id}><strong>Attempt {s.attempt||1} · {stateLabel[s.state]}</strong>
          <p>{s.notice}</p>{s.text&&<ResponseText text={s.text}/>}</div>)}
      </details>}
    </div>
    <footer>
      {side.tools.length>0&&<details className="cmp-tools">
        <summary><Terminal size={15}/>{side.tools.length} tool {side.tools.length===1?"call":"calls"} <ChevronDown size={14}/></summary>
        <ol>{side.tools.map((t,i)=><li key={i} title={t}>{toolLabel(t)}</li>)}</ol>
      </details>}
      {counts.length>0&&<span title="Token usage reported by the CLI">{counts.join(" · ")} tokens</span>}
      {!active&&!counts.length&&!side.tools.length&&<span>{failed?"No usage reported":"Token counts unavailable"}</span>}
      {active&&!side.tools.length&&<span>{plain?"Text response":"Project session"}</span>}
      {active&&!following?<button className="cmp-copy" onClick={()=>follow(true)}><ArrowDown size={14}/>Latest</button>:
        side.text&&<CopyReply text={side.text}/>}
    </footer>
  </section>;
}
