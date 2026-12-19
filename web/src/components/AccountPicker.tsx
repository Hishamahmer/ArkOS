import {useEffect,useRef,useState} from "react";
import {ChevronDown, UserRound} from "lucide-react";
import {api} from "../api";

type Account={id:string;label:string;provider_id:string;is_default:number};
const eventName="arkos:cli-profile";
let switching:Promise<unknown>|undefined;
export async function switchAccount(id:string){
  if(switching)throw Error("Another account is being activated.");
  try{
    switching=api.post("/api/cli/accounts/"+encodeURIComponent(id)+"/activate");
    await switching;
    window.dispatchEvent(new Event(eventName));
  }finally{switching=undefined;}
}
export const accountReady=async()=>{if(switching)await switching;};

export function AccountPicker({provider}:{provider:string}){
  const group=provider.replace(/-cli$/,"");
  const [accounts,list]=useState<Account[]>([]);
  const [busy,wait]=useState(false);
  const [issue,warn]=useState("");
  const seq=useRef(0);
  useEffect(()=>{
    const read=()=>{
      const request=++seq.current;
      void api.get<{accounts:Account[]}>("/api/cli/accounts").then(({accounts})=>{
        if(seq.current===request){list(accounts);warn("");}
      }).catch(()=>{if(seq.current===request&&request>1)warn("Could not refresh accounts");});
    };
    read();
    window.addEventListener(eventName,read);
    window.addEventListener("focus",read);
    return ()=>{++seq.current;window.removeEventListener(eventName,read);window.removeEventListener("focus",read);};
  },[]);
  const options=accounts.filter(a=>a.provider_id===group);
  if(!options.length)return null;
  const current=options.find(a=>a.is_default)||options[0];
  async function choose(id:string){
    if(switching||id===current.id)return;
    ++seq.current;
    wait(true);warn("");
    try{
      await switchAccount(id);
      list(rows=>rows.map(a=>a.provider_id===group?{...a,is_default:Number(a.id===id)}:a));
    }catch{warn("Could not switch accounts. Check Apps & Models.");}
    finally{wait(false);}
  }
  return <div className="account-switch">
    <label title={group+" account for new turns and retries. Running turns keep their account."}>
      <UserRound size={15}/><span>{busy?"Switching…":current.label}</span>
      {options.length>1&&<ChevronDown size={13}/>}
      <select aria-label="CLI account" disabled={busy||options.length===1} value={current.id} onChange={e=>void choose(e.target.value)}>
        {options.map(a=><option value={a.id} key={a.id}>{a.label}</option>)}
      </select>
    </label>
    {issue&&<button type="button" role="alert" onClick={()=>warn("")}>{issue}</button>}
  </div>;
}
