import { useState } from "react";
import {
  Archive,
  Blocks,
  BookMarked,
  CalendarClock,
  Command,
  Compass,
  Crown,
  DownloadCloud,
  Folder,
  FolderPlus,
  GitBranch,
  HelpCircle,
  Layers,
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

export function Sidebar({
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
  onOpenWhatsNew,
  onOpenHelp,
  jobs,
  boringSidebar = false,
  updateAvailableVersion = null,
  proStatus = null,
  activation = null,
  onOpenSettingsTab,
}: SidebarProps) {
  const [menuThreadId, setMenuThreadId] = useState<string | null>(null);

  if (collapsed) return null;

  const pinnedThreads = threads.filter((t) => Boolean(t.pinned_at) && !t.archived_at);
  const recentThreads = threads.filter((t) => !t.pinned_at && !t.archived_at);
  const runningCount = jobs.filter((j) => j.status === "running").length;

  const navItemClass = (active: boolean) =>
    `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition ${
      active
        ? "bg-[var(--sidebar-row-active)] text-[var(--sidebar-foreground)] font-medium"
        : "text-[var(--sidebar-foreground)]/85 hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--sidebar-foreground)]"
    }`;

  const renderThreadRow = (t: Thread, highlightCard: boolean) => {
    const active = route === "thread" && activeThreadId === t.id;
    return (
      <div key={t.id} className="group relative">
        <button
          onClick={() => onSelectThread(t.id)}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition ${
            active
              ? "bg-[var(--sidebar-row-active)] text-[var(--text)] font-medium"
              : highlightCard
                ? "bg-[var(--sidebar-row-hover)]/85 text-[var(--text)] hover:bg-[var(--sidebar-row-active)]"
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
            onMouseLeave={() => setMenuThreadId(null)}
            className="absolute right-1 top-8 z-40 w-40 rounded-xl border bg-[var(--surface-overlay)] p-1 text-xs shadow-xl"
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
    <aside className="flex h-full w-[236px] shrink-0 flex-col border-r border-[var(--sidebar-border)] bg-[var(--sidebar)] text-[var(--sidebar-foreground)] select-none">
      {/* Primary ArkOS Navigation List */}
      <div className="space-y-0.5 px-2.5 pt-2.5">
        <div className="flex items-center justify-between">
          <button onClick={() => onNewChat()} className={`${navItemClass(route === "home")} flex-1`}>
            <MessageSquarePlus className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
            <span>New chat</span>
          </button>
          <button
            onClick={() => onNewChat()}
            title="Start fresh chat (Ctrl+N)"
            className="flex size-7 items-center justify-center rounded-lg text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
          >
            <PenLine className="size-3.5" strokeWidth={1.65} />
          </button>
        </div>

        <button onClick={onOpenCommandPalette} className={navItemClass(false)}>
          <Command className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
          <span className="flex-1 text-left">Search</span>
          <span className="font-mono-code text-[10px] text-[var(--sidebar-muted)]">Ctrl K</span>
        </button>

        <button onClick={() => onNavigate("connectors")} className={navItemClass(route === "connectors")}>
          <Blocks className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
          <span>Apps &amp; Models</span>
        </button>

        <button onClick={() => onNavigate("drops")} className={navItemClass(route === "drops")}>
          <Layers className="size-4 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
          <span className="flex-1 text-left">Drops &amp; Templates</span>
          {proStatus && proStatus.counts.earlyAccess > 0 && (
            <span className="rounded-md bg-[var(--secondary)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text)]">
              {proStatus.isPro ? "PRO" : `${proStatus.counts.earlyAccess} NEW`}
            </span>
          )}
        </button>

        <button onClick={() => onNavigate("techniques")} className={navItemClass(route === "techniques")}>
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
      <div className="mt-3 flex-1 space-y-5 overflow-y-auto px-2.5 pb-4">
        {/* Pinned / Active Threads Pills (Exact Voyager Look) */}
        {pinnedThreads.length > 0 && (
          <div className="space-y-1">
            {pinnedThreads.map((t) => renderThreadRow(t, true))}
          </div>
        )}

        {/* Projects Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <button
              onClick={() => onNavigate("projects")}
              className="text-[11.5px] font-medium text-[var(--sidebar-muted)] hover:text-[var(--text)]"
            >
              Projects
            </button>
            <button
              onClick={onAddProjectFolder}
              title="Link a local project folder"
              className="rounded p-0.5 text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
            >
              <FolderPlus className="size-3.5" />
            </button>
          </div>

          <button
            onClick={onAddProjectFolder}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:bg-[var(--surface-raised)]"
          >
            <FolderPlus className="size-3.5 text-[var(--sidebar-muted)]" />
            <span>Add project</span>
          </button>

          <p className="px-1 text-[11px] leading-snug text-[var(--sidebar-muted)]">
            A project is a folder on your computer that ArkOS works in
          </p>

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
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12.5px] transition ${
                        isActive
                          ? "bg-[var(--sidebar-row-active)] font-medium text-[var(--text)]"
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

        {/* Recents (hidden when grouped inside projects via Compact/Boring Sidebar) */}
        {!boringSidebar && (
          <div className="space-y-1">
            <div className="px-1 text-[11.5px] font-medium text-[var(--sidebar-muted)]">Recents</div>
            {recentThreads.length === 0 ? (
              <div className="px-2 py-1 text-[11.5px] text-[var(--sidebar-muted)]">No recent chats yet</div>
            ) : (
              recentThreads.slice(0, 18).map((t) => renderThreadRow(t, false))
            )}
          </div>
        )}

        {/* Subtle Secondary Workspace Links */}
        <div className="space-y-0.5 border-t border-[var(--sidebar-border)] pt-3">
          <button onClick={() => onNavigate("usage")} className={navItemClass(route === "usage")}>
            <TrendingUp className="size-3.5 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
            <span className="text-[12px]">Usage</span>
          </button>
          <button onClick={() => onNavigate("routines")} className={navItemClass(route === "routines")}>
            <CalendarClock className="size-3.5 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
            <span className="text-[12px]">Routines</span>
          </button>
          <button onClick={() => onNavigate("skills")} className={navItemClass(route === "skills")}>
            <Puzzle className="size-3.5 shrink-0 text-[var(--sidebar-muted)]" strokeWidth={1.65} />
            <span className="text-[12px]">Skills (66+)</span>
          </button>
          <button onClick={() => onNavigate("activity")} className={navItemClass(route === "activity")}>
            <span className={`size-2 rounded-full ${runningCount > 0 ? "bg-emerald-500 animate-pulse" : "bg-[var(--sidebar-muted)]/40"}`} />
            <span className="flex-1 text-left text-[12px]">Activity</span>
            {runningCount > 0 && <span className="text-[10.5px] font-semibold text-emerald-600">{runningCount}</span>}
          </button>
        </div>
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
                {proStatus?.isPro && <Crown className="size-3 text-amber-500 shrink-0" />}
              </div>
              <div className="truncate text-[10.5px] text-[var(--sidebar-muted)]">
                {proStatus?.isPro ? "ArkOS Pro · Active" : activation?.email || "Community · Free"}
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
    </aside>
  );
}
