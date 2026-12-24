// Distribution gate. New media must be reviewed before updating the inventory.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
const root=path.resolve(import.meta.dirname,"..");
const hashes=JSON.parse(fs.readFileSync(path.join(root,"scripts/media-inventory.json"),"utf8"));
// Keep review terms private. The local release operator supplies one per line.
const normalize=value=>value.normalize("NFKC").toLowerCase().replace(/[\s._\u200B-\u200D\uFEFF-]+/g,"");
const terms=(process.env.ARKOS_RESTRICTED_TERMS||"").split(/\r?\n/).map(normalize).filter(Boolean);
const privatePath=/\.arkos-(?:data|webview-data)[/\\]+workspaces[/\\]+|[a-z]:[/\\]+users[/\\]+[^/\\]+[/\\]+(?:downloads|documents)|[/\\]client projects[/\\]/i;
function blocked(value) {
 if(privatePath.test(value))return true;
 if(!terms.length)return false;
 const text=normalize(value);
 return terms.some(term=>text.includes(term));
}
let count=0;
function check(relative){
 const p=path.join(root,relative),stat=fs.lstatSync(p);
 if(stat.isSymbolicLink()||blocked(relative)||/(?:^|\/)(?:uploads|workspaces|\.arkos-[^/]*|\.env|__pycache__)(?:\/|$)|\.db(?:$|-)|\.log$|\.zip$/i.test(relative))throw Error("Private or unexpected file in the release tree.");
 if(stat.isDirectory()) {for(const n of fs.readdirSync(p))check(relative+"/"+n);return;}
 const key=relative.replace(/^web\/dist\//,"web/public-arkos/");
 const data=fs.readFileSync(p);count++;
 if(data.subarray(0,42).toString("utf8").startsWith("version https://git-lfs.github.com/spec/"))
   throw Error("Missing full media. Fetch Git LFS objects before building.");
 const source=[".env.example","LICENSE",".gitignore",".gitattributes"].includes(relative)||/\.(?:toml|tsx?|svelte|[mc]?js|html|css|md|py|json|yml|txt|ps1)$/i.test(relative);
 if(source || /\.(?:svg|glsl)$/i.test(relative)){
   if(blocked(data.toString("utf8")))throw Error("Unapproved project reference in "+relative);
 }
 // Binary files and SVGs must match a previously reviewed file byte for byte.
 if(!source && (!hashes[key]||hashes[key]!==createHash("sha256").update(data).digest("hex"))){
   throw Error("Unreviewed media or binary in "+relative);
 }
}
for(const dir of ["server/src","server/dist","web/src","web/public-arkos","web/dist","desktop/arkos_desktop.py","electron","resources/template-studio","build","docs","README.md","package.json","Install-ArkOS.ps1","scripts/media-inventory.json",".github/workflows/release.yml","web/index.html","web/vite.config.ts","web/tsconfig.json","server/tsconfig.json","package-lock.json","scripts/release-audit.mjs","scripts/test-continuity.mjs","scripts/test-saas.mjs","scripts/test-production.mjs","vault-worker/src","vault-worker/sample-private-repo","vault-worker/package.json","vault-worker/README.md","vault-worker/wrangler.toml",".env.example","LICENSE",".gitattributes",".gitignore"])check(dir);
for(const key of Object.keys(hashes))if(!fs.existsSync(path.join(root,key)))throw Error("Missing approved media "+key);
const production=path.join(root,"resources/template-studio/production");
const catalog=JSON.parse(fs.readFileSync(path.join(production,"catalog.json"),"utf8"));
for(const [category,files] of Object.entries(catalog)){
 for(const [name,sha] of files){
   const src=path.resolve(production,category,name);
   if(!src.startsWith(production+path.sep) || createHash("sha256").update(fs.readFileSync(src)).digest("hex")!==sha)
     throw Error("Production file changed. Review "+category+"/"+name);
 }
}
console.log("Checked "+count+" release files against the private-data rules and reviewed media inventory.");
