import {promises as fs, constants} from "node:fs";
import path from "node:path";

// Additional material is always chosen by the creator and stays local to this run.
// Don't traverse links, dependencies, previous productions or app state.
const allowed=/\.(?:png|jpe?g|webp|gif|svg|avif|aac|wav|mp3|ogg|m4a|flac|mp4|m4v|webm|mov|woff2?|ttf|otf|txt|srt|vtt|md|pdf|csv|json|ya?ml|html|css|[cm]?js|[jt]sx?|py|glsl|frag|vert|vvideo|vdesign|vdaw|blend|aep|prproj|glb|gltf)$/i;
const skip=/^(?:node_modules|venv|__pycache__|dist|build|productions|exports|_work|_sessions|cache|target|coverage|appdata|program files|windows|users)$/i;
const privateFile=/(?:^|[-._ ])(?:secrets?|passw(?:or)?d|credentials?|keys?|tokens?|cookies?|session|oauth|auth|login|account|service[-_ ]account|config\.local|id_rsa)(?:[-._ ]|$)/i;
const safe=(part:string)=>part.length>0 && !part.startsWith(".") && !/[. ]$|[\\/<>"|?*:\u0000-\u001f]/.test(part)
  && !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i.test(part) && !skip.test(part) && !privateFile.test(part);
function eligible(name:string){
  const parts=name.split("/");
  return parts.length<=16 && parts.every(safe) && allowed.test(name);
}

export async function listProjectSources(base:string) {
  const root=await fs.realpath(base);
  if(root===path.parse(root).root)throw Error("Choose a project folder inside a drive.");
  const files:{name:string;bytes:number}[]=[];
  let visited=0;
  async function visit(dir:string, prefix:string, depth:number){
    for(const entry of await fs.readdir(dir,{withFileTypes:true})){
      if(++visited>15000 || files.length>=2000)throw Error("Choose a smaller project folder to review its sources.");
      if(!safe(entry.name)||entry.isSymbolicLink())continue;
      const name=prefix+entry.name;
      const src=path.join(dir,entry.name);
      if(entry.isDirectory() && depth<15){
        if(await fs.realpath(src)===src)await visit(src,name+"/",depth+1);
      }else if(entry.isFile() && eligible(name)){
        const info=await fs.lstat(src);
        if(info.isFile())files.push({name,bytes:info.size});
      }
    }
  }
  await visit(root,"",0);
  return files.sort((a,b)=>a.name.localeCompare(b.name));
}

export async function copyProjectSources(base:string,dir:string,names:unknown){
  if(!names)return [];
  if(!Array.isArray(names)||names.length>2000)throw Error("Select up to 2,000 project sources.");
  const files:string[]=[];
  for(const name of names){
    if(typeof name!=="string" || !eligible(name))throw Error("Choose a listed project source.");
    const file=path.join(base,name);
    const dest=path.join(dir,"project",name);
    if(await fs.realpath(file)!==file || !(await fs.lstat(file)).isFile())throw Error("A project source moved. Select it again.");
    await fs.mkdir(path.dirname(dest),{recursive:true});
    if(await fs.realpath(path.dirname(dest))!==path.dirname(dest))throw Error("Invalid project folder.");
    await fs.copyFile(file,dest,constants.COPYFILE_EXCL);
    files.push("project/"+name);
  }
  return files;
}
