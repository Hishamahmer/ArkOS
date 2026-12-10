import { useEffect, useState } from "react";
import { Download, Film, Pause, Play, Plus, Save, Scissors, SkipBack, Trash2 } from "lucide-react";
import { api } from "../../api";

interface TimelineClip {
  id: string;
  label: string;
  start: number;
  duration: number;
  color: string;
  text?: string;
}

interface TimelineTrack {
  id: string;
  name: string;
  type: "video" | "text" | "audio";
  muted: boolean;
  clips: TimelineClip[];
}

interface VVideoDoc {
  version: number;
  title: string;
  fps: number;
  width: number;
  height: number;
  duration: number;
  tracks: TimelineTrack[];
}

export function VideoTimelineEditor({
  projectId,
  filePath,
  rawContent,
  onSave,
  onNotify,
}: {
  projectId: string;
  filePath: string;
  rawContent: string;
  onSave: (content: string) => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [doc, setDoc] = useState<VVideoDoc>(() => {
    try {
      return JSON.parse(rawContent) as VVideoDoc;
    } catch {
      return { version: 1, title: "Untitled Timeline", fps: 24, width: 1080, height: 1920, duration: 15, tracks: [] };
    }
  });
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(doc.tracks[0]?.clips[0]?.id || null);
  const [rendering, setRendering] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setPlayhead((t) => {
        const next = +(t + 1 / (doc.fps || 24)).toFixed(2);
        return next >= doc.duration ? 0 : next;
      });
    }, Math.round(1000 / (doc.fps || 24)));
    return () => clearInterval(id);
  }, [playing, doc.duration, doc.fps]);

  const activeVideoClip = doc.tracks
    .find((tr) => tr.type === "video" && !tr.muted)
    ?.clips.find((c) => playhead >= c.start && playhead < c.start + c.duration);
  const activeTextClip = doc.tracks
    .find((tr) => tr.type === "text" && !tr.muted)
    ?.clips.find((c) => playhead >= c.start && playhead < c.start + c.duration);

  const selectedRef = (() => {
    for (const tr of doc.tracks) {
      const c = tr.clips.find((x) => x.id === selectedClipId);
      if (c) return { track: tr, clip: c };
    }
    return null;
  })();

  const updateSelected = (patch: Partial<TimelineClip>) => {
    if (!selectedClipId) return;
    setDoc((prev) => ({
      ...prev,
      tracks: prev.tracks.map((tr) => ({
        ...tr,
        clips: tr.clips.map((c) => (c.id === selectedClipId ? { ...c, ...patch } : c)),
      })),
    }));
  };

  const splitSelected = () => {
    if (!selectedRef) return;
    const { track, clip } = selectedRef;
    const cutPoint = playhead > clip.start + 0.3 && playhead < clip.start + clip.duration - 0.3 ? playhead : +(clip.start + clip.duration / 2).toFixed(2);
    const firstDur = +(cutPoint - clip.start).toFixed(2);
    const secondDur = +(clip.duration - firstDur).toFixed(2);
    const second: TimelineClip = { ...clip, id: `c-${Date.now().toString(36)}`, label: `${clip.label} B`, start: cutPoint, duration: secondDur };
    setDoc((prev) => ({
      ...prev,
      tracks: prev.tracks.map((tr) =>
        tr.id !== track.id ? tr : { ...tr, clips: tr.clips.flatMap((c) => (c.id === clip.id ? [{ ...c, duration: firstDur }, second] : [c])) }
      ),
    }));
  };

  const addClip = (trackId: string) => {
    const tr = doc.tracks.find((t) => t.id === trackId);
    if (!tr) return;
    const end = tr.clips.reduce((mx, c) => Math.max(mx, c.start + c.duration), 0);
    const clip: TimelineClip = {
      id: `c-${Date.now().toString(36)}`,
      label: `New ${tr.type} clip`,
      start: +end.toFixed(2),
      duration: 3,
      color: tr.type === "video" ? "#7c3aed" : tr.type === "text" ? "#e0a458" : "#10b981",
      text: "NEW BEAT",
    };
    setDoc((prev) => ({
      ...prev,
      duration: Math.max(prev.duration, clip.start + clip.duration),
      tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, clips: [...t.clips, clip] } : t)),
    }));
    setSelectedClipId(clip.id);
  };

  const exportMp4 = async () => {
    setRendering(true);
    try {
      const res = await api.post<{ result: { url: string } }>("/api/video/render-timeline", { project_id: projectId, document: doc });
      setExportUrl(res.result.url);
      onNotify("Exported H.264 MP4 via FFmpeg & added to Assets!");
    } catch (err) {
      onNotify(`Render failed: ${err instanceof Error ? err.message : "FFmpeg error"}`);
    } finally {
      setRendering(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--canvas)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-[var(--surface)] px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Film className="size-4 text-[var(--accent)]" />
          <span className="font-semibold">{doc.title}</span>
          <span className="rounded bg-[var(--secondary)] px-1.5 py-0.5 font-mono-code text-[10.5px]">
            {doc.width}×{doc.height} · {doc.fps}fps
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={() => void onSave(JSON.stringify(doc, null, 2))} className="studio-btn studio-btn-outline !py-1 !text-[11px]">
            <Save className="size-3" /> Save {filePath.split("/").pop()}
          </button>
          <button onClick={() => void exportMp4()} disabled={rendering} className="studio-btn studio-btn-primary !py-1 !text-[11px]">
            <Download className="size-3" /> {rendering ? "Rendering MP4…" : "Export MP4 (FFmpeg)"}
          </button>
        </div>
      </div>

      {/* Live Preview Monitor */}
      <div className="flex flex-col items-center justify-center border-b bg-black/50 p-4">
        <div
          className="relative flex items-center justify-center overflow-hidden rounded-xl border border-white/15 shadow-2xl"
          style={{
            width: doc.height > doc.width ? 190 : 340,
            height: doc.height > doc.width ? 320 : 192,
            background: activeVideoClip ? `linear-gradient(135deg, ${activeVideoClip.color}, #120d1d)` : "#0e0b16",
          }}
        >
          <div className="px-4 text-center">
            <div className="text-[10px] font-mono-code uppercase tracking-widest text-white/65">{activeVideoClip?.label || "No Active Clip"}</div>
            <div className="mt-1 text-lg font-extrabold tracking-tight text-white">{activeVideoClip?.text || ""}</div>
          </div>
          {activeTextClip && (
            <div className="absolute bottom-4 left-3 right-3 rounded-lg bg-black/70 px-2.5 py-1.5 text-center text-xs font-bold text-amber-300">
              {activeTextClip.text}
            </div>
          )}
          <div className="absolute top-2 right-2 rounded bg-black/60 px-1.5 py-0.5 font-mono-code text-[10px] text-white">
            {playhead.toFixed(2)}s / {doc.duration}s
          </div>
        </div>

        {/* Transport Bar */}
        <div className="mt-3 flex items-center gap-2">
          <button onClick={() => setPlayhead(0)} className="studio-btn studio-btn-outline !p-1.5">
            <SkipBack className="size-3.5" />
          </button>
          <button onClick={() => setPlaying((p) => !p)} className="studio-btn studio-btn-primary !px-4 !py-1.5">
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            {playing ? "Pause" : "Play"}
          </button>
          <button onClick={splitSelected} disabled={!selectedRef} className="studio-btn studio-btn-outline !py-1.5 !text-xs disabled:opacity-40">
            <Scissors className="size-3.5" /> Split
          </button>
          {exportUrl && (
            <a href={exportUrl} target="_blank" rel="noreferrer" className="studio-btn studio-btn-outline !py-1.5 !text-xs text-emerald-400">
              Open Exported MP4
            </a>
          )}
        </div>
      </div>

      {/* Selected Clip Inspector */}
      {selectedRef && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-[var(--surface-raised)] px-3 py-2 text-xs">
          <span className="font-semibold text-[var(--text-muted)]">Clip:</span>
          <input value={selectedRef.clip.label} onChange={(e) => updateSelected({ label: e.target.value })} className="studio-input w-36 !py-1 !text-xs" />
          <input value={selectedRef.clip.text || ""} onChange={(e) => updateSelected({ text: e.target.value })} placeholder="Overlay / Text" className="studio-input flex-1 min-w-[140px] !py-1 !text-xs" />
          <label className="flex items-center gap-1">
            Start <input type="number" step="0.5" value={selectedRef.clip.start} onChange={(e) => updateSelected({ start: Math.max(0, Number(e.target.value)) })} className="studio-input w-16 !py-1 !text-xs" />
          </label>
          <label className="flex items-center gap-1">
            Dur <input type="number" step="0.5" value={selectedRef.clip.duration} onChange={(e) => updateSelected({ duration: Math.max(0.5, Number(e.target.value)) })} className="studio-input w-16 !py-1 !text-xs" />
          </label>
          <button
            onClick={() => {
              setDoc((p) => ({ ...p, tracks: p.tracks.map((tr) => ({ ...tr, clips: tr.clips.filter((c) => c.id !== selectedRef.clip.id) })) }));
              setSelectedClipId(null);
            }}
            className="studio-btn studio-btn-ghost !p-1.5 text-rose-400"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      )}

      {/* Multi-Track Timeline */}
      <div className="flex-1 overflow-auto p-3 space-y-2">
        <div className="flex items-center gap-2">
          <span className="w-24 text-[10.5px] font-mono-code text-[var(--text-muted)]">PLAYHEAD</span>
          <input type="range" min={0} max={doc.duration} step={0.05} value={playhead} onChange={(e) => setPlayhead(Number(e.target.value))} className="flex-1 accent-[var(--accent)]" />
        </div>

        {doc.tracks.map((tr) => (
          <div key={tr.id} className="flex items-stretch gap-2">
            <div className="flex w-24 shrink-0 flex-col justify-center rounded-lg border bg-[var(--surface)] px-2 py-1.5 text-[11px]">
              <div className="font-semibold truncate">{tr.name}</div>
              <button onClick={() => addClip(tr.id)} className="mt-1 inline-flex items-center gap-0.5 text-[10px] text-[var(--accent)] hover:underline">
                <Plus className="size-2.5" /> Clip
              </button>
            </div>
            <div className="relative h-12 flex-1 rounded-lg border bg-[var(--surface-raised)]/60 overflow-hidden">
              <div className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-amber-400" style={{ left: `${(playhead / doc.duration) * 100}%` }} />
              {tr.clips.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedClipId(c.id)}
                  style={{
                    left: `${(c.start / doc.duration) * 100}%`,
                    width: `${Math.max(4, (c.duration / doc.duration) * 100)}%`,
                    background: c.color,
                  }}
                  className={`absolute top-1 bottom-1 overflow-hidden rounded-md px-2 text-left text-[11px] font-medium text-white transition ${
                    selectedClipId === c.id ? "ring-2 ring-white" : "opacity-90 hover:opacity-100"
                  }`}
                >
                  <div className="truncate">{c.label}</div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
