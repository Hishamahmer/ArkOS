import { tasks, matches, workRoute } from "../templateStudio/WorkflowPicker";
import { useEffect, useMemo, useState } from "react";
import { Command, Palette, Search, Sparkles, Terminal, X, Keyboard } from "lucide-react";
import type { PageRoute, RightSurfaceKind, SkillRecord, Thread } from "../types";
import { BUILTIN_THEME_LIST } from "../themes";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  threads: Thread[];
  skills: SkillRecord[];
  onNavigate: (r: PageRoute) => void;
  onSelectThread: (id: string) => void;
  onOpenPanel: (k: RightSurfaceKind) => void;
  onNewChat: () => void;
  onApplyTheme: (themeId: string) => void;
  onOpenThemeEditor: () => void;
  onToggleTerminal: () => void;
  onInsertSkill: (skillName: string) => void;
}

export function CommandPalette({
  open,
  onClose,
  threads,
  skills,
  onNavigate,
  onSelectThread,
  onOpenPanel,
  onNewChat,
  onApplyTheme,
  onOpenThemeEditor,
  onToggleTerminal,
  onInsertSkill,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    setSelectedIdx(0);
    if(!open)setQuery("");
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: Array<{ id: string; group: string; label: string; terms?:string; hint?: string; run: () => void }> = [
      { id:"r-create", group:"Pages",label:"Create",terms:"templates workflows new video design ad",run:()=>onNavigate("create") },
      { id:"r-chat",group:"Actions",label:"New chat",hint:"Ctrl+N",run:onNewChat },
      { id:"r-screens",group:"My library",label:"Screens & images",terms:"ui assets library",run:()=>onNavigate("screens") },
      { id:"r-capture",group:"Create",label:"Capture app screens",terms:"extract screenshot recording assets",run:()=>onNavigate("capture") },
      { id:"r-media",group:"Create",label:"Generate media",terms:"quick create image video music voice 3d",run:()=>onNavigate("media") },
      { id:"r-ad",group:"Create",label:"Make an ad",terms:"meta ads",run:()=>onNavigate("create-ads") },
      { id:"r-video",group:"Create",label:"Make a video",run:()=>onNavigate("create-video") },
      { id:"r-edit",group:"Create",label:"Edit footage",run:()=>onNavigate("create-edit") },
      { id:"r-graphic",group:"Create",label:"Design a graphic",run:()=>onNavigate("create-graphics") },
      { id:"r-tasks",group:"Tasks",label:"Activity",terms:"background tasks",run:()=>onNavigate("activity") },
      { id:"r-routines",group:"Tasks",label:"Saved tasks",terms:"scheduled routines",run:()=>onNavigate("routines") },
      { id:"r-brands",group:"My library",label:"Brand kits",run:()=>onNavigate("brands") },
      { id:"r-presets",group:"My library",label:"Saved setups",terms:"presets",run:()=>onNavigate("saved") },
      { id:"r-styles",group:"Create",label:"Video styles",terms:"style library drops",run:()=>onNavigate("drops") },
      { id:"r-techniques",group:"Create",label:"Editing techniques",run:()=>onNavigate("techniques") },
      { id:"r-usage",group:"Settings",label:"Model usage",run:()=>onNavigate("usage") },
      ...(q?tasks.map(t=>({id:"work-"+t.id,group:"Create",label:t.label,terms:t.words,run:()=>onNavigate(workRoute(t.id))})):[]),
      { id: "theme-editor", group: "Actions", label: "Open Live Theme Editor", hint: "Ctrl+Shift+T", run: () => onOpenThemeEditor() },
      { id: "toggle-term", group: "Actions", label: "Toggle Workspace Terminal", hint: "Ctrl+`", run: () => onToggleTerminal() },
      { id: "p-files", group: "Studio Panels", label: "Open Files Explorer", run: () => onOpenPanel("files") },
      { id: "p-canvas", group: "Studio Panels", label: "Open Infinite Canvas (.vcanvas)", run: () => onOpenPanel("canvas") },
      { id: "p-flows", group: "Studio Panels", label: "Open Mini-Flows Pipeline Builder", run: () => onOpenPanel("flows") },
      { id: "p-voice", group: "Studio Panels", label: "Open Voice Studio", run: () => onOpenPanel("voice") },
      { id: "p-cast", group: "Studio Panels", label: "Open Project Cast", run: () => onOpenPanel("cast") },
      { id: "p-preview", group: "Studio Panels", label: "Open Live Preview + Element Picker", run: () => onOpenPanel("preview") },
      { id: "p-diff", group: "Studio Panels", label: "Open Git Changes / Diff", run: () => onOpenPanel("diff") },
      { id: "p-assets", group: "Studio Panels", label: "Open Deliverables / Assets", run: () => onOpenPanel("assets") },
      { id: "r-projects", group: "Pages", label: "Projects", run: () => onNavigate("projects") },
      { id: "r-explore", group: "Pages", label: "Go to Explore Inspirations", run: () => onNavigate("explore") },
      { id: "r-connectors", group: "Pages", label: "Apps & Models", run: () => onNavigate("connectors") },
      { id: "r-brand", group: "Pages", label: "Project resources", run: () => onNavigate("library-brand-kits") },
      { id: "r-skills", group: "Pages", label: "Skills", run: () => onNavigate("skills") },
      { id: "r-settings", group: "Pages", label: "Settings", run: () => onNavigate("settings") },
      ...BUILTIN_THEME_LIST.map((t) => ({
        id: `theme-${t.id}`,
        group: "Themes",
        label: `Switch Theme -> ${t.label}`,
        hint: t.id,
        run: () => onApplyTheme(t.id),
      })),
      ...(q?threads:threads.slice(0,12)).map((t) => ({
        id: `thr-${t.id}`,
        group: "Chats",
        label: t.title,
        hint: t.model,
        run: () => onSelectThread(t.id),
      })),
      ...(q?skills:skills.slice(0,20)).map((s) => ({
        id: `sk-${s.id}`,
        group: "Skills",
        label: `$${s.name}`,
        hint: s.category,
        run: () => onInsertSkill(s.name),
      })),
    ];
    if (!q) return [...list.slice(0,5),...list.filter(i=>i.id.startsWith("thr-")).slice(0,5)];
    return list.filter(it=>matches(q,[it.label,it.terms,it.group,it.hint].join(" ").toLowerCase()))
      .sort((a,b)=>Number(b.label.toLowerCase().startsWith(q))-Number(a.label.toLowerCase().startsWith(q))).slice(0,24);
  }, [query, threads, skills, onNewChat, onOpenThemeEditor, onToggleTerminal, onOpenPanel, onNavigate, onApplyTheme, onSelectThread, onInsertSkill]);

  useEffect(()=>{
    if(open)document.querySelector('.arkos-modal-panel button[aria-current="true"]')?.scrollIntoView({block:"nearest"});
  },[open,selectedIdx]);
  if (!open) return null;

  return (
    <div onClick={onClose} className="arkos-modal-backdrop fixed inset-0 z-50 flex items-start justify-center bg-black/28 pt-20 backdrop-blur-[2px]">
      <div onClick={(e) => e.stopPropagation()} className="arkos-modal-panel w-full max-w-xl overflow-hidden rounded-2xl border bg-[var(--surface-overlay)] shadow-2xl">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <Search className="size-4 text-[var(--text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, Math.min(items.length - 1, i + 1)));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && items[selectedIdx]) {
                e.preventDefault();
                items[selectedIdx].run();
                onClose();
              }
            }}
            placeholder="Search chats, tools and settings"
            className="flex-1 bg-transparent text-sm text-[var(--text)] outline-none"
          />
          <button onClick={onClose} className="studio-btn studio-btn-ghost !p-1">
            <X className="size-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {items.map((it, idx) => (
            <button
              key={it.id}
              aria-current={idx===selectedIdx?"true":undefined}
              onMouseEnter={() => setSelectedIdx(idx)}
              onClick={() => {
                it.run();
                onClose();
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                idx === selectedIdx ? "bg-[var(--surface-raised)] text-[var(--text)]" : "hover:bg-[var(--sidebar-row-hover)]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {it.group === "Themes" ? (
                  <Palette className="size-3.5 text-[var(--accent)]" />
                ) : it.group === "Actions" ? (
                  <Command className="size-3.5 text-[var(--accent)]" />
                ) : it.group === "Studio Panels" ? (
                  <Terminal className="size-3.5 text-sky-400" />
                ) : (
                  <Sparkles className="size-3.5 text-[var(--text-muted)]" />
                )}
                <span className="font-medium">{it.label}</span>
                <span className="rounded bg-[var(--secondary)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">{it.group}</span>
              </div>
              {it.hint && <span className="font-mono-code text-[11px] text-[var(--text-muted)]">{it.hint}</span>}
            </button>
          ))}
          {items.length === 0 && <div className="py-10 text-center text-xs text-[var(--text-muted)]">No results. Try a different word.</div>}
        </div>
      </div>
    </div>
  );
}

export function ShortcutsModal({ open, onClose, keybindings }: { open: boolean; onClose: () => void; keybindings: Array<{ command: string; keys: string; category: string; label: string }> }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div onClick={onClose} className="arkos-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/28 p-4 backdrop-blur-[2px]">
      <div onClick={(e) => e.stopPropagation()} className="arkos-modal-panel w-full max-w-lg overflow-hidden rounded-2xl border bg-[var(--surface-overlay)] shadow-2xl">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Keyboard className="size-4 text-[var(--accent)]" /> Keyboard Shortcuts
          </div>
          <button onClick={onClose} className="studio-btn studio-btn-ghost !p-1">
            <X className="size-4" />
          </button>
        </div>
        <div className="max-h-[65vh] overflow-y-auto p-3 space-y-1.5">
          {keybindings.map((kb) => (
            <div key={kb.command} className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--sidebar-row-hover)]">
              <div>
                <div className="font-medium">{kb.label}</div>
                <div className="text-[10.5px] text-[var(--text-muted)]">{kb.category}</div>
              </div>
              <kbd className="rounded-md border bg-[var(--surface-raised)] px-2 py-0.5 font-mono-code text-[11px]">{kb.keys}</kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
