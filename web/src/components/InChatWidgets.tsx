import { useState } from "react";
import { Check, Film, RefreshCw, Sparkles, SlidersHorizontal, Trash2, CheckSquare, ExternalLink } from "lucide-react";

interface ClipItem {
  id: string;
  label: string;
  duration: string;
  score: string;
  verdict: "keep" | "refine" | "drop";
  accent: string;
  notes: string;
}

export function InChatWidget({
  widget,
  onSendAction,
}: {
  widget: Record<string, unknown>;
  onSendAction?: (prompt: string) => void;
}) {
  const type = String(widget.type || "clip-review");

  if (type === "clip-review") {
    return <ClipReviewCard widget={widget} onSendAction={onSendAction} />;
  }
  if (type === "before-after") {
    return <BeforeAfterCard widget={widget} />;
  }
  if (type === "shot-selector") {
    return <ShotSelectorCard widget={widget} onSendAction={onSendAction} />;
  }
  if (type === "creative-brief") {
    return <CreativeBriefCard widget={widget} onSendAction={onSendAction} />;
  }
  if (type === "media-output") {
    const url = String(widget.url || "");
    const mime = String(widget.mime || "");
    return (
      <div className="studio-card mt-3 overflow-hidden">
        <div className="flex items-center justify-between border-b px-3.5 py-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium">
            <Sparkles className="size-3.5 text-[var(--accent)]" />
            {String(widget.title || "Generated Asset")}
          </span>
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--text)]">
            Open <ExternalLink className="size-3" />
          </a>
        </div>
        <div className="p-3">
          {mime.startsWith("video/") ? (
            <video src={url} controls className="max-h-72 w-full rounded-lg bg-black" />
          ) : mime.startsWith("audio/") ? (
            <audio src={url} controls className="w-full" />
          ) : (
            <img src={url} alt={String(widget.caption || "Generated")} className="max-h-80 w-full rounded-lg object-contain bg-black/20" />
          )}
          {Boolean(widget.caption) && <p className="mt-2 text-xs text-[var(--text-muted)]">{String(widget.caption)}</p>}
        </div>
      </div>
    );
  }
  return null;
}

function ClipReviewCard({ widget, onSendAction }: { widget: Record<string, unknown>; onSendAction?: (p: string) => void }) {
  const initial = (Array.isArray(widget.items) ? widget.items : []) as ClipItem[];
  const [items, setItems] = useState<ClipItem[]>(initial);

  const setVerdict = (id: string, verdict: "keep" | "refine" | "drop") => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, verdict } : it)));
  };

  return (
    <div className="studio-card mt-3 overflow-hidden">
      <div className="flex items-center justify-between border-b px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Film className="size-3.5 text-[var(--accent)]" />
          <span>{String(widget.title || "Clip Review")}</span>
        </div>
        {onSendAction && (
          <button
            className="studio-btn studio-btn-primary !py-1 !text-[11px]"
            onClick={() => {
              const summary = items.map((i) => `${i.label}: ${i.verdict.toUpperCase()}`).join(" | ");
              onSendAction(`Apply my Clip Review decisions: ${summary}`);
            }}
          >
            Submit Review
          </button>
        )}
      </div>
      <div className="grid gap-2.5 p-3 grid-cols-1 md:grid-cols-3">
        {items.map((item) => (
          <div key={item.id} className="rounded-xl border bg-[var(--surface-raised)] p-2.5 flex flex-col justify-between gap-2 min-w-0">
            <div>
              <div
                className="mb-2 flex h-24 items-end justify-between rounded-lg p-2 text-[11px] font-medium text-white"
                style={{ background: `linear-gradient(135deg, ${item.accent}, #141118)` }}
              >
                <span className="rounded bg-black/45 px-1.5 py-0.5 font-mono-code">{item.duration}</span>
                <span className="rounded bg-black/45 px-1.5 py-0.5">{item.score}</span>
              </div>
              <div className="text-xs font-semibold">{item.label}</div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{item.notes}</div>
            </div>
            <div className="flex flex-wrap gap-1 pt-1">
              {(["keep", "refine", "drop"] as const).map((v) => {
                const active = item.verdict === v;
                const activeClass =
                  v === "keep"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                    : v === "refine"
                      ? "bg-amber-50 text-amber-700 border-amber-300"
                      : "bg-rose-50 text-rose-700 border-rose-300";
                return (
                  <button
                    key={v}
                    onClick={() => setVerdict(item.id, v)}
                    className={`flex-1 min-w-[54px] rounded-md border px-1.5 py-1 text-[10.5px] font-medium capitalize transition ${
                      active ? activeClass : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {v === "keep" ? <Check className="inline size-2.5 mr-0.5" /> : v === "refine" ? <RefreshCw className="inline size-2.5 mr-0.5" /> : <Trash2 className="inline size-2.5 mr-0.5" />}
                    {v}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BeforeAfterCard({ widget }: { widget: Record<string, unknown> }) {
  const [split, setSplit] = useState(Number(widget.split || 50));
  return (
    <div className="studio-card mt-3 overflow-hidden">
      <div className="flex items-center justify-between border-b px-3.5 py-2 text-xs font-semibold">
        <span className="flex items-center gap-1.5">
          <SlidersHorizontal className="size-3.5 text-[var(--accent)]" />
          {String(widget.title || "Before / After")}
        </span>
        <span className="font-mono-code text-[11px] text-[var(--text-muted)]">{split}%</span>
      </div>
      <div className="p-3">
        <div className="relative h-48 overflow-hidden rounded-xl border select-none">
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-700 via-slate-800 to-zinc-900">
            <span className="rounded-full bg-black/45 px-3 py-1 text-xs text-slate-200">{String(widget.beforeLabel || "Before")}</span>
          </div>
          <div
            className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-fuchsia-600 via-indigo-700 to-amber-500"
            style={{ clipPath: `inset(0 0 0 ${split}%)` }}
          >
            <span className="rounded-full bg-black/45 px-3 py-1 text-xs text-white font-semibold">{String(widget.afterLabel || "After")}</span>
          </div>
          <div className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow" style={{ left: `${split}%` }} />
          <input
            type="range"
            min={5}
            max={95}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            aria-label="Before after comparison slider"
            className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
          />
        </div>
      </div>
    </div>
  );
}

function ShotSelectorCard({ widget, onSendAction }: { widget: Record<string, unknown>; onSendAction?: (p: string) => void }) {
  const shots = (Array.isArray(widget.shots) ? widget.shots : []) as Array<{ id: string; title: string; lens: string; mood: string; accent: string }>;
  const [selected, setSelected] = useState<string>(shots[0]?.id || "");
  return (
    <div className="studio-card mt-3 overflow-hidden">
      <div className="flex items-center justify-between border-b px-3.5 py-2 text-xs font-semibold">
        <span>{String(widget.title || "Shot Selector")}</span>
        {onSendAction && selected && (
          <button
            className="studio-btn studio-btn-primary !py-1 !text-[11px]"
            onClick={() => {
              const s = shots.find((x) => x.id === selected);
              if (s) onSendAction(`Proceed with storyboard ${s.title} (${s.lens}, ${s.mood}) and animate it.`);
            }}
          >
            Use Selected Shot
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2.5 p-3">
        {shots.map((s) => (
          <button
            key={s.id}
            onClick={() => setSelected(s.id)}
            className={`rounded-xl border p-2.5 text-left transition ${
              selected === s.id ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/30" : "hover:bg-[var(--secondary)]"
            }`}
          >
            <div className="mb-2 h-20 rounded-lg p-2 text-[10px] font-mono-code text-white flex items-end justify-between" style={{ background: `linear-gradient(135deg, ${s.accent}, #0f0d16)` }}>
              <span>{s.lens}</span>
              <span>{s.mood}</span>
            </div>
            <div className="text-xs font-semibold">{s.title}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

function CreativeBriefCard({ widget, onSendAction }: { widget: Record<string, unknown>; onSendAction?: (p: string) => void }) {
  const deliverables = (Array.isArray(widget.deliverables) ? widget.deliverables : []) as string[];
  return (
    <div className="studio-card mt-3 overflow-hidden">
      <div className="flex items-center justify-between border-b px-3.5 py-2 text-xs font-semibold">
        <span className="flex items-center gap-1.5">
          <CheckSquare className="size-3.5 text-[var(--accent)]" />
          {String(widget.title || "Creative Brief")}
        </span>
        {onSendAction && (
          <button className="studio-btn studio-btn-primary !py-1 !text-[11px]" onClick={() => onSendAction("Approve this Creative Brief and create the Mini-Flow to execute it.")}>
            Approve Brief
          </button>
        )}
      </div>
      <div className="grid gap-2 p-3.5 text-xs sm:grid-cols-2">
        <div>
          <div className="text-[11px] text-[var(--text-muted)]">Goal</div>
          <div className="mt-0.5 font-medium">{String(widget.goal || "Creative Production")}</div>
        </div>
        <div>
          <div className="text-[11px] text-[var(--text-muted)]">Specs</div>
          <div className="mt-0.5 font-mono-code text-[11.5px]">{String(widget.aspectRatio || "9:16")} · {String(widget.audioSpec || "-16 LUFS")}</div>
        </div>
        <div className="sm:col-span-2">
          <div className="text-[11px] text-[var(--text-muted)]">Deliverables</div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {deliverables.map((d) => (
              <span key={d} className="rounded-full border bg-[var(--surface-raised)] px-2.5 py-0.5 text-[11px]">
                {d}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
