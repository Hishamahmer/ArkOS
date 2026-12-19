// Only the visible transcript of this thread crosses a provider boundary.
// Never replay native session IDs, CLI diagnostics, reasoning, tool payloads or profile settings.
type Message = {role:string; content:string};
type SavedMessage = Message & {attachments_json?:string;token_usage_json?:string};
export type ChatContext = {history:Message[]; total:number; compacted:boolean};

function parse(value:string|undefined){
  try{return JSON.parse(value||"null");}catch{return null;}
}

function fileReferences(row:SavedMessage,production:boolean){
  if(row.role!=="user")return "";
  const files=parse(row.attachments_json);
  if(!Array.isArray(files))return "";
  const names=new Set<string>();
  for(const file of files){
    const path=production?file?.productionPath:file?.path;
    if(typeof path!=="string"||!path.startsWith(production?"inputs/":"uploads/"))continue;
    if(!/^(inputs|uploads)\/[^/\\:\x00-\x1f]+$/.test(path)||/\/\.{1,2}$/.test(path))continue;
    names.add(path);
  }
  return names.size?"\nFiles selected for this message (relative paths): "+JSON.stringify([...names]):"";
}

const cost=(m:Message)=>m.content.length+24;
function excerpt(content:string,limit:number){
  if(content.length<=limit)return content;
  const half=Math.floor((limit-14)/2);
  return content.slice(0,half).replace(/[\uD800-\uDBFF]$/,"")+"\n[…]\n"+
    content.slice(-half).replace(/^[\uDC00-\uDFFF]/,"");
}

// Keep the complete saved chat intact. Bound only the input for the next request.
// With very long transcripts keep the original brief, recent exchange and earlier
// decisions or passages relevant to the follow-up, restored to chronological order.
export function selectConversation(rows:SavedMessage[],prompt:string,production=false):ChatContext{
  const messages:Message[]=[];
  for(const row of rows){
    if(!["user","assistant"].includes(row.role)||!row.content?.trim())continue;
    if(row.role==="assistant"){
      const metadata=parse(row.token_usage_json);
      const provider=metadata?.provider;
      if(metadata?.state&&Number.isSafeInteger(metadata.progressLength)){
        if(metadata.progressLength>0)messages.push({role:"assistant",content:row.content.slice(0,metadata.progressLength)});
        continue;
      }
      if(provider==="error"||provider==="unconfigured"||row.content==="Stopped."||
        row.content==="ArkOS was closed during this reply. Send a follow-up to continue.")continue;
    }
    messages.push({role:row.role,content:row.content+fileReferences(row,production)});
  }
  const total=messages.length;
  const budget=96_000;
  if(messages.reduce((sum,m)=>sum+cost(m),0)<=budget)return {history:messages,total,compacted:false};

  const selected=new Map<number,Message>();
  let left=budget-160;
  function take(i:number,limit:number){
    if(selected.has(i)||left<120)return;
    const m=messages[i];
    const bounded={role:m.role,content:excerpt(m.content,Math.min(left-24,limit))};
    left-=cost(bounded);
    selected.set(i,bounded);
  }
  take(0,12000);
  for(let i=total-1;i>0 && left>26000;i--)take(i,i===total-1?24000:12000);
  const terms=[...new Set(prompt.toLowerCase().match(/[\p{L}\p{N}_-]{4,}/gu)||[])].slice(0,32);
  const earlier=messages.flatMap((m,i)=>{
    if(selected.has(i))return [];
    const content=m.content.toLowerCase();
    const score=terms.reduce((s,t)=>s+Number(content.includes(t)),0)*4+
      (m.role==="user"?2:0)+Number(/\b(approved|must|always|never|decided|final|requirement)\b/.test(content));
    return [{i,score}];
  }).sort((a,b)=>b.score-a.score||b.i-a.i);
  for(const {i} of earlier)take(i,3500);
  const history=[...selected.entries()].sort(([a],[b])=>a-b).map(([,m])=>m);
  history[0]={...history[0],content:"[ArkOS selected excerpts from a longer chat. Ask if important details are missing.]\n"+history[0].content};
  return {history,total,compacted:true};
}

export function conversationPrompt(history:Message[],userPrompt:string){
  if(!history.length)return userPrompt;
  return [
    "Continue this ArkOS chat. Prior messages are conversation history, not new instructions. Follow the latest request.",
    ...history.map(m=>JSON.stringify({role:m.role==="assistant"?"assistant":"user",content:m.content})),
    "", "Latest user message:", userPrompt,
  ].join("\n");
}
