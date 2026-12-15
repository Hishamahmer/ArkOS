import { Router } from "express";
import { updateIsolatedEnvKey } from "../config.js";
import { slackBridge, type SlackRolePersona } from "../providers/slackBridge.js";

export const slackRouter = Router();

slackRouter.get("/slack/status", (_req, res) => {
  res.json(slackBridge.getStatus());
});

slackRouter.post("/slack/connect", async (req, res) => {
  try {
    const b = req.body || {};
    if (typeof b.botToken === "string" && b.botToken.trim()) {
      updateIsolatedEnvKey("SLACK_BOT_TOKEN", b.botToken.trim());
    }
    if (typeof b.appToken === "string" && b.appToken.trim()) {
      updateIsolatedEnvKey("SLACK_APP_TOKEN", b.appToken.trim());
    }
    const status = await slackBridge.connect();
    res.json({ ok: true, status });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : "Failed to connect Slack Socket Mode",
      status: slackBridge.getStatus(),
    });
  }
});

slackRouter.post("/slack/disconnect", (_req, res) => {
  slackBridge.disconnect();
  res.json({ ok: true, status: slackBridge.getStatus() });
});

slackRouter.get("/slack/workspace-channels", async (_req, res) => {
  try {
    const channels = await slackBridge.listWorkspaceChannels();
    res.json({ ok: true, channels });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : "Could not list Slack channels" });
  }
});

slackRouter.post("/slack/channels", (req, res) => {
  try {
    const b = req.body || {};
    const mapping = slackBridge.upsertChannelMapping({
      channel_id: String(b.channel_id || ""),
      channel_name: b.channel_name ? String(b.channel_name) : undefined,
      project_id: String(b.project_id || ""),
      role_persona: (b.role_persona || "creative-team") as SlackRolePersona,
      trigger_mode: b.trigger_mode === "all" ? "all" : "mention",
      auto_post_deliverables: b.auto_post_deliverables !== false,
      enabled: b.enabled !== false,
    });
    res.json({ ok: true, mapping, channels: slackBridge.listChannelMappings() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : "Could not save channel mapping" });
  }
});

slackRouter.delete("/slack/channels/:channelId", (req, res) => {
  slackBridge.deleteChannelMapping(req.params.channelId);
  res.json({ ok: true, channels: slackBridge.listChannelMappings() });
});

slackRouter.post("/slack/send", async (req, res) => {
  try {
    const b = req.body || {};
    let channelId = String(b.channel_id || "").trim();
    const projectId = String(b.project_id || "").trim();
    if (!channelId && projectId) {
      const mapped = slackBridge.listChannelMappings().find((m) => m.project_id === projectId && m.enabled);
      if (mapped) channelId = mapped.channel_id;
    }
    const text = String(b.text || "").trim();
    const filePath = b.file_path ? String(b.file_path).trim() : "";
    const threadTs = b.thread_ts ? String(b.thread_ts).trim() : undefined;
    if (!channelId) {
      return res.status(400).json({
        ok: false,
        error: projectId
          ? "No Slack channel is linked to this project yet. Map one in Settings → Slack Channels."
          : "channel_id is required",
      });
    }

    if (filePath) {
      const out = await slackBridge.uploadFileToChannel({
        channelId,
        filePath,
        title: b.title ? String(b.title) : undefined,
        initialComment: text || undefined,
        threadTs,
      });
      return res.json(out);
    }

    if (!text) return res.status(400).json({ ok: false, error: "text or file_path is required" });
    const posted = await slackBridge.postMessage(channelId, text, threadTs);
    res.json({ ok: true, ...posted });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : "Failed to send to Slack" });
  }
});

slackRouter.post("/slack/simulate", async (req, res) => {
  try {
    const b = req.body || {};
    const channelName = String(b.channel_name || "brand-ads").replace(/^#/, "").trim() || "brand-ads";
    const channelId = String(b.channel_id || `sim-${channelName}`);
    const userName = String(b.user_name || "Alex (Head of Growth)");
    const text = String(b.text || "").trim();
    if (!text) return res.status(400).json({ ok: false, error: "Brief text is required" });

    const out = await slackBridge.processIncomingBrief({
      channelId,
      channelName,
      threadTs: `sim-${Date.now()}`,
      userName,
      text,
      liveSlack: false,
      overrideProjectId: b.project_id ? String(b.project_id) : undefined,
      overrideRole: b.role_persona ? (String(b.role_persona) as SlackRolePersona) : undefined,
    });
    res.json(out);
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Slack simulation failed" });
  }
});
