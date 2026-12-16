import {selectConversation} from "./conversation.js";
import fs from "node:fs";
import path from "node:path";
import WebSocket from "ws";
import { v4 as uuid } from "uuid";
import { db, getSetting, setSetting, type SqlRow } from "../db.js";
import { broadcast } from "../wsHub.js";
import { runAgentTurn } from "./llmRouter.js";

export type SlackRolePersona = "creative-team" | "strategist" | "producer" | "editor";

export interface SlackChannelMapping {
  channel_id: string;
  channel_name: string;
  project_id: string;
  role_persona: SlackRolePersona;
  trigger_mode: "mention" | "all";
  auto_post_deliverables: boolean;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface SlackEventLogItem {
  id: string;
  ts: string;
  direction: "in" | "out" | "system";
  channel: string;
  author: string;
  summary: string;
  threadId?: string;
}

const ROLE_INSTRUCTIONS: Record<SlackRolePersona, { label: string; prompt: string }> = {
  "creative-team": {
    label: "Full Creative Team (Strategist + Producer + Editor)",
    prompt:
      "You are replying inside a brand's shared Slack channel as the ArkOS Creative Team (creative strategist, producer, and video editor). Keep replies crisp, actionable, Slack-formatted (short bullets, bold headers), and reference the project's Brand Kit, Cast, and deliverables directly.",
  },
  strategist: {
    label: "Creative Strategist",
    prompt:
      "You are replying inside Slack as the brand's Creative Strategist. Diagnose ad fatigue, propose high-converting hooks/angles, and deliver tight beat-by-beat scripts ready for production.",
  },
  producer: {
    label: "Creative Producer",
    prompt:
      "You are replying inside Slack as the brand's Creative Producer. Break requests into concrete shot lists, casting notes, asset checklists, and clear delivery timelines.",
  },
  editor: {
    label: "Lead Video Editor",
    prompt:
      "You are replying inside Slack as the Lead Video Editor. Focus on pacing, first-2-second visual hooks, 24fps kinetic captions, sound design (-16 LUFS), and tight cut revisions.",
  },
};

export function getSlackAppManifest(appName = "ArkOS"): string {
  return JSON.stringify(
    {
      display_information: {
        name: appName,
        description: "Your AI creative team & local ArkOS workspace directly inside Slack.",
        background_color: "#111113",
      },
      features: {
        bot_user: {
          display_name: appName,
          always_online: true,
        },
        slash_commands: [
          {
            command: "/arkos",
            description: "Send a creative brief, script request, or render command to your local ArkOS",
            usage_hint: "3 fresh UGC hooks for Friday",
            should_escape: false,
          },
        ],
      },
      oauth_config: {
        scopes: {
          bot: [
            "app_mentions:read",
            "channels:history",
            "channels:read",
            "groups:history",
            "groups:read",
            "im:history",
            "im:read",
            "chat:write",
            "reactions:write",
            "files:write",
            "users:read",
          ],
        },
      },
      settings: {
        event_subscriptions: {
          bot_events: ["app_mention", "message.channels", "message.groups", "message.im"],
        },
        interactivity: { is_enabled: false },
        org_deploy_enabled: false,
        socket_mode_enabled: true,
        token_rotation_enabled: false,
      },
    },
    null,
    2
  );
}

class SlackSocketBridge {
  private ws: WebSocket | null = null;
  private status: "disconnected" | "connecting" | "connected" | "error" = "disconnected";
  private lastError: string | null = null;
  private teamName = "";
  private botUserId = "";
  private botUserName = "";
  private connectedAt: string | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private manualDisconnect = false;
  private recentEvents: SlackEventLogItem[] = [];
  private processedEventIds = new Set<string>();

  private logEvent(item: Omit<SlackEventLogItem, "id" | "ts">) {
    const entry: SlackEventLogItem = {
      id: `slk-${uuid().slice(0, 8)}`,
      ts: new Date().toISOString(),
      ...item,
    };
    this.recentEvents = [entry, ...this.recentEvents].slice(0, 40);
    broadcast("slack.event", entry);
  }

  private getBotToken(): string {
    return (process.env.SLACK_BOT_TOKEN || "").trim();
  }

  private getAppToken(): string {
    return (process.env.SLACK_APP_TOKEN || "").trim();
  }

  public getStatus() {
    return {
      status: this.status,
      connected: this.status === "connected",
      teamName: this.teamName,
      botUserId: this.botUserId,
      botUserName: this.botUserName,
      connectedAt: this.connectedAt,
      lastError: this.lastError,
      hasBotToken: this.getBotToken().length > 0,
      hasAppToken: this.getAppToken().length > 0,
      autoConnect: Boolean(getSetting<boolean>("slackAutoConnect", true)),
      channels: this.listChannelMappings(),
      recentEvents: this.recentEvents,
      roles: Object.entries(ROLE_INSTRUCTIONS).map(([id, r]) => ({ id, label: r.label })),
      manifestJson: getSlackAppManifest("ArkOS"),
    };
  }

  public listChannelMappings(): SlackChannelMapping[] {
    const rows = db.prepare(`SELECT * FROM slack_channels ORDER BY updated_at DESC`).all() as SqlRow[];
    return rows.map((r) => ({
      channel_id: String(r.channel_id),
      channel_name: String(r.channel_name || r.channel_id),
      project_id: String(r.project_id),
      role_persona: (String(r.role_persona || "creative-team") as SlackRolePersona),
      trigger_mode: String(r.trigger_mode) === "all" ? "all" : "mention",
      auto_post_deliverables: Boolean(r.auto_post_deliverables),
      enabled: Boolean(r.enabled),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }));
  }

  public upsertChannelMapping(input: {
    channel_id: string;
    channel_name?: string;
    project_id: string;
    role_persona?: SlackRolePersona;
    trigger_mode?: "mention" | "all";
    auto_post_deliverables?: boolean;
    enabled?: boolean;
  }): SlackChannelMapping {
    const channelId = input.channel_id.trim();
    if (!channelId) throw new Error("Slack channel ID is required");
    const now = new Date().toISOString();
    const cleanName = (input.channel_name || channelId).replace(/^#/, "").trim();
    db.prepare(
      `INSERT INTO slack_channels (channel_id, channel_name, project_id, role_persona, trigger_mode, auto_post_deliverables, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(channel_id) DO UPDATE SET
         channel_name = excluded.channel_name,
         project_id = excluded.project_id,
         role_persona = excluded.role_persona,
         trigger_mode = excluded.trigger_mode,
         auto_post_deliverables = excluded.auto_post_deliverables,
         enabled = excluded.enabled,
         updated_at = excluded.updated_at`
    ).run(
      channelId,
      cleanName,
      input.project_id,
      input.role_persona || "creative-team",
      input.trigger_mode === "all" ? "all" : "mention",
      input.auto_post_deliverables !== false ? 1 : 0,
      input.enabled !== false ? 1 : 0,
      now,
      now
    );
    return this.listChannelMappings().find((c) => c.channel_id === channelId)!;
  }

  public deleteChannelMapping(channelId: string): void {
    db.prepare(`DELETE FROM slack_channels WHERE channel_id = ?`).run(channelId);
  }

  public async slackApi<T = Record<string, unknown>>(
    method: string,
    payload: Record<string, unknown> = {},
    useAppToken = false
  ): Promise<T & { ok: boolean; error?: string }> {
    const token = useAppToken ? this.getAppToken() : this.getBotToken();
    if (!token) {
      throw new Error(useAppToken ? "Missing SLACK_APP_TOKEN (xapp-...)" : "Missing SLACK_BOT_TOKEN (xoxb-...)");
    }
    const resp = await fetch(`https://slack.com/api/${method}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await resp.json()) as T & { ok: boolean; error?: string };
    if (!data.ok) {
      throw new Error(`Slack API ${method} failed: ${data.error || `HTTP ${resp.status}`}`);
    }
    return data;
  }

  public async listWorkspaceChannels(): Promise<Array<{ id: string; name: string; is_private: boolean }>> {
    const data = await this.slackApi<{ channels?: Array<{ id: string; name: string; is_private?: boolean }> }>(
      "conversations.list",
      { types: "public_channel,private_channel", exclude_archived: true, limit: 150 }
    );
    return (data.channels || []).map((c) => ({
      id: c.id,
      name: c.name,
      is_private: Boolean(c.is_private),
    }));
  }

  public async connect(): Promise<ReturnType<SlackSocketBridge["getStatus"]>> {
    this.manualDisconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }

    const botToken = this.getBotToken();
    const appToken = this.getAppToken();
    if (!botToken || !appToken) {
      this.status = "error";
      this.lastError = "Both SLACK_BOT_TOKEN (xoxb-...) and SLACK_APP_TOKEN (xapp-...) are required for Socket Mode.";
      throw new Error(this.lastError);
    }

    this.status = "connecting";
    this.lastError = null;
    broadcast("slack.status", this.getStatus());

    try {
      // 1. Authenticate bot token -> workspace name & bot user ID
      const auth = await this.slackApi<{ team?: string; user?: string; user_id?: string }>("auth.test");
      this.teamName = String(auth.team || "Slack Workspace");
      this.botUserId = String(auth.user_id || "");
      this.botUserName = String(auth.user || "arkos");

      // 2. Open Socket Mode WSS URL using App-Level Token (zero ngrok / zero public server!)
      const conn = await this.slackApi<{ url?: string }>("apps.connections.open", {}, true);
      if (!conn.url) throw new Error("Slack did not return a Socket Mode WebSocket URL.");

      const ws = new WebSocket(conn.url);
      this.ws = ws;

      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Timed out connecting to Slack Socket Mode.")), 12_000);
        ws.once("open", () => {
          clearTimeout(timeout);
          this.status = "connected";
          this.connectedAt = new Date().toISOString();
          this.lastError = null;
          setSetting("slackAutoConnect", true);
          this.logEvent({
            direction: "system",
            channel: this.teamName,
            author: `@${this.botUserName}`,
            summary: `Connected live to Slack workspace "${this.teamName}" via Socket Mode`,
          });
          broadcast("slack.status", this.getStatus());
          resolve();
        });
        ws.once("error", (err) => {
          clearTimeout(timeout);
          reject(err);
        });
      });

      ws.on("message", (raw) => {
        void this.handleSocketMessage(raw.toString("utf-8"));
      });

      ws.on("close", () => {
        this.ws = null;
        if (!this.manualDisconnect) {
          this.status = "connecting";
          broadcast("slack.status", this.getStatus());
          this.reconnectTimer = setTimeout(() => {
            void this.connect().catch(() => {});
          }, 5_000);
        } else {
          this.status = "disconnected";
          broadcast("slack.status", this.getStatus());
        }
      });

      ws.on("error", (err) => {
        this.lastError = err instanceof Error ? err.message : String(err);
      });

      return this.getStatus();
    } catch (err) {
      this.status = "error";
      this.lastError = err instanceof Error ? err.message : "Failed to connect to Slack";
      broadcast("slack.status", this.getStatus());
      throw err;
    }
  }

  public disconnect(): void {
    this.manualDisconnect = true;
    setSetting("slackAutoConnect", false);
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.status = "disconnected";
    this.logEvent({
      direction: "system",
      channel: this.teamName || "Slack",
      author: "ArkOS",
      summary: "Disconnected from Slack Socket Mode",
    });
    broadcast("slack.status", this.getStatus());
  }

  private async handleSocketMessage(raw: string): Promise<void> {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    // Always ACK immediately per Slack Socket Mode spec
    if (typeof msg.envelope_id === "string" && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ envelope_id: msg.envelope_id }));
    }

    const type = String(msg.type || "");
    if (type === "disconnect") {
      // Slack rotates Socket Mode connections periodically — reconnect cleanly
      if (!this.manualDisconnect) {
        setTimeout(() => void this.connect().catch(() => {}), 1500);
      }
      return;
    }

    const payload = (msg.payload || {}) as Record<string, unknown>;

    if (type === "slash_commands") {
      const channelId = String(payload.channel_id || "");
      const channelName = String(payload.channel_name || channelId);
      const userName = String(payload.user_name || "teammate");
      const text = String(payload.text || "").trim();
      if (channelId && text) {
        await this.processIncomingBrief({
          channelId,
          channelName,
          threadTs: "",
          userName,
          text,
          liveSlack: true,
        });
      }
      return;
    }

    if (type === "events_api") {
      const eventId = String(payload.event_id || "");
      if (eventId) {
        if (this.processedEventIds.has(eventId)) return;
        this.processedEventIds.add(eventId);
        if (this.processedEventIds.size > 400) {
          const first = this.processedEventIds.values().next().value;
          if (first) this.processedEventIds.delete(first);
        }
      }

      const ev = (payload.event || {}) as Record<string, unknown>;
      const evType = String(ev.type || "");
      // Ignore our own bot messages & message edits to prevent loops
      if (ev.bot_id || ev.subtype || (this.botUserId && String(ev.user || "") === this.botUserId)) {
        return;
      }

      const channelId = String(ev.channel || "");
      const textRaw = String(ev.text || "").trim();
      if (!channelId || !textRaw) return;

      const mapping = this.listChannelMappings().find((m) => m.channel_id === channelId && m.enabled);
      const isDm = String(ev.channel_type || "") === "im";
      const isMention = evType === "app_mention" || (this.botUserId && textRaw.includes(`<@${this.botUserId}>`));

      // Avoid double-triggering when Slack sends both `app_mention` AND `message.channels` for the same mention
      if (evType === "message" && !isDm && isMention) return;

      // Only respond if: DM, direct @ArkOS mention, OR channel is explicitly configured as trigger_mode === "all"
      if (!isDm && !isMention && mapping?.trigger_mode !== "all") {
        return;
      }

      const cleanText = this.botUserId
        ? textRaw.replace(new RegExp(`<@${this.botUserId}>`, "g"), "").trim()
        : textRaw;
      const threadTs = String(ev.thread_ts || ev.ts || "");

      // Add a quick 👀 reaction so the team immediately sees ArkOS picked it up
      if (ev.ts) {
        void this.slackApi("reactions.add", {
          channel: channelId,
          timestamp: String(ev.ts),
          name: "eyes",
        }).catch(() => {});
      }

      await this.processIncomingBrief({
        channelId,
        channelName: mapping?.channel_name || (isDm ? "DM" : channelId),
        threadTs,
        userName: String(ev.user || "teammate"),
        text: cleanText || "Help with this channel's creative project.",
        liveSlack: true,
      });
    }
  }

  public async processIncomingBrief(opts: {
    channelId: string;
    channelName: string;
    threadTs: string;
    userName: string;
    text: string;
    liveSlack: boolean;
    overrideProjectId?: string;
    overrideRole?: SlackRolePersona;
  }): Promise<{
    ok: boolean;
    threadId: string;
    projectId: string;
    reply: string;
    providerUsed: string;
  }> {
    const mapping = this.listChannelMappings().find((m) => m.channel_id === opts.channelId && m.enabled);
    const project =
      (opts.overrideProjectId && (db.prepare(`SELECT * FROM projects WHERE id = ?`).get(opts.overrideProjectId) as SqlRow | undefined)) ||
      (mapping?.project_id && (db.prepare(`SELECT * FROM projects WHERE id = ?`).get(mapping.project_id) as SqlRow | undefined)) ||
      (db.prepare(`SELECT * FROM projects WHERE hidden = 0 ORDER BY updated_at DESC LIMIT 1`).get() as SqlRow | undefined);

    if (!project) {
      throw new Error("No ArkOS project available to handle this Slack request.");
    }

    const roleId: SlackRolePersona = opts.overrideRole || mapping?.role_persona || "creative-team";
    const roleMeta = ROLE_INSTRUCTIONS[roleId] || ROLE_INSTRUCTIONS["creative-team"];
    const projectId = String(project.id);
    const workspaceRoot = String(project.workspace_root);
    const slackKey = `${opts.channelId}:${opts.threadTs || "root"}`;
    const now = new Date().toISOString();

    this.logEvent({
      direction: "in",
      channel: `#${opts.channelName}`,
      author: opts.userName,
      summary: opts.text.slice(0, 120),
    });

    // Quick slash-like status helper right inside Slack
    if (/^\/status\b/i.test(opts.text)) {
      const threadsCount = (db.prepare(`SELECT COUNT(*) AS c FROM threads WHERE archived_at IS NULL`).get() as { c: number }).c;
      const statusText = `*ArkOS Online* · Project: *${String(project.title)}* · Active threads: ${threadsCount} · Role: ${roleMeta.label}`;
      if (opts.liveSlack) {
        await this.postMessage(opts.channelId, statusText, opts.threadTs || undefined);
      }
      return { ok: true, threadId: "", projectId, reply: statusText, providerUsed: "arkos-slack" };
    }

    // Reuse linked ArkOS thread if this is a reply in an existing Slack thread, otherwise create a new linked thread!
    const existingLink = opts.threadTs
      ? (db.prepare(`SELECT * FROM slack_thread_links WHERE slack_key = ?`).get(slackKey) as SqlRow | undefined)
      : undefined;

    let threadId = existingLink ? String(existingLink.arkos_thread_id) : "";
    const defaultModel = String(project.default_model || getSetting<string>("defaultModel", "claude-sonnet-4-6"));

    if (!threadId || !db.prepare(`SELECT id FROM threads WHERE id = ?`).get(threadId)) {
      threadId = `thr-slk-${uuid().slice(0, 8)}`;
      const title = `[#${opts.channelName}] ${opts.text.slice(0, 44)}`;
      db.prepare(
        `INSERT INTO threads (id, project_id, title, model, provider, runtime_mode, effort, status, latest_excerpt, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'auto', 'full-access', 'medium', 'working', ?, ?, ?)`
      ).run(threadId, projectId, title, defaultModel, opts.text.slice(0, 120), now, now);

      if (opts.threadTs) {
        db.prepare(
          `INSERT OR REPLACE INTO slack_thread_links (slack_key, channel_id, thread_ts, arkos_thread_id, project_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(slackKey, opts.channelId, opts.threadTs, threadId, projectId, now, now);
      }
      broadcast("thread.created", db.prepare(`SELECT * FROM threads WHERE id = ?`).get(threadId));
    }

    const historyRows = db
      .prepare(`SELECT role, content, token_usage_json FROM messages WHERE thread_id = ? ORDER BY rowid`)
      .all(threadId) as Array<{ role: "user" | "assistant"; content: string }>;

    const userMsgId = uuid();
    const assistantMsgId = uuid();
    const formattedPrompt = `[Slack #${opts.channelName} · ${opts.userName} · Role: ${roleMeta.label}]\n${roleMeta.prompt}\n\nRequest:\n${opts.text}`;

    db.prepare(
      `INSERT INTO messages (id, thread_id, role, content, model, created_at, updated_at) VALUES (?, ?, 'user', ?, ?, ?, ?)`
    ).run(userMsgId, threadId, `[Slack #${opts.channelName} · ${opts.userName}] ${opts.text}`, defaultModel, now, now);
    db.prepare(
      `INSERT INTO messages (id, thread_id, role, content, model, created_at, updated_at) VALUES (?, ?, 'assistant', '', ?, ?, ?)`
    ).run(assistantMsgId, threadId, defaultModel, new Date(Date.now() + 2).toISOString(), new Date(Date.now() + 2).toISOString());

    const result = await runAgentTurn(
      {
        threadId,
        projectId,
        workspaceRoot,
        model: defaultModel,
        provider: "auto",
        effort: "medium",
        runtimeMode: "full-access",
        userPrompt: formattedPrompt,
        history: selectConversation(historyRows,opts.text).history,
        attachments: [],
      },
      assistantMsgId
    );

    const doneAt = new Date().toISOString();
    db.prepare(
      `UPDATE messages SET content = ?, reasoning = ?, tool_calls_json = ?, token_usage_json = ?, updated_at = ? WHERE id = ?`
    ).run(
      result.content,
      result.reasoning,
      JSON.stringify(result.toolCalls),
      JSON.stringify({ input: result.inputTokens, output: result.outputTokens, provider: result.providerUsed, source: "slack" }),
      doneAt,
      assistantMsgId
    );
    db.prepare(
      `UPDATE threads SET status = 'ready', latest_excerpt = ?, cli_provider = ?, cli_session_id = ?, updated_at = ? WHERE id = ?`
    ).run(result.content.replace(/[#*`]/g, "").slice(0, 120), result.providerUsed, result.cliSessionId ?? null, doneAt, threadId);

    broadcast("thread.message.complete", { threadId, messageId: assistantMsgId });
    broadcast("thread.updated", db.prepare(`SELECT * FROM threads WHERE id = ?`).get(threadId));

    // Post finished response back into the exact Slack channel/thread!
    if (opts.liveSlack) {
      const slackReply = result.content.length > 3600 ? `${result.content.slice(0, 3580)}\n\n_(truncated — full output open in ArkOS)_` : result.content;
      const posted = await this.postMessage(opts.channelId, slackReply, opts.threadTs || undefined);
      if (!opts.threadTs && posted.ts) {
        db.prepare(
          `INSERT OR REPLACE INTO slack_thread_links (slack_key, channel_id, thread_ts, arkos_thread_id, project_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(`${opts.channelId}:${posted.ts}`, opts.channelId, posted.ts, threadId, projectId, now, doneAt);
      }
    }

    this.logEvent({
      direction: "out",
      channel: `#${opts.channelName}`,
      author: `ArkOS (${result.providerUsed})`,
      summary: result.content.replace(/\s+/g, " ").slice(0, 120),
      threadId,
    });

    return {
      ok: true,
      threadId,
      projectId,
      reply: result.content,
      providerUsed: result.providerUsed,
    };
  }

  public async postMessage(channelId: string, text: string, threadTs?: string): Promise<{ ts?: string }> {
    const payload: Record<string, unknown> = {
      channel: channelId,
      text,
      unfurl_links: false,
    };
    if (threadTs) payload.thread_ts = threadTs;
    const res = await this.slackApi<{ ts?: string }>("chat.postMessage", payload);
    this.logEvent({
      direction: "out",
      channel: channelId,
      author: "ArkOS",
      summary: text.replace(/\s+/g, " ").slice(0, 120),
    });
    return { ts: res.ts };
  }

  public async uploadFileToChannel(opts: {
    channelId: string;
    filePath: string;
    title?: string;
    initialComment?: string;
    threadTs?: string;
  }): Promise<{ ok: boolean; fileId: string }> {
    if (!fs.existsSync(opts.filePath)) {
      throw new Error(`File not found: ${opts.filePath}`);
    }
    const stat = fs.statSync(opts.filePath);
    const filename = path.basename(opts.filePath);

    // Slack v2 External File Upload flow (works for MP4 videos, PNGs, scripts, PDFs!)
    const initResp = await this.slackApi<{ upload_url: string; file_id: string }>("files.getUploadURLExternal", {
      filename,
      length: stat.size,
    });
    const fileBuf = fs.readFileSync(opts.filePath);
    const upResp = await fetch(initResp.upload_url, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: fileBuf,
      signal: AbortSignal.timeout(60_000),
    });
    if (!upResp.ok) {
      throw new Error(`Slack file upload failed (HTTP ${upResp.status})`);
    }
    await this.slackApi("files.completeUploadExternal", {
      files: [{ id: initResp.file_id, title: opts.title || filename }],
      channel_id: opts.channelId,
      thread_ts: opts.threadTs || undefined,
      initial_comment: opts.initialComment || `Delivered from ArkOS: *${filename}*`,
    });

    this.logEvent({
      direction: "out",
      channel: opts.channelId,
      author: "ArkOS",
      summary: `Uploaded deliverable "${filename}" to Slack`,
    });
    return { ok: true, fileId: initResp.file_id };
  }

  public autoConnectIfConfigured(): void {
    const auto = getSetting<boolean>("slackAutoConnect", true);
    if (auto && this.getBotToken() && this.getAppToken()) {
      void this.connect().catch((err) => {
        this.lastError = err instanceof Error ? err.message : String(err);
      });
    }
  }
}

export const slackBridge = new SlackSocketBridge();
