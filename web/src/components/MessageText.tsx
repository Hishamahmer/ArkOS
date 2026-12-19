import {memo,useEffect,useState,type ReactNode} from "react";
import {Check,Copy} from "lucide-react";
import {localLinks,type Scope} from "./ChatMedia";

type Props={
  text:string;
  scope?:Scope;
  literal?:boolean;
  onOpen?:(url:string)=>void;
};

function CodeBlock({text,language}:{text:string;language:string}){
  const [label,setLabel]=useState("Copy code");
  useEffect(()=>{
    if(label==="Copy code")return;
    const timer=setTimeout(()=>setLabel("Copy code"),2000);
    return ()=>clearTimeout(timer);
  },[label]);
  async function copy(){
    try{await navigator.clipboard.writeText(text);setLabel("Copied");}
    catch{setLabel("Select code to copy");}
  }
  return <div className="answer-code">
    <div><span>{language||"Code"}</span><button type="button" onClick={()=>void copy()} aria-live="polite">
      {label==="Copied"?<Check size={14}/>:<Copy size={14}/>}{label}
    </button></div>
    <pre><code>{text}</code></pre>
  </div>;
}

// Render a small, inert subset of Markdown. Never evaluate HTML from a reply,
// load an arbitrary remote image, or treat text inside a code fence as a link.
export const MessageText=memo(function MessageText({text,scope,literal,onOpen}:Props){
  function link(key:number,label:string,href:string){
    return onOpen?<button type="button" key={key} className="chat-citation" onClick={()=>onOpen(href)}>{label}</button>:
      <a key={key} className="chat-citation" href={href} target="_blank" rel="noopener noreferrer">{label}</a>;
  }
  function inline(line:string){
    const parts=scope?localLinks(line,scope):[{text:line,file:undefined,web:undefined}];
    return parts.map((part,index)=>{
      if(part.web)return link(index,part.text,part.web);
      if(part.file)return <a key={index} className="chat-local-link" href={part.file.url} download={part.file.name}>{part.text}</a>;
      return part.text.split(/(\*\*[^*\n]+\*\*|\x60[^\x60\n]+\x60|https?:\/\/[^\s<>()\x60]+)/gi).map((v,i)=>{
        if(i%2===0)return v;
        if(/^https?:\/\//i.test(v)){
          const url=v.replace(/[.,!?;:]+$/,"");
          try{
            const u=new URL(url);
            if(!u.username&&!u.password)return <span key={i}>{link(i,url,u.href)}{v.slice(url.length)}</span>;
          }catch{/* Keep unfinished links readable while streaming. */}
          return v;
        }
        if(literal)return v;
        return v.startsWith("**")?<strong key={i}>{v.slice(2,-2)}</strong>:<code key={i}>{v.slice(1,-1)}</code>;
      });
    });
  }
  if(literal)return <div className="message-copy">{inline(text)}</div>;
  const blocks:ReactNode[]=[];
  const lines=text.split(/\r?\n/);
  const list=/^\s*(?:([-*+])|(\d{1,6})[.)])\s+(.+)/;
  let paragraph:string[]=[];
  function flush(){
    if(paragraph.length)blocks.push(<p key={blocks.length}>{inline(paragraph.join("\n"))}</p>);
    paragraph=[];
  }
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    if(!line.trim()){flush();continue;}
    const fence=line.match(/^\s*(\x60{3,}|~{3,})(.*)$/);
    if(fence){
      flush();
      const start=++i;
      while(i<lines.length&&!lines[i].trimStart().startsWith(fence[1]))i++;
      blocks.push(<CodeBlock key={blocks.length} language={fence[2].trim().slice(0,40)} text={lines.slice(start,i).join("\n")}/>);
      continue;
    }
    const heading=line.match(/^#{1,6}\s+(.+)/);
    if(heading){flush();blocks.push(<h3 key={blocks.length}>{inline(heading[1])}</h3>);continue;}
    const item=line.match(list);
    if(item){
      flush();
      const rows:ReactNode[]=[];
      let match:RegExpMatchArray|null=item;
      while(match&&!!match[1]===!!item[1]){
        rows.push(<li key={i} value={match[2]?Number(match[2]):undefined}>{inline(match[3])}</li>);
        match=lines[i+1]?.match(list)||null;
        if(match&&!!match[1]===!!item[1])i++;
      }
      blocks.push(item[1]?<ul key={blocks.length}>{rows}</ul>:<ol key={blocks.length}>{rows}</ol>);
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return <div className="message-copy">{blocks}</div>;
});
