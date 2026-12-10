import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Crosshair,
  GitBranch,
  GitCommitHorizontal,
  Globe,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  Save,
  Smartphone,
  Tablet,
  Trash2,
  Workflow,
} from "lucide-react";
import type { MiniFlow, MiniFlowRun } from "../../types";
import { api } from "../../api";

interface FlowStep {
  id: string;
  name: string;
  kind: "prompt" | "image" | "review" | "video" | "voice" | "ffmpeg";
  model: string;
  prompt: string;
  x: number;
  y: number;
  dependsOn: string[];
}

export function FlowsPanel({ projectId, threadId, onNotify }: { projectId: string | null; threadId: string | null; onNotify: (msg: string) => void }) {
  const [flows, setFlows] = useState<MiniFlow[]>([]);
  const [runs, setRuns] = useState<MiniFlowRun[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [view, setView] = useState<"steps" | "graph">("graph");
  const [running, setRunning] = useState(false);

  const load = async () => {
    const res = await api.get<{ flows: MiniFlow[]; runs: MiniFlowRun[] }>(projectId ? `/api/flows?projectId=${projectId}` : "/api/flows");
    setFlows(res.flows);
    setRuns(res.runs);
    if (!activeId && res.flows[0]) setActiveId(res.flows[0].id);
  };

  useEffect(() => {
    void load();
  }, [projectId]);

  const active = flows.find((f) => f.id === activeId) || flows[0] || null;
  const steps: FlowStep[] = (() => {
    try { return JSON.parse(active?.steps_json || "[]"); } catch { return []; }
  })();
  const latestRun = runs.find((r) => r.flow_id === active?.id) || null;
  const runStepStates: Array<{ stepId: string; status: string; outputUrl?: string; summary?: string }> = (() => {
    try { return JSON.parse(latestRun?.steps_state_json || "[]"); } catch { return []; }
  })();

  const saveSteps = async (nextSteps: FlowStep[]) => {
    if (!active) return;
    const res = await api.put<{ flow: MiniFlow }>(`/api/flows/${active.id}`, { steps: nextSteps });
    setFlows((p) => p.map((f) => (f.id === active.id ? res.flow : f)));
  };

  const addStep = () => {
    const prev = steps[steps.length - 1];
    const next: FlowStep = {
      id: `st-${Date.now().toString(36)}`,
      name: `Step ${steps.length + 1}`,
      kind: "image",
      model: "nano-banana-2.1",
      prompt: "Describe generation or transform action…",
      x: (steps.length % 3) * 260 + 30,
      y: Math.floor(steps.length / 3) * 160 + 40,
      dependsOn: prev ? [prev.id] : [],
    };
    void saveSteps([...steps, next]);
  };

  const runFlow = async () => {
    if (!active) return;
    setRunning(true);
    try {
      const res = await api.post<{ run: MiniFlowRun }>(`/api/flows/${active.id}/run`, {});
      setRuns((p) => [res.run, ...p]);
      onNotify(`Mini-Flow "${active.title}" completed!`);
    } finally {
      setRunning(false);
    }
  };

  const kindColor = (k: string) =>
    k === "image" ? "#ec4899" : k === "video" ? "#7c3aed" : k === "voice" ? "#10b981" : k === "review" ? "#f59e0b" : k === "ffmpeg" ? "#0ea5e9" : "#6366f1";

  return (
    <div className="flex h-full flex-col overflow-hidden text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-[var(--surface)] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Workflow className="size-4 text-[var(--accent)]" />
          <select value={active?.id || ""} onChange={(e) => setActiveId(e.target.value)} className="studio-input !py-1 !text-xs max-w-[175px]">
            {flows.map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
          </select>
          <button
            onClick={async () => {
              const title = window.prompt("New Mini-Flow / Custom Workflow title:", "Custom Ad Pipeline");
              if (!title) return;
              const res = await api.post<{ flow: MiniFlow }>("/api/flows", { project_id: projectId, thread_id: threadId, title, steps: [] });
              setFlows((p) => [res.flow, ...p]);
              setActiveId(res.flow.id);
            }}
            className="studio-btn studio-btn-outline !p-1"
          >
            <Plus className="size-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button onClick={() => setView("steps")} className={`studio-btn !px-2 !py-1 !text-[11px] ${view === "steps" ? "studio-btn-primary" : "studio-btn-outline"}`}>Steps</button>
          <button onClick={() => setView("graph")} className={`studio-btn !px-2 !py-1 !text-[11px] ${view === "graph" ? "studio-btn-primary" : "studio-btn-outline"}`}>Graph</button>
          <button onClick={addStep} className="studio-btn studio-btn-outline !px-2 !py-1 !text-[11px]"><Plus className="size-3" /> Node</button>
          <button onClick={() => void runFlow()} disabled={running || !active} className="studio-btn studio-btn-primary !px-2.5 !py-1 !text-[11px]">
            <Play className="size-3" /> {running ? "Running…" : "Run Flow"}
          </button>
        </div>
      </div>

      {view === "graph" ? (
        <div
          className="relative flex-1 overflow-auto bg-[var(--canvas)] p-4"
          style={{ backgroundImage: "radial-gradient(color-mix(in srgb, var(--text-muted) 18%, transparent) 1px, transparent 1px)", backgroundSize: "20px 20px" }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {steps.map((st, idx) => {
              const rState = runStepStates.find((x) => x.stepId === st.id);
              return (
                <div key={st.id} className="rounded-2xl border bg-[var(--surface)] overflow-hidden shadow-md">
                  <div className="flex items-center justify-between px-3 py-1.5 text-white" style={{ background: kindColor(st.kind) }}>
                    <span className="font-semibold">
                      {idx + 1}. {st.name}
                    </span>
                    <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono-code text-[10px] uppercase">{st.kind}</span>
                  </div>
                  <div className="p-3 space-y-1.5">
                    <div className="text-[11px] font-mono-code text-[var(--text-muted)]">Model: {st.model}</div>
                    <p className="text-xs leading-relaxed">{st.prompt}</p>
                    {rState && (
                      <div className="mt-2 rounded-lg border bg-[var(--surface-raised)] p-2 text-[11px]">
                        <div className="flex items-center gap-1 font-semibold text-emerald-400">
                          <CheckCircle2 className="size-3" /> {rState.status} · {rState.summary}
                        </div>
                        {rState.outputUrl && (
                          <a href={rState.outputUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block font-medium text-sky-400 underline hover:text-sky-300">
                            Open generated output ↗
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {steps.map((st, idx) => (
            <div key={st.id} className="rounded-xl border bg-[var(--surface)] p-3 space-y-2">
              <div className="flex items-center gap-2">
                <input
                  value={st.name}
                  onChange={(e) => void saveSteps(steps.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                  className="studio-input flex-1 !py-1 font-semibold"
                />
                <select
                  value={st.kind}
                  onChange={(e) => void saveSteps(steps.map((x, i) => (i === idx ? { ...x, kind: e.target.value as FlowStep["kind"] } : x)))}
                  className="studio-input !py-1"
                >
                  <option value="prompt">Prompt</option>
                  <option value="image">Image</option>
                  <option value="review">Review Gate</option>
                  <option value="video">Video</option>
                  <option value="voice">Voice</option>
                  <option value="ffmpeg">FFmpeg</option>
                </select>
                <button onClick={() => void saveSteps(steps.filter((_, i) => i !== idx))} className="text-rose-400">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
              <textarea
                rows={2}
                value={st.prompt}
                onChange={(e) => void saveSteps(steps.map((x, i) => (i === idx ? { ...x, prompt: e.target.value } : x)))}
                className="studio-input w-full resize-none"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DiffPanel({ projectId, onNotify }: { projectId: string | null; onNotify: (msg: string) => void }) {
  const [status, setStatus] = useState<{ isGitRepo: boolean; branch: string | null; files: Array<{ code: string; path: string }>; branches: string[]; log: Array<{ hash: string; subject: string; relative: string }> } | null>(null);
  const [diffText, setDiffText] = useState("");
  const [commitMsg, setCommitMsg] = useState("");

  const refresh = async () => {
    if (!projectId) return;
    const [st, df] = await Promise.all([
      api.get<typeof status>(`/api/projects/${projectId}/git/status`),
      api.get<{ diff: string }>(`/api/projects/${projectId}/git/diff`),
    ]);
    setStatus(st);
    setDiffText(df.diff);
  };

  useEffect(() => {
    void refresh();
  }, [projectId]);

  if (!status?.isGitRepo) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-xs">
        <GitBranch className="size-10 text-[var(--accent)]" />
        <div className="text-sm font-semibold">Source Control not initialized</div>
        <p className="max-w-xs text-[var(--text-muted)]">Initialize Git inside this isolated project folder to track checkpoints, branches, and diffs.</p>
        <button
          onClick={async () => {
            if (!projectId) return;
            await api.post(`/api/projects/${projectId}/git/init`, {});
            onNotify("Initialized Git repository in workspace");
            void refresh();
          }}
          className="studio-btn studio-btn-primary"
        >
          Initialize Git Repo
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden text-xs">
      <div className="flex items-center justify-between border-b bg-[var(--surface)] px-3 py-2">
        <div className="flex items-center gap-2">
          <GitBranch className="size-3.5 text-[var(--accent)]" />
          <span className="font-mono-code font-semibold">{status.branch}</span>
          <span className="text-[var(--text-muted)]">· {status.files.length} changed</span>
        </div>
        <button onClick={() => void refresh()} className="studio-btn studio-btn-ghost !p-1"><RefreshCw className="size-3.5" /></button>
      </div>

      <div className="border-b p-2.5 flex gap-1.5">
        <input value={commitMsg} onChange={(e) => setCommitMsg(e.target.value)} placeholder="Commit message…" className="studio-input flex-1 !py-1 !text-xs" />
        <button
          onClick={async () => {
            if (!projectId) return;
            await api.post(`/api/projects/${projectId}/git/commit`, { message: commitMsg || "Studio checkpoint" });
            setCommitMsg("");
            onNotify("Committed workspace snapshot");
            void refresh();
          }}
          className="studio-btn studio-btn-primary !py-1 !text-[11px]"
        >
          <GitCommitHorizontal className="size-3.5" /> Commit
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {status.files.length > 0 && (
          <div className="space-y-1">
            <div className="font-semibold text-[var(--text-muted)]">Changed Files</div>
            {status.files.map((f) => (
              <div key={f.path} className="flex items-center gap-2 rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 font-mono-code text-[11px]">
                <span className="rounded bg-amber-500/20 px-1 text-amber-400">{f.code}</span>
                <span className="truncate">{f.path}</span>
              </div>
            ))}
          </div>
        )}

        <div>
          <div className="mb-1 font-semibold text-[var(--text-muted)]">Working Diff</div>
          <pre className="overflow-x-auto rounded-xl border bg-[var(--code-bg)] p-3 font-mono-code text-[11px] leading-relaxed">
            {diffText || "Clean working tree — edit any file to inspect diffs live."}
          </pre>
        </div>

        {status.log.length > 0 && (
          <div className="space-y-1">
            <div className="font-semibold text-[var(--text-muted)]">Recent Commits</div>
            {status.log.map((c) => (
              <div key={c.hash} className="flex items-center justify-between rounded-lg bg-[var(--surface)] px-2.5 py-1.5 text-[11px]">
                <span className="truncate"><span className="font-mono-code text-[var(--accent)] mr-1.5">{c.hash}</span>{c.subject}</span>
                <span className="shrink-0 text-[var(--text-muted)]">{c.relative}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function PreviewPanel({ projectId, onPickToChat }: { projectId: string | null; onPickToChat: (snippet: string) => void }) {
  const defaultUrl = projectId ? `/api/projects/${projectId}/raw?path=scenes%2Fpreview-demo.html` : "about:blank";
  const [url, setUrl] = useState(defaultUrl);
  const [inputUrl, setInputUrl] = useState(defaultUrl);
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [pickerActive, setPickerActive] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (projectId) {
      const next = `/api/projects/${projectId}/raw?path=scenes%2Fpreview-demo.html`;
      setUrl(next);
      setInputUrl(next);
    }
  }, [projectId]);

  return (
    <div className="flex h-full flex-col overflow-hidden text-xs">
      <div className="flex items-center gap-1.5 border-b bg-[var(--surface)] px-2.5 py-2">
        <Globe className="size-3.5 text-[var(--accent)] shrink-0" />
        <input
          value={inputUrl}
          onChange={(e) => setInputUrl(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") setUrl(inputUrl); }}
          className="studio-input flex-1 !py-1 font-mono-code !text-[11px]"
        />
        <button onClick={() => setReloadKey((k) => k + 1)} title="Reload preview" className="studio-btn studio-btn-ghost !p-1">
          <RefreshCw className="size-3.5" />
        </button>
        <button onClick={() => setDevice("desktop")} className={`studio-btn !p-1 ${device === "desktop" ? "studio-btn-primary" : "studio-btn-ghost"}`}><Monitor className="size-3.5" /></button>
        <button onClick={() => setDevice("tablet")} className={`studio-btn !p-1 ${device === "tablet" ? "studio-btn-primary" : "studio-btn-ghost"}`}><Tablet className="size-3.5" /></button>
        <button onClick={() => setDevice("mobile")} className={`studio-btn !p-1 ${device === "mobile" ? "studio-btn-primary" : "studio-btn-ghost"}`}><Smartphone className="size-3.5" /></button>
        <button
          onClick={() => {
            setPickerActive((v) => !v);
            if (!pickerActive) {
              onPickToChat(`Inspect preview element at ${url} (${device} viewport) and refine its layout & contrast.`);
            }
          }}
          title="Element Picker"
          className={`studio-btn !py-1 !px-2 !text-[11px] ${pickerActive ? "studio-btn-primary" : "studio-btn-outline"}`}
        >
          <Crosshair className="size-3" /> Pick
        </button>
      </div>

      <div className="flex flex-1 items-center justify-center overflow-auto bg-black/30 p-3">
        <iframe
          key={`${url}-${reloadKey}`}
          title="ArkOS Live Preview"
          src={url}
          className="rounded-xl border border-white/15 bg-white shadow-2xl transition-all"
          style={{
            width: device === "mobile" ? 360 : device === "tablet" ? 620 : "100%",
            height: device === "mobile" ? 640 : "100%",
          }}
        />
      </div>
    </div>
  );
}
