import { useCallback, useEffect, useState } from "react";
import { ArrowRightLeft, ArrowUpRight, GitBranch, Play, RefreshCw, Sparkles, Users } from "lucide-react";
import type { LineageThreadSummary } from "../../types";
import { api } from "../../api";

interface HandoffEntry {
  from: string;
  to: string;
  reason: string;
  at: string;
}

export function LineagePanel({
  threadId,
  projectId,
  onSelectThread,
  onReloadThreads,
  onNotify,
}: {
  threadId: string | null;
  projectId: string | null;
  onSelectThread: (id: string) => void;
  onReloadThreads: () => void;
  onNotify: (msg: string) => void;
}) {
  const [parent, setParent] = useState<LineageThreadSummary | null>(null);
  const [children, setChildren] = useState<LineageThreadSummary[]>([]);
  const [handoffs, setHandoffs] = useState<HandoffEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const [delegateProvider, setDelegateProvider] = useState<"codex" | "claude" | "gemini" | "ollama">("codex");
  const [delegateTitle, setDelegateTitle] = useState("");
  const [delegatePrompt, setDelegatePrompt] = useState("");
  const [delegating, setDelegating] = useState(false);

  const loadLineage = useCallback(async () => {
    if (!threadId) return;
    setLoading(true);
    try {
      const r = await api.get<{
        parent: LineageThreadSummary | null;
        children: LineageThreadSummary[];
        handoffs: HandoffEntry[];
      }>(`/api/orchestrator/lineage/${threadId}`);
      setParent(r.parent);
      setChildren(r.children || []);
      setHandoffs(r.handoffs || []);
    } catch {
      setParent(null);
      setChildren([]);
      setHandoffs([]);
    } finally {
      setLoading(false);
    }
  }, [threadId]);

  useEffect(() => {
    void loadLineage();
  }, [loadLineage]);

  const runDelegate = async () => {
    if (!delegatePrompt.trim()) return;
    setDelegating(true);
    try {
      const r = await api.post<{ ok: boolean; childThreadId: string; providerUsed: string }>("/api/orchestrator/delegate", {
        parent_thread_id: threadId,
        project_id: projectId,
        provider: delegateProvider,
        title: delegateTitle.trim() || `${delegateProvider.toUpperCase()} sub-agent`,
        prompt: delegatePrompt.trim(),
      });
      setDelegatePrompt("");
      setDelegateTitle("");
      await loadLineage();
      onReloadThreads();
      onNotify(`Delegated sub-task completed via ${r.providerUsed}`);
    } finally {
      setDelegating(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--canvas)] text-xs">
      <div className="flex items-center justify-between border-b bg-[var(--surface)] px-3.5 py-2.5">
        <div className="flex items-center gap-2 font-semibold">
          <GitBranch className="size-4" />
          <span>Agent Lineage &amp; Handoffs</span>
        </div>
        <button onClick={() => void loadLineage()} className="studio-btn studio-btn-ghost !p-1" title="Refresh lineage">
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Parent Thread Link */}
        {parent && (
          <section className="space-y-1.5">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">Parent Thread</div>
            <button
              onClick={() => onSelectThread(parent.id)}
              className="flex w-full items-center justify-between rounded-xl border bg-[var(--surface)] p-3 text-left transition hover:bg-[var(--surface-raised)]"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold">{parent.title}</div>
                <div className="font-mono-code text-[10.5px] text-[var(--text-muted)]">{parent.cli_provider || parent.model}</div>
              </div>
              <ArrowUpRight className="size-3.5 shrink-0 text-[var(--text-muted)]" />
            </button>
          </section>
        )}

        {/* Delegated Sub-Agent Threads */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--text-muted)] flex items-center gap-1.5">
              <Users className="size-3.5" /> Delegated Sub-Agents ({children.length})
            </span>
          </div>

          {children.length === 0 ? (
            <div className="rounded-xl border border-dashed p-4 text-center text-[11.5px] text-[var(--text-muted)]">
              No delegated sub-agents yet. Ask your agent in chat to &ldquo;discuss this with Codex / Claude&rdquo; or delegate directly below.
            </div>
          ) : (
            <div className="space-y-2">
              {children.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => onSelectThread(ch.id)}
                  className="flex w-full items-start justify-between gap-2 rounded-xl border bg-[var(--surface)] p-3 text-left transition hover:bg-[var(--surface-raised)]"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`size-2 rounded-full ${ch.status === "working" ? "bg-amber-500 animate-pulse" : "bg-emerald-500"}`} />
                      <span className="truncate font-semibold">{ch.title}</span>
                    </div>
                    <div className="font-mono-code text-[10.5px] text-[var(--text-muted)]">
                      {ch.cli_provider || ch.provider || ch.model} · {ch.status}
                    </div>
                    {ch.latest_excerpt && (
                      <p className="line-clamp-2 text-[11px] text-[var(--text-muted)]">{ch.latest_excerpt}</p>
                    )}
                  </div>
                  <ArrowUpRight className="size-3.5 shrink-0 text-[var(--text-muted)]" />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Auto-Handoff Audit Log */}
        {handoffs.length > 0 && (
          <section className="space-y-2">
            <div className="text-[11px] font-medium text-[var(--text-muted)] flex items-center gap-1.5">
              <ArrowRightLeft className="size-3.5" /> Auto-Handoff History ({handoffs.length})
            </div>
            <div className="space-y-1.5">
              {handoffs.map((h, i) => (
                <div key={i} className="rounded-xl border bg-amber-50/70 p-2.5 text-[11.5px]">
                  <div className="font-semibold text-amber-900">
                    {h.from} → {h.to}
                  </div>
                  <div className="mt-0.5 text-amber-800/80 line-clamp-2">{h.reason}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Direct Manual Cross-Agent Delegation Card */}
        <section className="rounded-2xl border bg-[var(--surface-raised)] p-3.5 space-y-2.5">
          <div className="font-semibold flex items-center gap-1.5">
            <Sparkles className="size-3.5" /> Delegate Sub-Task to Another CLI
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={delegateProvider}
              onChange={(e) => setDelegateProvider(e.target.value as "codex" | "claude" | "gemini" | "ollama")}
              className="studio-input !py-1.5 !text-xs"
            >
              <option value="codex">OpenAI Codex CLI</option>
              <option value="claude">Claude Code CLI</option>
              <option value="gemini">Gemini CLI</option>
              <option value="ollama">Ollama Local (qwen4)</option>
            </select>
            <input
              value={delegateTitle}
              onChange={(e) => setDelegateTitle(e.target.value)}
              placeholder="Short title (optional)"
              className="studio-input !py-1.5 !text-xs"
            />
          </div>
          <textarea
            rows={3}
            value={delegatePrompt}
            onChange={(e) => setDelegatePrompt(e.target.value)}
            placeholder="Ask Codex, Claude, Gemini, or Ollama for a second opinion, script audit, or parallel cut…"
            className="studio-input w-full !text-xs"
          />
          <button
            onClick={() => void runDelegate()}
            disabled={delegating || !delegatePrompt.trim()}
            className="studio-btn studio-btn-primary w-full !py-2"
          >
            <Play className="size-3 fill-current" /> {delegating ? "Running Sub-Agent CLI…" : `Run on ${delegateProvider.toUpperCase()} CLI`}
          </button>
        </section>
      </div>
    </div>
  );
}
