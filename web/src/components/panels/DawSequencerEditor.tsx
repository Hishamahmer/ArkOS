import { useEffect, useRef, useState } from "react";
import { Music, Pause, Play, Save, Volume2, VolumeX } from "lucide-react";

interface DawTrack {
  id: string;
  name: string;
  instrument: "kick" | "snare" | "hat" | "synth";
  volume: number;
  muted: boolean;
  color: string;
  pattern: number[];
  notes?: number[];
}

interface VDawDoc {
  version: number;
  title: string;
  bpm: number;
  steps: number;
  tracks: DawTrack[];
}

export function DawSequencerEditor({
  filePath,
  rawContent,
  onSave,
}: {
  filePath: string;
  rawContent: string;
  onSave: (content: string) => Promise<void>;
}) {
  const [doc, setDoc] = useState<VDawDoc>(() => {
    try {
      return JSON.parse(rawContent) as VDawDoc;
    } catch {
      return {
        version: 1,
        title: "Studio Beat",
        bpm: 120,
        steps: 16,
        tracks: [
          { id: "kick", name: "Kick", instrument: "kick", volume: 0.85, muted: false, color: "#f43f5e", pattern: [1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0] },
          { id: "snare", name: "Snare", instrument: "snare", volume: 0.7, muted: false, color: "#f59e0b", pattern: [0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0] },
          { id: "hat", name: "Hi-Hat", instrument: "hat", volume: 0.5, muted: false, color: "#38bdf8", pattern: [1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,1] },
          { id: "synth", name: "Synth", instrument: "synth", volume: 0.65, muted: false, color: "#a855f7", pattern: [1,0,0,1,0,0,1,0,0,1,0,0,1,0,1,0], notes: [261.6, 329.6, 392, 523.25] },
        ],
      };
    }
  });
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;

  const triggerHit = (tr: DawTrack, stepIdx: number) => {
    if (tr.muted) return;
    if (!audioCtxRef.current) audioCtxRef.current = new AudioContext();
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") void ctx.resume();
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);

    if (tr.instrument === "kick") {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      gain.gain.setValueAtTime(tr.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (tr.instrument === "snare" || tr.instrument === "hat") {
      const len = tr.instrument === "hat" ? 0.05 : 0.14;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = tr.instrument === "hat" ? 6500 : 1200;
      gain.gain.setValueAtTime(tr.volume * 0.6, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + len);
      src.connect(filter);
      filter.connect(gain);
      src.start(now);
    } else {
      const notes = tr.notes && tr.notes.length ? tr.notes : [261.6, 329.6, 392, 523.25];
      const freq = notes[stepIdx % notes.length];
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(tr.volume * 0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  };

  useEffect(() => {
    if (!playing) return;
    const ms = Math.round((60 / Math.max(60, doc.bpm) / 4) * 1000);
    const id = window.setInterval(() => {
      setStep((s) => {
        const next = (s + 1) % docRef.current.steps;
        for (const tr of docRef.current.tracks) {
          if (tr.pattern[next]) triggerHit(tr, next);
        }
        return next;
      });
    }, ms);
    return () => clearInterval(id);
  }, [playing, doc.bpm]);

  const toggleCell = (trackId: string, idx: number) => {
    setDoc((p) => ({
      ...p,
      tracks: p.tracks.map((tr) =>
        tr.id !== trackId ? tr : { ...tr, pattern: tr.pattern.map((v, i) => (i === idx ? (v ? 0 : 1) : v)) }
      ),
    }));
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--canvas)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-[var(--surface)] px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Music className="size-4 text-[var(--accent)]" />
          <span className="font-semibold">{doc.title}</span>
          <span className="font-mono-code text-[10.5px] text-[var(--text-muted)]">{filePath.split("/").pop()}</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1">
            BPM
            <input type="number" min={60} max={200} value={doc.bpm} onChange={(e) => setDoc((p) => ({ ...p, bpm: Number(e.target.value) }))} className="studio-input w-16 !py-1 !text-xs" />
          </label>
          <button onClick={() => setPlaying((p) => !p)} className="studio-btn studio-btn-primary !py-1 !text-xs">
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />} {playing ? "Stop" : "Play Live Synth"}
          </button>
          <button onClick={() => void onSave(JSON.stringify(doc, null, 2))} className="studio-btn studio-btn-outline !py-1 !text-xs">
            <Save className="size-3.5" /> Save
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-3">
        {doc.tracks.map((tr) => (
          <div key={tr.id} className="flex items-center gap-3 rounded-xl border bg-[var(--surface)] p-2.5">
            <div className="w-28 shrink-0">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">{tr.name}</span>
                <button
                  onClick={() => setDoc((p) => ({ ...p, tracks: p.tracks.map((x) => (x.id === tr.id ? { ...x, muted: !x.muted } : x)) }))}
                  className="text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  {tr.muted ? <VolumeX className="size-3.5 text-rose-400" /> : <Volume2 className="size-3.5" />}
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={tr.volume}
                onChange={(e) => setDoc((p) => ({ ...p, tracks: p.tracks.map((x) => (x.id === tr.id ? { ...x, volume: Number(e.target.value) } : x)) }))}
                className="mt-1 w-full accent-[var(--accent)]"
              />
            </div>

            <div className="grid flex-1 grid-cols-16 gap-1">
              {tr.pattern.map((active, idx) => (
                <button
                  key={idx}
                  onClick={() => toggleCell(tr.id, idx)}
                  style={{ background: active ? tr.color : undefined }}
                  className={`h-9 rounded-md border transition ${
                    active ? "border-white/30 shadow-sm" : idx % 4 === 0 ? "bg-[var(--surface-raised)]" : "bg-black/15"
                  } ${playing && step === idx ? "ring-2 ring-white scale-105" : ""}`}
                  title={`Step ${idx + 1}`}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
