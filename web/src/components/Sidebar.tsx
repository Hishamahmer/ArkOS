import { Fragment } from "react";
import { getTimeRange } from "../open-webui/history";
import { memo, useEffect, useRef, useState } from "react";
import {
  ListChecks,
  Archive,
  Grid2X2,
  Images,
  Search,
  DownloadCloud,
  Folder,
  FolderPlus,
  GitBranch,
  HelpCircle,
  PanelsTopLeft,
  MessageSquarePlus,
  MoreHorizontal,
  PenLine,
  Pin,
  Settings,
  SquarePen,
  Trash2,
  UserRound,
} from "lucide-react";
import type { ActivationSummary, ActivityJob, PageRoute, PetRecord, Project, ProStatusSummary, Thread } from "../types";

interface SidebarProps {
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
  const creating=route==="create"||route.startsWith("create-")||route.startsWith("work:")||
    ["media","capture","drops","techniques","explore"].includes(route);
  const saved=["screens","brands","saved"].includes(route)||route.startsWith("library-");
  const tasks=route==="activity"||route==="routines";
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
          aria-current={active?"page":undefined} data-thread={t.status}
          onClick={() => onSelectThread(t.id)}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition-[background-color,color,box-shadow] duration-150 ${
            active
              ? "bg-[var(--sidebar-row-active)] text-[var(--text)] font-medium shadow-[0_1px_2px_rgba(17,17,19,0.06)] ring-1 ring-black/[0.05]"
              : highlightCard
                ? "bg-[var(--sidebar-row-hover)] text-[var(--text)] hover:bg-black/[0.065]"
                : "text-[var(--sidebar-foreground)]/80 hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
          }`}
        >
          {highlightCard && <Pin className="size-3.5 shrink-0 text-[var(--sidebar-muted)]" />}
          <span className="flex-1 truncate">{t.title}</span>
          {t.status==="working"&&<span className="working-dot" aria-label="Working"/>}
          {Boolean(t.unread) && <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />}
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            setMenuThreadId((curr) => (curr === t.id ? null : t.id));
          }}
          aria-label={"Options for " + t.title} aria-expanded={menuThreadId === t.id} title="Chat options"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--sidebar-muted)] opacity-0 focus-visible:opacity-100 aria-expanded:opacity-100 transition hover:bg-[var(--surface)] hover:text-[var(--text)] group-hover:opacity-100"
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
        <button onClick={()=>onNavigate("create")} aria-current={creating?"page":undefined} className={navItemClass(creating)}>
          <PanelsTopLeft/><span>Create</span>
        </button>
        <button onClick={()=>onNewChat()} aria-label="New chat" className={navItemClass(route==="home")}>
          <SquarePen/><span>New chat</span><kbd className="ml-auto">Ctrl+N</kbd>
        </button>
        <button onClick={onOpenCommandPalette} aria-label="Search" className={navItemClass(false)}>
          <Search/><span className="flex-1 text-left">Search</span><kbd>Ctrl+K</kbd>
        </button>
        <button onClick={()=>onNavigate("screens")} aria-current={saved?"page":undefined} className={navItemClass(saved)}>
          <Images/><span>My library</span>
        </button>
        <button onClick={()=>onNavigate("activity")} aria-current={tasks?"page":undefined} className={navItemClass(tasks)}>
          <ListChecks/><span>Tasks</span>
          {runningCount>0&&<span className="ml-auto text-xs" aria-label={runningCount+" running"}>{runningCount}</span>}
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

        {!boringSidebar && recentThreads.length>0 && (
          <div className="space-y-1">
            {(expandChats ? recentThreads : recentThreads.slice(0,5)).map((t,i,rows)=>{
              const range = (row:typeof t) => {
                const ms=Date.parse(row.updated_at || row.created_at);
                return Number.isFinite(ms) ? getTimeRange(ms/1000) : "Recent chats";
              };
              const label = expandChats ? range(t) : "Recent chats";
              return <Fragment key={t.id}>
                {(!i || (expandChats && range(rows[i-1])!==label))&&
                  <div className="ow-group">{label}</div>}
                {renderThreadRow(t,false)}
              </Fragment>;
            })}
            {recentThreads.length>5 && <button className="px-2 py-1 text-xs text-[var(--sidebar-muted)] hover:underline"
              aria-expanded={expandChats} onClick={()=>setExpandChats(open=>!open)}>
              {expandChats?"Show fewer":"All chats ("+recentThreads.length+")"}
            </button>}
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
            <button className="rail-add" title="Add project folder" aria-label="Add project folder" onClick={onAddProjectFolder}>
              <FolderPlus size={16}/>
            </button>
          </div>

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
                          ? "font-medium text-[var(--text)] hover:bg-[var(--sidebar-row-hover)]"
                          : "text-[var(--sidebar-foreground)]/80 hover:bg-[var(--sidebar-row-hover)]"
                      }`}
                    >
                      <Folder className="size-3.5 shrink-0" strokeWidth={1.65} style={{ color:isActive?"var(--text)":p.color || "var(--ink-muted)" }} />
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

      </div>
      <div className="border-t border-[var(--sidebar-border)] px-2.5 py-2 space-y-1">
        <button onClick={()=>onNavigate("connectors")} aria-current={route==="connectors"?"page":undefined} className={navItemClass(route==="connectors")}>
          <Grid2X2/><span>Apps &amp; Models</span>
        </button>
        {updateAvailableVersion && (
          <button
            onClick={() => onOpenSettingsTab("updates")}
            className="flex w-full items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/90 px-2.5 py-1.5 text-[12px] font-medium text-emerald-800 transition hover:bg-emerald-100"
          >
            <DownloadCloud className="size-3.5 shrink-0" strokeWidth={1.75} />
            <span className="truncate">Update v{updateAvailableVersion} ready</span>
          </button>
        )}
        <div className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1.5">
          <button
            onClick={() => onOpenSettingsTab("plan")}
            className="flex min-w-0 flex-1 items-center gap-2 text-left hover:opacity-85"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--sidebar-row-active)]">
              <UserRound size={16} strokeWidth={1.65} aria-hidden/>
            </span>
            <span className="truncate text-[13px] font-medium">Account</span>

          </button>

          <div className="flex items-center gap-0.5">
            <button
              onClick={() => onOpenSettingsTab("appearance")}
              aria-label="Settings" title="Settings"
              className="flex size-7 items-center justify-center rounded-md text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
            >
              <Settings className="size-3.5" strokeWidth={1.65} />
            </button>
            <button
              onClick={onOpenHelp}
              aria-label="Help" title="Help and keyboard shortcuts"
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
