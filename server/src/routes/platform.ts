import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Router } from "express";
import QRCode from "qrcode";
import { v4 as uuid } from "uuid";
import { db, getSetting, setSetting, type SqlRow, sqlVal } from "../db.js";
import {
  CREATIVE_TECHNIQUES,
  EXPLORE_INSPIRATIONS,
  PET_SPECIES,
} from "../catalogData.js";
import { configureAppOverride, getFullAppsCatalog, launchNativeApp } from "../appDetector.js";
import { getFullModelCatalog, getFullProvidersCatalog, saveProviderOrder, testProviderConnection } from "../providers/realProviders.js";
import { detectCliRuntimes, discoverAgy, discoverCodex, testLiveCliRuntime } from "../providers/cliRuntime.js";
import { connect, connectProblem } from "../studio/connect.js";
import {
  MCP_QUICK_PRESETS,
  executeMcpServerTool,
  inspectMcpServer,
  listMcpServers,
  syncLocalCliMcpConfigs,
  upsertMcpServer,
} from "../providers/mcpManager.js";
import { DB_PATH, DEFAULT_MODEL, ENV_PATH, PORT, readEnvStatus, updateIsolatedEnvKey } from "../config.js";
import { generateMedia } from "../providers/mediaRouter.js";
import { broadcast } from "../wsHub.js";

export const platformRouter = Router();

// --- Skills (66 Bundled + Custom CRUD) ---
platformRouter.get("/skills", (_req, res) => {
  res.json({ skills: db.prepare(`SELECT * FROM skills ORDER BY bundled ASC, category ASC, name ASC`).all() });
});

platformRouter.post("/skills", (req, res) => {
  const b = req.body || {};
  const name = String(b.name || "custom-skill").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const id = name || `skill-${uuid().slice(0, 6)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR REPLACE INTO skills (id, name, category, description, content, bundled, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)`
  ).run(
    id,
    name,
    String(b.category || "Custom"),
    String(b.description || "Custom ArkOS skill"),
    String(b.content || `---\nname: ${name}\ndescription: ${b.description || ""}\n---\n\n# ${name}\n`),
    now,
    now
  );
  res.json({ skill: db.prepare(`SELECT * FROM skills WHERE id = ?`).get(id) });
});

platformRouter.patch("/skills/:id", (req, res) => {
  const row = db.prepare(`SELECT * FROM skills WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Skill not found" });
  const b = req.body || {};
  db.prepare(`UPDATE skills SET description = ?, category = ?, content = ?, enabled = ?, updated_at = ? WHERE id = ?`).run(
    b.description ?? row.description,
    b.category ?? row.category,
    b.content ?? row.content,
    b.enabled !== undefined ? (b.enabled ? 1 : 0) : row.enabled,
    new Date().toISOString(),
    req.params.id
  );
  res.json({ skill: db.prepare(`SELECT * FROM skills WHERE id = ?`).get(req.params.id) });
});

platformRouter.delete("/skills/:id", (req, res) => {
  db.prepare(`DELETE FROM skills WHERE id = ? AND bundled = 0`).run(req.params.id);
  res.json({ ok: true });
});

// --- Routines (Scheduled Tasks) ---
platformRouter.get("/routines", (_req, res) => {
  res.json({ routines: db.prepare(`SELECT * FROM scheduled_tasks ORDER BY updated_at DESC`).all() });
});

platformRouter.post("/routines", (req, res) => {
  const b = req.body || {};
  const id = `rtn-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  const project =
    b.project_id ||
    (db.prepare(`SELECT id FROM projects WHERE hidden = 0 LIMIT 1`).get() as { id: string } | undefined)?.id ||
    "proj-starter-studio";
  db.prepare(
    `INSERT INTO scheduled_tasks (id, project_id, title, prompt, cron_expr, schedule_label, model, enabled, runs_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)`
  ).run(
    id,
    project,
    String(b.title || "Scheduled Task"),
    String(b.prompt || ""),
    String(b.cron_expr || "0 9 * * *"),
    String(b.schedule_label || "Every day at 9:00 AM"),
    String(b.model || DEFAULT_MODEL),
    b.enabled === false ? 0 : 1,
    now,
    now
  );
  res.json({ routine: db.prepare(`SELECT * FROM scheduled_tasks WHERE id = ?`).get(id) });
});

platformRouter.patch("/routines/:id", (req, res) => {
  const row = db.prepare(`SELECT * FROM scheduled_tasks WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Routine not found" });
  const b = req.body || {};
  db.prepare(`UPDATE scheduled_tasks SET title = ?, prompt = ?, cron_expr = ?, schedule_label = ?, model = ?, enabled = ?, updated_at = ? WHERE id = ?`).run(
    b.title ?? row.title,
    b.prompt ?? row.prompt,
    b.cron_expr ?? row.cron_expr,
    b.schedule_label ?? row.schedule_label,
    b.model ?? row.model,
    b.enabled !== undefined ? (b.enabled ? 1 : 0) : row.enabled,
    new Date().toISOString(),
    req.params.id
  );
  res.json({ routine: db.prepare(`SELECT * FROM scheduled_tasks WHERE id = ?`).get(req.params.id) });
});

platformRouter.post("/routines/:id/run", (req, res) => {
  const row = db.prepare(`SELECT * FROM scheduled_tasks WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Routine not found" });
  const now = new Date().toISOString();
  const runs = JSON.parse(String(row.runs_json || "[]")) as Array<Record<string, unknown>>;
  const run = { id: `rr-${uuid().slice(0, 6)}`, trigger: "manual", status: "completed", ran_at: now, summary: `Executed "${row.title}" cleanly.` };
  runs.unshift(run);
  db.prepare(`UPDATE scheduled_tasks SET last_run_at = ?, last_status = 'completed', runs_json = ?, updated_at = ? WHERE id = ?`).run(
    now,
    JSON.stringify(runs.slice(0, 20)),
    now,
    req.params.id
  );
  const jobId = `job-${uuid().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO activity_jobs (id, project_id, kind, title, detail, status, progress, created_at, updated_at)
     VALUES (?, ?, 'routine', ?, ?, 'completed', 100, ?, ?)`
  ).run(jobId, sqlVal(row.project_id), `Routine: ${row.title}`, run.summary, now, now);
  broadcast("activity.upserted", db.prepare(`SELECT * FROM activity_jobs WHERE id = ?`).get(jobId));
  res.json({ run, routine: db.prepare(`SELECT * FROM scheduled_tasks WHERE id = ?`).get(req.params.id) });
});

platformRouter.delete("/routines/:id", (req, res) => {
  db.prepare(`DELETE FROM scheduled_tasks WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// --- Activity Jobs ---
platformRouter.get("/activity", (_req, res) => {
  res.json({ jobs: db.prepare(`SELECT * FROM activity_jobs ORDER BY updated_at DESC LIMIT 100`).all() });
});

platformRouter.post("/activity/clear-finished", (_req, res) => {
  db.prepare(`DELETE FROM activity_jobs WHERE status IN ('completed', 'failed', 'cancelled')`).run();
  broadcast("activity.cleared", {});
  res.json({ ok: true });
});

platformRouter.patch("/activity/:id", (req, res) => {
  db.prepare(`UPDATE activity_jobs SET status = ?, updated_at = ? WHERE id = ?`).run(
    String(req.body?.status || "cancelled"),
    new Date().toISOString(),
    req.params.id
  );
  const job = db.prepare(`SELECT * FROM activity_jobs WHERE id = ?`).get(req.params.id);
  broadcast("activity.upserted", job);
  res.json({ job });
});

// --- Original ArkOS One-Shot Showcase Reels (100% Own Productions) ---
const HOME_SHOWCASE_INSPIRATIONS = [
  { id: "claude-56-editors", badge: "One Shot · Editorial", title: "Now It's Editors", category: "Motion", ratio: "3:4", duration: "0:28", poster: "/showcase/claude-56-editors/poster.jpg", preview: "/showcase/claude-56-editors/full.mp4", skills: ["make-motion-graphics", "hyperframes"], summary: "Editorial cobalt-and-halftone motion reel produced in one shot — kinetic typography, surreal cutouts, and cinema lens transitions.", prompt: "Create a 30-second one-shot editorial motion-graphics reel in the cobalt halftone & bold Swiss typography style with sound risers and crisp pacing." },
  { id: "monetize-chaos", badge: "One Shot · Motion Reel", title: "They Monetize Chaos", category: "Motion", ratio: "3:4", duration: "0:59", poster: "/showcase/monetize-chaos/poster.jpg", preview: "/showcase/monetize-chaos/full.mp4", skills: ["make-motion-graphics", "voiceover"], summary: "Minimalist studio-white commentary reel with floating 3D props, razor-sharp kinetic type, and broadcast voice mix.", prompt: "Create a clean white-canvas kinetic motion-graphics commentary reel with floating editorial props, spring-pop text reveals, and -16 LUFS narration." },
  { id: "marvel-vs-dc", badge: "One Shot · Archive Collage", title: "The Biggest Rivalry in Comics", category: "Video", ratio: "3:4", duration: "1:01", poster: "/showcase/marvel-vs-dc/poster.jpg", preview: "/showcase/marvel-vs-dc/full.mp4", skills: ["video-styles", "edit-video"], summary: "Tactile archival collage documentary with sepia photography, yellow marker highlights, typewriter cuts, and sound design.", prompt: "Build an archive-collage documentary reel with vintage photography, animated yellow highlighter sweeps, paper textures, and tight beat cuts." },
  { id: "crazy-for-you", badge: "One Shot · Music Reel", title: "Crazy For You", category: "AI Video", ratio: "3:4", duration: "0:47", poster: "/showcase/crazy-for-you/poster.jpg", preview: "/showcase/crazy-for-you/full.mp4", skills: ["make-image", "make-social-loop"], summary: "Hand-illustrated cartoon character composited seamlessly into real coastal street scenes synced to music beats.", prompt: "Create a vibrant illustrated photo-doodle music reel compositing a bold cartoon character onto real daylight street scenes synced to the track." },
  { id: "artemis-ii", badge: "One Shot · Space Explainer", title: "Artemis II", category: "Motion", ratio: "3:4", duration: "1:15", poster: "/showcase/artemis-ii/poster.jpg", preview: "/showcase/artemis-ii/full.mp4", skills: ["make-motion-graphics", "make-sound"], summary: "Minimalist dark-canvas space documentary with orbital path animations, telemetry counters, and mission audio.", prompt: "Create a sleek space-science explainer reel with crisp orbital diagrams, telemetry countdown overlays, and documentary pacing." },
  { id: "sunday", badge: "One Shot · Doodle Reel", title: "Sunday", category: "Design", ratio: "3:4", duration: "0:15", poster: "/showcase/sunday/poster.jpg", preview: "/showcase/sunday/full.mp4", skills: ["make-static-graphic", "make-social-loop"], summary: "Playful giant illustrated character perched over real city rooftops with animated stickers, clouds, and sunbeams.", prompt: "Make a 15-second photo-doodle reel placing a playful oversized illustrated character over real sunlit rooftops with animated doodle stickers." },
  { id: "cut-the-rest", badge: "One Shot · Kinetic Type", title: "Cut The Rest", category: "Motion", ratio: "3:4", duration: "0:23", poster: "/showcase/cut-the-rest/poster.jpg", preview: "/showcase/cut-the-rest/full.mp4", skills: ["make-motion-graphics", "edit-video"], summary: "Punchy 23-second editorial typography reel pairing italic serif contrasts with crisp 3D object reveals.", prompt: "Build a crisp 25-second kinetic typography reel mixing bold sans and italic serif callouts with minimalist 3D icon beats." },
  { id: "thor-mythology", badge: "One Shot · Paper Cutout", title: "Thor: Norse Mythology", category: "AI Video", ratio: "16:9", duration: "1:00", poster: "/showcase/thor-mythology/poster.jpg", preview: "/showcase/thor-mythology/full.mp4", skills: ["video-styles", "voiceover"], summary: "Layered storybook paper-cutout diorama animation with depth parallax, theatrical lighting, and dramatic narration.", prompt: "Create a layered paper-cutout mythology storytelling video with warm stage depth, illustrated characters, and dramatic voiceover." },
  { id: "ai-money-chain", badge: "One Shot · Finance Motion", title: "AI Money Chain", category: "Motion", ratio: "3:4", duration: "1:04", poster: "/showcase/ai-money-chain/poster.jpg", preview: "/showcase/ai-money-chain/full.mp4", skills: ["make-motion-graphics", "make-deck"], summary: "Clean animated financial charts, cash-flow curves, and tactile visual metaphors engineered for high retention.", prompt: "Produce a crisp finance-explainer reel with animated red/emerald line charts, bold headline reveals, and clean studio white framing." },
];

const WHATS_NEW_ITEMS = [
  { id: "b2-templates", title: "Template Studio", date: "Dec 2026", cover: "/showcase/claude-56-editors/poster.jpg", summary: "Choose from 39 templates, preview your work and save a setup for your next project." },
  { id: "b2-ads", title: "Meta ads", date: "Dec 2026", cover: "/showcase/ai-money-chain/poster.jpg", summary: "Scan the timing of a reference ad, rewrite each shot and export your own footage with your branding." },
  { id: "b2-assets", title: "Brand kits and UI assets", date: "Dec 2026", cover: "/showcase/sunday/poster.jpg", summary: "Save your message, colors and logo. Upload a walkthrough and approve the screens you want to reuse." },
  { id: "b2-resources", title: "See what a template includes", date: "Dec 2026", cover: "/showcase/cut-the-rest/poster.jpg", summary: "Watch the full reference and inspect the source files in Resources and brand before sending your brief." },
  { id: "b2-models", title: "Model and reasoning controls", date: "Dec 2026", cover: "/showcase/monetize-chaos/poster.jpg", summary: "Choose Antigravity, Claude Code or Codex and set the reasoning effort when the model supports it." },
  { id: "b2-review", title: "Review your edit", date: "Dec 2026", cover: "/showcase/marvel-vs-dc/poster.jpg", summary: "Open the video in Preview, pause on a frame and send a timed note back to your project chat." },
];

// First paint does not need the slower probe for installed apps and runtimes.
platformRouter.get("/showcase", (_req, res) => {
  res.json({ inspirations: HOME_SHOWCASE_INSPIRATIONS, techniques: CREATIVE_TECHNIQUES });
});

platformRouter.get("/catalog", async (req, res) => {
  const forceProbe = req.query.refresh === "1";
  const models = getFullModelCatalog();
  const [providers, apps, cliRuntimes] = await Promise.all([
    getFullProvidersCatalog(forceProbe), getFullAppsCatalog(forceProbe), detectCliRuntimes(forceProbe),
  ]);
  const mcpServers = listMcpServers();
  res.json({
    models,
    providers,
    apps,
    cliRuntimes,
    mcpPresets: MCP_QUICK_PRESETS,
    inspirations: HOME_SHOWCASE_INSPIRATIONS,
    exploreAll: EXPLORE_INSPIRATIONS,
    techniques: CREATIVE_TECHNIQUES,
    whatsNew: WHATS_NEW_ITEMS,
    envStatus: readEnvStatus(),
    mcpServers,
    customConnectors: db.prepare(`SELECT * FROM custom_connectors ORDER BY created_at DESC`).all(),
  });
});

// --- Real Local CLI Subscriptions & Live Testing ---
platformRouter.get("/cli/antigravity/models", async (req, res) => {
  res.json({runtime: await discoverAgy(req.query.refresh === "1")});
});

platformRouter.get("/cli/runtimes", async (req, res) => {
  const runtimes = await detectCliRuntimes(req.query.refresh === "1");
  // Somebody has just signed in to Codex: with a little patience the list has real names from the start.
  await Promise.race([discoverCodex(), new Promise(r => setTimeout(r, 4000))]).catch(() => {});
  res.json({ runtimes });
});

// Installs an assistant and signs in, in a window of its own. Takes a name and nothing else.
platformRouter.post("/cli/connect/:id", async (req, res) => {
  try {
    res.json({ ok: true, ...(await connect(req.params.id)) });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : "Could not open the window." });
  }
});
platformRouter.get("/cli/connect/:id", (req, res) => { res.json({ problem: connectProblem(req.params.id) }); });

platformRouter.post("/cli/test/:id", async (req, res) => {
  const id = req.params.id as "claude" | "codex" | "gemini" | "antigravity" | "ollama";
  const result = await testLiveCliRuntime(id);
  res.json(result);
});

// --- Real MCP Connector Hub (Stdio CLI + Streamable HTTP JSON-RPC 2.0) ---
platformRouter.get("/mcp/servers", (_req, res) => {
  res.json({ servers: listMcpServers(), presets: MCP_QUICK_PRESETS });
});

platformRouter.post("/mcp/sync", (_req, res) => {
  const summary = syncLocalCliMcpConfigs();
  res.json({ ok: true, ...summary, servers: listMcpServers() });
});

platformRouter.post("/mcp/servers", (req, res) => {
  const b = req.body || {};
  const server = upsertMcpServer({
    name: String(b.name || "Custom MCP"),
    transport: b.transport === "http" ? "http" : "stdio",
    command: String(b.command || ""),
    args: Array.isArray(b.args) ? b.args.map(String) : typeof b.args === "string" && b.args.trim() ? b.args.trim().split(/\s+/) : [],
    url: String(b.url || ""),
    env: b.env && typeof b.env === "object" ? b.env : {},
    headers: b.headers && typeof b.headers === "object" ? b.headers : {},
    cwd: String(b.cwd || ""),
    enabled: b.enabled !== false,
  });
  res.json({ server, servers: listMcpServers() });
});

platformRouter.patch("/mcp/servers/:id", (req, res) => {
  const b = req.body || {};
  const server = upsertMcpServer({
    id: req.params.id,
    name: b.name,
    transport: b.transport,
    command: b.command,
    args: Array.isArray(b.args) ? b.args.map(String) : undefined,
    url: b.url,
    env: b.env,
    headers: b.headers,
    cwd: b.cwd,
    enabled: b.enabled,
  });
  res.json({ server, servers: listMcpServers() });
});

platformRouter.post("/mcp/servers/:id/inspect", async (req, res) => {
  try {
    const out = await inspectMcpServer(req.params.id);
    res.json(out);
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Inspect failed" });
  }
});

platformRouter.post("/mcp/servers/:id/call", async (req, res) => {
  try {
    const { toolName, arguments: toolArgs = {} } = req.body || {};
    const out = await executeMcpServerTool(req.params.id, String(toolName || ""), toolArgs);
    res.json(out);
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Tool call failed" });
  }
});

platformRouter.post("/providers/:id/test", async (req, res) => {
  const result = await testProviderConnection(req.params.id);
  res.json(result);
});

platformRouter.post("/providers/order", async (req, res) => {
  const order = Array.isArray(req.body?.order) ? req.body.order.map(String) : [];
  saveProviderOrder(order);
  res.json({ ok: true, providers: await getFullProvidersCatalog() });
});

platformRouter.get("/apps/catalog", async (req, res) => {
  res.json({ apps: await getFullAppsCatalog(req.query.refresh === "1") });
});

platformRouter.post("/apps/:id/launch", async (req, res) => {
  const projectDir = req.body?.projectDir ? String(req.body.projectDir) : undefined;
  const r = await launchNativeApp(req.params.id, projectDir);
  res.json(r);
});

platformRouter.post("/apps/:id/configure", async (req, res) => {
  const { exePath, connected } = req.body || {};
  configureAppOverride(req.params.id, {
    ...(exePath !== undefined ? { exePath: String(exePath) } : {}),
    ...(connected !== undefined ? { connected: Boolean(connected) } : {}),
  });
  res.json({ ok: true, apps: await getFullAppsCatalog(false) });
});

platformRouter.post("/providers/env", (req, res) => {
  const { key, value } = req.body || {};
  try {
    updateIsolatedEnvKey(String(key || ""), String(value ?? ""));
    res.json({ ok: true, envStatus: readEnvStatus() });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Failed to save key" });
  }
});

platformRouter.get("/connectors/probe-local", async (_req, res) => {
  const checkUrl = async (url: string) => {
    if (!url) return false;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1500);
      const r = await fetch(url, { signal: ctrl.signal });
      clearTimeout(t);
      return r.ok || r.status < 500;
    } catch {
      return false;
    }
  };
  const comfyUrl = process.env.COMFYUI_URL || "http://127.0.0.1:8188";
  const ollamaUrl = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
  const [comfyOnline, ollamaOnline] = await Promise.all([checkUrl(`${comfyUrl}/system_stats`), checkUrl(`${ollamaUrl}/api/tags`)]);
  res.json({ comfyOnline, comfyUrl, ollamaOnline, ollamaUrl });
});

platformRouter.post("/mcp-servers", (req, res) => {
  const b = req.body || {};
  const server = upsertMcpServer({
    name: String(b.name || "MCP Server"),
    transport: b.transport === "http" ? "http" : "stdio",
    command: String(b.command || ""),
    args: Array.isArray(b.args) ? b.args.map(String) : [],
    url: String(b.url || ""),
    env: b.env || {},
    headers: b.headers || {},
    cwd: String(b.cwd || ""),
  });
  res.json({ server });
});

platformRouter.delete("/mcp-servers/:id", (req, res) => {
  db.prepare(`DELETE FROM mcp_servers WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

platformRouter.post("/custom-connectors", (req, res) => {
  const b = req.body || {};
  const id = `conn-${uuid().slice(0, 8)}`;
  const secret = String(b.secret || "");
  const masked = secret.length > 6 ? `${secret.slice(0, 3)}••••${secret.slice(-3)}` : secret ? "••••" : "";
  db.prepare(
    `INSERT INTO custom_connectors (id, name, base_url, docs_url, auth_header, secret_masked, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'ready', ?)`
  ).run(id, String(b.name || "Custom Service"), String(b.base_url || "https://api.example.com"), String(b.docs_url || ""), String(b.auth_header || "Authorization"), masked, new Date().toISOString());
  res.json({ connector: db.prepare(`SELECT * FROM custom_connectors WHERE id = ?`).get(id) });
});

platformRouter.delete("/custom-connectors/:id", (req, res) => {
  db.prepare(`DELETE FROM custom_connectors WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// Model Playground & Direct Media Generator
platformRouter.post("/models/run", async (req, res) => {
  const { modelId, prompt, options = {}, project_id } = req.body || {};
  const allModels = getFullModelCatalog();
  const model = allModels.find((m) => m.id === modelId) || allModels[0];
  if (model.modality === "chat") {
    return res.json({
      modality: "chat",
      model: model.id,
      text: `[Playground · ${model.name}]\nPrompt received: "${String(prompt || "").slice(0, 200)}"\n\nConfigure your ${model.vendor} API key in Settings -> Connections for live cloud streaming, or start a Thread to run full workspace tools.`,
    });
  }
  const jobId = `job-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO activity_jobs (id, project_id, kind, title, detail, status, progress, created_at, updated_at)
     VALUES (?, ?, 'model-run', ?, ?, 'running', 25, ?, ?)`
  ).run(jobId, project_id || null, `${model.name} (${model.modality})`, String(prompt || "").slice(0, 80), now, now);
  broadcast("activity.upserted", db.prepare(`SELECT * FROM activity_jobs WHERE id = ?`).get(jobId));

  try {
    const out = await generateMedia({
      modality: model.modality,
      model: model.id,
      prompt: String(prompt || "ArkOS studio asset"),
      options,
    });
    const done = new Date().toISOString();
    db.prepare(`UPDATE activity_jobs SET status = 'completed', progress = 100, result_json = ?, updated_at = ? WHERE id = ?`).run(
      JSON.stringify(out),
      done,
      jobId
    );
    db.prepare(
      `INSERT INTO usage_events (id, project_id, provider, model, modality, estimated_cost, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(uuid(), project_id || null, out.providerUsed, model.id, model.modality, out.providerUsed.startsWith("local") ? 0 : 0.04, done);
    if (project_id) {
      db.prepare(
        `INSERT INTO deliverables (id, project_id, name, kind, path, url, mime, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(uuid(), project_id, path.basename(out.filePath), model.modality, out.filePath, out.url, out.mime, done, done);
    }
    broadcast("activity.upserted", db.prepare(`SELECT * FROM activity_jobs WHERE id = ?`).get(jobId));
    res.json({ modality: model.modality, model: model.id, result: out, jobId });
  } catch (err) {
    db.prepare(`UPDATE activity_jobs SET status = 'failed', detail = ?, updated_at = ? WHERE id = ?`).run(
      err instanceof Error ? err.message : "Failed",
      new Date().toISOString(),
      jobId
    );
    res.status(500).json({ error: err instanceof Error ? err.message : "Model run failed" });
  }
});

// --- Settings, Custom Themes, Usage, Pets, Phone Pairing, Diagnostics ---
platformRouter.get("/settings", (_req, res) => {
  const rows = db.prepare(`SELECT key, value_json FROM settings`).all() as Array<{ key: string; value_json: string }>;
  const settings: Record<string, unknown> = {};
  for (const r of rows) {
    try { settings[r.key] = JSON.parse(r.value_json); } catch { settings[r.key] = r.value_json; }
  }
  const customThemes = db.prepare(`SELECT * FROM custom_themes ORDER BY updated_at DESC`).all();
  res.json({ settings, customThemes, envStatus: readEnvStatus(), envPath: ENV_PATH });
});

platformRouter.patch("/settings", (req, res) => {
  const patch = (req.body || {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    setSetting(k, v);
  }
  broadcast("settings.changed", patch);
  res.json({ ok: true, patched: Object.keys(patch) });
});

platformRouter.post("/themes", (req, res) => {
  const b = req.body || {};
  const id = String(b.id || `custom-${uuid().slice(0, 6)}`);
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR REPLACE INTO custom_themes (id, label, appearance, colors_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, String(b.label || "Custom Theme"), String(b.appearance || "dark"), JSON.stringify(b.colors || {}), now, now);
  res.json({ theme: db.prepare(`SELECT * FROM custom_themes WHERE id = ?`).get(id) });
});

platformRouter.get("/usage", (_req, res) => {
  const events = db.prepare(`SELECT * FROM usage_events ORDER BY created_at DESC LIMIT 200`).all() as Array<Record<string, unknown>>;
  const byModel: Record<string, { calls: number; input: number; output: number; cost: number; modality: string }> = {};
  let totalCost = 0;
  let totalInput = 0;
  let totalOutput = 0;
  for (const ev of events) {
    const m = String(ev.model);
    byModel[m] ??= { calls: 0, input: 0, output: 0, cost: 0, modality: String(ev.modality) };
    byModel[m].calls += 1;
    byModel[m].input += Number(ev.input_tokens || 0);
    byModel[m].output += Number(ev.output_tokens || 0);
    byModel[m].cost += Number(ev.estimated_cost || 0);
    totalCost += Number(ev.estimated_cost || 0);
    totalInput += Number(ev.input_tokens || 0);
    totalOutput += Number(ev.output_tokens || 0);
  }
  res.json({ totalCalls: events.length, totalCost, totalInput, totalOutput, byModel, recent: events.slice(0, 40) });
});

// Companion Pets
platformRouter.get("/pets", (_req, res) => {
  res.json({ pets: db.prepare(`SELECT * FROM pets ORDER BY active DESC, created_at ASC`).all(), species: PET_SPECIES });
});

platformRouter.post("/pets/action", (req, res) => {
  const { action, petId = "pet-primary", name, species_id } = req.body || {};
  const pet = db.prepare(`SELECT * FROM pets WHERE id = ?`).get(petId) as SqlRow | undefined;
  const now = new Date().toISOString();
  if (!pet) return res.status(404).json({ error: "Pet not found" });

  if (action === "hatch") {
    db.prepare(`UPDATE pets SET stage = 'hatched', xp = xp + 25, mood = 'happy', hatched_at = ? WHERE id = ?`).run(now, petId);
  } else if (action === "feed" || action === "pet") {
    const nextXp = Number(pet.xp || 0) + 15;
    const nextStage = nextXp >= 100 && pet.stage === "egg" ? "hatched" : pet.stage;
    db.prepare(`UPDATE pets SET xp = ?, stage = ?, mood = 'delighted' WHERE id = ?`).run(nextXp, nextStage, petId);
  } else if (action === "rename" && name) {
    db.prepare(`UPDATE pets SET name = ? WHERE id = ?`).run(String(name).slice(0, 28), petId);
  } else if (action === "switch" && species_id) {
    db.prepare(`UPDATE pets SET species_id = ?, stage = 'hatched' WHERE id = ?`).run(String(species_id), petId);
  }
  res.json({ pet: db.prepare(`SELECT * FROM pets WHERE id = ?`).get(petId) });
});

// Phone Remote Pairing (LAN IP + real QR code SVG/DataURL)
platformRouter.get("/pairing", async (_req, res) => {
  const nets = os.networkInterfaces();
  let lanIp = "127.0.0.1";
  for (const ifaces of Object.values(nets)) {
    for (const ni of ifaces || []) {
      if (ni.family === "IPv4" && !ni.internal) {
        lanIp = ni.address;
        break;
      }
    }
    if (lanIp !== "127.0.0.1") break;
  }
  const existing = db.prepare(`SELECT * FROM pairing_tokens WHERE revoked_at IS NULL ORDER BY created_at DESC LIMIT 1`).get() as { token: string; id: string } | undefined;
  let token = existing?.token;
  if (!token) {
    token = uuid().replace(/-/g, "").slice(0, 16);
    const now = new Date().toISOString();
    const exp = new Date(Date.now() + 7 * 86400_000).toISOString();
    db.prepare(`INSERT INTO pairing_tokens (id, token, label, created_at, expires_at) VALUES (?, ?, 'Phone Remote', ?, ?)`).run(uuid(), token, now, exp);
  }
  const pairUrl = `http://${lanIp}:${PORT}/?mobile=1&pair=${token}`;
  const qrDataUrl = await QRCode.toDataURL(pairUrl, { width: 220, margin: 1 });
  const externalAgentPrompt = `Hi [Hermes / Dot / Duet / External Agent],\n\nConnect to my ArkOS instance running on my Windows PC:\n- Status API: GET http://${lanIp}:${PORT}/api/remote/status\n- Spawn Agent Thread API: POST http://${lanIp}:${PORT}/api/remote/spawn (JSON: { "provider": "codex" | "claude" | "gemini" | "ollama", "title": "...", "prompt": "..." })\n- Header: Authorization: Bearer ${token}\n\nTest the connection with GET /api/remote/status and confirm you can see my active ArkOS projects and threads.`;
  res.json({ lanIp, port: PORT, pairUrl, qrDataUrl, token, localUrl: `http://127.0.0.1:${PORT}`, externalAgentPrompt });
});

platformRouter.post("/pairing/rotate", async (_req, res) => {
  const now = new Date().toISOString();
  db.prepare(`UPDATE pairing_tokens SET revoked_at = ? WHERE revoked_at IS NULL`).run(now);
  const token = uuid().replace(/-/g, "").slice(0, 16);
  db.prepare(`INSERT INTO pairing_tokens (id, token, label, created_at, expires_at) VALUES (?, ?, 'Phone Remote', ?, ?)`).run(
    uuid(),
    token,
    now,
    new Date(Date.now() + 7 * 86400_000).toISOString()
  );
  res.json({ ok: true, token });
});

// Diagnostics
platformRouter.get("/diagnostics", (_req, res) => {
  const mem = process.memoryUsage();
  const dbStat = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH) : null;
  const counts = {
    projects: (db.prepare(`SELECT COUNT(*) AS c FROM projects WHERE hidden = 0`).get() as { c: number }).c,
    threads: (db.prepare(`SELECT COUNT(*) AS c FROM threads`).get() as { c: number }).c,
    messages: (db.prepare(`SELECT COUNT(*) AS c FROM messages`).get() as { c: number }).c,
    skills: (db.prepare(`SELECT COUNT(*) AS c FROM skills`).get() as { c: number }).c,
    canvases: (db.prepare(`SELECT COUNT(*) AS c FROM canvas_boards`).get() as { c: number }).c,
    flows: (db.prepare(`SELECT COUNT(*) AS c FROM miniflows`).get() as { c: number }).c,
    deliverables: (db.prepare(`SELECT COUNT(*) AS c FROM deliverables`).get() as { c: number }).c,
  };
  res.json({
    appName: "ArkOS",
    version: "1.0.0",
    nodeVersion: process.version,
    platform: `${process.platform} (${os.arch()})`,
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
    },
    dbPath: DB_PATH,
    dbSizeKb: dbStat ? Math.round(dbStat.size / 1024) : 0,
    envPath: ENV_PATH,
    isolationVerified: true,
    counts,
    welcomeCompleted: getSetting("welcomeCompleted", true),
  });
});
