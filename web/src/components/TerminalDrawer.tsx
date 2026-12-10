import { useEffect, useRef, useState } from "react";
import { Cpu, Play, Plus, Terminal as TermIcon, Trash2, X } from "lucide-react";

interface TerminalDrawerProps {
  open: boolean;
  onClose: () => void;
  cwd: string;
  wsRef: React.MutableRefObject<WebSocket | null>;
  terminalOutputs: Record<string, string>;
  onClearOutput: (termId: string) => void;
  pendingCommand?: { command: string; nonce: number } | null;
}

export function TerminalDrawer({
  open,
  onClose,
  cwd,
  wsRef,
  terminalOutputs,
  onClearOutput,
  pendingCommand,
}: TerminalDrawerProps) {
  const [tabs, setTabs] = useState<Array<{ id: string; label: string; readonly?: boolean }>>([
    { id: "term-1", label: "PowerShell 1" },
    { id: "cli-live", label: "Agent CLI Log", readonly: true },
  ]);
  const [activeId, setActiveId] = useState("term-1");
  const [cmd, setCmd] = useState("");
  const outRef = useRef<HTMLPreElement | null>(null);
  const lastNonceRef = useRef<number>(0);

  const activeTab = tabs.find((t) => t.id === activeId) || tabs[0];

  useEffect(() => {
    if (!open || activeTab?.readonly) return;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "terminal.open", termId: activeId, cwd }));
    }
  }, [open, activeId, activeTab?.readonly, cwd, wsRef]);

  // Execute externally dispatched CLI commands (e.g. `claude auth login`, `codex login`, `ollama list`)
  useEffect(() => {
    if (!open || !pendingCommand || pendingCommand.nonce === lastNonceRef.current) return;
    lastNonceRef.current = pendingCommand.nonce;
    const shellTab = tabs.find((t) => !t.readonly)?.id || "term-1";
    setActiveId(shellTab);
    const run = () => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ type: "terminal.open", termId: shellTab, cwd }));
      setTimeout(() => {
        ws.send(JSON.stringify({ type: "terminal.input", termId: shellTab, data: `${pendingCommand.command}\r\n` }));
      }, 220);
    };
    run();
  }, [open, pendingCommand, tabs, cwd, wsRef]);

  useEffect(() => {
    if (outRef.current) {
      outRef.current.scrollTop = outRef.current.scrollHeight;
    }
  }, [terminalOutputs[activeId]]);

  if (!open) return null;

  const sendCommand = (line: string) => {
    const targetId = activeTab?.readonly ? "term-1" : activeId;
    if (activeTab?.readonly) setActiveId("term-1");
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: "terminal.open", termId: targetId, cwd }));
    ws.send(JSON.stringify({ type: "terminal.input", termId: targetId, data: `${line}\r\n` }));
    setCmd("");
  };

  const addTab = () => {
    const shellCount = tabs.filter((t) => !t.readonly).length + 1;
    const id = `term-${Date.now()}`;
    setTabs((p) => [...p, { id, label: `PowerShell ${shellCount}` }]);
    setActiveId(id);
  };

  const closeTab = (id: string) => {
    const target = tabs.find((t) => t.id === id);
    if (target?.readonly) return;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "terminal.close", termId: id }));
    }
    const rem = tabs.filter((t) => t.id !== id);
    if (rem.filter((t) => !t.readonly).length === 0) {
      onClose();
      return;
    }
    setTabs(rem);
    if (activeId === id) setActiveId(rem[0].id);
  };

  return (
    <div className="flex h-72 shrink-0 flex-col border-t border-zinc-800 bg-[#141417] text-[#f4f4f5]">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-800 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <TermIcon className="size-3.5 text-zinc-400" />
          {tabs.map((t) => (
            <div
              key={t.id}
              onClick={() => setActiveId(t.id)}
              className={`flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 transition ${
                activeId === t.id ? "bg-white/15 text-white font-medium" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
              }`}
            >
              {t.readonly && <Cpu className="size-3 text-emerald-400" />}
              <span>{t.label}</span>
              {!t.readonly && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(t.id);
                  }}
                  className="text-zinc-400 hover:text-rose-400"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          ))}
          <button onClick={addTab} title="New PowerShell terminal" className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white">
            <Plus className="size-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { label: "claude status", cmd: "claude auth status" },
            { label: "codex status", cmd: "codex login status" },
            { label: "ollama list", cmd: "ollama list" },
            { label: "git status", cmd: "git status -sb" },
          ].map((btn) => (
            <button
              key={btn.label}
              onClick={() => sendCommand(btn.cmd)}
              className="hidden sm:inline-flex rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono-code text-[10.5px] text-zinc-300 hover:border-zinc-500 hover:text-white"
            >
              {btn.label}
            </button>
          ))}
          <button onClick={() => onClearOutput(activeId)} title="Clear output" className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white">
            <Trash2 className="size-3.5" />
          </button>
          <button onClick={onClose} title="Close terminal" className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white">
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      <pre ref={outRef} className="flex-1 overflow-auto p-3 font-mono-code text-[12px] leading-relaxed text-zinc-200 whitespace-pre-wrap">
        {terminalOutputs[activeId] ||
          (activeTab?.readonly
            ? "Live Agent CLI transcript appears here whenever ArkOS executes Claude Code CLI, Codex CLI, Gemini CLI, or Ollama."
            : `ArkOS Local PowerShell Terminal · ${cwd}\nType any CLI command (claude, codex, gemini, npx, uvx, git, python) and press Enter.`)}
      </pre>

      {!activeTab?.readonly && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (cmd.trim()) sendCommand(cmd);
          }}
          className="flex items-center gap-2 border-t border-zinc-800 px-3 py-1.5"
        >
          <span className="font-mono-code text-xs text-emerald-400">PS&gt;</span>
          <input
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            placeholder="Run local CLI command (claude, codex, npx, uvx, ffmpeg, git)…"
            className="flex-1 bg-transparent font-mono-code text-xs text-white placeholder:text-zinc-500 outline-none"
          />
          <button type="submit" className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-black hover:opacity-90">
            <Play className="size-3 fill-current" /> Run
          </button>
        </form>
      )}
    </div>
  );
}
