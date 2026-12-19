import type { InspirationItem } from "../types";
import { useEffect, useRef } from "react";

// Keep the still until a decoded frame is on screen. Passing over a shelf
// should not start a row of downloads or leave a decoder running in the background.
export function ReelPreview({poster,video,deferPoster=false}:{poster?:string;video?:string;deferPoster?:boolean}){
  const host=useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    const span=host.current!,button=span.closest("button");
    if(!button||!video)return;
    let timer=0, visible=true, inside=false, player:HTMLVideoElement|undefined;
    const quiet=matchMedia("(prefers-reduced-motion: reduce)");
    const stop=()=>{
      window.clearTimeout(timer);
      span.removeAttribute("data-playing");
      if(player){
        player.pause();
        player.removeAttribute("src");
        player.load();
        player.remove();
        player=undefined;
      }
    };
    const play=()=>{
      if(!inside||!visible||quiet.matches||document.hidden||player||
          document.documentElement.hasAttribute("data-reduce-motion"))return;
      const v=document.createElement("video");
      player=v;v.muted=true;v.loop=true;v.playsInline=true;v.src=video;
      v.addEventListener("playing",()=>{if(player===v)span.setAttribute("data-playing","");},{once:true});
      span.append(v);
      void v.play().catch(()=>{if(player===v)stop();});
    };
    const enter=()=>{inside=true;clearTimeout(timer);timer=window.setTimeout(play,125);};
    const leave=()=>{inside=false;stop();};
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if(!visible)stop();else if(inside)enter();
    });
    observer.observe(span);
    button.addEventListener("mouseenter",enter);button.addEventListener("mouseleave",leave);
    document.addEventListener("visibilitychange",leave);window.addEventListener("blur",leave);
    quiet.addEventListener("change",leave);
    return ()=>{
      observer.disconnect();leave();
      button.removeEventListener("mouseenter",enter);button.removeEventListener("mouseleave",leave);
      document.removeEventListener("visibilitychange",leave);window.removeEventListener("blur",leave);
      quiet.removeEventListener("change",leave);
    };
  },[video]);
  return <span ref={host} className="reel-art" aria-hidden>
    {/* WebView2 can defer visible lazy posters when restored from the background. */}
    {poster&&<img src={poster} loading={deferPoster?"lazy":"eager"} decoding="async" alt=""/>}
  </span>;
}

export const styleNames:Record<string,string>={
  "claude-56-editors":"Editorial type", "monetize-chaos":"Studio motion", "marvel-vs-dc":"Archive collage",
  "crazy-for-you":"Photo doodles", "artemis-ii":"Space", "sunday":"Illustrated city",
  "cut-the-rest":"Kinetic type", "thor-mythology":"Paper diorama", "ai-money-chain":"Financial charts",
};
export const styleKey=(item:InspirationItem)=>item.preview?.match(/\/showcase\/([\w-]+)\//)?.[1]||item.id;
