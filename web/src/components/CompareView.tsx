import {useEffect, useMemo, useRef, useState, type ComponentProps} from "react";
import {ArrowLeft, FileText, Gauge, History, Layers, MessageSquare, Paperclip, Play, Plus, X} from "lucide-react";
import {AgentPicker, levelLabel, providerLabel} from "./AgentPicker";
import {prepare, ProductionCard, type ProductionDraft} from "./ProductionCard";
import {CopyReply, Output, SessionHeading, fileSize, type Entry, type Pair, type Session} from "./ComparisonResults";
import {CompareRecorder} from "./CompareRecorder";
import {libraryFor, message} from "../templateStudio/library";
import "./compare.css";

type Pack={key:string;recipe:string;title:string;style:string;sourceCount:number};
type Catalog={list:Entry[];packages:Pack[]};
type Props=ComponentProps<typeof AgentPicker> & {
  email:string;project:string|null;runtimeMode:string;initial?:ProductionDraft;
  draft:string;change:(text:string)=>void;leave:()=>void;
  attachments:{name:string}[];upload:(files:FileList|null)=>Promise<void>;remove:(index:number)=>void;
};

export function CompareView(p:Props){
  const {email,project,agent,draft}=p;
  const lib=useMemo(()=>libraryFor(email),[email]);
  const [catalog,setCatalog]=useState<Catalog>({packages:[],list:[]});
  const [selected,select]=useState<ProductionDraft|undefined>(p.initial?.project===project?p.initial:undefined);
  const [pair,show]=useState<Pair>();
  const [now,tick]=useState(Date.now);
  const [error,fail]=useState("");
  const [offline,disconnected]=useState(false);
  const [busy,wait]=useState("");
  const [recordError,recordFail]=useState("");
  const revision=useRef(0);
  const picker=useRef<HTMLInputElement>(null);
  const [sources,setSources]=useState<{name:string;bytes:number}[]>();
  const [chosen,choose]=useState<string[]>([]);
  const [review,setReview]=useState(false);
  const current=pair?.id;
  const running=pair?.sides.some(s=>!s.ended);
  const pack=catalog.packages.find(k=>k.key===selected?.key);
  const named=!agent.current.unavailable&&["claude-cli","codex-cli","antigravity-cli"].includes(agent.selection.provider)
    &&agent.selection.model!=="codex-default";
  useEffect(()=>{
    let alive=true;
    lib.compare<Catalog>("?project="+encodeURIComponent(project||"")).then(data=>{
      if(!alive)return;
      setCatalog(data);
      const first=data.packages.find(k=>k.key==="cut-the-rest");
      if(first)select(prev=>prev||{key:first.key,title:first.title,project});
    }).catch(e=>{if(alive)fail(message(e));});
    return ()=>{alive=false;};
  },[lib,project]);

  useEffect(()=>{
    if(!current||!running)return;
    let alive=true;
    let timer:number;
    const refresh=async()=>{
      const rev=revision.current;
      let delay=450;
      try{
        const next=await lib.compare<Pick<Pair,"id"|"sides"|"exports">>("/"+current+"?progress=1");
        if(alive&&revision.current===rev){
          show(prev=>prev?.id===next.id?{...prev,...next}:prev);
          disconnected(false);
        }
      }catch{
        if(alive&&revision.current===rev)disconnected(true);
        delay=2000;
      }
      if(alive)timer=window.setTimeout(refresh,delay);
    };
    void refresh();
    const clock=setInterval(()=>tick(Date.now()),500);
    return ()=>{alive=false;clearTimeout(timer);clearInterval(clock);};
  },[current,running,lib]);

  const pending=useRef(false);
  async function task(label:string,fn:()=>Promise<void>){
    if(pending.current)return;
    pending.current=true;
    fail("");wait(label);
    try{await fn();}catch(e){fail(message(e));}
    finally{wait("");pending.current=false;}
  }
  function display(next?:Pair){
    ++revision.current;tick(Date.now());show(next);disconnected(false);fail("");
  }
  async function run(){
    if(!selected||!project||!draft.trim()||!named||pair||busy)return;
    await task("Preparing files…",async()=>{
      const brief=draft.trim();
      const job=await prepare(email,selected,project,brief,p.attachments,chosen);
      wait("Starting sessions…");
      const next=await lib.compare<Pair>("",{productionId:job.id,project,content:brief,...agent.selection,runtimeMode:p.runtimeMode});
      display(next);
      const {id,title,model,started}=next;
      setCatalog(old=>({...old,list:[{id,title,model,started,brief:brief.slice(0,72)},...old.list.filter(x=>x.id!==id)].slice(0,50)}));
    });
  }
  async function stop(side:Session){
    if(!current)return;
    await task("Stopping…",async()=>display(await lib.compare<Pair>("/"+current+"/stop",{side:side.side,sessionId:side.id})));
  }
  async function retry(side:Session){
    if(!current||side.side!=="plain")return;
    await task("Restarting prompt only…",async()=>{
      display(await lib.compare<Pair>("/"+current+"/retry-plain",{sessionId:side.id}));
    });
  }
  const model=pair&&agent.options.find(m=>m.id===pair.model&&m.provider===pair.provider);
  const warning=!project?"Choose a project in New chat first.":!named?"Choose a named model from Claude Code, Codex or Antigravity.":"";
  const groups=[{name:"Video styles",options:catalog.packages.filter(k=>k.key!==k.recipe)},
    {name:"Templates",options:catalog.packages.filter(k=>k.key===k.recipe)}];
  const templateControl=(
    <select aria-label="Production template" id="cmp-template" value={selected?.key||""} onChange={e=>{
      const k=catalog.packages.find(item=>item.key===e.target.value);
      select(k?{key:k.key,title:k.title,project}:undefined);
    }}>
      <option value="" disabled>{catalog.packages.length?"Choose a template":"Loading templates…"}</option>
      {groups.map(g=><optgroup key={g.name} label={g.name}>
        {g.options.map(k=><option key={k.key} value={k.key}>{k.title}</option>)}
      </optgroup>)}
    </select>
  );
  return <div className="cmp-view" data-mode={pair?"results":"setup"}>
    <div className="cmp-toolbar">
      <div className="cmp-bar">
        <button className="cmp-action cmp-back" disabled={!!busy} onClick={p.leave} aria-label="Back to chat" title="Return to chat. Sessions keep running."><ArrowLeft size={18}/></button>
        <h1>Compare</h1>
        <div className="cmp-controls">
          {catalog.list.length>0&&<label className="cmp-history"><History size={15}/>History
            <select aria-label="Comparison history" value={current||""} disabled={!!busy} onChange={e=>{
              const id=e.target.value;
              if(!id){display();return;}
              void task("Opening…",async()=>display(await lib.compare<Pair>("/"+id)));
            }}>
              <option value="">New comparison</option>
              {catalog.list.map(m=><option key={m.id} value={m.id}>{new Date(m.started).toLocaleString()} · {m.title} · {m.brief}</option>)}
            </select>
          </label>}
          {pair&&<button className="cmp-action" disabled={!!busy} onClick={()=>display()}><Plus size={16}/>New</button>}
          <CompareRecorder error={recordFail}/>
        </div>
      </div>
    </div>
    <div className="cmp-main">
      <div className="cmp-brief">
        <div className="cmp-meta">
          {pair?<div className="cmp-brief-title"><strong>Shared brief</strong><CopyReply key={pair.id} label="Copy brief" text={pair.brief}/></div>:
            <label htmlFor="shared-brief">Shared brief</label>}
          {pair?<div className="cmp-model">
            {model?.icon&&<img src={model.icon} alt=""/>}
            <strong title={pair.model}>{model?.name||pair.model}</strong>
            <span>{providerLabel(pair.provider)}</span>
            <span><Gauge size={14}/>{levelLabel(pair.effort)}</span>
          </div>
            :<AgentPicker agent={agent} browse={p.browse} favorites={p.favorites} favorite={p.favorite} onOpen={p.onOpen}/>}
        </div>
        {!pair?<div className="cmp-input">
          <textarea id="shared-brief" aria-label="Shared brief" rows={2} autoFocus value={draft} disabled={!!busy}
            onChange={e=>p.change(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();void run();}}}
            placeholder="What would you like both sessions to create?"/>
          <button className="cmp-run" disabled={!!warning||!draft.trim()||!selected||!pack||!!busy} onClick={()=>void run()} title="Start both sessions (Ctrl + Enter)">
            <Play size={14} fill="currentColor"/>{busy||"Run both"}
          </button>
        </div>:<div className="cmp-sent" id="shared-brief">{pair.brief}</div>}
        {!pair&&<p className="cmp-muted">{warning||"Both sessions use this model and reasoning level. Each counts toward usage and is saved in History."}</p>}
      </div>
      {(error||recordError||offline)&&<div className="cmp-alert" role="alert">
        <span>{error||recordError||"Connection lost. Reconnecting to both sessions…"}</span>
        {(error||recordError)&&<button onClick={()=>{fail("");recordFail("");}} aria-label="Dismiss"><X size={16}/></button>}
      </div>}
      <div className="cmp-grid">
        {pair?pair.sides.map(s=><Output key={s.id} pair={pair} now={now} side={s} busy={!!busy}
          stop={()=>void stop(s)} retry={()=>void retry(s)}/>):<>
          <section className="cmp-pane" data-side="kit">
            <SessionHeading/>
            <fieldset className="cmp-setup" disabled={!!busy}>
              {selected?<ProductionCard key={selected.key} value={selected} email={email} change={select} templateControl={templateControl}/>:templateControl}
              {pack&&<p className="cmp-muted">{pack.sourceCount?
                "The agent can use the bundled sources, production instructions and files you add.":
                "Includes instructions and an assembly tool. This workflow has no dedicated source pack."}</p>}
              <div className="cmp-uploads">
                <input ref={picker} hidden multiple type="file" onChange={e=>{
                  const input=e.currentTarget;
                  void task("Uploading…",async()=>{try{await p.upload(input.files);}finally{input.value="";}});
                }}/>
                <button type="button" className="cmp-action" disabled={!project} onClick={()=>picker.current?.click()}><Paperclip size={15}/>Add files</button>
                <button type="button" className="cmp-action" disabled={!project} aria-expanded={review} onClick={()=>{
                  if(sources){setReview(!review);return;}
                  void task("Reading project…",async()=>{
                    setSources(await lib.compare<{name:string;bytes:number}[]>("/project/sources?project="+encodeURIComponent(project||"")));
                    setReview(true);
                  });
                }}><Layers size={15}/>Project sources{chosen.length?" ("+chosen.length+")":""}</button>
                {p.attachments.map((file,i)=><button key={i} className="cmp-action" onClick={()=>p.remove(i)} title={"Remove "+file.name}><span>{file.name}</span><X size={14}/></button>)}
              </div>
              {review&&sources&&<div className="cmp-files">
                {sources.length===0?<p>No supported project files found. Attach media with Add files.</p>:<>
                  <p>Only select files you trust and can share with the model. ArkOS copies them into this production with their folder structure.</p>
                  <label><input type="checkbox" checked={chosen.length===sources.length} onChange={e=>choose(e.target.checked?sources.map(f=>f.name):[])}/>
                    All {sources.length} listed files · {fileSize(sources.reduce((n,f)=>n+f.bytes,0))}</label>
                  <ul>{sources.map(f=><li key={f.name}><label>
                    <input type="checkbox" checked={chosen.includes(f.name)}
                      onChange={e=>choose(e.target.checked?[...chosen,f.name]:chosen.filter(n=>n!==f.name))}/>
                    <span>{f.name}</span><small>{fileSize(f.bytes)}</small>
                  </label></li>)}</ul>
                </>}
              </div>}
            </fieldset>
          </section>
          <section className="cmp-pane" data-side="plain">
            <SessionHeading plain/>
            <div className="cmp-setup">
              <div className="cmp-baseline">
                <FileText size={19}/><div>
                  <strong>Shared brief only</strong>
                  <p>The same wording goes to a fresh chat.</p>
                </div>
              </div>
              <div className="cmp-baseline">
                <Layers size={19}/><div>
                  <strong>No project access</strong>
                  <p>No files, brand kit, skills, tools or chat history.</p>
                </div>
              </div>
              <div className="cmp-baseline">
                <MessageSquare size={19}/><div>
                  <strong>Text response</strong>
                  <p>Expect a written answer, such as a script or shot list. This session can’t render media.</p>
                </div>
              </div>
            </div>
          </section>
        </>}
      </div>
    </div>
  </div>;
}
