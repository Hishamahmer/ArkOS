import { memo } from "react";
import { Check, Film, Maximize2, Minimize2, Plus, Sparkles, Star, X } from "lucide-react";
import type { BrandKit, CastMember, Deliverable, FileTreeNode, ProposedPlan, RightPanelTab } from "../types";
import { FilesPanel, FileViewerPanel } from "./panels/FilesAndViewerPanel";
import { CanvasBoardPanel } from "./panels/CanvasBoardPanel";
import { CastPanel, VoicePanel } from "./panels/VoiceAndCastPanels";
import { DiffPanel, FlowsPanel } from "./panels/FlowsDiffPreviewPanels";
import { MotionGraphicsEditor } from "./panels/MotionGraphicsEditor";
import { LineagePanel } from "./panels/LineagePanel";
import { V2VideoReviewPanel } from "./panels/V2VideoReviewPanel";
import { api } from "../api";

interface RightPanelDockProps {
  tabs: RightPanelTab[];
  activeTabId: string | null;
  maximized: boolean;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onToggleMaximize: () => void;
  onCloseDock: () => void;
  projectId: string | null;
  threadId: string | null;
  fileTree: FileTreeNode[];
  onRefreshFiles: () => void;
  onOpenFile: (relPath: string) => void;
  cast: CastMember[];
  onReloadCast: () => void;
  brandKits: BrandKit[];
  deliverables: Deliverable[];
  onReloadDeliverables: () => void;
  plans: ProposedPlan[];
  onSelectThread?: (id: string) => void;
  onReloadThreads?: () => void;
  onInsertIntoComposer: (text: string) => void;
  onNotify: (msg: string) => void;
}

export const RightPanelDock = memo(function RightPanelDock({
  tabs,
  activeTabId,
  maximized,
  onSelectTab,
  onCloseTab,
  onToggleMaximize,
  onCloseDock,
  projectId,
  threadId,
  fileTree,
  onRefreshFiles,
  onOpenFile,
  cast,
  onReloadCast,
  brandKits,
  deliverables,
  onReloadDeliverables,
  plans,
  onSelectThread,
  onReloadThreads,
  onInsertIntoComposer,
  onNotify,
}: RightPanelDockProps) {
  if (tabs.length === 0) return null;
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  return (
    <section className={`arkos-dock-enter flex h-full flex-col border-l bg-[var(--chrome)] ${maximized ? "flex-1" : "w-[44%] min-w-[340px] max-w-[740px]"}`}>
      {/* Multi-Tab Header */}
      <div className="flex items-center justify-between gap-2 border-b bg-[var(--toolbar)] px-2 py-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {tabs.length>1 ? <>
            <select value={activeTab.id} aria-label="Open panels and files" className="panel-chooser"
              onChange={e=>onSelectTab(e.target.value)}>
              {tabs.map(t=><option value={t.id} key={t.id}>{t.title}</option>)}
            </select>
            <button className="studio-btn studio-btn-ghost" aria-label={"Close "+activeTab.title} title="Close this view"
              onClick={()=>onCloseTab(activeTab.id)}><X size={14}/></button>
          </> : <span className="truncate px-2 text-sm font-semibold">{activeTab.title}</span>}
        </div>
        <div className="flex items-center gap-1 pl-2">
          <button onClick={onToggleMaximize} title="Maximize / Restore" className="studio-btn studio-btn-ghost !p-1">
            {maximized ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
          <button onClick={onCloseDock} title="Close Right Dock" className="studio-btn studio-btn-ghost !p-1">
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Active Surface Body */}
      <div className="flex-1 overflow-hidden">
        {activeTab.kind === "files" && (
          <FilesPanel projectId={projectId} tree={fileTree} onRefresh={onRefreshFiles} onOpenFile={onOpenFile} onNotify={onNotify} />
        )}
        {activeTab.kind === "file" && activeTab.filePath && (
          <FileViewerPanel projectId={projectId} filePath={activeTab.filePath} brandKits={brandKits} onNotify={onNotify} />
        )}
        {activeTab.kind === "canvas" && <CanvasBoardPanel projectId={projectId} onNotify={onNotify} />}
        {activeTab.kind === "voice" && <VoicePanel projectId={projectId} onNotify={onNotify} />}
        {activeTab.kind === "cast" && <CastPanel projectId={projectId} cast={cast} onReload={onReloadCast} onInsertMention={onInsertIntoComposer} />}
        {activeTab.kind === "flows" && <FlowsPanel projectId={projectId} threadId={threadId} onNotify={onNotify} />}
        {activeTab.kind === "diff" && <DiffPanel projectId={projectId} onNotify={onNotify} />}
        {activeTab.kind === "preview" && (
          <V2VideoReviewPanel
            projectId={projectId}
            initialBrowserUrl={activeTab.filePath}
            onSendCommentsToChat={onInsertIntoComposer}
            onNotify={onNotify}
          />
        )}
        {activeTab.kind === "motion" && <MotionGraphicsEditor projectId={projectId} onNotify={onNotify} />}
        {activeTab.kind === "lineage" && (
          <LineagePanel
            threadId={threadId}
            projectId={projectId}
            onSelectThread={(id) => onSelectThread?.(id)}
            onReloadThreads={() => onReloadThreads?.()}
            onNotify={onNotify}
          />
        )}

        {activeTab.kind === "assets" && (
          <div className="h-full overflow-y-auto p-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold flex items-center gap-1.5"><Film className="size-4 text-[var(--accent)]" /> Tracked Deliverables ({deliverables.length})</span>
            </div>
            {deliverables.length === 0 && (
              <div className="rounded-xl border border-dashed p-8 text-center text-[var(--text-muted)]">
                Generated images, MP4 renders, and audio takes appear here automatically with version history and Pick/Promote badges.
              </div>
            )}
            {deliverables.map((d) => (
              <div key={d.id} className="rounded-xl border bg-[var(--surface)] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold">{d.name} <span className="font-mono-code text-[10px] text-[var(--accent)]">v{d.version}</span></div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">{d.kind} · {d.mime}</div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={async () => { await api.patch(`/api/deliverables/${d.id}`, { picked: !d.picked }); onReloadDeliverables(); }}
                      className={`studio-btn !px-2 !py-1 !text-[10.5px] ${d.picked ? "studio-btn-primary" : "studio-btn-outline"}`}
                    >
                      <Star className="size-3" /> {d.picked ? "Picked" : "Pick"}
                    </button>
                    <a href={d.url} target="_blank" rel="noreferrer" className="studio-btn studio-btn-outline !px-2 !py-1 !text-[10.5px]">Open</a>
                  </div>
                </div>
                {d.mime.startsWith("image/") && <img src={d.url} alt={d.name} className="max-h-36 w-full rounded-lg object-cover" />}
                {d.mime.startsWith("video/") && <video src={d.url} controls className="max-h-40 w-full rounded-lg bg-black" />}
                {d.mime.startsWith("audio/") && <audio src={d.url} controls className="w-full" />}
              </div>
            ))}
          </div>
        )}

        {activeTab.kind === "plan" && (
          <div className="h-full overflow-y-auto p-3 space-y-3 text-xs">
            <div className="font-semibold">Thread Execution Plans ({plans.length})</div>
            {plans.map((pl) => {
              const steps = (() => { try { return JSON.parse(pl.steps_json || "[]") as Array<{ id: string; label: string; done: boolean }>; } catch { return []; } })();
              return (
                <div key={pl.id} className="rounded-xl border bg-[var(--surface)] p-3 space-y-2">
                  <div className="font-semibold">{pl.title}</div>
                  {steps.map((s) => (
                    <div key={s.id} className="flex items-center gap-2">
                      <Check className={`size-3.5 ${s.done ? "text-emerald-400" : "text-[var(--text-muted)]/40"}`} />
                      <span>{s.label}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        {(activeTab.kind === "pull-requests" || activeTab.kind === "agent" || activeTab.kind === "widget") && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-xs">
            <Sparkles className="size-8 text-[var(--accent)]" />
            <div className="font-semibold capitalize">{activeTab.kind.replace("-", " ")} Dock</div>
            <p className="max-w-xs text-[var(--text-muted)]">
              {activeTab.kind === "pull-requests"
                ? "Connect a Git remote or view the full Pull Requests inbox from the sidebar to review diffs and leave inline review threads."
                : activeTab.kind === "agent"
                  ? "Delegate parallel sub-chats from any thread and monitor collaboration leases here."
                  : "Pin any interactive HTML/JS widget from Library -> Widgets to keep live controls docked while you work."}
            </p>
            <button onClick={() => onInsertIntoComposer("Delegate a parallel review task to a sub-chat.")} className="studio-btn studio-btn-outline">
              <Plus className="size-3.5" /> Start Action in Chat
            </button>
          </div>
        )}
      </div>
    </section>
  );
});
