// Render a page that draws itself for any moment: window.renderAt(x), ready when window.__READY__ === true.
// node page_render.mjs <folder> <page.html> <out.mp4|folder> --clock frame|seconds --fps 30 --size 1080x1920 --start 0 --end 240 [--at 12,40.5] [--scale 0.5]
import {spawn} from "node:child_process";
import {once} from "node:events";
import {createRequire} from "node:module";
import {fileURLToPath,pathToFileURL} from "node:url";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import os from "node:os";

const [folder,page,out,...rest]=process.argv.slice(2);
const opt=Object.fromEntries(rest.reduce((all,v,i)=>v.startsWith("--")?[...all,[v.slice(2),rest[i+1]??""]]:all,[]));
const [width,height]=(opt.size||"1080x1920").split("x").map(Number),fps=Number(opt.fps||30),scale=Number(opt.scale||1);
const root=fs.realpathSync(folder),kit=path.join(path.dirname(fileURLToPath(import.meta.url)),"..","kit");
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml",".otf":"font/otf",".ttf":"font/ttf",".woff2":"font/woff2",".mp4":"video/mp4",".webm":"video/webm"};
const missing=new Set();
const server=http.createServer((req,res)=>{
  // A page finds the studio's typefaces and its 3D set under /kit/, wherever ArkOS is installed.
  const asked=decodeURIComponent(new URL(req.url,"http://x").pathname),base=asked.startsWith("/kit/")&&!fs.existsSync(path.join(root,asked))?kit:root,file=base===kit?path.join(kit,asked.slice(5)):path.join(root,asked);
  if(path.relative(base,file).startsWith("..")||!fs.existsSync(file)||!fs.statSync(file).isFile()){if(!file.endsWith("favicon.ico"))missing.add(path.relative(root,file));res.writeHead(404);return res.end();}
  const size=fs.statSync(file).size,range=/bytes=(\d+)-(\d*)/.exec(req.headers.range||"");
  const head={"Content-Type":types[path.extname(file).toLowerCase()]||"application/octet-stream","Accept-Ranges":"bytes"};
  if(range){const a=Number(range[1]),b=range[2]?Number(range[2]):size-1;res.writeHead(206,{...head,"Content-Range":`bytes ${a}-${b}/${size}`,"Content-Length":b-a+1});return fs.createReadStream(file,{start:a,end:b}).pipe(res);}
  res.writeHead(200,{...head,"Content-Length":size});fs.createReadStream(file).pipe(res);
});
await new Promise(done=>server.listen(0,"127.0.0.1",done));
const require=createRequire(process.env.ARKOS_HYPERFRAMES?pathToFileURL(process.env.ARKOS_HYPERFRAMES):import.meta.url);
let puppeteer;
for(const name of ["puppeteer-core","puppeteer"]){try{puppeteer=require(name);break;}catch{}}
if(!puppeteer){console.error("The page renderer needs HyperFrames' own browser driver. Open ArkOS settings and set up the studio tools.");process.exit(3);}
function browserPath(){
  const seen=[],home=os.homedir();
  const walk=(dir,depth)=>{try{for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isFile()&&/^(chrome-headless-shell|chrome)(\.exe)?$/.test(e.name))seen.push(p);else if(e.isDirectory()&&depth)walk(p,depth-1);}}catch{}};
  for(const d of [path.join(home,".cache","hyperframes"),path.join(home,".cache","puppeteer")])walk(d,5);
  const own=seen.sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs).find(p=>/headless-shell/.test(p))||seen[0];
  return own||[process.env.ProgramFiles,process.env["ProgramFiles(x86)"],process.env.LOCALAPPDATA].filter(Boolean).flatMap(b=>[path.join(b,"Google/Chrome/Application/chrome.exe"),path.join(b,"Microsoft/Edge/Application/msedge.exe")]).concat("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/usr/bin/google-chrome","/usr/bin/chromium").find(p=>fs.existsSync(p));
}
const executablePath=browserPath();
if(!executablePath){console.error("No Chrome was found for rendering.");process.exit(3);}
const errors=[];
const start=Number(opt.start||0);
let end=Number(opt.end||0);
const spread=/^every:(\d+)$/.exec(opt.at||"");   // --at every:9 = nine moments, spread over the whole film
let moments=opt.at&&!spread?opt.at.split(",").map(Number):spread?[]:null;
const lanes=moments?1:Math.max(1,Math.min(4,Number(opt.workers||Math.floor(os.cpus().length/4))));
const browser=await puppeteer.launch({executablePath,headless:true,args:["--use-gl=angle","--ignore-gpu-blocklist","--enable-webgl","--hide-scrollbars","--force-color-profile=srgb","--disable-background-timer-throttling","--disable-renderer-backgrounding","--disable-backgrounding-occluded-windows"],protocolTimeout:300000});
async function open(){
  const tab=await browser.newPage();
  await tab.setViewport({width,height,deviceScaleFactor:scale});
  await tab.evaluateOnNewDocument(q=>{window.__QUALITY__=q;},moments?"look":opt.quality==="draft"?"draft":"final");
  tab.on("pageerror",e=>errors.push(String(e.message||e).slice(0,240)));
  tab.on("console",m=>{if(m.type()==="error"&&!/favicon|404/.test(m.text()))errors.push(m.text().slice(0,240));});
  await tab.goto(`http://127.0.0.1:${server.address().port}/${page.split(path.sep).join("/")}`,{waitUntil:"domcontentloaded",timeout:60000});
  await tab.waitForFunction("window.__READY__===true && typeof window.renderAt==='function'",{timeout:60000});
  return tab;
}
// What a viewer couldn't read, of the words that are really on the page: cut off by the frame, too small, or lying on each other.
// Words that are just coming in or going out behind a mask don't count, and neither does what is marked data-layout-ignore.
const WORDS=()=>{
  const W=innerWidth,H=innerHeight,seen=[],out=[],say=(what,t,more)=>out.push({what,text:t.replace(/\s+/g," ").trim().slice(0,60),...more});
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for(let n;(n=walk.nextNode());){
    const e=n.parentElement;
    if(!n.textContent.trim()||!e||e.closest("script,style,template,noscript,title,[data-layout-ignore]"))continue;
    const s=getComputedStyle(e);if(s.visibility==="hidden"||s.display==="none")continue;
    const range=document.createRange();range.selectNodeContents(n);const b=range.getBoundingClientRect();
    let box=[b.left,b.top,b.right,b.bottom],solid=1,block=e;
    if(b.width<1||b.height<1)continue;
    for(let p=e;p&&p!==document.documentElement;p=p.parentElement){const q=getComputedStyle(p);solid*=Number(q.opacity);if(q.overflow!=="visible"&&p!==document.body){const r=p.getBoundingClientRect();if(r.width<W*.98||r.height<H*.98)box=[Math.max(box[0],r.left),Math.max(box[1],r.top),Math.min(box[2],r.right),Math.min(box[3],r.bottom)];}if(/inline/.test(getComputedStyle(block).display))block=p;}
    const all=b.width*b.height,left=Math.max(0,box[2]-box[0])*Math.max(0,box[3]-box[1]);
    if(solid<.5||left<all*.7)continue;
    const inside=Math.max(0,Math.min(box[2],W)-Math.max(box[0],0))*Math.max(0,Math.min(box[3],H)-Math.max(box[1],0));
    if(inside<all*.1)continue;
    if(box[0]<-b.width*.02||box[2]>W+b.width*.02||box[1]<-b.height*.12||box[3]>H+b.height*.12)say("cut",block.textContent);
    const zoom=e.offsetHeight?e.getBoundingClientRect().height/e.offsetHeight:1,px=parseFloat(s.fontSize)*zoom,least=Math.min(W,H)*.024;
    if(px<least)say("small",n.textContent,{px:Math.round(px),least:Math.ceil(least)});
    const pad=b.height*.18;seen.push({block,text:block.textContent,box:[box[0],box[1]+pad,box[2],box[3]-pad]});
  }
  for(let i=0;i<seen.length;i++)for(let k=i+1;k<seen.length;k++){
    const a=seen[i],b=seen[k];if(a.block===b.block||a.block.contains(b.block)||b.block.contains(a.block))continue;
    const w=Math.min(a.box[2],b.box[2])-Math.max(a.box[0],b.box[0]),h=Math.min(a.box[3],b.box[3])-Math.max(a.box[1],b.box[1]),size=q=>(q[2]-q[0])*(q[3]-q[1]);
    if(w>0&&h>0&&w*h>Math.min(size(a.box),size(b.box))*.2)say("over",a.text,{other:b.text.replace(/\s+/g," ").trim().slice(0,60)});
  }
  return out.filter((x,i)=>out.findIndex(y=>y.what===x.what&&y.text===x.text)===i).slice(0,12);
};
const shot=async(tab,x,type="jpeg")=>{
  await tab.evaluate(v=>window.renderAt(v),opt.clock==="seconds"?x/fps:x);
  return Buffer.from(await tab.screenshot({type,...(type==="jpeg"?{quality:97}:{}),captureBeyondViewport:false}));
};
let code=0;
try{
  const first=await open();
  if(!end)end=await first.evaluate(rate=>{const f=Number(window.__TOTAL_FRAMES__);if(f>0)return f;const s=Number(window.__DURATION__||window.DURATION);return s>0?Math.round(s*rate):0;},fps);
  if(spread&&end)moments=Array.from({length:Number(spread[1])},(_,i)=>Math.round((i+.5)/Number(spread[1])*end)/fps);
  if(!end&&!moments)throw Error("The page doesn't say how long it is. Set window.__TOTAL_FRAMES__ (frames) or window.__DURATION__ (seconds) before window.__READY__.");
  if(moments){
    fs.mkdirSync(out,{recursive:true});
    const words=[];let each=0;
    for(const t of moments){
      const began=Date.now();
      fs.writeFileSync(path.join(out,"at-"+Math.round(t*1000)/1000+"s.png"),await shot(first,opt.clock==="seconds"?t*fps:Math.round(t*fps),"png"));
      each=Math.max(each,Date.now()-began);
      for(const w of await first.evaluate(WORDS))words.push({at:Math.round(t*100)/100,...w});
    }
    console.log(JSON.stringify({pictures:moments.length,frames:end,each:each/1000,words}));
  }else{
    const tabs=[first,...await Promise.all(Array.from({length:lanes-1},open))];
    fs.mkdirSync(path.dirname(path.resolve(out)),{recursive:true});
    const ff=spawn("ffmpeg",["-y","-hide_banner","-loglevel","error","-f","image2pipe","-c:v","mjpeg","-framerate",String(fps),"-i","-","-c:v","libx264","-preset",opt.quality==="draft"?"veryfast":"medium","-crf",opt.quality==="draft"?"20":"14","-pix_fmt","yuv420p","-vf","scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709:out_range=tv","-colorspace","bt709","-color_primaries","bt709","-color_trc","bt709","-movflags","+faststart",out],{stdio:["pipe","inherit","inherit"],windowsHide:true});
    const closed=once(ff,"close");
    const ready=new Map();let next=start,written=start,failed;
    const began=Date.now();
    await Promise.all(tabs.map(async tab=>{
      while(next<end&&!failed){
        const f=next++;
        while(f-written>lanes*6&&!failed)await new Promise(r=>setTimeout(r,4));
        try{ready.set(f,await shot(tab,f));}catch(e){failed=e;return;}
        while(ready.has(written)){
          const data=ready.get(written);ready.delete(written);written++;
          if(!ff.stdin.write(data))await Promise.race([once(ff.stdin,"drain"),closed]);
          if((written-start)%150===0)console.log(`frame ${written-start} of ${end-start}, ${((written-start)/((Date.now()-began)/1000)).toFixed(1)} a second`);
        }
      }
    }));
    ff.stdin.end();
    const [rc]=await closed;
    if(failed)throw failed;
    if(rc)throw Error("ffmpeg could not write the film.");
    console.log(JSON.stringify({frames:end-start,seconds:(end-start)/fps}));
  }
}catch(e){console.error(String(e.message||e));code=1;}
await browser.close().catch(()=>{});
server.close();
if(missing.size)console.error("Files the page asked for and did not find: "+[...missing].slice(0,12).join(", "));
if(errors.length){console.error("Errors on the page: "+[...new Set(errors)].slice(0,8).join(" | "));code||=2;}
process.exit(code);
