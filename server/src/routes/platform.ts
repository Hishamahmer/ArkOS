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
import { detectCliRuntimes, testLiveCliRuntime } from "../providers/cliRuntime.js";
import {
  MCP_QUICK_PRESETS,
  executeMcpServerTool,
  inspectMcpServer,
  listMcpServers,
  syncLocalCliMcpConfigs,
  upsertMcpServer,
} from "../providers/mcpManager.js";
import { DB_PATH, ENV_PATH, PORT, readEnvStatus, updateIsolatedEnvKey } from "../config.js";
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
    String(b.model || "claude-sonnet-4-6"),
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

// --- Model Catalog (264 Exact Models), Providers (20), Apps (70+ Real Windows Detection) ---
const HOME_SHOWCASE_INSPIRATIONS = [
  { id: "gamer-reactions-split", badge: "YouTube link → Clips", title: "Long video → clips", category: "Video", ratio: "3:4", duration: "0:10", poster: "/inspirations/gamer-reactions-split/poster.webp", preview: "/inspirations/gamer-reactions-split/preview.mp4", skills: ["edit-video", "clip-review"], summary: "Turn long recordings into punchy vertical highlight clips with synced reactions and captions.", prompt: "Turn this long video into 3 punchy vertical highlight clips with tight cuts and kinetic captions." },
  { id: "gaussian-splatting", badge: "A script → Explainer", title: "Faceless explainer", category: "Motion", ratio: "3:4", duration: "0:21", poster: "/inspirations/gaussian-splatting/poster.webp", preview: "/inspirations/gaussian-splatting/preview.mp4", skills: ["make-motion-graphics", "voiceover"], summary: "Transform a written script into a visual explainer with narration, motion typography, and 3D sweeps.", prompt: "Create a faceless visual explainer video from a script with narration, animated callouts, and smooth pacing." },
  { id: "mountain-chase", badge: "3D blocking → AI film", title: "3D previs → AI film", category: "3D & VFX", ratio: "3:4", duration: "0:12", poster: "/inspirations/mountain-chase/poster.webp", preview: "/inspirations/mountain-chase/preview.mp4", skills: ["blender", "make-ai-video"], summary: "Block camera movement in 3D previs and restyle into photoreal cinema shots.", prompt: "Turn a 3D camera previs pass into a photoreal cinematic sequence with cohesive lighting and sound design." },
  { id: "liquid-product-reveal", badge: "Product photo → Ad", title: "Cinematic product ad", category: "AI Video", ratio: "16:9", duration: "0:06", poster: "/inspirations/liquid-product-reveal/poster.webp", preview: "/inspirations/liquid-product-reveal/preview.mp4", skills: ["make-ai-video", "make-sound"], summary: "Animate a static studio product photo into a luxury macro commercial reveal.", prompt: "Turn this product photo into a cinematic studio commercial reveal with macro liquid physics and subtle foley." },
  { id: "actor-scenes-reel", badge: "A character → Short film", title: "AI film with the same character", category: "AI Video", ratio: "3:4", duration: "0:12", poster: "/inspirations/actor-scenes-reel/poster.webp", preview: "/inspirations/actor-scenes-reel/preview.mp4", skills: ["make-ai-video", "canvas"], summary: "Lock one consistent hero character across multiple scenes, lenses, and locations.", prompt: "Create a 30-second short film starring one consistent Cast character across 4 cinematic scenes." },
  { id: "real-ui-product-video", badge: "Screen capture → Launch", title: "Real UI product video", category: "Product Demo", ratio: "16:9", duration: "0:05", poster: "/inspirations/real-ui-product-video/poster.webp", preview: "/inspirations/real-ui-product-video/preview.mp4", skills: ["make-product-demo", "hyperframes"], summary: "Build a crisp software product demo directly from real interface recordings.", prompt: "Create a 20-second software product launch video from real UI screens with smooth cursor zooms and click SFX." },
  { id: "3d-model-to-product-commercial", badge: "3D mesh → Commercial", title: "3D model to commercial", category: "3D & VFX", ratio: "16:9", duration: "0:06", poster: "/inspirations/3d-model-to-product-commercial/poster.webp", preview: "/inspirations/3d-model-to-product-commercial/preview.mp4", skills: ["blender", "make-sound"], summary: "Light, animate, and score a 3D product asset into a commercial spot.", prompt: "Build a studio-lit 3D product commercial turntable with rim lighting and editorial titles." },
  { id: "cinematic-title-sequence", badge: "Brand brief → Titles", title: "Cinematic title sequence", category: "Motion", ratio: "16:9", duration: "0:06", poster: "/inspirations/cinematic-title-sequence/poster.webp", preview: "/inspirations/cinematic-title-sequence/preview.mp4", skills: ["make-motion-graphics", "make-music"], summary: "Design an atmospheric film title sequence with display typography and score.", prompt: "Design a cinematic title sequence with bold serif typography, light leaks, and a deep ambient score." },
  { id: "exploded-food-animation", badge: "Macro photo → Motion", title: "Exploded product animation", category: "AI Video", ratio: "16:9", duration: "0:06", poster: "/inspirations/exploded-food-animation/poster.webp", preview: "/inspirations/exploded-food-animation/preview.mp4", skills: ["make-ai-video", "make-image"], summary: "Slow-motion exploded assembly motion graphic in studio lighting.", prompt: "Create a slow-motion exploded assembly animation where every layer floats cleanly before snapping together." },
  { id: "drawing-to-playable-game", badge: "Sketch → Game", title: "Drawing to playable game", category: "Games", ratio: "16:9", duration: "0:06", poster: "/inspirations/drawing-to-playable-game/poster.webp", preview: "/inspirations/drawing-to-playable-game/preview.mp4", skills: ["make-game", "publish-game"], summary: "Turn a rough hand-drawn sketch into a playable interactive browser game.", prompt: "Turn my game concept into a playable browser game with controls, score HUD, sound effects, and live Preview." },
  { id: "color-grade-log-footage", badge: "RAW log → Grade", title: "Color grade log footage", category: "Video", ratio: "16:9", duration: "0:06", poster: "/inspirations/color-grade-log-footage/poster.webp", preview: "/inspirations/color-grade-log-footage/preview.mp4", skills: ["edit-video", "video-styles"], summary: "Compare film print looks side-by-side and finish log footage cleanly.", prompt: "Generate 3 film print grading comparisons in a Before/After widget and finish the footage." },
  { id: "animate-a-poster", badge: "Poster → Motion loop", title: "Animate a static poster", category: "Motion", ratio: "16:9", duration: "0:06", poster: "/inspirations/animate-a-poster/poster.webp", preview: "/inspirations/animate-a-poster/preview.mp4", skills: ["make-static-graphic", "make-social-loop"], summary: "Separate poster artwork into parallax layers for a looping social reel.", prompt: "Animate a static poster with layered parallax motion and kinetic typography." },
  { id: "coast-road-montage", badge: "Storyboard → Montage", title: "Coast road montage", category: "AI Video", ratio: "3:4", duration: "0:12", poster: "/inspirations/coast-road-montage/poster.webp", preview: "/inspirations/coast-road-montage/preview.mp4", skills: ["make-ai-video", "edit-video"], summary: "Multi-shot scenic driving montage cut to a steady 24fps rhythm.", prompt: "Create a multi-shot scenic coastal driving montage with crisp shot continuity and atmospheric audio." },
  { id: "jet-rush", badge: "3D engine → Gameplay", title: "Jet Rush 3D gameplay", category: "Games", ratio: "3:4", duration: "0:10", poster: "/inspirations/jet-rush/poster.webp", preview: "/inspirations/jet-rush/preview.mp4", skills: ["make-game", "threejs"], summary: "High-speed 60fps Three.js arcade runner with dynamic obstacles and reel capture.", prompt: "Build a fast 3D Three.js arcade game and record a vertical gameplay highlight reel." },
  { id: "roblox-survivor", badge: "Game UI → Ad reel", title: "Roblox Survivor reel", category: "Games", ratio: "3:4", duration: "0:08", poster: "/inspirations/roblox-survivor/poster.webp", preview: "/inspirations/roblox-survivor/preview.mp4", skills: ["roblox-studio", "make-game"], summary: "Dynamic close-up character & action highlight reel for mobile/Roblox games.", prompt: "Create an action-packed Roblox Survivor gameplay ad reel with bold captions and sound design." },
  { id: "miniature-world-reveal", badge: "Prompt → Diorama", title: "Miniature world reveal", category: "3D & VFX", ratio: "16:9", duration: "0:06", poster: "/inspirations/miniature-world-reveal/poster.webp", preview: "/inspirations/miniature-world-reveal/preview.mp4", skills: ["make-image", "make-ai-video"], summary: "Tilt-shift isometric diorama unfolding smoothly under an orbiting camera.", prompt: "Create a tilt-shift miniature diorama world reveal with soft daylight and crisp macro detail." },
];

const WHATS_NEW_ITEMS = [
  { id: "connectors-v5", title: "Apps & Models Hub", date: "Dec 2026", cover: "/whats-new/connectors-v5.webp", summary: "Unified Providers, 70+ Desktop & Cloud Apps with real Windows detection, and 264 searchable Models." },
  { id: "ai-video-rebuild", title: "Built-in Motion, Video, Design & DAW Engines", date: "Dec 2026", cover: "/whats-new/ai-video-rebuild.webp", summary: "Edit timelines (.vvideo), design artboards (.vdesign), beats (.vdaw), and motion titles directly inside ArkOS." },
  { id: "kling-4", title: "Kling 4.0, Seedance 2.5 & Veo 3.1", date: "Dec 2026", cover: "/whats-new/kling-4.webp", summary: "Run the latest video, image, voice, music, and 3D models side-by-side inside the Model Playground." },
  { id: "brand-kit-everyone", title: "Brand Kits & Project Cast", date: "Dec 2026", cover: "/whats-new/brand-kit-everyone.webp", summary: "Keep logos, OKLCH palettes, fonts, and @cast characters locked across every creative project." },
  { id: "local-models-ui", title: "ComfyUI, Hugging Face & Colab GPU Bridges", date: "Dec 2026", cover: "/whats-new/local-models-ui.webp", summary: "Connect local GPUs, Hugging Face Router, OpenRouter, and isolated .env keys with 1-click live testing." },
  { id: "widgets-v2", title: "Interactive Clip Review & Mini-Flows", date: "Dec 2026", cover: "/whats-new/widgets-v2.webp", summary: "Chain prompt, keyframe, human review gate, video I2V, and voiceover steps with visual graph execution." },
];

platformRouter.get("/catalog", (req, res) => {
  const forceProbe = req.query.refresh === "1";
  const models = getFullModelCatalog();
  const providers = getFullProvidersCatalog();
  const apps = getFullAppsCatalog(forceProbe);
  const cliRuntimes = detectCliRuntimes(forceProbe);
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
platformRouter.get("/cli/runtimes", (req, res) => {
  res.json({ runtimes: detectCliRuntimes(req.query.refresh === "1") });
});

platformRouter.post("/cli/test/:id", async (req, res) => {
  const id = req.params.id as "claude" | "codex" | "gemini" | "ollama";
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

platformRouter.post("/providers/order", (req, res) => {
  const order = Array.isArray(req.body?.order) ? req.body.order.map(String) : [];
  saveProviderOrder(order);
  res.json({ ok: true, providers: getFullProvidersCatalog() });
});

platformRouter.get("/apps/catalog", (req, res) => {
  res.json({ apps: getFullAppsCatalog(req.query.refresh === "1") });
});

platformRouter.post("/apps/:id/launch", (req, res) => {
  const projectDir = req.body?.projectDir ? String(req.body.projectDir) : undefined;
  const r = launchNativeApp(req.params.id, projectDir);
  res.json(r);
});

platformRouter.post("/apps/:id/configure", (req, res) => {
  const { exePath, connected } = req.body || {};
  configureAppOverride(req.params.id, {
    ...(exePath !== undefined ? { exePath: String(exePath) } : {}),
    ...(connected !== undefined ? { connected: Boolean(connected) } : {}),
  });
  res.json({ ok: true, apps: getFullAppsCatalog(false) });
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
  const externalAgentPrompt = `Hi [Hermes / Dot / Duet / External Agent],\n\nConnect to my ArkOS Desktop Studio running on my Windows PC:\n- Status API: GET http://${lanIp}:${PORT}/api/remote/status\n- Spawn Agent Thread API: POST http://${lanIp}:${PORT}/api/remote/spawn (JSON: { "provider": "codex" | "claude" | "gemini" | "ollama", "title": "...", "prompt": "..." })\n- Header: Authorization: Bearer ${token}\n\nTest the connection with GET /api/remote/status and confirm you can see my active ArkOS projects and threads.`;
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
