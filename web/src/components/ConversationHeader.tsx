import { memo, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import {
  Check, ChevronDown, FileDiff, FolderOpen, GalleryHorizontalEnd, Images,
  MessageCircle, MessagesSquare, Mic, Music2, PenTool, PictureInPicture2, Play, Search,
  SlidersHorizontal, SquarePen, UsersRound, Workflow, type LucideIcon,
} from "lucide-react";
import type { RightSurfaceKind, Thread } from "../types";

type Editor = "vvideo" | "vdesign" | "vdaw";
interface HeaderProps {
  thread: Thread | null;
  chats: Thread[];
  onSwitchChat: (id: string) => void;
  onOpenPanel: (kind: RightSurfaceKind) => void;
  onOpenBuiltInEngine: (kind: RightSurfaceKind, preset?: Editor) => void;
  engineering: boolean;
  lineage: boolean;
  changes: boolean;
}

type Action = [RightSurfaceKind | Editor, string, LucideIcon];
const create: Action[] = [
  ["vvideo", "Edit a video", GalleryHorizontalEnd],
  ["motion", "Animate text and graphics", PictureInPicture2],
  ["vdesign", "Design an image", PenTool],
  ["voice", "Create a voiceover", Mic],
  ["vdaw", "Make music", Music2],
  ["canvas", "Sketch on a canvas", SquarePen],
];
const project: Action[] = [
  ["assets", "Browse project media", Images],
  ["preview", "Preview your work", Play],
  ["cast", "Manage characters", UsersRound],
];

type Popup = "chats" | "tools";

// Mount each list only on demand. A large history shouldn't add work to typing.
export const ConversationHeader = memo(function ConversationHeader({
  thread, chats, onSwitchChat, onOpenPanel, onOpenBuiltInEngine, engineering, lineage, changes,
}: HeaderProps) {
  const id = useId();
  const [popup, setPopup] = useState<Popup | null>(null);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const chatButton = useRef<HTMLButtonElement>(null);
  const toolsButton = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

  function toggle(next: Popup) {
    setQuery("");
    setPopup(open => open === next ? null : next);
  }
  function close() {
    setPopup(null);
    (popup === "chats" ? chatButton : toolsButton).current?.focus({preventScroll: true});
  }
  useEffect(() => {
    if (!popup) return;
    function dismiss(e: Event) {
      if (e.target instanceof Node && !root.current?.contains(e.target)) setPopup(null);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    list.current?.querySelector<HTMLElement>("input,button")?.focus({preventScroll: true});
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [popup]);

  function keydown(e: KeyboardEvent) {
    if (!popup || e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (!list.current?.contains(e.target as Node)) return;
    const buttons = Array.from(list.current.querySelectorAll("button"));
    if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
      e.preventDefault();
      buttons[0]?.click();
    } else if (buttons.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const index = buttons.indexOf(e.target as HTMLButtonElement);
      const down = e.key === "ArrowDown";
      if (!down && index === 0 && popup === "chats") {
        list.current.querySelector("input")?.focus();
      } else {
        const next = index < 0 ? (down ? 0 : buttons.length - 1) : index + (down ? 1 : -1);
        buttons[(next + buttons.length) % buttons.length].focus();
      }
    }
  }

  const filter = query.trim().toLowerCase();
  const matches = popup === "chats" ? chats.filter(t =>
    (t.id === thread?.id || !t.archived_at) && (t.title || "New chat").toLowerCase().includes(filter)
  ) : [];
  function tool([kind, label, Icon]: Action) {
    return <button key={kind} onClick={() => {
      close();
      if (kind === "vvideo" || kind === "vdesign" || kind === "vdaw") onOpenBuiltInEngine("files", kind);
      else onOpenPanel(kind);
    }}><Icon aria-hidden/>{label}</button>;
  }
  return <div className="conversation-bar" ref={root} onKeyDown={keydown}>
    <button className="conversation-title" ref={chatButton} title={thread?.title || "Switch chat"}
      aria-label="Switch chat" aria-haspopup="dialog" aria-expanded={popup === "chats"}
      aria-controls={popup === "chats" ? id : undefined} onClick={() => toggle("chats")}>
      <span>{thread?.title || "Choose a chat"}</span><ChevronDown aria-hidden/>
    </button>
    <button className="conversation-files" aria-label="Files" title="Open project files"
      onClick={() => {setPopup(null); onOpenPanel("files");}}>
      <FolderOpen aria-hidden/><span>Files</span>
    </button>
    <button ref={toolsButton} className="conversation-tools" aria-haspopup="dialog"
      aria-expanded={popup === "tools"} aria-label="More tools" title="More tools"
      aria-controls={popup === "tools" ? id : undefined} onClick={() => toggle("tools")}>
      <SlidersHorizontal aria-hidden/><span>Tools</span><ChevronDown aria-hidden/>
    </button>

    {popup && <div key={popup} ref={list} id={id} className={"conversation-popup " + popup}
      role="dialog" aria-label={popup === "tools" ? "Chat tools" : "Choose a chat"}>
      {popup === "chats" ? <>
        <label><Search aria-hidden/><input type="search" aria-label="Find a chat" placeholder="Find a chat"
          value={query} onChange={e => setQuery(e.target.value)} /></label>
        <div className="conversation-results">
          {matches.map(t => <button key={t.id} aria-current={t.id === thread?.id || undefined}
            onClick={() => {close(); if(t.id !== thread?.id) onSwitchChat(t.id);}}>
            <MessageCircle aria-hidden/><span>{t.title || "New chat"}</span>
            {t.status === "working" && <i className="working-dot" aria-label="Working"/>}
            {t.id === thread?.id && <Check aria-hidden/>}
          </button>)}
          {!matches.length && <p role="status">No matching chats</p>}
        </div>
      </> : <>
        <section><h3>Create</h3>{create.map(tool)}</section>
        <section><h3>Project</h3>{project.map(tool)}
          {lineage && tool(["lineage", "See related chats", MessagesSquare])}
          {engineering && tool(["flows", "Workflows (experimental)", Workflow])}
          {(engineering || changes) && tool(["diff", "Review file changes", FileDiff])}
        </section>
      </>}
    </div>}
  </div>;
});
