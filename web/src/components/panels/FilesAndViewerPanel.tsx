import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  FileCode2,
  Film,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  MessageSquarePlus,
  Music,
  Palette,
  Pencil,
  Plus,
  Save,
  Search,
  Sparkles,
  StepBack,
  StepForward,
  Upload,
} from "lucide-react";
import type { BrandKit, FileTreeNode } from "../../types";
import { api } from "../../api";
import { VideoTimelineEditor } from "./VideoTimelineEditor";
import { DesignArtboardEditor } from "./DesignArtboardEditor";
import { DawSequencerEditor } from "./DawSequencerEditor";

export function FilesPanel({
  projectId,
  tree,
  onRefresh,
  onOpenFile,
  onNotify,
}: {
  projectId: string | null;
  tree: FileTreeNode[];
  onRefresh: () => void;
  onOpenFile: (relPath: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [filter, setFilter] = useState("");
  const [searchMode, setSearchMode] = useState<"files" | "grep">("files");
  const [grepHits, setGrepHits] = useState<Array<{ path: string; line: number; preview: string }>>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ scenes: true, scripts: true, exports: true });
  const uploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchMode !== "grep" || !projectId || !filter.trim()) {
      setGrepHits([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await api.get<{ matches: Array<{ path: string; line: number; preview: string }> }>(
          `/api/projects/${projectId}/search?q=${encodeURIComponent(filter.trim())}`
        );
        setGrepHits(res.matches);
      } catch {}
    }, 200);
    return () => clearTimeout(t);
  }, [searchMode, filter, projectId]);

  const createNewFile = async (preset?: "vvideo" | "vdesign" | "vdaw") => {
    if (!projectId) return;
    const defaultName =
      preset === "vvideo" ? "scenes/new-cut.vvideo" : preset === "vdesign" ? "scenes/new-card.vdesign" : preset === "vdaw" ? "scenes/new-beat.vdaw" : "notes.md";
    const name = window.prompt("New file path (relative to workspace):", defaultName);
    if (!name) return;
    const content =
      preset === "vvideo"
        ? JSON.stringify({ version: 1, title: name.split("/").pop(), fps: 24, width: 1080, height: 1920, duration: 12, tracks: [{ id: "v1", name: "Video 1", type: "video", muted: false, clips: [{ id: "c1", label: "Intro", start: 0, duration: 4, color: "#7c3aed", text: "NEW SCENE" }] }] }, null, 2)
        : preset === "vdesign"
          ? JSON.stringify({ version: 1, title: name.split("/").pop(), width: 1080, height: 1080, background: "#141118", layers: [{ id: "l1", type: "text", name: "Title", x: 180, y: 460, w: 720, h: 100, fill: "#ffffff", text: "ARKOS", fontSize: 84, fontWeight: 700 }] }, null, 2)
          : preset === "vdaw"
            ? JSON.stringify({ version: 1, title: name.split("/").pop(), bpm: 120, steps: 16, tracks: [{ id: "kick", name: "Kick", instrument: "kick", volume: 0.85, muted: false, color: "#f43f5e", pattern: [1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0] }] }, null, 2)
            : `# ${name}\n`;
    await api.put(`/api/projects/${projectId}/file`, { path: name, content });
    onRefresh();
    onOpenFile(name);
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || !files.length || !projectId) return;
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append("files", f));
    await api.upload(`/api/projects/${projectId}/files/upload`, fd);
    onNotify(`Uploaded ${files.length} file(s) into workspace`);
    onRefresh();
  };

  const iconFor = (ext: string) => {
    if (ext === ".vvideo" || /\.(mp4|webm|mov)$/i.test(ext)) return <Film className="size-3.5 text-fuchsia-400" />;
    if (ext === ".vdesign") return <Palette className="size-3.5 text-amber-400" />;
    if (ext === ".vdaw" || /\.(wav|mp3|ogg)$/i.test(ext)) return <Music className="size-3.5 text-emerald-400" />;
    if (/\.(png|jpg|jpeg|webp|svg|gif)$/i.test(ext)) return <ImageIcon className="size-3.5 text-sky-400" />;
    return <FileCode2 className="size-3.5 text-[var(--text-muted)]" />;
  };

  const renderNode = (node: FileTreeNode, depth: number) => {
    if (filter.trim() && searchMode === "files" && !node.isDir && !node.path.toLowerCase().includes(filter.toLowerCase())) {
      return null;
    }
    if (node.isDir) {
      const isOpen = expanded[node.path] ?? depth === 0;
      return (
        <div key={node.path}>
          <button
            onClick={() => setExpanded((p) => ({ ...p, [node.path]: !isOpen }))}
            style={{ paddingLeft: 8 + depth * 14 }}
            className="flex w-full items-center gap-1.5 rounded-lg py-1 pr-2 text-left text-xs hover:bg-[var(--sidebar-row-hover)]"
          >
            {isOpen ? <ChevronDown className="size-3 text-[var(--text-muted)]" /> : <ChevronRight className="size-3 text-[var(--text-muted)]" />}
            {isOpen ? <FolderOpen className="size-3.5 text-amber-400" /> : <Folder className="size-3.5 text-amber-400" />}
            <span className="truncate font-medium">{node.name}</span>
          </button>
          {isOpen && node.children?.map((c) => renderNode(c, depth + 1))}
        </div>
      );
    }
    return (
      <button
        key={node.path}
        onClick={() => onOpenFile(node.path)}
        style={{ paddingLeft: 22 + depth * 14 }}
        className="flex w-full items-center justify-between gap-2 rounded-lg py-1 pr-2 text-left text-xs text-[var(--text-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {iconFor(node.ext)}
          <span className="truncate">{node.name}</span>
        </span>
        <span className="shrink-0 font-mono-code text-[10px] opacity-60">{node.size > 1024 ? `${Math.round(node.size / 1024)}K` : `${node.size}B`}</span>
      </button>
    );
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b p-2.5 space-y-2">
        <div className="flex items-center gap-1.5">
          <div className="flex flex-1 items-center gap-1.5 rounded-lg border bg-[var(--surface-raised)] px-2 py-1">
            <Search className="size-3.5 text-[var(--text-muted)]" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={searchMode === "files" ? "Filter files…" : "Full-text search in files…"}
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
          <button
            onClick={() => setSearchMode((m) => (m === "files" ? "grep" : "files"))}
            className={`studio-btn !px-2 !py-1 !text-[11px] ${searchMode === "grep" ? "studio-btn-primary" : "studio-btn-outline"}`}
          >
            {searchMode === "grep" ? "Grep" : "Tree"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button onClick={() => void createNewFile()} className="studio-btn studio-btn-outline !px-2 !py-1 !text-[11px]"><Plus className="size-3" /> File</button>
          <button onClick={() => void createNewFile("vvideo")} className="studio-btn studio-btn-outline !px-2 !py-1 !text-[11px]">.vvideo</button>
          <button onClick={() => void createNewFile("vdesign")} className="studio-btn studio-btn-outline !px-2 !py-1 !text-[11px]">.vdesign</button>
          <button onClick={() => void createNewFile("vdaw")} className="studio-btn studio-btn-outline !px-2 !py-1 !text-[11px]">.vdaw</button>
          <input ref={uploadRef} type="file" multiple className="hidden" onChange={(e) => void handleUpload(e.target.files)} />
          <button onClick={() => uploadRef.current?.click()} className="studio-btn studio-btn-ghost !px-2 !py-1 !text-[11px] ml-auto">
            <Upload className="size-3" /> Upload
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {searchMode === "grep" && filter.trim() ? (
          <div className="space-y-1">
            {grepHits.map((h, i) => (
              <button
                key={i}
                onClick={() => onOpenFile(h.path)}
                className="block w-full rounded-lg border bg-[var(--surface)] p-2 text-left text-xs hover:border-[var(--accent)]"
              >
                <div className="font-mono-code text-[11px] text-[var(--accent)]">
                  {h.path}:{h.line}
                </div>
                <div className="mt-0.5 truncate text-[var(--text-muted)]">{h.preview}</div>
              </button>
            ))}
            {grepHits.length === 0 && <div className="py-8 text-center text-xs text-[var(--text-muted)]">No content matches.</div>}
          </div>
        ) : (
          tree.map((n) => renderNode(n, 0))
        )}
      </div>
    </div>
  );
}

export function FileViewerPanel({
  projectId,
  filePath,
  brandKits,
  onNotify,
}: {
  projectId: string | null;
  filePath: string;
  brandKits: BrandKit[];
  onNotify: (msg: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [binary, setBinary] = useState(false);
  const [rawUrl, setRawUrl] = useState("");
  const [ext, setExt] = useState("");
  const [content, setContent] = useState("");
  const [previewMode, setPreviewMode] = useState(false);
  // Video review comments
  const [comments, setComments] = useState<Array<{ id: string; time_seconds: number; frame: number; author: string; body: string; status: string }>>([]);
  const [commentDraft, setCommentDraft] = useState("");
  const [videoTime, setVideoTime] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  // Image annotation
  const [annotateOn, setAnnotateOn] = useState(false);
  const [subjectMaskOn, setSubjectMaskOn] = useState(false);

  const loadFile = async () => {
    if (!projectId || !filePath) return;
    setLoading(true);
    try {
      const res = await api.get<{ binary: boolean; content?: string; rawUrl?: string; ext: string }>(
        `/api/projects/${projectId}/file?path=${encodeURIComponent(filePath)}`
      );
      setBinary(res.binary);
      setExt(res.ext);
      setRawUrl(res.rawUrl || "");
      setContent(res.content || "");
      if (/\.(mp4|webm|mov)$/i.test(res.ext)) {
        const cm = await api.get<{ comments: typeof comments }>(
          `/api/video-review/comments?projectId=${projectId}&filePath=${encodeURIComponent(filePath)}`
        );
        setComments(cm.comments);
      }
    } catch (err) {
      setContent(`Error loading file: ${err instanceof Error ? err.message : "unknown"}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFile();
  }, [projectId, filePath]);

  const saveContent = async (nextContent: string) => {
    if (!projectId) return;
    await api.put(`/api/projects/${projectId}/file`, { path: filePath, content: nextContent });
    setContent(nextContent);
    onNotify(`Saved ${filePath}`);
  };

  if (loading) return <div className="p-6 text-xs text-[var(--text-muted)]">Loading {filePath}…</div>;

  const activeBrandColors = (() => {
    const bk = brandKits.find((b) => b.selected) || brandKits[0];
    if (!bk) return [];
    try { return JSON.parse(bk.colors_json) as Array<{ name: string; hex: string }>; } catch { return []; }
  })();

  // Native Creative Editors!
  if (ext === ".vvideo" && projectId) {
    return <VideoTimelineEditor projectId={projectId} filePath={filePath} rawContent={content} onSave={saveContent} onNotify={onNotify} />;
  }
  if (ext === ".vdesign") {
    return <DesignArtboardEditor filePath={filePath} rawContent={content} brandColors={activeBrandColors} onSave={saveContent} />;
  }
  if (ext === ".vdaw") {
    return <DawSequencerEditor filePath={filePath} rawContent={content} onSave={saveContent} />;
  }

  // Video Review Player (frame-by-frame + timestamped comments)
  if (binary && /\.(mp4|webm|mov)$/i.test(ext)) {
    const addComment = async () => {
      if (!commentDraft.trim() || !projectId) return;
      const t = videoRef.current?.currentTime ?? videoTime;
      const res = await api.post<{ comment: (typeof comments)[0] }>("/api/video-review/comments", {
        project_id: projectId,
        file_path: filePath,
        time_seconds: +t.toFixed(2),
        frame: Math.round(t * 24),
        body: commentDraft.trim(),
      });
      setComments((p) => [...p, res.comment].sort((a, b) => a.time_seconds - b.time_seconds));
      setCommentDraft("");
    };
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b bg-[var(--surface)] px-3 py-2 text-xs">
          <span className="font-semibold truncate">{filePath}</span>
          <div className="flex items-center gap-1">
            <button onClick={() => { if (videoRef.current) videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 1 / 24); }} className="studio-btn studio-btn-outline !py-1 !text-[11px]">
              <StepBack className="size-3" /> -1f
            </button>
            <button onClick={() => { if (videoRef.current) videoRef.current.currentTime += 1 / 24; }} className="studio-btn studio-btn-outline !py-1 !text-[11px]">
              +1f <StepForward className="size-3" />
            </button>
          </div>
        </div>
        <div className="bg-black p-3 flex justify-center">
          <video ref={videoRef} src={rawUrl} controls onTimeUpdate={(e) => setVideoTime(e.currentTarget.currentTime)} className="max-h-72 rounded-lg" />
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <div className="flex gap-1.5">
            <input
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void addComment(); }}
              placeholder={`Add frame note at ${videoTime.toFixed(2)}s (frame ${Math.round(videoTime * 24)})…`}
              className="studio-input flex-1 !text-xs"
            />
            <button onClick={() => void addComment()} className="studio-btn studio-btn-primary !text-xs">
              <MessageSquarePlus className="size-3.5" /> Pin
            </button>
          </div>
          {comments.map((cm) => (
            <button
              key={cm.id}
              onClick={() => { if (videoRef.current) videoRef.current.currentTime = cm.time_seconds; }}
              className="block w-full rounded-xl border bg-[var(--surface)] p-2.5 text-left text-xs hover:border-[var(--accent)]"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono-code font-semibold text-[var(--accent)]">{cm.time_seconds.toFixed(2)}s · f{cm.frame}</span>
                <span className="text-[10.5px] text-[var(--text-muted)]">{cm.author}</span>
              </div>
              <div className="mt-1">{cm.body}</div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Image Studio Viewer (+ Annotation + Subject Mask)
  if (binary && /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(ext)) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b bg-[var(--surface)] px-3 py-2 text-xs">
          <span className="font-semibold truncate">{filePath}</span>
          <div className="flex gap-1">
            <button onClick={() => setAnnotateOn((v) => !v)} className={`studio-btn !py-1 !text-[11px] ${annotateOn ? "studio-btn-primary" : "studio-btn-outline"}`}>
              <Pencil className="size-3" /> Annotate
            </button>
            <button onClick={() => setSubjectMaskOn((v) => !v)} className={`studio-btn !py-1 !text-[11px] ${subjectMaskOn ? "studio-btn-primary" : "studio-btn-outline"}`}>
              <Sparkles className="size-3" /> Subject Mask
            </button>
          </div>
        </div>
        <div className="relative flex flex-1 items-center justify-center overflow-auto bg-black/30 p-4">
          <img
            src={rawUrl}
            alt={filePath}
            className={`max-h-full max-w-full rounded-xl border transition ${subjectMaskOn ? "ring-4 ring-fuchsia-500/70 drop-shadow-[0_0_24px_rgba(217,70,239,0.55)]" : ""}`}
          />
          {annotateOn && (
            <div className="absolute bottom-4 left-4 rounded-xl border bg-[var(--surface-overlay)] px-3 py-2 text-xs shadow-xl">
              Annotation mode active — click & mark feedback regions directly for your agent.
            </div>
          )}
        </div>
      </div>
    );
  }

  // Audio player
  if (binary && /\.(wav|mp3|ogg)$/i.test(ext)) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
        <Music className="size-12 text-[var(--accent)]" />
        <div className="text-sm font-semibold">{filePath}</div>
        <audio src={rawUrl} controls className="w-full max-w-md" />
      </div>
    );
  }

  // Code / Markdown / HTML / CSV Editor
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b bg-[var(--surface)] px-3 py-2 text-xs">
        <span className="font-mono-code font-medium truncate">{filePath}</span>
        <div className="flex items-center gap-1.5">
          {(ext === ".html" || ext === ".md") && (
            <button onClick={() => setPreviewMode((p) => !p)} className="studio-btn studio-btn-outline !py-1 !text-[11px]">
              <Eye className="size-3" /> {previewMode ? "Edit Source" : "Preview"}
            </button>
          )}
          <button onClick={() => void saveContent(content)} className="studio-btn studio-btn-primary !py-1 !text-[11px]">
            <Save className="size-3" /> Save
          </button>
        </div>
      </div>
      {previewMode && ext === ".html" ? (
        <iframe title={filePath} srcDoc={content} className="h-full w-full flex-1 bg-white" />
      ) : (
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
              e.preventDefault();
              void saveContent(content);
            }
          }}
          spellCheck={false}
          className="flex-1 resize-none bg-[var(--code-bg)] p-4 font-mono-code text-[12.5px] leading-relaxed text-[var(--code-fg)] outline-none"
        />
      )}
    </div>
  );
}
