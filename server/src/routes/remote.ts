import {profilesChanged} from "../providers/cliRuntime.js";
import { codexModels } from "../providers/cliModels.js";
import { DEFAULT_MODEL } from "../config.js";
import fs from "node:fs";
import path from "node:path";
import { Router, type Request, type Response } from "express";
import { v4 as uuid } from "uuid";
import { db, type SqlRow } from "../db.js";
import { broadcast } from "../wsHub.js";
import { runAgentTurn } from "../providers/llmRouter.js";
import { getUsageAnalytics, scanRecentCliSessions } from "../providers/usageScanner.js";
import { applyOtaUpdate, checkForUpdates, getConfiguredUpdateRepo, getCurrentAppVersion, setConfiguredUpdateRepo } from "../providers/updater.js";

export const remoteAndOrchestratorRouter = Router();

// ==================== 1. PROMPT STASH VAULT (Ctrl+S) ====================
remoteAndOrchestratorRouter.get("/stashes", (_req, res) => {
  res.json({ stashes: db.prepare(`SELECT * FROM prompt_stashes ORDER BY created_at DESC LIMIT 50`).all() });
});

remoteAndOrchestratorRouter.post("/stashes", (req, res) => {
  const content = String(req.body?.content || "").trim();
  if (!content) return res.status(400).json({ error: "Stash content required" });
  const id = `st-${uuid().slice(0, 8)}`;
  const title = String(req.body?.title || content.replace(/\s+/g, " ").slice(0, 64));
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO prompt_stashes (id, title, content, project_id, created_at) VALUES (?, ?, ?, ?, ?)`).run(
    id,
    title,
    content,
    req.body?.project_id || null,
    now
  );
  const stash = db.prepare(`SELECT * FROM prompt_stashes WHERE id = ?`).get(id);
  res.json({ stash, stashes: db.prepare(`SELECT * FROM prompt_stashes ORDER BY created_at DESC LIMIT 50`).all() });
});

remoteAndOrchestratorRouter.delete("/stashes/:id", (req, res) => {
  db.prepare(`DELETE FROM prompt_stashes WHERE id = ?`).run(req.params.id);
  res.json({ ok: true, stashes: db.prepare(`SELECT * FROM prompt_stashes ORDER BY created_at DESC LIMIT 50`).all() });
});

// ==================== 2. MULTI-ACCOUNT CLI PROFILES ====================
// The account picker needs labels, never credentials, executable paths or environments.
remoteAndOrchestratorRouter.use("/cli/accounts", (req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  res.removeHeader("Access-Control-Allow-Origin");
  const local=["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress||"");
  const origin=req.get("origin");
  if(!local || !["127.0.0.1","localhost","[::1]"].includes(req.hostname) ||
     (origin && origin!==req.protocol+"://"+req.get("host")) ||
     ["cross-site","same-site"].includes(req.get("sec-fetch-site")||"")){
    return res.status(403).json({error:"Switch accounts in the local ArkOS app."});
  }
  next();
});
remoteAndOrchestratorRouter.get("/cli/accounts", (_req, res) => {
  res.json({accounts:db.prepare("SELECT id,label,provider_id,is_default FROM cli_profiles WHERE enabled=1 ORDER BY provider_id,is_default DESC,created_at ASC").all()});
});
remoteAndOrchestratorRouter.post("/cli/accounts/:id/activate", (req,res)=>{
  const profile=db.prepare("SELECT provider_id FROM cli_profiles WHERE enabled=1 AND id=?").get(req.params.id);
  if(!profile)return res.status(404).json({error:"Account unavailable. Check Apps & Models."});
  db.prepare("UPDATE cli_profiles SET is_default=CASE WHEN id=? THEN 1 ELSE 0 END WHERE provider_id=?")
    .run(req.params.id,String(profile.provider_id));
  profilesChanged();
  res.json({id:req.params.id});
});

remoteAndOrchestratorRouter.get("/cli/profiles", (_req, res) => {
  const rows = db.prepare(`SELECT * FROM cli_profiles ORDER BY provider_id ASC, is_default DESC, created_at ASC`).all() as SqlRow[];
  res.json({
    profiles: rows.map((r) => ({
      ...r,
      env: (() => {
        try { return JSON.parse(String(r.env_json || "{}")); } catch { return {}; }
      })(),
      is_default: Boolean(r.is_default),
      enabled: Boolean(r.enabled),
    })),
  });
});

remoteAndOrchestratorRouter.post("/cli/profiles", (req, res) => {
  const b = req.body || {};
  const id = `prof-${uuid().slice(0, 8)}`;
  const providerId = String(b.provider_id || "claude");
  const now = new Date().toISOString();
  if (b.is_default) {
    db.prepare(`UPDATE cli_profiles SET is_default = 0 WHERE provider_id = ?`).run(providerId);
  }
  db.prepare(
    `INSERT INTO cli_profiles (id, provider_id, label, binary_path, home_dir, launch_args, env_json, is_default, enabled, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    id,
    providerId,
    String(b.label || `${providerId} Account`),
    String(b.binary_path || ""),
    String(b.home_dir || ""),
    String(b.launch_args || ""),
    JSON.stringify(b.env || {}),
    b.is_default ? 1 : 0,
    now
  );
  profilesChanged();
  res.json({ profile: db.prepare(`SELECT * FROM cli_profiles WHERE id = ?`).get(id) });
});

remoteAndOrchestratorRouter.patch("/cli/profiles/:id", (req, res) => {
  const row = db.prepare(`SELECT * FROM cli_profiles WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Profile not found" });
  const b = req.body || {};
  if (b.is_default) {
    db.prepare(`UPDATE cli_profiles SET is_default = 0 WHERE provider_id = ?`).run(String(row.provider_id));
  }
  db.prepare(
    `UPDATE cli_profiles SET label = ?, binary_path = ?, home_dir = ?, launch_args = ?, env_json = ?, is_default = ?, enabled = ? WHERE id = ?`
  ).run(
    b.label ?? row.label,
    b.binary_path ?? row.binary_path,
    b.home_dir ?? row.home_dir,
    b.launch_args ?? row.launch_args,
    b.env ? JSON.stringify(b.env) : row.env_json,
    b.is_default !== undefined ? (b.is_default ? 1 : 0) : row.is_default,
    b.enabled !== undefined ? (b.enabled ? 1 : 0) : row.enabled,
    req.params.id
  );
  profilesChanged();
  res.json({ profile: db.prepare(`SELECT * FROM cli_profiles WHERE id = ?`).get(req.params.id) });
});

remoteAndOrchestratorRouter.delete("/cli/profiles/:id", (req, res) => {
  db.prepare(`DELETE FROM cli_profiles WHERE id = ?`).run(req.params.id);
  profilesChanged();
  res.json({ ok: true });
});

// ==================== 3. CROSS-AGENT DELEGATION & LINEAGE ====================
async function executeDelegatedSubThread(opts: {
  parentThreadId?: string;
  projectId?: string;
  provider: "claude" | "codex" | "gemini" | "ollama";
  prompt: string;
  title?: string;
  model?: string;
}) {
  const parent = opts.parentThreadId
    ? (db.prepare(`SELECT * FROM threads WHERE id = ?`).get(opts.parentThreadId) as SqlRow | undefined)
    : undefined;
  const project =
    (opts.projectId && (db.prepare(`SELECT * FROM projects WHERE id = ?`).get(opts.projectId) as SqlRow | undefined)) ||
    (parent?.project_id && (db.prepare(`SELECT * FROM projects WHERE id = ?`).get(String(parent.project_id)) as SqlRow | undefined)) ||
    (db.prepare(`SELECT * FROM projects WHERE hidden = 0 ORDER BY updated_at DESC LIMIT 1`).get() as SqlRow | undefined);

  if (!project) throw new Error("No workspace project available for delegation");

  const defaultModelByProvider: Record<string, string> = {
    claude: DEFAULT_MODEL,
    codex: codexModels()[0].id,
    gemini: "gemini-2.5-pro",
    ollama: "ollama:qwen4:35b-a3b",
  };
  const chosenModel = opts.model || defaultModelByProvider[opts.provider] || DEFAULT_MODEL;
  const childId = `thr-${uuid().slice(0, 10)}`;
  const now = new Date().toISOString();
  const title = opts.title || `${opts.provider.toUpperCase()} sub-agent: ${opts.prompt.slice(0, 36)}`;

  db.prepare(
    `INSERT INTO threads (id, project_id, title, model, provider, runtime_mode, effort, status, parent_thread_id, delegated_by_model, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'full-access', 'medium', 'working', ?, ?, ?, ?)`
  ).run(
    childId,
    String(project.id),
    title,
    chosenModel,
    opts.provider,
    opts.parentThreadId || null,
    parent?.model ? String(parent.model) : "orchestrator",
    now,
    now
  );

  const userMsgId = uuid();
  const assistantMsgId = uuid();
  db.prepare(
    `INSERT INTO messages (id, thread_id, role, content, model, created_at, updated_at) VALUES (?, ?, 'user', ?, ?, ?, ?)`
  ).run(userMsgId, childId, opts.prompt, chosenModel, now, now);
  db.prepare(
    `INSERT INTO messages (id, thread_id, role, content, model, created_at, updated_at) VALUES (?, ?, 'assistant', '', ?, ?, ?)`
  ).run(assistantMsgId, childId, chosenModel, new Date(Date.now() + 2).toISOString(), new Date(Date.now() + 2).toISOString());

  broadcast("thread.created", db.prepare(`SELECT * FROM threads WHERE id = ?`).get(childId));
  broadcast("lineage.updated", { parentThreadId: opts.parentThreadId || null, childThreadId: childId });

  const startedAt = Date.now();
  const result = await runAgentTurn(
    {
      threadId: childId,
      projectId: String(project.id),
      workspaceRoot: String(project.workspace_root),
      model: chosenModel,
      provider: opts.provider,
      effort: "medium",
      runtimeMode: "full-access",
      userPrompt: opts.prompt,
      history: [],
      attachments: [],
    },
    assistantMsgId
  );
  const durationMs = Date.now() - startedAt;
  const doneAt = new Date().toISOString();

  db.prepare(
    `UPDATE messages SET content = ?, reasoning = ?, tool_calls_json = ?, token_usage_json = ?, updated_at = ? WHERE id = ?`
  ).run(
    result.content,
    result.reasoning,
    JSON.stringify(result.toolCalls),
    JSON.stringify({ input: result.inputTokens, output: result.outputTokens, provider: result.providerUsed, durationMs }),
    doneAt,
    assistantMsgId
  );

  db.prepare(
    `UPDATE threads SET status = 'ready', latest_excerpt = ?, cli_provider = ?, cli_session_id = ?, updated_at = ? WHERE id = ?`
  ).run(result.content.replace(/[#*`]/g, "").slice(0, 120), result.providerUsed, result.cliSessionId ?? null, doneAt, childId);

  broadcast("lineage.updated", { parentThreadId: opts.parentThreadId || null, childThreadId: childId });
  broadcast("thread.updated", db.prepare(`SELECT * FROM threads WHERE id = ?`).get(childId));

  return {
    childThreadId: childId,
    title,
    providerRequested: opts.provider,
    providerUsed: result.providerUsed,
    durationMs,
    content: result.content,
    toolCalls: result.toolCalls,
  };
}

remoteAndOrchestratorRouter.post("/orchestrator/delegate", async (req, res) => {
  try {
    const b = req.body || {};
    const out = await executeDelegatedSubThread({
      parentThreadId: b.parent_thread_id ? String(b.parent_thread_id) : undefined,
      projectId: b.project_id ? String(b.project_id) : undefined,
      provider: (b.provider || "codex") as "claude" | "codex" | "gemini" | "ollama",
      prompt: String(b.prompt || ""),
      title: b.title ? String(b.title) : undefined,
      model: b.model ? String(b.model) : undefined,
    });
    res.json({ ok: true, ...out });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Delegation failed" });
  }
});

remoteAndOrchestratorRouter.post("/orchestrator/parallel", async (req, res) => {
  try {
    const b = req.body || {};
    const tasks = Array.isArray(b.tasks) ? b.tasks : [];
    const results = await Promise.all(
      tasks.map((t: Record<string, unknown>) =>
        executeDelegatedSubThread({
          parentThreadId: b.parent_thread_id ? String(b.parent_thread_id) : undefined,
          projectId: b.project_id ? String(b.project_id) : undefined,
          provider: (t.provider || "codex") as "claude" | "codex" | "gemini" | "ollama",
          prompt: String(t.prompt || ""),
          title: t.title ? String(t.title) : undefined,
          model: t.model ? String(t.model) : undefined,
        }).catch((e) => ({ error: e instanceof Error ? e.message : String(e), providerRequested: t.provider }))
      )
    );
    res.json({ ok: true, results });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Parallel delegation failed" });
  }
});

remoteAndOrchestratorRouter.get("/orchestrator/lineage/:threadId", (req, res) => {
  const current = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(req.params.threadId) as SqlRow | undefined;
  if (!current) return res.status(404).json({ error: "Thread not found" });
  const parent = current.parent_thread_id
    ? db.prepare(`SELECT id, title, model, provider, cli_provider, status, updated_at FROM threads WHERE id = ?`).get(String(current.parent_thread_id))
    : null;
  const children = db
    .prepare(`SELECT id, title, model, provider, cli_provider, status, latest_excerpt, created_at, updated_at FROM threads WHERE parent_thread_id = ? ORDER BY created_at DESC`)
    .all(req.params.threadId);
  const handoffs = (() => {
    try { return JSON.parse(String(current.handoff_history_json || "[]")); } catch { return []; }
  })();
  res.json({ thread: current, parent, children, handoffs });
});

remoteAndOrchestratorRouter.get("/orchestrator/recent-sessions", (req, res) => {
  const provider = String(req.query.provider || "all") as "all" | "claude" | "codex";
  const days = Number(req.query.days || 3);
  const limit = Number(req.query.limit || 15);
  res.json({ sessions: scanRecentCliSessions(provider, days, limit) });
});

// ==================== 4. REAL MULTI-CLI USAGE ANALYTICS ====================
remoteAndOrchestratorRouter.get("/usage/analytics", (req, res) => {
  const days = Number(req.query.days || 30);
  res.json(getUsageAnalytics(days));
});

// ==================== 5. V2 VERSIONED VIDEO REVIEW AGGREGATION ====================
remoteAndOrchestratorRouter.get("/video-review/all-comments", (req, res) => {
  const projectId = String(req.query.projectId || "");
  const rows = projectId
    ? db.prepare(`SELECT * FROM video_review_comments WHERE project_id = ? ORDER BY file_path ASC, time_seconds ASC`).all(projectId)
    : db.prepare(`SELECT * FROM video_review_comments ORDER BY updated_at DESC LIMIT 100`).all();
  res.json({ comments: rows });
});

remoteAndOrchestratorRouter.get("/video-review/clips", (req, res) => {
  const projectId = String(req.query.projectId || "");
  const project = projectId
    ? (db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId) as { id: string; workspace_root: string } | undefined)
    : (db.prepare(`SELECT * FROM projects WHERE hidden = 0 LIMIT 1`).get() as { id: string; workspace_root: string } | undefined);
  if (!project) return res.json({ clips: [] });

  const deliverables = db
    .prepare(`SELECT * FROM deliverables WHERE project_id = ? AND (kind = 'video' OR mime LIKE 'video/%') ORDER BY created_at DESC`)
    .all(project.id) as Array<Record<string, unknown>>;

  // Also scan workspace directory for local .mp4 / .webm / .mov renders
  const diskClips: Array<{ id: string; name: string; filePath: string; url: string; version: number; groupKey: string; size: number }> = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 3 || !fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === "node_modules" || ent.name === ".git") continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full, depth + 1);
      else if (/\.(mp4|webm|mov)$/i.test(ent.name)) {
        const rel = path.relative(project.workspace_root, full).replace(/\\/g, "/");
        const verMatch = ent.name.match(/[_-]?v(\d+)\.[^.]+$/i);
        const version = verMatch ? Number(verMatch[1]) : 1;
        const groupKey = ent.name.replace(/[_-]?v\d+(\.[^.]+)$/i, "$1").replace(/\.[^.]+$/, "");
        diskClips.push({
          id: `disk:${rel}`,
          name: ent.name,
          filePath: rel,
          url: `/api/projects/${project.id}/raw?path=${encodeURIComponent(rel)}`,
          version,
          groupKey,
          size: fs.statSync(full).size,
        });
      }
    }
  };
  walk(project.workspace_root, 0);

  const combined = [
    ...deliverables.map((d) => {
      const name = String(d.name || "clip.mp4");
      const groupKey = name.replace(/[_-]?v\d+(\.[^.]+)$/i, "$1").replace(/\.[^.]+$/, "");
      return {
        id: String(d.id),
        name,
        filePath: name,
        url: String(d.url || ""),
        version: Number(d.version || 1),
        groupKey,
        size: 0,
      };
    }),
    ...diskClips,
  ];

  const comments = db
    .prepare(`SELECT file_path, COUNT(*) AS total, SUM(CASE WHEN status != 'resolved' THEN 1 ELSE 0 END) AS open_count FROM video_review_comments WHERE project_id = ? GROUP BY file_path`)
    .all(project.id) as Array<{ file_path: string; total: number; open_count: number }>;
  const cMap = Object.fromEntries(comments.map((c) => [c.file_path, c]));

  res.json({
    clips: combined.map((c) => ({
      ...c,
      commentCount: cMap[c.filePath]?.total || 0,
      openCommentCount: cMap[c.filePath]?.open_count || 0,
    })),
  });
});

// ==================== 6. REMOTE PHONE & EXTERNAL AGENT API (Dots / Hermes / Mobile) ====================
function verifyRemoteToken(req: Request, res: Response): boolean {
  const header = String(req.headers.authorization || "");
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const token = bearer || String(req.query.token || req.headers["x-arkos-token"] || "").trim();
  if (!token) {
    res.status(401).json({ error: "Missing ArkOS pairing token (use Authorization: Bearer <token> or ?token=<token>)" });
    return false;
  }
  const match = db.prepare(`SELECT id FROM pairing_tokens WHERE token = ? AND revoked_at IS NULL`).get(token);
  if (!match) {
    res.status(403).json({ error: "Invalid or revoked ArkOS pairing token" });
    return false;
  }
  return true;
}

remoteAndOrchestratorRouter.get("/remote/status", (req, res) => {
  if (!verifyRemoteToken(req, res)) return;
  const projects = db.prepare(`SELECT id, title, workspace_root FROM projects WHERE hidden = 0 ORDER BY updated_at DESC`).all();
  const threads = db.prepare(`SELECT id, project_id, title, model, cli_provider, status, latest_excerpt, updated_at FROM threads WHERE archived_at IS NULL ORDER BY updated_at DESC LIMIT 30`).all();
  res.json({ ok: true, app: "ArkOS", projects, threads });
});

remoteAndOrchestratorRouter.post("/remote/spawn", async (req, res) => {
  if (!verifyRemoteToken(req, res)) return;
  try {
    const b = req.body || {};
    const out = await executeDelegatedSubThread({
      projectId: b.project_id ? String(b.project_id) : undefined,
      provider: (b.provider || "codex") as "claude" | "codex" | "gemini" | "ollama",
      prompt: String(b.prompt || ""),
      title: b.title ? String(b.title) : undefined,
      model: b.model ? String(b.model) : undefined,
    });
    res.json({ ok: true, ...out });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Remote spawn failed" });
  }
});

// ==================== 7. GITHUB RELEASES AUTO-UPDATER ====================
remoteAndOrchestratorRouter.get("/updates/check", async (_req, res) => {
  const result = await checkForUpdates();
  res.json(result);
});

remoteAndOrchestratorRouter.get("/updates/config", (_req, res) => {
  res.json({
    repo: getConfiguredUpdateRepo(),
    currentVersion: getCurrentAppVersion(),
    releasesUrl: `https://github.com/${getConfiguredUpdateRepo()}/releases`,
  });
});

remoteAndOrchestratorRouter.patch("/updates/config", (req, res) => {
  try {
    const repo = setConfiguredUpdateRepo(String(req.body?.repo || ""));
    res.json({ ok: true, repo, releasesUrl: `https://github.com/${repo}/releases` });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : "Invalid repository" });
  }
});

remoteAndOrchestratorRouter.post("/updates/apply", async (_req, res) => {
  try {
    const result = await applyOtaUpdate();
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Update failed" });
  }
});
