import { useState } from "react";
import { Download, Film, Play, RotateCcw, Sparkles } from "lucide-react";
import { api } from "../../api";

interface MotionPreset {
  id: string;
  name: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  bgFrom: string;
  bgTo: string;
  accent: string;
  font: "serif" | "sans" | "mono";
  layout: "center" | "lower-third" | "stat";
}

const PRESETS: MotionPreset[] = [
  {
    id: "ark-motion",
    name: "Studio Title (Ark Motion)",
    eyebrow: "STUDIO EDITION",
    headline: "ARK MOTION",
    subtitle: "24FPS TITLE & PROMO ENGINE",
    bgFrom: "#1d2438",
    bgTo: "#0c0d12",
    accent: "#ffffff",
    font: "sans",
    layout: "center",
  },
  {
    id: "kinetic-stat",
    name: "Kinetic Stat Pop",
    eyebrow: "PERFORMANCE METRIC",
    headline: "+318% ROAS",
    subtitle: "FIRST 14 DAYS · ZERO PAID RETARDS",
    bgFrom: "#111113",
    bgTo: "#1f2026",
    accent: "#ffffff",
    font: "sans",
    layout: "stat",
  },
  {
    id: "editorial-serif",
    name: "Editorial Chapter Card",
    eyebrow: "CHAPTER ONE",
    headline: "Built for Craft",
    subtitle: "ARKOS STUDIO · 24FPS",
    bgFrom: "#f8f7f4",
    bgTo: "#ece9e2",
    accent: "#111113",
    font: "serif",
    layout: "center",
  },
  {
    id: "lower-third",
    name: "Broadcast Lower Third",
    eyebrow: "CREATIVE DIRECTOR",
    headline: "Alex Rivera",
    subtitle: "ARKOS PRODUCTION SUITE",
    bgFrom: "#141821",
    bgTo: "#090b10",
    accent: "#ffffff",
    font: "sans",
    layout: "lower-third",
  },
];

export function MotionGraphicsEditor({
  projectId,
  onNotify,
}: {
  projectId: string | null;
  onNotify: (msg: string) => void;
}) {
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [eyebrow, setEyebrow] = useState(PRESETS[0].eyebrow);
  const [headline, setHeadline] = useState(PRESETS[0].headline);
  const [subtitle, setSubtitle] = useState(PRESETS[0].subtitle);
  const [bgFrom, setBgFrom] = useState(PRESETS[0].bgFrom);
  const [bgTo, setBgTo] = useState(PRESETS[0].bgTo);
  const [accent, setAccent] = useState(PRESETS[0].accent);
  const [font, setFont] = useState<MotionPreset["font"]>(PRESETS[0].font);
  const [layout, setLayout] = useState<MotionPreset["layout"]>(PRESETS[0].layout);
  const [ratio, setRatio] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [playKey, setPlayKey] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [renderedUrl, setRenderedUrl] = useState<string | null>(null);

  const applyPreset = (p: MotionPreset) => {
    setPresetId(p.id);
    setEyebrow(p.eyebrow);
    setHeadline(p.headline);
    setSubtitle(p.subtitle);
    setBgFrom(p.bgFrom);
    setBgTo(p.bgTo);
    setAccent(p.accent);
    setFont(p.font);
    setLayout(p.layout);
    setPlayKey((k) => k + 1);
  };

  const handleRenderMp4 = async () => {
    setExporting(true);
    try {
      const res = await api.post<{ result?: { url: string } }>("/api/models/run", {
        modelId: "kling-4-0",
        prompt: `Motion graphic title card: "${headline}" (${eyebrow} — ${subtitle})`,
        project_id: projectId,
        options: { aspectRatio: ratio, duration: 4 },
      });
      if (projectId) {
        const spec = {
          version: 1,
          engine: "arkos-motion",
          presetId,
          eyebrow,
          headline,
          subtitle,
          bgFrom,
          bgTo,
          accent,
          font,
          layout,
          ratio,
        };
        await api.put(`/api/projects/${projectId}/file`, {
          path: `scenes/motion-${presetId}.vmotion.json`,
          content: JSON.stringify(spec, null, 2),
        });
      }
      if (res.result?.url) setRenderedUrl(res.result.url);
      onNotify(`Rendered motion title "${headline}" & saved project spec`);
    } finally {
      setExporting(false);
    }
  };

  const fontClass =
    font === "serif" ? "font-serif-display" : font === "mono" ? "font-mono-code" : "";

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--canvas)] text-xs">
      <div className="flex items-center justify-between border-b bg-[var(--surface)] px-3.5 py-2.5">
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles className="size-4 text-[var(--text)]" />
          <span className="whitespace-nowrap">Motion Graphics Studio</span>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--secondary)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
            Built into ArkOS
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setPlayKey((k) => k + 1)}
            className="studio-btn studio-btn-outline !px-2.5 !py-1 !text-[11px]"
          >
            <RotateCcw className="size-3" /> Replay
          </button>
          <button
            onClick={() => void handleRenderMp4()}
            disabled={exporting}
            className="studio-btn studio-btn-primary !px-2.5 !py-1 !text-[11px]"
          >
            <Film className="size-3" /> {exporting ? "Rendering…" : "Export MP4"}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Live Stage Preview */}
        <div className="flex justify-center rounded-2xl border bg-[var(--surface-raised)] p-4">
          <div
            key={playKey}
            className={`relative flex overflow-hidden rounded-xl shadow-lg transition-all ${
              ratio === "16:9"
                ? "aspect-video w-full max-w-[540px]"
                : ratio === "9:16"
                  ? "aspect-[9/16] h-[340px]"
                  : "aspect-square h-[300px]"
            }`}
            style={{ background: `radial-gradient(circle at 50% 25%, ${bgFrom}, ${bgTo})` }}
          >
            <div
              className={`flex h-full w-full flex-col p-6 transition-all duration-700 ${
                layout === "lower-third"
                  ? "items-start justify-end text-left"
                  : "items-center justify-center text-center"
              }`}
              style={{ color: accent }}
            >
              <div className="text-[10px] font-medium tracking-[0.26em] uppercase opacity-75">
                {eyebrow}
              </div>
              <div
                className={`mt-2 font-bold tracking-tight ${fontClass} ${
                  layout === "stat" ? "text-4xl sm:text-5xl" : layout === "lower-third" ? "text-2xl" : "text-3xl sm:text-4xl"
                }`}
              >
                {headline}
              </div>
              <div className="mt-2.5 text-[10px] tracking-[0.22em] uppercase opacity-70">
                {subtitle}
              </div>
              {layout === "lower-third" && (
                <div className="mt-3 h-0.5 w-16 rounded-full" style={{ background: accent, opacity: 0.65 }} />
              )}
            </div>
          </div>
        </div>

        {/* Presets */}
        <div>
          <div className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">Templates</div>
          <div className="grid grid-cols-2 gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => applyPreset(p)}
                className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition ${
                  presetId === p.id ? "border-[var(--text)] bg-[var(--surface-raised)]" : "bg-[var(--surface)] hover:bg-[var(--surface-raised)]/60"
                }`}
              >
                <div
                  className="flex h-9 w-14 shrink-0 items-center justify-center rounded-md text-[8px] font-bold tracking-wider"
                  style={{ background: `linear-gradient(135deg, ${p.bgFrom}, ${p.bgTo})`, color: p.accent }}
                >
                  {p.headline.slice(0, 6)}
                </div>
                <div className="min-w-0">
                  <div className="truncate font-medium">{p.name}</div>
                  <div className="text-[10.5px] text-[var(--text-muted)] capitalize">{p.layout}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Copy & Styling Controls */}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--text-muted)]">Eyebrow</span>
            <input value={eyebrow} onChange={(e) => setEyebrow(e.target.value)} className="studio-input w-full !py-1.5 !text-xs" />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--text-muted)]">Subtitle</span>
            <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className="studio-input w-full !py-1.5 !text-xs" />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[11px] text-[var(--text-muted)]">Headline</span>
            <input value={headline} onChange={(e) => setHeadline(e.target.value)} className="studio-input w-full !py-1.5 !text-xs font-semibold" />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="segmented-track">
            {(["16:9", "9:16", "1:1"] as const).map((r) => (
              <button key={r} onClick={() => setRatio(r)} className={`segmented-item !py-1 !px-2.5 !text-[11px] ${ratio === r ? "segmented-item-active" : ""}`}>
                {r}
              </button>
            ))}
          </div>

          <div className="segmented-track">
            {(["sans", "serif", "mono"] as const).map((f) => (
              <button key={f} onClick={() => setFont(f)} className={`segmented-item capitalize !py-1 !px-2.5 !text-[11px] ${font === f ? "segmented-item-active" : ""}`}>
                {f}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
              BG1 <input type="color" value={bgFrom} onChange={(e) => setBgFrom(e.target.value)} className="size-6 rounded border cursor-pointer" />
            </label>
            <label className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
              BG2 <input type="color" value={bgTo} onChange={(e) => setBgTo(e.target.value)} className="size-6 rounded border cursor-pointer" />
            </label>
            <label className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
              Ink <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="size-6 rounded border cursor-pointer" />
            </label>
          </div>
        </div>

        {renderedUrl && (
          <div className="rounded-xl border bg-[var(--surface)] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold flex items-center gap-1.5"><Play className="size-3.5" /> Latest Export</span>
              <a href={renderedUrl} download className="studio-btn studio-btn-outline !py-1 !text-[11px]">
                <Download className="size-3" /> Download MP4
              </a>
            </div>
            <video src={renderedUrl} controls className="max-h-48 w-full rounded-lg bg-black" />
          </div>
        )}
      </div>
    </div>
  );
}
