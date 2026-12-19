import {screenPath,type SaaSScreen} from "./saas.js";

// A portable, seekable demo layer for the editor. Only numbered files or
// internally decoded PNG previews are allowed. Never interpolate creator text.
export function demoStage(screens:Pick<SaaSScreen,"focus">[],ratio:string,seconds:number,color:string,preview?:string[]){
  const aspects:Record<string,string>={"9:16":"9 / 16","1:1":"1 / 1","4:5":"4 / 5"};
  if(!Object.hasOwn(aspects,ratio)||!Number.isFinite(seconds)||!screens.length)throw Error("Check your ad format.");
  const accent=/^#[a-f0-9]{6}$/i.test(color)?color:"#4254bc";
  const shots=screens.map((s,i)=>{
    const src=preview?preview[i]:screenPath(i);
    if(preview&&!/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(src))throw Error("Invalid preview.");
    return {src,focus:s.focus?{x:Number(s.focus.x),y:Number(s.focus.y)}:null};
  });
  return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self' data: file:">
<title>Product demo</title><style>
*{box-sizing:border-box}body{margin:0;display:grid;place-items:center;height:100vh;overflow:hidden;background:#111}
main{position:relative;overflow:hidden;aspect-ratio:${aspects[ratio]};width:min(100vw,calc(100vh * ${aspects[ratio]}));background:linear-gradient(145deg,${accent}15,#f6f7fb 70%),white;container-type:size}
section{position:absolute;overflow:hidden;border-radius:2cqw;box-shadow:0 3cqw 8cqw #0e193222,0 0 0 .1cqw #0001;background:white;will-change:transform}
img{display:block;position:absolute;width:100%;height:100%;inset:0}
body:focus-visible main{outline:2px solid ${accent};outline-offset:-2px}
@media(prefers-reduced-motion:reduce){section{will-change:auto}}
</style></head>
<body tabindex="0" aria-label="Product demo. Press Space to pause or play."><main><section></section></main>
<script>
const shots=${JSON.stringify(shots)};
const duration=${Math.max(1,seconds-6)}, stage=document.querySelector('main'), layer=document.querySelector('section');
const images=shots.map((shot,i)=>{const img=new Image();img.alt="Screen "+(i+1);img.src=shot.src;return img});
let last=-1,frame=0,start=0,paused=0,playing=false;
function seek(t){
  const h=stage.clientHeight,w=stage.clientWidth;
  const time=Math.min(shots.length-.000001,Math.max(t,0)*shots.length/duration);
  const i=Math.floor(time),f=time-i,img=images[i],anchor=shots[i].focus;
  const fit=Math.min(.92*w/img.naturalWidth,.82*h/img.naturalHeight);
  const a=img.naturalWidth*fit,b=img.naturalHeight*fit;
  if(last!==i){layer.replaceChildren(img);last=i}
  const ramp=Math.min(1,Math.max(0,(f-.12)/.43)),ease=ramp*ramp*(3-2*ramp);
  const zoom=1+(anchor?Math.min(1.55,Math.max(.35,img.naturalWidth/img.naturalHeight*.76)):.05)*ease;
  const clamp=(value,span)=>Math.sign(value)*Math.min(Math.abs(value),Math.max(0,span));
  const x=anchor?clamp((.5-anchor.x)*a*zoom,(a*zoom-w*.92)/2):0;
  const y=anchor?clamp((.5-anchor.y)*b*zoom,(b*zoom-h*.82)/2):0;
  Object.assign(layer.style,{left:(w-a)/2+'px',top:(h-b)/2+'px',width:a+'px',height:b+'px',transform:'translate('+x+'px,'+y+'px) scale('+zoom+')'});
}
function tick(now){paused=((now-start)/1000)%duration;seek(paused);frame=requestAnimationFrame(tick)}
function stop(){cancelAnimationFrame(frame);playing=false}
function play(){stop();start=performance.now()-paused*1000;playing=true;frame=requestAnimationFrame(tick)}
function toggle(){playing?stop():play()}
window.demo={duration,seek(t){stop();paused=t;seek(t)},play};
window.demo.ready=Promise.all(images.map(img=>img.decode())).then(()=>{
  seek(0);if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
  addEventListener('resize',()=>seek(paused));document.body.onclick=toggle;
  document.onkeydown=e=>{if(e.code==='Space'){e.preventDefault();toggle()}};
}).catch(()=>{document.body.textContent='Keep the approved screens in inputs next to this file.';document.body.style.color='white'});
</script></body></html>`;
}

