import { access, stat } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";

// File checks avoid creating a console process for every "where" lookup.
// Respect the PATH order, including npm shims on Windows.
export async function findExecutable(name:string, fallbacks:string[]=[]):Promise<string|null> {
  const win=process.platform==="win32";
  const suffixes=win?[".exe",".com",".cmd",".bat"]:[""];
  const entries=[...new Set((process.env.PATH||"").split(path.delimiter)
    .map(s=>s.trim().replace(/^"|"$/g,"")).filter(s=>path.isAbsolute(s)))];
  const candidates=entries.flatMap(dir=>suffixes.map(ext=>path.join(dir,name+ext))).concat(fallbacks);
  for(const file of candidates){
    try{
      if(!(await stat(file)).isFile())continue;
      if(!win)await access(file,constants.X_OK);
      return file;
    }catch{ /* absent or inaccessible */ }
  }
  return null;
}
