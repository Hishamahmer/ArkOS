import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Hash,
  Play,
  Plug,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Unplug,
} from "lucide-react";
import type { Project } from "../types";
import { api } from "../api";

interface SlackMapping {
  channel_id: string;
  channel_name: string;
  project_id: string;
  role_persona: "creative-team" | "strategist" | "producer" | "editor";
  trigger_mode: "mention" | "all";
  auto_post_deliverables: boolean;
  enabled: boolean;
}

interface SlackEventLog {
  id: string;
  ts: string;
  direction: "in" | "out" | "system";
  channel: string;
  author: string;
  summary: string;
  threadId?: string;
}

interface SlackStatusData {
  status: "disconnected" | "connecting" | "connected" | "error";
  connected: boolean;
  teamName: string;
  botUserId: string;
  botUserName: string;
  connectedAt: string | null;
  lastError: string | null;
  hasBotToken: boolean;
  hasAppToken: boolean;
  autoConnect: boolean;
  channels: SlackMapping[];
  recentEvents: SlackEventLog[];
  roles: Array<{ id: string; label: string }>;
  manifestJson: string;
}

export function SlackSettingsPanel({
  projects,
  onOpenThread,
  onReloadThreads,
  onNotify,
}: {
  projects: Project[];
  onOpenThread: (threadId: string) => void;
  onReloadThreads: () => void;
  onNotify: (msg: string) => void;
}) {
  const [data, setData] = useState<SlackStatusData | null>(null);
  const [botToken, setBotToken] = useState("");
  const [appToken, setAppToken] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [copiedManifest, setCopiedManifest] = useState(false);
  const [workspaceChannels, setWorkspaceChannels] = useState<Array<{ id: string; name: string; is_private: boolean }>>([]);
  const [loadingChannels, setLoadingChannels] = useState(false);

  // Add Channel Mapping Form
  const [chanId, setChanId] = useState("");
  const [chanName, setChanName] = useState("brand-ads");
  const [projId, setProjId] = useState(projects[0]?.id || "");
  const [rolePersona, setRolePersona] = useState<SlackMapping["role_persona"]>("creative-team");
  const [triggerMode, setTriggerMode] = useState<"mention" | "all">("mention");
  const [autoDeliver, setAutoDeliver] = useState(true);

  // Live Slack Simulator
  const [simChannel, setSimChannel] = useState("brand-ads");
  const [simAuthor, setSimAuthor] = useState("Alex · Head of Growth");
  const [simPrompt, setSimPrompt] = useState(
    "Our hero angle is starting to fatigue on Meta. Can we get 3 fresh hooks live before Friday?"
  );
  const [simRunning, setSimRunning] = useState(false);
  const [simResult, setSimResult] = useState<{ threadId: string; reply: string; providerUsed: string } | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await api.get<SlackStatusData>("/api/slack/status");
      setData(res);
    } catch {}
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!projId && projects[0]?.id) setProjId(projects[0].id);
  }, [projects, projId]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const res = await api.post<{ ok: boolean; status: SlackStatusData }>("/api/slack/connect", {
        botToken: botToken.trim() || undefined,
        appToken: appToken.trim() || undefined,
      });
      setData(res.status);
      setBotToken("");
      setAppToken("");
      onNotify(`Connected live to Slack workspace "${res.status.teamName}"!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not connect to Slack");
      await loadStatus();
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    const res = await api.post<{ ok: boolean; status: SlackStatusData }>("/api/slack/disconnect", {});
    setData(res.status);
    onNotify("Disconnected from Slack");
  };

  const handleFetchWorkspaceChannels = async () => {
    setLoadingChannels(true);
    try {
      const res = await api.get<{ channels: Array<{ id: string; name: string; is_private: boolean }> }>(
        "/api/slack/workspace-channels"
      );
      setWorkspaceChannels(res.channels || []);
      onNotify(`Loaded ${res.channels?.length || 0} Slack channels`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not fetch Slack channels");
    } finally {
      setLoadingChannels(false);
    }
  };

  const handleAddMapping = async () => {
    const id = (chanId || chanName).trim().replace(/^#/, "");
    if (!id || !projId) return;
    await api.post("/api/slack/channels", {
      channel_id: id,
      channel_name: (chanName || id).replace(/^#/, ""),
      project_id: projId,
      role_persona: rolePersona,
      trigger_mode: triggerMode,
      auto_post_deliverables: autoDeliver,
      enabled: true,
    });
    setChanId("");
    setSimChannel((chanName || id).replace(/^#/, ""));
    await loadStatus();
    onNotify(`Linked Slack #${(chanName || id).replace(/^#/, "")} to project`);
  };

  const handleSimulate = async () => {
    if (!simPrompt.trim()) return;
    setSimRunning(true);
    setSimResult(null);
    try {
      const res = await api.post<{ ok: boolean; threadId: string; reply: string; providerUsed: string }>("/api/slack/simulate", {
        channel_name: simChannel,
        user_name: simAuthor,
        text: simPrompt.trim(),
        project_id: projId || undefined,
        role_persona: rolePersona,
      });
      setSimResult({ threadId: res.threadId, reply: res.reply, providerUsed: res.providerUsed });
      onReloadThreads();
      await loadStatus();
      onNotify(`ArkOS replied in #${simChannel} and synced the thread locally`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setSimRunning(false);
    }
  };

  const openExternal = (url: string) => {
    if (window.desktopBridge?.openExternal) void window.desktopBridge.openExternal(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  };

  const projectNameById = Object.fromEntries(projects.map((p) => [p.id, p.title]));

  return (
    <div className="space-y-5 text-xs">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border bg-white shadow-xs">
            <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
              <path fill="#E01E5A" d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" />
              <path fill="#36C5F0" d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" />
              <path fill="#2EB67D" d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" />
              <path fill="#ECB22E" d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-serif-display text-2xl">ArkOS Inside Slack</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                  data?.connected
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : data?.status === "error"
                      ? "bg-rose-50 text-rose-700 border border-rose-200"
                      : "bg-zinc-100 text-zinc-600"
                }`}
              >
                {data?.connected ? `Connected · ${data.teamName}` : data?.status === "connecting" ? "Connecting…" : "Not Connected"}
              </span>
            </div>
            <p className="text-[var(--text-muted)]">
              Put your AI creative team directly in Slack channels. Map each brand channel to an ArkOS project — scripts, casting, and finished cuts land straight in Slack via zero-server Socket Mode.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {data?.connected ? (
            <button onClick={() => void handleDisconnect()} className="studio-btn studio-btn-outline">
              <Unplug className="size-3.5" /> Disconnect
            </button>
          ) : (
            <button
              disabled={connecting || (!botToken.trim() && !data?.hasBotToken)}
              onClick={() => void handleConnect()}
              className="studio-btn studio-btn-primary"
            >
              <Plug className="size-3.5" /> {connecting ? "Connecting…" : "Connect Live"}
            </button>
          )}
        </div>
      </div>

      {/* 1. Zero-Server Socket Mode Connection Card */}
      <div className="studio-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[13.5px] font-semibold">1. Connect Your Slack Workspace (2-Minute Setup · No Server Needed)</div>
            <div className="text-[11.5px] text-[var(--text-muted)]">
              Uses Slack Socket Mode (outbound WebSocket) — works behind any home or office Wi-Fi without ngrok. Tokens stay strictly inside your local <code>.env</code>.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                void navigator.clipboard.writeText(data?.manifestJson || "");
                setCopiedManifest(true);
                setTimeout(() => setCopiedManifest(false), 2000);
                onNotify("Copied Slack App Manifest JSON to clipboard!");
              }}
              className="studio-btn studio-btn-outline !py-1.5"
            >
              {copiedManifest ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
              {copiedManifest ? "Copied Manifest" : "Copy App Manifest"}
            </button>
            <button
              onClick={() => openExternal("https://api.slack.com/apps?new_app=1")}
              className="studio-btn studio-btn-outline !py-1.5"
            >
              Create Slack App <ExternalLink className="size-3" />
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">
              Bot User OAuth Token {data?.hasBotToken ? "(Saved in .env)" : "(xoxb-...)"}
            </span>
            <input
              type="password"
              value={botToken}
              onChange={(e) => setBotToken(e.target.value)}
              placeholder={data?.hasBotToken ? "•••••••••••• (leave blank to keep saved)" : "xoxb-..."}
              className="studio-input w-full font-mono-code"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">
              App-Level Socket Token {data?.hasAppToken ? "(Saved in .env)" : "(xapp-...)"}
            </span>
            <input
              type="password"
              value={appToken}
              onChange={(e) => setAppToken(e.target.value)}
              placeholder={data?.hasAppToken ? "•••••••••••• (leave blank to keep saved)" : "xapp-1-..."}
              className="studio-input w-full font-mono-code"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span>
            In Slack App Settings: <strong>From a manifest</strong> → paste manifest → <strong>Basic Information → App-Level Tokens</strong> (scope <code>connections:write</code>) + <strong>OAuth &amp; Permissions → Bot Token</strong>.
          </span>
          <button
            disabled={connecting}
            onClick={() => void handleConnect()}
            className="studio-btn studio-btn-primary !py-1.5"
          >
            <Plug className="size-3.5" /> {connecting ? "Connecting…" : "Save Tokens & Connect"}
          </button>
        </div>

        {data?.lastError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-800">
            {data.lastError}
          </div>
        )}
      </div>

      {/* 2. Brand Channel <-> Project Routing */}
      <div className="studio-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[13.5px] font-semibold">2. Brand Channels &amp; Creative Team Roles</div>
            <div className="text-[11.5px] text-[var(--text-muted)]">
              Every brand channel connects to its own ArkOS project folder, Brand Kit, Cast, and role persona.
            </div>
          </div>
          {data?.connected && (
            <button onClick={() => void handleFetchWorkspaceChannels()} disabled={loadingChannels} className="studio-btn studio-btn-outline !py-1">
              <RefreshCw className={`size-3.5 ${loadingChannels ? "animate-spin" : ""}`} /> Load Slack Channels
            </button>
          )}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {workspaceChannels.length > 0 ? (
            <label className="space-y-1">
              <span className="text-[var(--text-muted)]">Slack Channel</span>
              <select
                value={chanId}
                onChange={(e) => {
                  const chosen = workspaceChannels.find((c) => c.id === e.target.value);
                  setChanId(e.target.value);
                  if (chosen) setChanName(chosen.name);
                }}
                className="studio-input w-full"
              >
                <option value="">Choose channel...</option>
                {workspaceChannels.map((c) => (
                  <option key={c.id} value={c.id}>#{c.name}</option>
                ))}
              </select>
            </label>
          ) : (
            <label className="space-y-1">
              <span className="text-[var(--text-muted)]">Channel Name or ID</span>
              <input
                value={chanName}
                onChange={(e) => setChanName(e.target.value)}
                placeholder="brand-ads or C0123456"
                className="studio-input w-full font-mono-code"
              />
            </label>
          )}

          <label className="space-y-1">
            <span className="text-[var(--text-muted)]">ArkOS Project</span>
            <select value={projId} onChange={(e) => setProjId(e.target.value)} className="studio-input w-full">
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[var(--text-muted)]">Creative Role</span>
            <select
              value={rolePersona}
              onChange={(e) => setRolePersona(e.target.value as SlackMapping["role_persona"])}
              className="studio-input w-full"
            >
              <option value="creative-team">Full Creative Team</option>
              <option value="strategist">Creative Strategist</option>
              <option value="producer">Creative Producer</option>
              <option value="editor">Lead Video Editor</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[var(--text-muted)]">Reply Trigger</span>
            <select
              value={triggerMode}
              onChange={(e) => setTriggerMode(e.target.value as "mention" | "all")}
              className="studio-input w-full"
            >
              <option value="mention">@ArkOS &amp; /arkos</option>
              <option value="all">All messages</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div
            onClick={() => setAutoDeliver((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-2.5 text-[12px] text-[var(--text-muted)] select-none"
          >
            <button
              type="button"
              role="switch"
              aria-checked={autoDeliver}
              data-checked={autoDeliver}
              onClick={(e) => {
                e.stopPropagation();
                setAutoDeliver((v) => !v);
              }}
              className="arkos-switch"
            >
              <span className="arkos-switch-thumb" />
            </button>
            <span>Auto-upload finished cuts &amp; scripts to this Slack channel</span>
          </div>
          <button onClick={() => void handleAddMapping()} className="studio-btn studio-btn-outline !py-1.5">
            <Plus className="size-3.5" /> Link Channel
          </button>
        </div>

        {(data?.channels.length || 0) > 0 && (
          <div className="divide-y divide-[var(--border)] rounded-xl border">
            {data!.channels.map((ch) => (
              <div key={ch.channel_id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Hash className="size-3.5 text-[var(--text-muted)]" />
                    {ch.channel_name}
                  </span>
                  <span className="text-[var(--text-muted)]">→</span>
                  <span className="rounded-md bg-[var(--secondary)] px-2 py-0.5 font-medium">
                    {projectNameById[ch.project_id] || ch.project_id}
                  </span>
                  <span className="rounded-md border px-2 py-0.5 text-[10.5px] text-[var(--text-muted)] capitalize">
                    {ch.role_persona.replace("-", " ")}
                  </span>
                  <span className="text-[10.5px] text-[var(--text-muted)]">
                    {ch.trigger_mode === "all" ? "Auto-reply all" : "@ArkOS mention"}
                  </span>
                </div>
                <button
                  onClick={async () => {
                    await api.del(`/api/slack/channels/${encodeURIComponent(ch.channel_id)}`);
                    await loadStatus();
                  }}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Interactive Slack Channel Preview & Live Local Simulator */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-white shadow-xs">
        <div className="flex items-center justify-between border-b bg-[#18181b] px-4 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-emerald-400" />
            <span className="font-semibold text-[12.5px]">#{simChannel}</span>
            <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] text-zinc-200">Live Slack Simulator</span>
          </div>
          <span className="text-[11px] text-zinc-400">Runs your real local ArkOS AI &amp; syncs a live thread</span>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-[var(--text-muted)]">Channel</span>
              <input value={simChannel} onChange={(e) => setSimChannel(e.target.value)} className="studio-input w-full font-mono-code !py-1" />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-muted)]">Teammate / Client Name</span>
              <input value={simAuthor} onChange={(e) => setSimAuthor(e.target.value)} className="studio-input w-full !py-1" />
            </label>
          </div>

          <div className="flex gap-2">
            <input
              value={simPrompt}
              onChange={(e) => setSimPrompt(e.target.value)}
              placeholder="Send a creative brief as if posted in Slack..."
              className="studio-input flex-1"
            />
            <button
              disabled={simRunning || !simPrompt.trim()}
              onClick={() => void handleSimulate()}
              className="studio-btn studio-btn-primary"
            >
              {simRunning ? <Play className="size-3.5 animate-pulse" /> : <Send className="size-3.5" />}
              {simRunning ? "ArkOS is typing…" : "Test in ArkOS"}
            </button>
          </div>

          {simResult && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <img src="/arkos-logo.png" alt="ArkOS" className="size-5 rounded border bg-white" />
                  <span className="font-semibold text-[var(--text)]">ArkOS</span>
                  <span className="rounded bg-white border px-1.5 py-0.5 font-mono-code text-[10px] text-[var(--text-muted)]">
                    {simResult.providerUsed}
                  </span>
                </div>
                {simResult.threadId && (
                  <button
                    onClick={() => onOpenThread(simResult.threadId)}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--text)] hover:underline"
                  >
                    Open Linked Thread <ArrowRight className="size-3" />
                  </button>
                )}
              </div>
              <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-[var(--text)]">
                {simResult.reply}
              </pre>
            </div>
          )}
        </div>
      </div>

      {/* Recent Slack Bridge Activity */}
      {(data?.recentEvents.length || 0) > 0 && (
        <div className="studio-card p-4 space-y-2">
          <div className="font-semibold">Recent Slack Activity</div>
          <div className="space-y-1.5">
            {data!.recentEvents.slice(0, 8).map((ev) => (
              <div key={ev.id} className="flex items-center justify-between gap-3 rounded-lg bg-[var(--surface-raised)] px-3 py-1.5 text-[11.5px]">
                <div className="min-w-0 flex-1 truncate">
                  <span className="font-mono-code text-[10px] uppercase text-[var(--text-muted)] mr-1.5">{ev.direction}</span>
                  <span className="font-semibold">{ev.channel}</span>
                  <span className="text-[var(--text-muted)]"> · {ev.author}: </span>
                  <span>{ev.summary}</span>
                </div>
                {ev.threadId && (
                  <button onClick={() => onOpenThread(ev.threadId!)} className="shrink-0 font-medium underline">
                    Open
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
