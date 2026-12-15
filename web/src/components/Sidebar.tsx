import { memo, useEffect, useRef, useState } from "react";
import {
  Archive,
  Blocks,
  BookMarked,
  CalendarClock,
  Search,
  Compass,
  Crown,
  DownloadCloud,
  Folder,
  FolderPlus,
  GitBranch,
  Hash,
  HelpCircle,
  Layers,
  Clapperboard,
  LayoutTemplate,
  MessageSquarePlus,
  MoreHorizontal,
  PenLine,
  Pin,
  Puzzle,
  Settings2,
  SquarePen,
  Trash2,
  TrendingUp,
  Zap,
} from "lucide-react";
import type { ActivationSummary, ActivityJob, PageRoute, PetRecord, Project, ProStatusSummary, Thread } from "../types";

interface SidebarProps {
  onMetaAds:()=>void;
  collapsed: boolean;
  route: PageRoute;
  onNavigate: (r: PageRoute) => void;
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  threads: Thread[];
  activeThreadId: string | null;
  onSelectThread: (id: string) => void;
  onNewChat: (projectId?: string) => void;
  onAddProjectFolder: () => void;
  onThreadAction: (
    threadId: string,
    action: "pin" | "unpin" | "settle" | "unsettle" | "archive" | "delete" | "fork" | "rename"
  ) => void;
  onOpenCommandPalette: () => void;
  onOpenWhatsNew: () => void;
  onOpenHelp: () => void;
  jobs: ActivityJob[];
  pet: PetRecord | null;
  boringSidebar?: boolean;
  updateAvailableVersion?: string | null;
  proStatus?: ProStatusSummary | null;
  activation?: ActivationSummary | null;
  onOpenSettingsTab: (tab: string) => void;
}

export const Sidebar = memo(function Sidebar({
  collapsed,
  route,
  onNavigate,
  onMetaAds,
  projects,
  activeProjectId,
  onSelectProject,
  threads,
  activeThreadId,
  onSelectThread,
  onNewChat,
  onAddProjectFolder,
  onThreadAction,
  onOpenCommandPalette,
  onOpenWhatsNew,
  onOpenHelp,
  jobs,
  boringSidebar = false,
  updateAvailableVersion = null,
  proStatus = null,
  activation = null,
  onOpenSettingsTab,
}: SidebarProps) {
  const [expandChats,setExpandChats]=useState(false);
  const [menuThreadId, setMenuThreadId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuThreadId) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuThreadId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuThreadId(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuThreadId]);

  const pinnedThreads = threads.filter((t) => Boolean(t.pinned_at) && !t.archived_at);
  const recentThreads = threads.filter((t) => !t.pinned_at && !t.archived_at);
  const runningCount = jobs.filter((j) => j.status === "running").length;

  const navItemClass = (active: boolean) =>
    `desk-nav ${active ? "is-current" : ""} flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-[background-color,color,box-shadow] duration-150 ${
      active
        ? "bg-[var(--sidebar-row-active)] text-[var(--sidebar-foreground)] font-medium shadow-[0_1px_2px_rgba(17,17,19,0.06)] ring-1 ring-black/[0.05]"
        : "text-[var(--sidebar-foreground)]/82 hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--sidebar-foreground)]"
    }`;

  const renderThreadRow = (t: Thread, highlightCard: boolean) => {
    const active = route === "thread" && activeThreadId === t.id;
    return (
      <div key={t.id} className="group relative">
        <button
          onClick={() => onSelectThread(t.id)}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition-[background-color,color,box-shadow] duration-150 ${
            active
              ? "bg-[var(--sidebar-row-active)] text-[var(--text)] font-medium shadow-[0_1px_2px_rgba(17,17,19,0.06)] ring-1 ring-black/[0.05]"
              : highlightCard
                ? "bg-[var(--sidebar-row-hover)] text-[var(--text)] hover:bg-black/[0.065]"
                : "text-[var(--sidebar-foreground)]/80 hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
          }`}
        >
          {highlightCard && <SquarePen className="size-3.5 shrink-0 text-[var(--sidebar-muted)]" />}
          <span className="flex-1 truncate">{t.title}</span>
          {Boolean(t.unread) && <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />}
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            setMenuThreadId((curr) => (curr === t.id ? null : t.id));
          }}
          title="Thread actions"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--sidebar-muted)] opacity-0 transition hover:bg-[var(--surface)] hover:text-[var(--text)] group-hover:opacity-100"
        >
          <MoreHorizontal className="size-3.5" />
        </button>

        {menuThreadId === t.id && (
          <div
            ref={menuRef}
            className="arkos-popover absolute right-1 top-8 z-40 w-40 rounded-xl border bg-[var(--surface-overlay)] p-1 text-xs"
          >
            <button
              onClick={() => {
                setMenuThreadId(null);
                onThreadAction(t.id, t.pinned_at ? "unpin" : "pin");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--sidebar-row-hover)]"
            >
              <Pin className="size-3.5" /> {t.pinned_at ? "Unpin" : "Pin to top"}
            </button>
            <button
              onClick={() => {
                setMenuThreadId(null);
                onThreadAction(t.id, "rename");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--sidebar-row-hover)]"
            >
              <SquarePen className="size-3.5" /> Rename
            </button>
            <button
              onClick={() => {
                setMenuThreadId(null);
                onThreadAction(t.id, "fork");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--sidebar-row-hover)]"
            >
              <GitBranch className="size-3.5" /> Fork branch
            </button>
            <button
              onClick={() => {
                setMenuThreadId(null);
                onThreadAction(t.id, "archive");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--sidebar-row-hover)]"
            >
              <Archive className="size-3.5" /> Archive
            </button>
            <div className="my-1 border-t" />
            <button
              onClick={() => {
                setMenuThreadId(null);
                onThreadAction(t.id, "delete");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="size-3.5" /> Delete
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      aria-hidden={collapsed}
      inert={collapsed}
      aria-label="Workspace"
      className={`desk-sidebar h-full shrink-0 overflow-hidden bg-[var(--sidebar)] text-[var(--sidebar-foreground)] select-none ${
        collapsed ? "opacity-0 pointer-events-none" : "border-r border-[var(--sidebar-border)]"
      }`}
    >
      <div className="desk-rail flex h-full w-[236px] flex-col">
      {/* Primary ArkOS Navigation List */}
      <div className="desk-primary space-y-0.5 px-2.5 pt-2.5">
        <div className="flex items-center justify-between">
          <button onClick={() => onNewChat()} aria-label="New chat" className={`${navItemClass(route === "home")} flex-1`}>
            <MessageSquarePlus className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
            <span>New chat</span><kbd className="ml-auto">Ctrl+N</kbd>
          </button>
        </div>

        <button onClick={onOpenCommandPalette} className={navItemClass(false)}>
          <Search className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
          <span className="flex-1 text-left">Search</span>
          <span className="font-mono-code text-[10px] text-[var(--sidebar-muted)]">Ctrl+K</span>
        </button>

        <button onClick={() => onNavigate("connectors")} aria-current={route === "connectors"?"page":undefined} className={navItemClass(route === "connectors")}>
          <Blocks className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
          <span>Apps &amp; Models</span>
        </button>

        <button onClick={() => onNavigate("template-studio")} aria-current={route === "template-studio"?"page":undefined} className={navItemClass(route === "template-studio")}>
          <LayoutTemplate className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
          <span>Template Studio</span>
        </button>

        <button onClick={onMetaAds} className={navItemClass(false)} title="Remake a competitor ad with your own brand">
          <Clapperboard className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
          <span>Meta ads</span>
        </button>
        <button onClick={() => onNavigate("drops")} aria-current={route === "drops"?"page":undefined} className={navItemClass(route === "drops")}>
          <Layers className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
          <span className="flex-1 text-left">Drops &amp; Templates</span>
        </button>

        <button onClick={() => onNavigate("techniques")} aria-current={route === "techniques"?"page":undefined} className={navItemClass(route === "techniques")}>
          <Compass className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
          <span>Techniques</span>
        </button>

        <button
          onClick={() => onNavigate("library-brand-kits")}
          className={navItemClass(route.startsWith("library-"))}
        >
          <BookMarked className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
          <span>Library</span>
        </button>
      </div>

      {/* Scrollable Middle: Pinned Threads, Projects & Recents */}
      <div className="desk-rail-lower mt-3 flex-1 space-y-5 overflow-y-auto px-2.5 pb-4">
        {/* Pinned / Active Threads Pills (Exact Voyager Look) */}
        {pinnedThreads.length > 0 && (
          <div className="space-y-1">
            {pinnedThreads.map((t) => renderThreadRow(t, true))}
          </div>
        )}

        {/* Recents (hidden when grouped inside projects via Compact/Boring Sidebar) */}
        {!boringSidebar && (
          <div className="space-y-1">
            <div className="px-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--sidebar-muted)]">Chats</div>
            {recentThreads.length === 0 ? (
              <div className="px-2 py-1 text-[11.5px] text-[var(--sidebar-muted)]">Your chats will appear here</div>
            ) : (
              <>
                {(expandChats ? recentThreads : recentThreads.slice(0,5)).map(t=>renderThreadRow(t,false))}
                {recentThreads.length>5 && <button className="px-2 py-1 text-xs text-[var(--sidebar-muted)] hover:underline" aria-expanded={expandChats} onClick={()=>setExpandChats(open=>!open)}>
                  {expandChats?"Show fewer":"All chats ("+recentThreads.length+")"}
                </button>}
              </>
            )}
          </div>
        )}

        {/* Projects Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <button
              onClick={() => onNavigate("projects")}
              className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--sidebar-muted)] hover:text-[var(--text)]"
            >
              Projects
            </button>
          </div>

          <button
            onClick={onAddProjectFolder}
            className="flex w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[background-color,border-color,transform] duration-150 hover:border-black/15 hover:bg-[var(--surface-raised)] active:scale-[0.985]"
          >
            <FolderPlus className="size-3.5 text-[var(--sidebar-muted)]" />
            <span>Add project folder</span>
          </button>

          {projects.length > 0 && (
            <div className="space-y-1 pt-0.5">
              {projects.map((p) => {
                const isActive = activeProjectId === p.id;
                const projThreads = boringSidebar
                  ? threads.filter((t) => t.project_id === p.id && !t.archived_at && !t.pinned_at).slice(0, 6)
                  : [];
                return (
                  <div key={p.id} className="space-y-0.5">
                    <button
                      onClick={() => {
                        onSelectProject(p.id);
                        onNewChat(p.id);
                      }}
                      title={p.workspace_root}
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12.5px] transition-[background-color,color,box-shadow] duration-150 ${
                        isActive
                          ? "bg-[var(--sidebar-row-active)] font-medium text-[var(--text)] shadow-[0_1px_2px_rgba(17,17,19,0.06)] ring-1 ring-black/[0.05]"
                          : "text-[var(--sidebar-foreground)]/80 hover:bg-[var(--sidebar-row-hover)]"
                      }`}
                    >
                      <Folder className="size-3.5 shrink-0" style={{ color: p.color || "#6e6e73" }} />
                      <span className="flex-1 truncate">{p.title}</span>
                    </button>
                    {boringSidebar && projThreads.length > 0 && (
                      <div className="ml-3 border-l border-[var(--sidebar-border)] pl-2 space-y-0.5">
                        {projThreads.map((t) => renderThreadRow(t, false))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <details className="space-y-0.5 border-t border-[var(--sidebar-border)] pt-2">
          <summary className="cursor-pointer rounded-md px-2 py-2 text-[13px] font-medium text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-row-hover)]">More</summary>
          <button onClick={() => onNavigate("usage")} aria-current={route === "usage"?"page":undefined} className={navItemClass(route === "usage")}>
            <TrendingUp className="size-3.5 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
            <span className="text-[12px]">Usage</span>
          </button>
          <button onClick={() => onNavigate("routines")} aria-current={route === "routines"?"page":undefined} className={navItemClass(route === "routines")}>
            <CalendarClock className="size-3.5 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
            <span className="text-[12px]">Routines</span>
          </button>
          <button onClick={() => onNavigate("skills")} aria-current={route === "skills"?"page":undefined} className={navItemClass(route === "skills")}>
            <Puzzle className="size-3.5 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
            <span className="text-[12px]">Skills</span>
          </button>
          <button onClick={() => onNavigate("activity")} aria-current={route === "activity"?"page":undefined} className={navItemClass(route === "activity")}>
            <span className={`size-2 rounded-full ${runningCount > 0 ? "bg-emerald-500 animate-pulse" : "bg-[var(--sidebar-muted)]/40"}`} />
            <span className="flex-1 text-left text-[12px]">Activity</span>
            {runningCount > 0 && <span className="text-[10.5px] font-semibold text-emerald-600">{runningCount}</span>}
          </button>
        </details>
      </div>

      {/* Bottom Footer: Update Pill + What's New + ArkOS Custom Branding */}
      <div className="border-t border-[var(--sidebar-border)] px-2.5 py-2 space-y-1">
        {updateAvailableVersion && (
          <button
            onClick={() => onOpenSettingsTab("updates")}
            className="flex w-full items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/90 px-2.5 py-1.5 text-[12px] font-medium text-emerald-800 transition hover:bg-emerald-100"
          >
            <DownloadCloud className="size-3.5 shrink-0" strokeWidth={1.75} />
            <span className="truncate">Update v{updateAvailableVersion} ready</span>
          </button>
        )}
        <button
          onClick={onOpenWhatsNew}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] text-[var(--sidebar-foreground)]/85 hover:bg-[var(--sidebar-row-hover)]"
        >
          <Zap className="size-3.5 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
          <span>What&apos;s new</span>
        </button>

        <div className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1.5">
          <button
            onClick={() => onOpenSettingsTab("plan")}
            className="flex min-w-0 flex-1 items-center gap-2 text-left hover:opacity-85"
          >
            <img
              src="/arkos-logo.png"
              alt="ArkOS"
              className="size-7 shrink-0 rounded-lg border border-[var(--border)] bg-white object-cover"
            />
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 truncate text-[12px] font-semibold text-[var(--text)]">
                <span>ArkOS</span>
                <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-1 py-px text-[9px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Beta
                </span>
              </div>
              <div className="truncate text-[10.5px] text-[var(--sidebar-muted)]">
              Open testing
              </div>
            </div>
          </button>

          <div className="flex items-center gap-0.5">
            <button
              onClick={() => onOpenSettingsTab("appearance")}
              title="Settings"
              className="flex size-7 items-center justify-center rounded-md text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
            >
              <Settings2 className="size-3.5" strokeWidth={1.65} />
            </button>
            <button
              onClick={onOpenHelp}
              title="Keyboard Shortcuts & Tour"
              className="flex size-7 items-center justify-center rounded-md text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
            >
              <HelpCircle className="size-3.5" strokeWidth={1.65} />
            </button>
          </div>
        </div>
      </div>
      </div>
    </aside>
  );
});
