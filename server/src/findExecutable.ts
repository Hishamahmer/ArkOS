import { access, stat } from "node:fs/promises";
import { constants, existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

/**
 * npm puts a small .cmd file in front of a program, and Windows starts those only through a shell. This names the program behind it:
 * "codex.cmd" becomes the codex.exe of the same installation. Null: there is only a script, which ArkOS can't start.
 */
export function programBehind(file:string):string|null {
  if(process.platform!=="win32"||!/\.(cmd|bat)$/i.test(file))return file;
  try{
    const inside=[...readFileSync(file,"utf8").matchAll(/%~?dp0%?\\?([^"\r\n]+?\.(?:exe|js|mjs|cjs))"/gi)].map(m=>path.resolve(path.dirname(file),m[1]));
    const exe=inside.find(p=>/\.exe$/i.test(p)&&!/[\\/]node\.exe$/i.test(p)&&existsSync(p));
    if(exe)return exe;
    const script=inside.find(p=>/[\\/]@openai[\\/]codex[\\/]/i.test(p)&&existsSync(p));
    if(!script)return null;
    const find=createRequire(realpathSync(script));
    for(const cpu of ["x64","arm64"])try{
      const vendor=path.join(path.dirname(find.resolve(`@openai/codex-win32-${cpu}/package.json`)),"vendor");
      for(const target of readdirSync(vendor))for(const dir of ["bin","codex"]){
        const program=path.join(vendor,target,dir,"codex.exe");
        if(existsSync(program))return program;
      }
    }catch{ /* not for this processor */ }
  }catch{ /* unreadable */ }
  return null;
}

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
