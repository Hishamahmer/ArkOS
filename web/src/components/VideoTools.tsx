import {useEffect, useState} from "react";
import {Check, Download, RefreshCw, X} from "lucide-react";
import {api} from "../api";

type Tools = {ready: boolean; version: string; missing: Array<{id: string; text: string; manual?: true}>};
type Setup = {busy: boolean; failed: string; step: string};
const NAMES: Array<[string[], string, string]> = [
  [["hyperframes"], "HyperFrames", "Turns the film's page into a video"],
  [["python"], "Python and its picture tools", "Cuts pictures out, mixes the sound and measures the film"],
  [["voice"], "Kokoro", "The free voice that speaks on this PC"],
  [["ffmpeg"], "FFmpeg", "Reads and writes video and sound files"],
];

/** What the film templates need on this PC, and the button that gets it before the first film. */
export function VideoTools() {
  const [tools, setTools] = useState<Tools>(), [setup, setSetup] = useState<Setup>(), [error, setError] = useState("");
  const look = (fresh = false) => api.get<Tools>("/api/video-tools" + (fresh ? "?refresh=1" : "")).then(t => { setTools(t); setError(""); }).catch(() => setError("ArkOS could not check the tools. Try again."));
  useEffect(() => { void look(); void api.get<Setup>("/api/video-tools/setup").then(setSetup).catch(() => {}); }, []);
  useEffect(() => {
    if (!setup?.busy) return;
    const t = window.setInterval(() => void api.get<Setup>("/api/video-tools/setup").then(s => { setSetup(s); if (!s.busy) void look(true); }).catch(() => {}), 1500);
    return () => window.clearInterval(t);
  }, [setup?.busy]);
  const lacks = (ids: string[]) => tools?.missing.find(m => ids.includes(m.id));
  const own = tools?.missing.filter(m => !m.manual) ?? [];
  return <div className="space-y-4 text-sm">
    <h2 className="font-serif-display text-2xl">Video tools</h2>
    <p className="text-[var(--text-muted)]">The film templates work with these tools. ArkOS gets the missing ones with your first film. You can also get them now: about 2 GB, once.</p>
    {error && <p role="alert">{error}</p>}
    <ul className="studio-card divide-y">
      {NAMES.map(([ids, name, what]) => { const m = lacks(ids); return <li key={name} className="flex items-start gap-3 p-3">
        <span className="mt-0.5" aria-hidden>{!tools ? <RefreshCw size={16} className="opacity-40"/> : m ? <X size={16} className="text-rose-600"/> : <Check size={16} className="text-emerald-600"/>}</span>
        <span><strong className="font-semibold">{name}</strong><span className="block text-[var(--text-muted)]">{m ? m.text : what}</span></span>
        <span className="sr-only">{!tools ? "Checking" : m ? "Missing" : "Ready"}</span>
      </li>; })}
    </ul>
    <div className="flex flex-wrap items-center gap-2">
      {own.length > 0 && <button type="button" className="studio-btn studio-btn-primary" disabled={setup?.busy} onClick={() => void api.post("/api/video-tools/setup", {}).then(() => setSetup({busy: true, failed: "", step: ""})).catch(() => setError("ArkOS could not start the download. Try again."))}>
        <Download size={15}/>{setup?.busy ? "Getting the tools…" : "Get the missing tools"}</button>}
      <button type="button" className="studio-btn studio-btn-outline" disabled={setup?.busy} onClick={() => void look(true)}>Check again</button>
      {tools?.ready && <span role="status">Everything is here. HyperFrames {tools.version}.</span>}
    </div>
    {setup?.busy && <p role="status" className="text-[var(--text-muted)]">{setup.step || "Starting"}</p>}
    {setup?.failed && !setup.busy && <p role="alert">The download stopped: {setup.failed}</p>}
  </div>;
}
