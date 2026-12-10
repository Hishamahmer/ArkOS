import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  Film,
  Globe,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../../api";

interface ReviewClip {
  id: string;
  name: string;
  filePath: string;
  url: string;
  version: number;
  groupKey: string;
  commentCount: number;
  openCommentCount: number;
}

interface ReviewComment {
  id: string;
  project_id: string;
  file_path: string;
  time_seconds: number;
  author: string;
  body: string;
  status: string;
  created_at: string;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${mm}:${String(ss).padStart(2, "0")}`;
}

export function V2VideoReviewPanel({
  projectId,
  initialBrowserUrl,
  onSendCommentsToChat,
  onNotify,
}: {
  projectId: string | null;
  initialBrowserUrl?: string;
  onSendCommentsToChat: (prompt: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [surface, setSurface] = useState<"review" | "browser">(initialBrowserUrl ? "browser" : "review");

  // Multi-tab Integrated Browser State (default to clean local ArkOS Studio Start page to avoid CSP frame-ancestors blocks)
  const [browserTabs, setBrowserTabs] = useState<Array<{ id: string; title: string; url: string }>>([
    { id: "tab-1", title: "Local Preview", url: initialBrowserUrl || "about:arkos-start" },
  ]);
  const [activeTabId, setActiveTabId] = useState("tab-1");
  const [urlInput, setUrlInput] = useState(initialBrowserUrl || "http://127.0.0.1:4780/api/health");
  const [iframeKey, setIframeKey] = useState(1);

  // V2 Video Review State
  const [clips, setClips] = useState<ReviewClip[]>([]);
  const [activeClipPath, setActiveClipPath] = useState<string>("");
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [allProjectComments, setAllProjectComments] = useState<ReviewComment[]>([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [noteDraft, setNoteDraft] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (initialBrowserUrl) {
      setSurface("browser");
      const newId = `tab-${Date.now()}`;
      setBrowserTabs((p) => [...p, { id: newId, title: initialBrowserUrl.replace(/^https?:\/\//, "").slice(0, 22), url: initialBrowserUrl }]);
      setActiveTabId(newId);
      setUrlInput(initialBrowserUrl);
    }
  }, [initialBrowserUrl]);

  const loadClipsAndComments = useCallback(async () => {
    if (!projectId) return;
    const [cRes, allRes] = await Promise.all([
      api.get<{ clips: ReviewClip[] }>(`/api/video-review/clips?projectId=${projectId}`),
      api.get<{ comments: ReviewComment[] }>(`/api/video-review/all-comments?projectId=${projectId}`),
    ]);
    setClips(cRes.clips || []);
    setAllProjectComments(allRes.comments || []);
    setActiveClipPath((curr) => curr || cRes.clips?.[0]?.filePath || "");
  }, [projectId]);

  useEffect(() => {
    void loadClipsAndComments();
  }, [loadClipsAndComments]);

  const loadClipComments = useCallback(async () => {
    if (!projectId || !activeClipPath) {
      setComments([]);
      return;
    }
    const r = await api.get<{ comments: ReviewComment[] }>(
      `/api/video-review/comments?projectId=${projectId}&filePath=${encodeURIComponent(activeClipPath)}`
    );
    setComments(r.comments || []);
  }, [projectId, activeClipPath]);

  useEffect(() => {
    void loadClipComments();
  }, [loadClipComments]);

  const activeClip = useMemo(() => clips.find((c) => c.filePath === activeClipPath) || clips[0] || null, [clips, activeClipPath]);

  const versionSiblings = useMemo(() => {
    if (!activeClip) return [];
    return clips
      .filter((c) => c.groupKey === activeClip.groupKey)
      .sort((a, b) => b.version - a.version);
  }, [clips, activeClip]);

  const addComment = async () => {
    if (!projectId || !activeClip || !noteDraft.trim()) return;
    await api.post("/api/video-review/comments", {
      project_id: projectId,
      file_path: activeClip.filePath,
      time_seconds: Number(currentTime.toFixed(2)),
      body: noteDraft.trim(),
      author: "You",
    });
    setNoteDraft("");
    await Promise.all([loadClipComments(), loadClipsAndComments()]);
    onNotify(`Added timestamped note at ${fmtTime(currentTime)}`);
  };

  const dispatchAllOpenNotes = () => {
    const open = allProjectComments.filter((c) => c.status !== "resolved");
    if (open.length === 0) {
      onNotify("No open timestamped review notes yet — add notes on a clip first.");
      return;
    }
    const grouped = new Map<string, ReviewComment[]>();
    for (const c of open) {
      const arr = grouped.get(c.file_path) || [];
      arr.push(c);
      grouped.set(c.file_path, arr);
    }
    const lines = ["Please revise all video clips below based on my V2 timestamped review comments and export the next version (v+1):", ""];
    for (const [fp, list] of grouped.entries()) {
      lines.push(`**Clip: \`${fp}\`**`);
      for (const item of list) {
        lines.push(`- [${fmtTime(item.time_seconds)}] ${item.body}`);
      }
      lines.push("");
    }
    onSendCommentsToChat(lines.join("\n"));
    onNotify(`Sent ${open.length} timestamped review note(s) to the chat composer`);
  };

  const activeBrowserTab = browserTabs.find((t) => t.id === activeTabId) || browserTabs[0];

  const navigateBrowser = (nextUrl: string) => {
    const normalized = /^https?:\/\//i.test(nextUrl) ? nextUrl : `http://${nextUrl}`;
    setBrowserTabs((prev) =>
      prev.map((t) => (t.id === activeTabId ? { ...t, url: normalized, title: normalized.replace(/^https?:\/\//, "").slice(0, 22) } : t))
    );
    setUrlInput(normalized);
    setIframeKey((k) => k + 1);
  };

  const openNotesCount = allProjectComments.filter((c) => c.status !== "resolved").length;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--canvas)] text-xs">
      {/* Header Switcher */}
      <div className="flex items-center justify-between gap-2 border-b bg-[var(--surface)] px-3 py-2">
        <div className="segmented-track">
          <button
            onClick={() => setSurface("review")}
            className={`segmented-item !py-1 !px-2.5 !text-[11.5px] inline-flex items-center gap-1.5 ${surface === "review" ? "segmented-item-active" : ""}`}
          >
            <Film className="size-3.5" /> V2 Video Review
          </button>
          <button
            onClick={() => setSurface("browser")}
            className={`segmented-item !py-1 !px-2.5 !text-[11.5px] inline-flex items-center gap-1.5 ${surface === "browser" ? "segmented-item-active" : ""}`}
          >
            <Globe className="size-3.5" /> Integrated Browser
          </button>
        </div>

        {surface === "review" && (
          <button onClick={dispatchAllOpenNotes} className="studio-btn studio-btn-primary !py-1 !px-2.5 !text-[11px]">
            <Send className="size-3" /> Send {openNotesCount} Note{openNotesCount === 1 ? "" : "s"} to Agent
          </button>
        )}
      </div>

      {/* ==================== TAB 1: V2 VERSIONED VIDEO REVIEW ==================== */}
      {surface === "review" && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Clip Picker + Version Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-[var(--surface-raised)]/50 px-3 py-2">
            <select
              value={activeClip?.filePath || ""}
              onChange={(e) => setActiveClipPath(e.target.value)}
              className="studio-input flex-1 !py-1 !text-xs"
            >
              {clips.length === 0 && <option value="">No MP4/WebM clips in project yet</option>}
              {clips.map((c) => (
                <option key={c.id} value={c.filePath}>
                  {c.name} (v{c.version}{c.openCommentCount > 0 ? ` · ${c.openCommentCount} notes` : ""})
                </option>
              ))}
            </select>
            <button onClick={() => void loadClipsAndComments()} className="studio-btn studio-btn-outline !p-1.5" title="Rescan project video clips">
              <RefreshCw className="size-3.5" />
            </button>
          </div>

          {versionSiblings.length > 1 && (
            <div className="flex items-center gap-1.5 border-b px-3 py-1.5">
              <span className="text-[11px] text-[var(--text-muted)]">Versions:</span>
              {versionSiblings.map((v) => (
                <button
                  key={v.id}
                  onClick={() => setActiveClipPath(v.filePath)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                    v.filePath === activeClip?.filePath
                      ? "bg-[var(--text)] text-white"
                      : "bg-[var(--secondary)] text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  v{v.version}
                </button>
              ))}
            </div>
          )}

          {/* Video Player Stage */}
          <div className="border-b bg-black/95 p-3">
            {activeClip ? (
              <video
                ref={videoRef}
                key={activeClip.url}
                src={activeClip.url}
                controls
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                className="mx-auto max-h-56 w-full rounded-lg bg-black"
              />
            ) : (
              <div className="flex h-40 flex-col items-center justify-center gap-2 text-center text-zinc-400">
                <Film className="size-7 opacity-40" />
                <div className="text-xs">Render a clip in Motion Graphics, Video Timeline, Quick Create, or via CLI agents to review versions here.</div>
              </div>
            )}
          </div>

          {/* Add Timestamped Comment Input */}
          <div className="flex items-center gap-1.5 border-b bg-[var(--surface)] px-3 py-2">
            <span className="shrink-0 rounded-md bg-[var(--secondary)] px-2 py-1 font-mono-code text-[11px] font-semibold">
              {fmtTime(currentTime)}
            </span>
            <input
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void addComment();
              }}
              placeholder="Leave a timestamped edit note (e.g. shorten caption, tighten cut)…"
              disabled={!activeClip}
              className="studio-input flex-1 !py-1.5 !text-xs"
            />
            <button onClick={() => void addComment()} disabled={!activeClip || !noteDraft.trim()} className="studio-btn studio-btn-primary !py-1.5 !px-2.5">
              <MessageSquarePlus className="size-3.5" /> Add
            </button>
          </div>

          {/* Timestamped Comment Feed */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {comments.length === 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-center text-[11.5px] text-[var(--text-muted)]">
                Pause at any frame and leave notes above. Click <strong>Send Notes to Agent</strong> to send all open comments back to Claude / Codex / Gemini in one pass.
              </div>
            ) : (
              comments.map((c) => {
                const resolved = c.status === "resolved";
                return (
                  <div key={c.id} className={`flex items-start justify-between gap-2 rounded-xl border p-2.5 ${resolved ? "bg-[var(--surface-raised)]/50 opacity-60" : "bg-[var(--surface)]"}`}>
                    <div className="flex items-start gap-2 min-w-0">
                      <button
                        onClick={() => {
                          if (videoRef.current) {
                            videoRef.current.currentTime = c.time_seconds;
                            setCurrentTime(c.time_seconds);
                          }
                        }}
                        className="shrink-0 rounded bg-[var(--secondary)] px-1.5 py-0.5 font-mono-code text-[10.5px] font-semibold hover:bg-[var(--text)] hover:text-white"
                      >
                        {fmtTime(c.time_seconds)}
                      </button>
                      <div className="min-w-0">
                        <p className={`text-xs leading-snug ${resolved ? "line-through text-[var(--text-muted)]" : ""}`}>{c.body}</p>
                        <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{c.author} · {resolved ? "Resolved" : "Open"}</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        onClick={async () => {
                          await api.patch(`/api/video-review/comments/${c.id}`, { status: resolved ? "open" : "resolved" });
                          await Promise.all([loadClipComments(), loadClipsAndComments()]);
                        }}
                        title={resolved ? "Reopen" : "Mark resolved"}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-emerald-50 hover:text-emerald-600"
                      >
                        <Check className="size-3.5" />
                      </button>
                      <button
                        onClick={async () => {
                          await api.del(`/api/video-review/comments/${c.id}`);
                          await Promise.all([loadClipComments(), loadClipsAndComments()]);
                        }}
                        title="Delete comment"
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: MULTI-TAB INTEGRATED BROWSER ==================== */}
      {surface === "browser" && (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center gap-1 border-b bg-[var(--surface-raised)] px-2 py-1 overflow-x-auto">
            {browserTabs.map((t) => (
              <div
                key={t.id}
                onClick={() => {
                  setActiveTabId(t.id);
                  setUrlInput(t.url);
                }}
                className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] ${
                  t.id === activeTabId ? "bg-[var(--surface)] font-medium text-[var(--text)] shadow-2xs" : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                <span className="max-w-[120px] truncate">{t.title}</span>
                {browserTabs.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const rem = browserTabs.filter((x) => x.id !== t.id);
                      setBrowserTabs(rem);
                      if (activeTabId === t.id && rem[0]) {
                        setActiveTabId(rem[0].id);
                        setUrlInput(rem[0].url);
                      }
                    }}
                    className="hover:text-rose-600"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
            ))}
            <button
              onClick={() => {
                const nid = `tab-${Date.now()}`;
                setBrowserTabs((p) => [...p, { id: nid, title: "New Tab", url: "http://127.0.0.1:4780/api/health" }]);
                setActiveTabId(nid);
                setUrlInput("http://127.0.0.1:4780/api/health");
              }}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface)]"
              title="Open new integrated browser tab"
            >
              <Plus className="size-3.5" />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (urlInput.trim()) navigateBrowser(urlInput.trim());
            }}
            className="flex items-center gap-1.5 border-b bg-[var(--surface)] px-2.5 py-1.5"
          >
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Enter URL (https://v2.video, http://localhost:3000, artifact URL)…"
              className="studio-input flex-1 font-mono-code !py-1 !text-[11.5px]"
            />
            <button type="button" onClick={() => setIframeKey((k) => k + 1)} className="studio-btn studio-btn-outline !p-1.5" title="Reload">
              <RefreshCw className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.desktopBridge?.openExternal) void window.desktopBridge.openExternal(activeBrowserTab.url);
                else window.open(activeBrowserTab.url, "_blank", "noopener,noreferrer");
              }}
              className="studio-btn studio-btn-outline !p-1.5"
              title="Open in OS browser"
            >
              <ExternalLink className="size-3.5" />
            </button>
          </form>

          {activeBrowserTab?.url === "about:arkos-start" ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 bg-[var(--canvas)] p-6 text-center">
              <Globe className="size-8 text-[var(--text-muted)]" />
              <div className="space-y-1">
                <div className="text-sm font-semibold">Integrated Multi-Tab Browser</div>
                <p className="max-w-sm text-xs text-[var(--text-muted)]">
                  Preview local dev servers (`localhost:3000`, `localhost:5173`), rendered HTML artifacts, or open external sites side-by-side with your chat.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {[
                  { label: "ArkOS Health", url: "http://127.0.0.1:4780/api/health" },
                  { label: "localhost:3000", url: "http://localhost:3000" },
                  { label: "localhost:5173", url: "http://localhost:5173" },
                ].map((q) => (
                  <button key={q.label} onClick={() => navigateBrowser(q.url)} className="studio-btn studio-btn-outline !py-1.5 !text-xs">
                    {q.label}
                  </button>
                ))}
                <button
                  onClick={() => {
                    if (window.desktopBridge?.openExternal) void window.desktopBridge.openExternal("https://v2.video/");
                    else window.open("https://v2.video/", "_blank", "noopener,noreferrer");
                  }}
                  className="studio-btn studio-btn-primary !py-1.5 !text-xs"
                >
                  Open v2.video in OS Browser <ExternalLink className="size-3" />
                </button>
              </div>
            </div>
          ) : (
            <iframe
              key={`${activeTabId}-${iframeKey}`}
              src={activeBrowserTab?.url}
              title={activeBrowserTab?.title || "Integrated Browser"}
              className="flex-1 w-full border-0 bg-white"
            />
          )}
        </div>
      )}
    </div>
  );
}
