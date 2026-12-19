import { imageFrom, png, type Settings } from "./library";

export const heights={"9:16":1920,"4:5":1350,"1:1":1080};
export async function artwork(settings:Settings,line:string,selection:Blob,logo?:Blob){
  const image=await imageFrom(selection);
  try{
    const family=settings.kit?.font.trim();
    const font=family&&/^[\p{L}\p{N} ._-]{1,80}$/u.test(family)
      ? ' "'+family+'", Inter, Arial, sans-serif' : " Inter, Arial, sans-serif";
    await document.fonts.load("700 72px"+font).catch(()=>[]);
    const out=document.createElement("canvas"),w=out.width=1080,h=out.height=heights[settings.ratio];
    const ctx=out.getContext("2d")!,mid=w/2, phone=settings.recipe==="phone";
    ctx.imageSmoothingQuality="high";
    const bg=ctx.createLinearGradient(0,0,w*.8,h);
    bg.addColorStop(0,"#0e1018");bg.addColorStop(.63,settings.color);bg.addColorStop(1,"#11121b");
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    ctx.fillStyle="rgba(4,5,15,.35)";ctx.fillRect(0,0,w,h);
    const cy=h*.55;
    for(let i=0;i<5;i++){
      ctx.strokeStyle="rgba(255,255,255,"+(.24-i*.04)+")";ctx.lineWidth=2;
      ctx.beginPath();ctx.ellipse(mid,cy,420+i*80,h*.255+i*32,-.28,0,Math.PI*2);ctx.stroke();
    }
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff";ctx.font="600 31px"+font;
    if(logo){
      const mark=await imageFrom(logo);
      try{
        const k=Math.min(400/mark.width,h*.058/mark.height);
        ctx.drawImage(mark,mid-mark.width*k/2,h*.066-mark.height*k/2,mark.width*k,mark.height*k);
      }finally{mark.close();}
    }else if(settings.brand)ctx.fillText(settings.brand,mid,h*.066,880);
    // Balance the headline around its nearest word boundary and reserve a clear safe area.
    const title=line.trim(), center=title.length/2;
    const split=Array.from(title.matchAll(/\s+/g),m=>m.index!).sort((a,b)=>Math.abs(a-center)-Math.abs(b-center))[0];
    ctx.font="700 "+Math.round(Math.min(94,h*.076))+"px"+font;
    const lines=ctx.measureText(title).width>922&&split?[title.slice(0,split),title.slice(split+1)]:[title];
    const y=h*(settings.brand?.155:.125);
    lines.forEach((t,i)=>ctx.fillText(t,mid,y+(i-(lines.length-1)/2)*Math.min(99,h*.082),938));
    const k=Math.min((phone?756:888)/image.width,h*(phone?.56:.45)/image.height);
    const iw=Math.round(image.width*k),ih=Math.round(image.height*k),x=Math.round(mid-iw/2),top=Math.round(cy-ih/2);
    ctx.save();ctx.shadowColor="rgba(2,4,12,.5)";ctx.shadowBlur=76;ctx.shadowOffsetY=34;
    if(phone){
      ctx.fillStyle="#101117";ctx.strokeStyle="rgba(255,255,255,.6)";ctx.lineWidth=3;
      ctx.beginPath();ctx.roundRect(x-17,top-17,iw+34,ih+34,26);ctx.fill();ctx.stroke();ctx.restore();
    }
    ctx.drawImage(image,x,top,iw,ih);if(!phone)ctx.restore();
    if(settings.detail.trim()){
      ctx.font="700 36px"+font;
      const width=Math.min(896,Math.max(240,ctx.measureText(settings.detail).width+104));
      const pos=h*.919;
      ctx.beginPath();ctx.roundRect(mid-width/2,pos-48,width,96,48);const accent=settings.kit?.accent||"#ffffff";
      ctx.fillStyle=accent;ctx.fill();
      const [r,g,b]=[1,3,5].map(i=>parseInt(accent.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      ctx.fillStyle=settings.kit?(.2126*r+.7152*g+.0722*b>.179?"#000000":"#ffffff"):"#161620";
      ctx.fillText(settings.detail.trim(),mid,pos,width-82);
    }
    return await png(out);
  }finally{image.close();}
}
