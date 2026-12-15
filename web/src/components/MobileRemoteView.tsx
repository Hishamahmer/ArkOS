import { levelLabel, providerLabel, type AgentModels, type AgentMessage } from "./AgentPicker";
import { useState } from "react";
import { ArrowLeft, ArrowUp, Monitor, Plus, Smartphone } from "lucide-react";
import type { ChatMessage, Project, Thread } from "../types";

export function MobileRemoteView({
  projects,
  activeProjectId,
  onSelectProject,
  threads,
  activeThreadId,
  messages,
  streamingText,
  sending,
  agent,
  onSelectThread,
  onSend,
  onExitMobile,
}: {
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  threads: Thread[];
  activeThreadId: string | null;
  messages: ChatMessage[];
  streamingText: string;
  sending: boolean;
  agent: AgentModels;
  onSelectThread: (id: string) => void;
  onSend: (opts: AgentMessage) => void;
  onExitMobile: () => void;
}) {
  const [view, setView] = useState<"list" | "chat">("list");
  const [input, setInput] = useState("");
  const choiceKey = (option: AgentModels["current"]) => option.provider + "/" + option.id;
  const submit = () => {
    if (!input.trim() || agent.current.unavailable) return;
    onSend({
      content: input.trim(),
      ...agent.selection,
      runtimeMode: "full-access",
      privateChat: false,
      attachments: [],
    });
    setInput("");
    setView("chat");
  };

  return (
    <div className="flex h-screen w-screen flex-col bg-[var(--canvas)] text-[var(--text)]">
      {/* Mobile Header */}
      <header className="flex items-center justify-between border-b bg-[var(--surface)] px-4 py-3">
        <div className="flex items-center gap-2.5">
          {view === "chat" ? (
            <button onClick={() => setView("list")} className="rounded-lg p-1 hover:bg-[var(--surface-raised)]">
              <ArrowLeft className="size-4" />
            </button>
          ) : (
            <img src="/arkos-logo.png" alt="ArkOS" className="size-6 rounded-md border" />
          )}
          <div>
            <div className="text-sm font-semibold flex items-center gap-1.5">
              ArkOS Mobile
              <span className="size-2 rounded-full bg-emerald-500" title="Live synced with desktop" />
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              <Smartphone className="inline size-3 mr-0.5" /> Connected to Desktop PC
            </div>
          </div>
        </div>
        <button onClick={onExitMobile} className="studio-btn studio-btn-outline !py-1 !px-2.5 !text-[11px]">
          <Monitor className="size-3.5" /> Desktop UI
        </button>
      </header>

      {/* Thread List */}
      {view === "list" && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="flex items-center gap-2">
            <select
              value={activeProjectId || ""}
              onChange={(e) => onSelectProject(e.target.value)}
              className="studio-input flex-1 !text-xs"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
            <button
              onClick={() => setView("chat")}
              className="studio-btn studio-btn-primary !py-2"
            >
              <Plus className="size-3.5" /> New
            </button>
          </div>

          <div className="divide-y rounded-2xl border bg-[var(--surface)]">
            {threads.filter((t) => !t.archived_at).slice(0, 20).map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  onSelectThread(t.id);
                  setView("chat");
                }}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-[var(--surface-raised)]"
              >
                <div className="min-w-0">
                  <div className="truncate text-[13.5px] font-medium">{t.title}</div>
                  <div className="mt-0.5 truncate text-[11.5px] text-[var(--text-muted)]">
                    {t.cli_provider || t.model} · {t.latest_excerpt || "Open thread"}
                  </div>
                </div>
                <span className={`size-2 shrink-0 rounded-full ${t.status === "working" ? "bg-amber-500 animate-pulse" : "bg-emerald-500/60"}`} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mobile Chat Stream */}
      {view === "chat" && (
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap ${
                  m.role === "user" ? "bg-[var(--message-surface)] text-[var(--text)]" : "border bg-[var(--surface)]"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {sending && (
            <div className="rounded-2xl border bg-[var(--surface-raised)] p-3 text-xs text-[var(--text-muted)] whitespace-pre-wrap">
              {streamingText || "Desktop CLI agent is working…"}
            </div>
          )}
        </div>
      )}

      {/* Mobile Bottom Composer */}
      <div className="border-t bg-[var(--surface)] p-3 space-y-2">
        <div className="flex items-center gap-2">
          <select value={choiceKey(agent.current)} aria-label="Agent model and CLI" onChange={e=>{
            const next=agent.options.find(o=>choiceKey(o)===e.target.value);
            if (next) agent.choose(next);
          }} className="studio-input min-w-0 flex-1 !py-1 !text-xs">
            {agent.options.map(o=><option key={choiceKey(o)} value={choiceKey(o)}>{o.name} · {providerLabel(o.provider)}</option>)}
          </select>
          <select value={agent.selection.effort} disabled={!agent.current.levels.length} aria-label="Reasoning effort"
            onChange={e=>agent.choose(agent.current,e.target.value)} className="studio-input !w-auto !py-1 !text-xs">
            {(agent.current.levels.length ? agent.current.levels : ["default"]).map(l=><option key={l} value={l}>{levelLabel(l)}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
            }}
            placeholder={activeThreadId ? "Message desktop agent…" : "Start a new desktop agent task…"}
            className="studio-input flex-1 !rounded-full !px-4 !py-2.5 !text-sm"
          />
          <button
            onClick={submit}
            disabled={sending || !input.trim() || agent.current.unavailable}
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--text)] text-white disabled:opacity-40"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
