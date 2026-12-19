import {switchAccount} from "../components/AccountPicker";
import { useEffect, useState } from "react";
import {
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  FolderOpen,
  Play,
  Plug,
  Plus,
  RefreshCw,
  Server,
  Terminal,
  Trash2,
  UserPlus,
  Wrench,
  X,
} from "lucide-react";
import type { CliProfileRecord, CliRuntimeInfo, McpPreset, McpServerRecord } from "../types";
import { api } from "../api";

interface McpAndCliHubProps {
  cliRuntimes: CliRuntimeInfo[];
  mcpServers: McpServerRecord[];
  mcpPresets: McpPreset[];
  settings: Record<string, unknown>;
  onPatchSettings: (patch: Record<string, unknown>) => Promise<void>;
  onRefreshCatalog: (forceProbe?: boolean) => Promise<void>;
  onRunInTerminal: (command: string) => void;
  onNotify: (msg: string, type?: "info" | "success" | "warning" | "error") => void;
}

const CLI_ICON: Record<string, string> = {
  claude: "/icons/providers/claude.svg",
  codex: "/icons/tiles/chatgpt.svg",
  gemini: "/icons/tiles/google.svg",
  antigravity: "/icons/antigravity.svg",
  cursor: "/icons/providers/local.svg",
  opencode: "/icons/providers/opencode.svg",
  ollama: "/icons/providers/ollama.svg",
};

export function McpAndCliHub({
  cliRuntimes,
  mcpServers,
  mcpPresets,
  settings,
  onPatchSettings,
  onRefreshCatalog,
  onRunInTerminal,
  onNotify,
}: McpAndCliHubProps) {
  const [testingCli, setTestingCli] = useState<string | null>(null);
  const [cliTestResults, setCliTestResults] = useState<Record<string, { ok: boolean; status: string; latencyMs: number }>>({});
  const [syncingMcps, setSyncingMcps] = useState(false);
  const [inspectingId, setInspectingId] = useState<string | null>(null);
  const [expandedMcpId, setExpandedMcpId] = useState<string | null>(null);

  // Interactive Tool Execution inside any connected MCP
  const [selectedTool, setSelectedTool] = useState<{ serverId: string; toolName: string } | null>(null);
  const [toolArgsJson, setToolArgsJson] = useState("{}");
  const [toolRunning, setToolRunning] = useState(false);
  const [toolOutput, setToolOutput] = useState<string | null>(null);

  // Add / Edit MCP Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mcpName, setMcpName] = useState("");
  const [mcpTransport, setMcpTransport] = useState<"stdio" | "http">("stdio");
  const [mcpCommand, setMcpCommand] = useState("npx");
  const [mcpArgsText, setMcpArgsText] = useState("-y @modelcontextprotocol/server-filesystem .");
  const [mcpUrl, setMcpUrl] = useState("");
  const [mcpEnvText, setMcpEnvText] = useState("");
  const [mcpHeadersText, setMcpHeadersText] = useState("");

  // Multi-Account CLI Profiles State
  const [profiles, setProfiles] = useState<CliProfileRecord[]>([]);
  const [activating, setActivating] = useState<string>();
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profProvider, setProfProvider] = useState("claude");
  const [profLabel, setProfLabel] = useState("");
  const [profBinary, setProfBinary] = useState("");
  const [profHomeDir, setProfHomeDir] = useState("");
  const [profLaunchArgs, setProfLaunchArgs] = useState("");
  const [profDefault, setProfDefault] = useState(true);

  const loadProfiles = async () => {
    try {
      const r = await api.get<{ profiles: CliProfileRecord[] }>("/api/cli/profiles");
      setProfiles(r.profiles || []);
    } catch {}
  };

  useEffect(() => {
    void loadProfiles();
  }, []);

  const preferApiOverCli = Boolean(settings.preferApiOverCli);
  const autoHandoffEnabled = settings.autoHandoffEnabled !== false;

  const openNewMcpModal = (preset?: McpPreset) => {
    setEditingId(null);
    if (preset) {
      setMcpName(preset.name);
      setMcpTransport(preset.transport);
      setMcpCommand(preset.command);
      setMcpArgsText(preset.args.join(" "));
      setMcpUrl(preset.url);
      setMcpEnvText(preset.envKeys.map((k) => `${k}=`).join("\n"));
      setMcpHeadersText("");
    } else {
      setMcpName("");
      setMcpTransport("stdio");
      setMcpCommand("npx");
      setMcpArgsText("");
      setMcpUrl("");
      setMcpEnvText("");
      setMcpHeadersText("");
    }
    setEditorOpen(true);
  };

  const openEditMcpModal = (srv: McpServerRecord) => {
    setEditingId(srv.id);
    setMcpName(srv.name);
    setMcpTransport(srv.transport);
    setMcpCommand(srv.command);
    setMcpArgsText(srv.args.join(" "));
    setMcpUrl(srv.url);
    setMcpEnvText(
      Object.entries(srv.env)
        .map(([k, v]) => `${k}=${v}`)
        .join("\n")
    );
    setMcpHeadersText(
      Object.entries(srv.headers)
        .map(([k, v]) => `${k}: ${v}`)
        .join("\n")
    );
    setEditorOpen(true);
  };

  const parseKeyValLines = (text: string, sep: "=" | ":"): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const idx = line.indexOf(sep);
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (k && !v.includes("••••")) out[k] = v;
      }
    }
    return out;
  };

  const saveMcpServer = async () => {
    if (!mcpName.trim()) return;
    const payload = {
      name: mcpName.trim(),
      transport: mcpTransport,
      command: mcpTransport === "stdio" ? mcpCommand.trim() : "",
      args: mcpTransport === "stdio" && mcpArgsText.trim() ? mcpArgsText.trim().split(/\s+/) : [],
      url: mcpTransport === "http" ? mcpUrl.trim() : "",
      env: parseKeyValLines(mcpEnvText, "="),
      headers: parseKeyValLines(mcpHeadersText, ":"),
    };
    if (editingId) {
      await api.patch(`/api/mcp/servers/${editingId}`, payload);
      onNotify(`Updated MCP server "${payload.name}"`, "success");
    } else {
      await api.post("/api/mcp/servers", payload);
      onNotify(`Added MCP server "${payload.name}"`, "success");
    }
    setEditorOpen(false);
    await onRefreshCatalog(false);
  };

  const runCliTest = async (id: CliRuntimeInfo["id"]) => {
    if (id === "opencode" || id === "cursor") {
      onRunInTerminal(`${id} --version`);
      return;
    }
    setTestingCli(id);
    try {
      const res = await api.post<{ ok: boolean; status: string; latencyMs: number }>(`/api/cli/test/${id}`, {});
      setCliTestResults((p) => ({ ...p, [id]: res }));
      onNotify(`${id}: ${res.status}`, res.ok ? "success" : "warning");
    } finally {
      setTestingCli(null);
    }
  };

  const syncCliMcps = async () => {
    setSyncingMcps(true);
    try {
      const r = await api.post<{ imported: number; total: number }>("/api/mcp/sync", {});
      await onRefreshCatalog(false);
      onNotify(`Synced local CLI MCP configs (${r.imported} newly added, ${r.total} total)`, "success");
    } finally {
      setSyncingMcps(false);
    }
  };

  const inspectMcp = async (id: string) => {
    setInspectingId(id);
    try {
      const r = await api.post<{ ok: boolean; latencyMs: number; tools: Array<{ name: string }>; error?: string }>(`/api/mcp/servers/${id}/inspect`, {});
      await onRefreshCatalog(false);
      setExpandedMcpId(id);
      if (r.ok) {
        onNotify(`Connected MCP (${r.tools.length} live tools discovered in ${r.latencyMs}ms)`, "success");
      } else {
        onNotify(r.error || "MCP handshake returned an error", "warning");
      }
    } finally {
      setInspectingId(null);
    }
  };

  const executeTool = async () => {
    if (!selectedTool) return;
    setToolRunning(true);
    setToolOutput(null);
    try {
      let parsedArgs: Record<string, unknown> = {};
      if (toolArgsJson.trim()) parsedArgs = JSON.parse(toolArgsJson) as Record<string, unknown>;
      const res = await api.post<{ ok: boolean; latencyMs: number; result?: unknown; error?: string }>(
        `/api/mcp/servers/${selectedTool.serverId}/call`,
        { toolName: selectedTool.toolName, arguments: parsedArgs }
      );
      setToolOutput(JSON.stringify(res.ok ? res.result : { error: res.error }, null, 2));
      onNotify(res.ok ? `Executed ${selectedTool.toolName} (${res.latencyMs}ms)` : res.error || "Tool error", res.ok ? "success" : "error");
    } catch (err) {
      setToolOutput(err instanceof Error ? err.message : String(err));
    } finally {
      setToolRunning(false);
    }
  };

  return (
    <div className="space-y-9 pt-1">
      {/* 1B. MULTI-ACCOUNT CLI PROFILES (Claude #1/#2, Codex Business/Personal, Custom Shadow Home) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--text)]">Chat accounts ({profiles.length})</h2>
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Switching shares this chat’s context with the new provider. A reply already in progress stays on its original account.
            </p>
          </div>
          <button
            onClick={() => {
              setProfProvider("claude");
              setProfLabel("");
              setProfBinary("");
              setProfHomeDir("");
              setProfLaunchArgs("");
              setProfDefault(true);
              setProfileModalOpen(true);
            }}
            className="studio-btn studio-btn-outline !py-1.5 !text-[12px]"
          >
            <UserPlus className="size-3.5" /> Add account
          </button>
        </div>

        {profiles.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {profiles.map((prof) => (
              <div key={prof.id} className="studio-card flex items-start justify-between gap-3 p-3.5 text-xs">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[13.5px]">{prof.label}</span>
                    <span className="rounded bg-[var(--secondary)] px-1.5 py-0.5 font-mono-code text-[10px] uppercase">{prof.provider_id}</span>
                    {prof.is_default && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">Active</span>}
                  </div>
                  {prof.home_dir && <div className="truncate font-mono-code text-[11px] text-[var(--text-muted)]">Home: {prof.home_dir}</div>}
                  {prof.binary_path && <div className="truncate font-mono-code text-[11px] text-[var(--text-muted)]">Bin: {prof.binary_path}</div>}
                  {prof.launch_args && <div className="truncate font-mono-code text-[11px] text-[var(--text-muted)]">Args: {prof.launch_args}</div>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {!prof.is_default && prof.enabled && (
                    <button
                      disabled={!!activating}
                      onClick={async () => {
                        setActivating(prof.id);
                        try{
                          await switchAccount(prof.id);
                          await loadProfiles();
                          onNotify("Active account: "+prof.label, "success");
                        }catch{onNotify("Could not switch accounts. Check the saved profile.", "error");}
                        finally{setActivating(undefined);}
                      }}
                      className="studio-btn studio-btn-outline !py-1 !px-2 !text-[11px]"
                    >
                      {activating===prof.id?"Switching…":"Use account"}
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      await api.del(`/api/cli/profiles/${prof.id}`);
                      await loadProfiles();
                      window.dispatchEvent(new Event("arkos:cli-profile"));
                    }}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <details className="settings-fold">
        <summary>Installed assistants and fallback settings</summary>
      {/* 1. LOCAL CLI SUBSCRIPTIONS (CLAUDE CODE, CODEX, GEMINI, OLLAMA) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--text)]">Installed assistants</h2>
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Check which command-line assistants can work in your project folder.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="segmented-track">
              <button
                onClick={() => void onPatchSettings({ preferApiOverCli: false })}
                className={`segmented-item !py-1 !text-[12px] ${!preferApiOverCli ? "segmented-item-active" : ""}`}
              >
                Use subscription first
              </button>
              <button
                onClick={() => void onPatchSettings({ preferApiOverCli: true })}
                className={`segmented-item !py-1 !text-[12px] ${preferApiOverCli ? "segmented-item-active" : ""}`}
              >
                Use API key first
              </button>
            </div>
            <button
              onClick={() => void onRefreshCatalog(true)}
              className="studio-btn studio-btn-outline !py-1.5 !text-[12px]"
            >
              <RefreshCw className="size-3.5" /> Check again
            </button>
          </div>
        </div>

        {/* Auto-Handoff on Rate / Billing Limit Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-[var(--surface-raised)] px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            <ArrowRightLeft className="size-4 shrink-0 text-[var(--text)]" />
            <div>
              <div className="font-semibold text-[var(--text)]">Switch providers at usage limits</div>
              <div className="text-[11.5px] text-[var(--text-muted)]">
                Let another available provider continue the task when your current provider reaches its limit.
              </div>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
            <span>{autoHandoffEnabled ? "Enabled" : "Off"}</span>
            <input
              type="checkbox"
              checked={autoHandoffEnabled}
              onChange={(e) => void onPatchSettings({ autoHandoffEnabled: e.target.checked })}
              className="size-4 accent-[var(--text)]"
            />
          </label>
        </div>

        <div className="divide-y divide-[var(--border)] rounded-2xl border bg-[var(--surface)]">
          {cliRuntimes.map((cli) => {
            const testRes = cliTestResults[cli.id];
            return (
              <div key={cli.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                <div className="flex min-w-[260px] flex-1 items-start gap-3">
                  <div className="relative shrink-0">
                    <img
                      src={CLI_ICON[cli.id] || "/icons/providers/local.svg"}
                      alt={cli.name}
                      className="size-9 rounded-xl border border-[var(--border)] bg-white object-contain p-1"
                    />
                    {cli.installed && cli.authenticated && (
                      <span className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-white">
                        <Check className="size-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-medium text-[var(--text)]">{cli.name}</span>
                      {cli.version && (
                        <span className="rounded-md bg-[var(--secondary)] px-1.5 py-0.5 font-mono-code text-[10.5px] text-[var(--text-muted)]">
                          {cli.version}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                          cli.authenticated
                            ? "bg-emerald-50 text-emerald-700"
                            : cli.installed
                              ? "bg-amber-50 text-amber-700"
                              : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        {cli.id === "antigravity" && cli.installed ? cli.authenticated ? "Models listed" : "Check access" : cli.authenticated ? "Authenticated" : cli.installed ? "Needs login" : "Not installed"}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">{cli.authSummary}</div>
                    {cli.path && (
                      <div className="mt-0.5 truncate font-mono-code text-[11px] text-[var(--text-muted)]/80">
                        {cli.path}
                      </div>
                    )}
                    {testRes && (
                      <div className={`mt-1.5 inline-block rounded-lg px-2.5 py-1 text-[11.5px] ${testRes.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>
                        {testRes.status} · {testRes.latencyMs}ms
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {cli.installed ? (
                    <>
                      <button
                        onClick={() => void runCliTest(cli.id)}
                        disabled={testingCli === cli.id}
                        className="studio-btn studio-btn-primary !py-1.5 !text-[12px]"
                      >
                        <Play className="size-3 fill-current" />
                        {testingCli === cli.id ? "Checking…" : cli.id === "antigravity" ? "Check models" : "Test Live CLI"}
                      </button>
                      <button
                        onClick={() => onRunInTerminal(cli.authenticated ? cli.command : cli.loginCommand)}
                        className="studio-btn studio-btn-outline !py-1.5 !text-[12px]"
                      >
                        <Terminal className="size-3.5" /> {cli.authenticated ? "Open Terminal" : "Login in Terminal"}
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => onRunInTerminal(cli.installHint)}
                      className="studio-btn studio-btn-outline !py-1.5 !text-[12px]"
                    >
                      <Terminal className="size-3.5" /> Install in Terminal
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      </details>
      <details className="settings-fold">
        <summary>External tools and MCP servers</summary>
      {/* 2. REAL MCP SERVERS (STDIO CLI + STREAMABLE HTTP JSON-RPC 2.0) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--text)]">Connected MCP Servers ({mcpServers.length})</h2>
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Let assistants use tools from a local program or a remote MCP server.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => void syncCliMcps()} disabled={syncingMcps} className="studio-btn studio-btn-outline !py-1.5 !text-[12px]">
              <RefreshCw className={`size-3.5 ${syncingMcps ? "animate-spin" : ""}`} /> Sync Claude &amp; Codex MCPs
            </button>
            <button onClick={() => openNewMcpModal()} className="studio-btn studio-btn-primary !py-1.5 !text-[12px]">
              <Plus className="size-3.5" /> Add MCP Server
            </button>
          </div>
        </div>

        <div className="divide-y divide-[var(--border)] rounded-2xl border bg-[var(--surface)]">
          {mcpServers.length === 0 && (
            <div className="p-8 text-center text-xs text-[var(--text-muted)]">
              No MCP servers registered yet. Click &ldquo;Sync Claude &amp; Codex MCPs&rdquo; or add a preset below.
            </div>
          )}

          {mcpServers.map((srv) => {
            const isExpanded = expandedMcpId === srv.id;
            const cmdLine = srv.transport === "http" ? srv.url : [srv.command, ...srv.args].join(" ");
            return (
              <div key={srv.id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-[240px] flex-1 items-center gap-3">
                    <button
                      onClick={() => setExpandedMcpId(isExpanded ? null : srv.id)}
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-[var(--surface-raised)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      {isExpanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-semibold text-[var(--text)]">{srv.name}</span>
                        <span className="rounded bg-[var(--secondary)] px-1.5 py-0.5 font-mono-code text-[10px] uppercase text-[var(--text-muted)]">
                          {srv.transport}
                        </span>
                        <span className="rounded bg-[var(--secondary)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                          {srv.source}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                            srv.status === "connected"
                              ? "bg-emerald-50 text-emerald-700"
                              : srv.status === "error"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-zinc-100 text-zinc-600"
                          }`}
                        >
                          {srv.status === "connected" ? `Connected · ${srv.tools.length} tools` : srv.status}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono-code text-[11.5px] text-[var(--text-muted)]" title={cmdLine}>
                        {cmdLine}
                      </div>
                      {srv.lastError && (
                        <div className="mt-1 text-[11.5px] text-rose-600">{srv.lastError}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => void inspectMcp(srv.id)}
                      disabled={inspectingId === srv.id}
                      className="studio-btn studio-btn-primary !py-1.5 !px-3 !text-[12px]"
                    >
                      <Plug className="size-3.5" />
                      {inspectingId === srv.id ? "Handshaking…" : "Connect & Inspect"}
                    </button>
                    <button
                      onClick={() => openEditMcpModal(srv)}
                      className="studio-btn studio-btn-outline !py-1.5 !px-2.5 !text-[12px]"
                    >
                      Configure
                    </button>
                    <label className="ml-1 inline-flex items-center gap-1 text-xs text-[var(--text-muted)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={srv.enabled}
                        onChange={async (e) => {
                          await api.patch(`/api/mcp/servers/${srv.id}`, { enabled: e.target.checked });
                          await onRefreshCatalog(false);
                        }}
                        className="size-3.5 accent-[var(--text)]"
                      />
                    </label>
                    <button
                      onClick={async () => {
                        await api.del(`/api/mcp-servers/${srv.id}`);
                        await onRefreshCatalog(false);
                        onNotify(`Removed MCP "${srv.name}"`);
                      }}
                      title="Delete MCP server"
                      className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expanded Live Tools Explorer & Interactive Runner */}
                {isExpanded && (
                  <div className="rounded-xl border bg-[var(--surface-raised)] p-3.5 space-y-3 text-xs">
                    {srv.tools.length === 0 ? (
                      <div className="text-[var(--text-muted)]">
                        Click <strong>Connect &amp; Inspect</strong> above to perform a live JSON-RPC 2.0 MCP handshake and load this server&apos;s tools.
                      </div>
                    ) : (
                      <>
                        <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                          <Wrench className="size-3.5" /> Live Discovered Tools ({srv.tools.length}) — Click any tool to run it live
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {srv.tools.map((t) => {
                            const active = selectedTool?.serverId === srv.id && selectedTool?.toolName === t.name;
                            return (
                              <button
                                key={t.name}
                                onClick={() => {
                                  setSelectedTool({ serverId: srv.id, toolName: t.name });
                                  setToolArgsJson("{}");
                                  setToolOutput(null);
                                }}
                                title={t.description || t.name}
                                className={`rounded-lg border px-2.5 py-1 font-mono-code text-[11px] transition ${
                                  active
                                    ? "border-[var(--text)] bg-[var(--text)] text-white"
                                    : "bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--secondary)]"
                                }`}
                              >
                                {t.name}
                              </button>
                            );
                          })}
                        </div>

                        {selectedTool?.serverId === srv.id && (
                          <div className="rounded-xl border bg-[var(--surface)] p-3 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-mono-code font-semibold">{selectedTool.toolName}</div>
                                <div className="text-[11px] text-[var(--text-muted)]">
                                  {srv.tools.find((t) => t.name === selectedTool.toolName)?.description || "Execute live MCP tool"}
                                </div>
                              </div>
                              <button
                                onClick={() => void executeTool()}
                                disabled={toolRunning}
                                className="studio-btn studio-btn-primary !py-1 !text-[11.5px]"
                              >
                                <Play className="size-3 fill-current" /> {toolRunning ? "Running…" : "Execute Tool"}
                              </button>
                            </div>
                            <textarea
                              rows={2}
                              value={toolArgsJson}
                              onChange={(e) => setToolArgsJson(e.target.value)}
                              placeholder='{"key": "value"}'
                              className="studio-input w-full font-mono-code !text-[11.5px]"
                            />
                            {toolOutput && (
                              <pre className="max-h-56 overflow-auto rounded-lg bg-[#141417] p-3 font-mono-code text-[11px] text-zinc-200 whitespace-pre-wrap">
                                {toolOutput}
                              </pre>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. 1-CLICK CLI MCP CONNECTOR PRESETS */}
      <section className="space-y-3">
        <h2 className="text-[13px] font-medium text-[var(--text-muted)]">Add a connection</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {mcpPresets.map((preset) => (
            <button
              key={preset.id}
              onClick={() => openNewMcpModal(preset)}
              className="group flex flex-col justify-between rounded-xl border bg-[var(--surface)] p-3.5 text-left transition hover:border-[var(--text)]/40 hover:bg-[var(--surface-raised)]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--text)]">{preset.name}</span>
                  <Server className="size-3.5 text-[var(--text-muted)]" />
                </div>
                <p className="mt-1 text-[11.5px] leading-snug text-[var(--text-muted)]">{preset.description}</p>
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[10.5px] font-mono-code text-[var(--text-muted)]">
                <span>{preset.transport === "stdio" ? preset.command : "HTTP"}</span>
                <span className="font-sans font-medium text-[var(--text)] group-hover:underline">+ Connect</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      </details>
      {/* ADD / EDIT MCP CONNECTOR MODAL */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setEditorOpen(false)}>
          <div className="w-full max-w-lg rounded-2xl border bg-[var(--surface)] p-6 shadow-2xl space-y-4 text-xs" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="size-4" />
                <h3 className="text-base font-semibold">{editingId ? "Configure MCP Server" : "Add MCP Connector"}</h3>
              </div>
              <button onClick={() => setEditorOpen(false)} className="studio-btn studio-btn-ghost !p-1"><X className="size-4" /></button>
            </div>

            <div className="segmented-track w-full">
              <button onClick={() => setMcpTransport("stdio")} className={`segmented-item flex-1 ${mcpTransport === "stdio" ? "segmented-item-active" : ""}`}>
                CLI / stdio (npx, uvx, python, .exe)
              </button>
              <button onClick={() => setMcpTransport("http")} className={`segmented-item flex-1 ${mcpTransport === "http" ? "segmented-item-active" : ""}`}>
                Streamable HTTP / Remote URL
              </button>
            </div>

            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-muted)]">Server Name</span>
              <input value={mcpName} onChange={(e) => setMcpName(e.target.value)} placeholder="e.g. filesystem, playwright, comfy-mcp" className="studio-input w-full" />
            </label>

            {mcpTransport === "stdio" ? (
              <>
                <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
                  <label className="block space-y-1">
                    <span className="font-medium text-[var(--text-muted)]">Command</span>
                    <input value={mcpCommand} onChange={(e) => setMcpCommand(e.target.value)} placeholder="npx / uvx / python" className="studio-input w-full font-mono-code" />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-[var(--text-muted)]">Arguments (space separated)</span>
                    <input value={mcpArgsText} onChange={(e) => setMcpArgsText(e.target.value)} placeholder="-y @modelcontextprotocol/server-filesystem ." className="studio-input w-full font-mono-code" />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-medium text-[var(--text-muted)]">Environment Variables (KEY=VALUE per line, optional)</span>
                  <textarea rows={3} value={mcpEnvText} onChange={(e) => setMcpEnvText(e.target.value)} placeholder="GITHUB_PERSONAL_ACCESS_TOKEN=ghp_..." className="studio-input w-full font-mono-code" />
                </label>
              </>
            ) : (
              <>
                <label className="block space-y-1">
                  <span className="font-medium text-[var(--text-muted)]">MCP Endpoint URL</span>
                  <input value={mcpUrl} onChange={(e) => setMcpUrl(e.target.value)} placeholder="https://mcp.example.com/mcp" className="studio-input w-full font-mono-code" />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-[var(--text-muted)]">HTTP Headers (Header: Value per line, optional)</span>
                  <textarea rows={3} value={mcpHeadersText} onChange={(e) => setMcpHeadersText(e.target.value)} placeholder="Authorization: Bearer ..." className="studio-input w-full font-mono-code" />
                </label>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditorOpen(false)} className="studio-btn studio-btn-outline">Cancel</button>
              <button onClick={() => void saveMcpServer()} className="studio-btn studio-btn-primary">
                {editingId ? "Save Changes" : "Add & Save Connector"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD MULTI-ACCOUNT CLI PROFILE MODAL */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setProfileModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border bg-[var(--surface)] p-6 shadow-2xl space-y-4 text-xs" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Add account</h3>
              <button onClick={() => setProfileModalOpen(false)} className="studio-btn studio-btn-ghost !p-1"><X className="size-4" /></button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium text-[var(--text-muted)]">CLI Provider</span>
                <select value={profProvider} onChange={(e) => setProfProvider(e.target.value)} className="studio-input w-full">
                  <option value="claude">Claude Code CLI</option>
                  <option value="codex">OpenAI Codex CLI</option>
                  <option value="gemini">Gemini CLI</option>
                  <option value="antigravity">Antigravity CLI (agy)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[var(--text-muted)]">Account Label</span>
                <input value={profLabel} onChange={(e) => setProfLabel(e.target.value)} placeholder="e.g. Claude #2 / Codex Personal" className="studio-input w-full" />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-muted)]">CLI home or configuration folder (optional)</span>
              <div className="flex gap-1.5">
                <input value={profHomeDir} onChange={(e) => setProfHomeDir(e.target.value)} placeholder="e.g. C:\Users\you\.codex-personal" className="studio-input flex-1 font-mono-code" />
                {window.desktopBridge?.pickFolder && (
                  <button
                    onClick={async () => {
                      const picked = await window.desktopBridge?.pickFolder({ title: "Select Shadow Home Directory" });
                      if (picked) setProfHomeDir(picked);
                    }}
                    className="studio-btn studio-btn-outline !px-2.5"
                  >
                    <FolderOpen className="size-3.5" />
                  </button>
                )}
              </div>
            </label>

            <p className="text-xs text-[var(--text-muted)]">
              {profProvider==="codex"?"Choose the signed-in Codex config folder (CODEX_HOME).":
                profProvider==="claude"?"Choose the signed-in Claude configuration folder (CLAUDE_CONFIG_DIR).":
                "Choose a separate user home for this CLI. It must already be signed in."}
              {" "}A label alone uses the current system login.
            </p>
            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-muted)]">Custom Binary Path (optional)</span>
              <input value={profBinary} onChange={(e) => setProfBinary(e.target.value)} placeholder="Leave blank to use auto-detected CLI" className="studio-input w-full font-mono-code" />
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-[var(--text-muted)]">Extra Launch Arguments (optional)</span>
              <input value={profLaunchArgs} onChange={(e) => setProfLaunchArgs(e.target.value)} placeholder="e.g. --profile work" className="studio-input w-full font-mono-code" />
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={profDefault} onChange={(e) => setProfDefault(e.target.checked)} className="accent-[var(--text)]" />
              <span>Set as active profile for {profProvider}</span>
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setProfileModalOpen(false)} className="studio-btn studio-btn-outline">Cancel</button>
              <button
                onClick={async () => {
                  if (!profLabel.trim()) return;
                  await api.post("/api/cli/profiles", {
                    provider_id: profProvider,
                    label: profLabel.trim(),
                    binary_path: profBinary.trim(),
                    home_dir: profHomeDir.trim(),
                    launch_args: profLaunchArgs.trim(),
                    is_default: profDefault,
                  });
                  setProfileModalOpen(false);
                  await loadProfiles();
                  window.dispatchEvent(new Event("arkos:cli-profile"));
                  onNotify(`Added CLI profile "${profLabel.trim()}"`, "success");
                }}
                className="studio-btn studio-btn-primary"
              >
                Save Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
