import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { flushSync, mount, unmount } from "svelte";
import { writable } from "svelte/store";
import Chat from "./Chat.svelte";
import "./chat.css";

type Area = "banner" | "header" | "attachments" | "toolbar" | "meta" | "progress" | "library";
type ChatView = {
  home: boolean;
  gallery: boolean;
  prompt: string;
  placeholder: string;
  title?: string;
  configured: boolean;
  preparing: boolean;
  commands: {label: string; sub?: string; insert: string}[];
  previous?: string;
  ids: string[];
  input: (value: string) => void;
  upload: (files: FileList) => void;
  save: () => void;
  submit: () => void;
  mention: (insert: string) => void;
  remake: () => void;
  quick: () => void;
  openStudio: () => void;
};
type Props = {
  view: ChatView;
  jump: RefObject<(() => void) | null>;
  panels: Partial<Record<Area, ReactNode>>;
  message: (id: string) => ReactNode;
};

// Keep one Svelte tree for the life of the chat. Portals let the desktop
// tools share their original React providers, refs, project and account.
export function ChatSurface({view, panels, message, jump}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [channel] = useState(() => writable(view));
  const [targets, setTargets] = useState<{areas: Map<Area, Element>; rows: Map<string,Element>}>();
  useLayoutEffect(() => {
    const target = host.current!;
    const chat = mount(Chat,{target,props:{view:channel}});
    jump.current = () => chat.jump();
    flushSync();
    const areas = new Map<Area,Element>();
    target.querySelectorAll<HTMLElement>("[data-ark]").forEach(el => areas.set(el.dataset.ark as Area, el));
    const sync = () => {
      const rows = new Map<string,Element>();
      target.querySelectorAll<HTMLElement>("[data-ark-message]").forEach(el => rows.set(el.dataset.arkMessage!,el));
      setTargets({areas,rows});
    };
    sync();
    const feed = target.querySelector("#messages-container > div");
    const observer = new MutationObserver(sync);
    if (feed) observer.observe(feed,{childList:true});
    return () => {
      observer.disconnect();
      jump.current = null;
      void unmount(chat);
    };
  },[channel,jump]);
  useLayoutEffect(() => { channel.set(view); },[channel,view]);
  const rows = useMemo(() => targets && Array.from(targets.rows, ([id, node]) =>
    createPortal(message(id), node, "message:"+id)
  ), [targets, message]);
  return <>
    <div className="ow-root" ref={host}/>
    {targets && Array.from(targets.areas, ([key, node]) => createPortal(panels[key],node,key))}
    {rows}
  </>;
}
