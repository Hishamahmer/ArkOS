// Pure campaign rules shared by Template Studio, the ZIP writer and the server.
// No database IDs are ever used as paths. A group owns one immutable body and CTA.
export const saasStyles=["Auto","Product walkthrough","Personal story","Little secret"] as const;
export const saasSeconds=[15,20,30,45] as const;
export const maxScreens=24;
export interface SaaSScreen { id:string; recording?:number; tick?:number; model?:string; focus?:{x:number;y:number} }
export interface SaaSOptions {
  hooks:number; seconds:number; style:typeof saasStyles[number]; cta:string; screens:SaaSScreen[];
}
export const defaultSaaS=():SaaSOptions=>({hooks:10,seconds:20,style:"Auto",cta:"",screens:[]});
export const number3=(i:number)=>String(i).padStart(3,"0");
export const screenPath=(i:number)=>"inputs/screen-"+number3(i+1)+".png";
export const featureList=(lines:string)=>lines.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
export function checkSaaS(raw:SaaSOptions,lines:string,description:string){
  if(!raw||!Number.isInteger(raw.hooks)||raw.hooks<0||raw.hooks>99||
    !(saasSeconds as readonly number[]).includes(raw.seconds)||!saasStyles.includes(raw.style)||
    typeof raw.cta!=="string"||raw.cta.length>160||typeof lines!=="string"||lines.length>10000||
    typeof description!=="string"||description.length>4000)
    throw Error("Check your ad format, length and number of extra hooks.");
  if(!lines.trim()&&!description.trim())throw Error("Describe the app or a feature to show.");
  if(!Array.isArray(raw.screens)||!raw.screens.length||raw.screens.length>maxScreens)
    throw Error("Add between 1 and "+maxScreens+" screens from your recordings or UI assets.");
  const ids=new Set<string>();
  for(const item of raw.screens){
    if(!item||typeof item.id!=="string"||!item.id||item.id.length>120||ids.has(item.id)||
      (item.tick!==undefined&&(!Number.isSafeInteger(item.tick)||item.tick<0))||
      (item.recording!==undefined&&(!Number.isSafeInteger(item.recording)||item.recording<1))||
      (item.focus!==undefined&&(!item.focus||![item.focus.x,item.focus.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)))||
      (item.model!==undefined&&(typeof item.model!=="string"||!/^[a-z0-9._-]{1,64}$/i.test(item.model))))
      throw Error("Check for missing or repeated screens.");
    ids.add(item.id);
  }
  if(Math.max(1,featureList(lines).length)*(raw.hooks+1)>100)
    throw Error("Use fewer features or extra hooks to stay within 100 ads.");
}

export function saasCampaign(options:SaaSOptions,lines:string,description:string) {
  checkSaaS(options,lines,description);
  const features=featureList(lines);
  if(!features.length)features.push(description.trim());
  const screens=options.screens.map(({recording,tick,model,focus},i)=>({
    file:screenPath(i),recording,seconds:tick==null?undefined:tick/60,model:model||"original",
    focus:focus?{x:focus.x,y:focus.y}:undefined
  }));
  const plans=features.flatMap((feature,i)=>{
    const group=number3(i+1),start=i*(options.hooks+1)+1;
    const style=options.style==="Auto"?saasStyles[1+i%3]:options.style;
    const folder="edits/"+group+"/";
    return Array.from({length:options.hooks+1},(_,h)=>({
      group,feature,style,seconds:options.seconds,cta:options.cta.trim(),
      variant:h===0?"Base":"Hook "+h,baseOutput:"exports/output-"+number3(start)+".mp4",
      output:"exports/output-"+number3(start+h)+".mp4",
      hook:folder+"hook-"+number3(h)+".mp4",body:folder+"body.mp4",endCard:folder+"cta.mp4",
      reuse:h===0?[]:["body","endCard","presenter","voice","timing","music","captions"]
    }));
  });
  return {screens,plans};
}

