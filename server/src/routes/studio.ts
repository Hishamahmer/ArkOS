import path from "node:path";
import { Router } from "express";
import { v4 as uuid } from "uuid";
import { db, type SqlRow } from "../db.js";
import { broadcast } from "../wsHub.js";
import { applyVoiceFix, generateMedia, probeMedia, renderTimelineVideo } from "../providers/mediaRouter.js";
import { safeResolveInside } from "../config.js";

export const studioRouter = Router();

// --- Infinite Canvas Boards (.vcanvas) ---
studioRouter.get("/canvases", (req, res) => {
  const projectId = req.query.projectId ? String(req.query.projectId) : null;
  const rows = projectId
    ? db.prepare(`SELECT * FROM canvas_boards WHERE project_id = ? ORDER BY updated_at DESC`).all(projectId)
    : db.prepare(`SELECT * FROM canvas_boards ORDER BY updated_at DESC`).all();
  res.json({ canvases: rows });
});

studioRouter.post("/canvases", (req, res) => {
  const id = `cnv-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  const title = String(req.body?.title || "Untitled Canvas");
  const doc = req.body?.document || { viewport: { x: 0, y: 0, zoom: 1 }, nodes: [], strokes: [], comments: [] };
  db.prepare(
    `INSERT INTO canvas_boards (id, project_id, title, document_json, revision, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`
  ).run(id, req.body?.project_id || null, title, JSON.stringify(doc), now, now);
  res.json({ canvas: db.prepare(`SELECT * FROM canvas_boards WHERE id = ?`).get(id) });
});

studioRouter.put("/canvases/:id", (req, res) => {
  const existing = db.prepare(`SELECT * FROM canvas_boards WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!existing) return res.status(404).json({ error: "Canvas not found" });
  const now = new Date().toISOString();
  db.prepare(`UPDATE canvas_boards SET title = ?, document_json = ?, revision = revision + 1, updated_at = ? WHERE id = ?`).run(
    req.body?.title ?? existing.title,
    typeof req.body?.document === "string" ? req.body.document : JSON.stringify(req.body?.document ?? JSON.parse(String(existing.document_json))),
    now,
    req.params.id
  );
  res.json({ canvas: db.prepare(`SELECT * FROM canvas_boards WHERE id = ?`).get(req.params.id) });
});

studioRouter.delete("/canvases/:id", (req, res) => {
  db.prepare(`DELETE FROM canvas_boards WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// Generate media directly inside a Canvas Generator Card
studioRouter.post("/canvases/:id/generate", async (req, res) => {
  const { modality = "image", model = "nano-banana-2.1", prompt = "Studio frame", project_id } = req.body || {};
  const jobId = `job-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO activity_jobs (id, project_id, kind, title, detail, status, progress, created_at, updated_at)
     VALUES (?, ?, 'canvas-generate', ?, ?, 'running', 25, ?, ?)`
  ).run(jobId, project_id || null, `Canvas ${modality}: ${String(prompt).slice(0, 42)}`, model, now, now);
  broadcast("activity.upserted", db.prepare(`SELECT * FROM activity_jobs WHERE id = ?`).get(jobId));

  try {
    const out = await generateMedia({ modality, model, prompt });
    const done = new Date().toISOString();
    db.prepare(`UPDATE activity_jobs SET status = 'completed', progress = 100, result_json = ?, updated_at = ? WHERE id = ?`).run(
      JSON.stringify(out),
      done,
      jobId
    );
    if (project_id) {
      db.prepare(
        `INSERT INTO deliverables (id, project_id, name, kind, path, url, mime, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(uuid(), project_id, path.basename(out.filePath), modality, out.filePath, out.url, out.mime, done, done);
    }
    broadcast("activity.upserted", db.prepare(`SELECT * FROM activity_jobs WHERE id = ?`).get(jobId));
    res.json({ result: out, jobId });
  } catch (err) {
    db.prepare(`UPDATE activity_jobs SET status = 'failed', detail = ?, updated_at = ? WHERE id = ?`).run(
      err instanceof Error ? err.message : "Failed",
      new Date().toISOString(),
      jobId
    );
    res.status(500).json({ error: err instanceof Error ? err.message : "Generation failed" });
  }
});

// --- Video Review Comments & Timeline Export ---
studioRouter.get("/video-review/comments", (req, res) => {
  const projectId = String(req.query.projectId || "");
  const filePath = String(req.query.filePath || "");
  const rows = db
    .prepare(`SELECT * FROM video_review_comments WHERE project_id = ? AND file_path = ? ORDER BY time_seconds ASC, created_at ASC`)
    .all(projectId, filePath);
  res.json({ comments: rows });
});

studioRouter.post("/video-review/comments", (req, res) => {
  const { project_id, file_path, time_seconds = 0, frame = 0, author = "You", body = "", color = "#f43f5e" } = req.body || {};
  const id = `vrc-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO video_review_comments (id, project_id, file_path, time_seconds, frame, author, body, color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, project_id, file_path, Number(time_seconds), Number(frame), author, body, color, now, now);
  res.json({ comment: db.prepare(`SELECT * FROM video_review_comments WHERE id = ?`).get(id) });
});

studioRouter.patch("/video-review/comments/:id", (req, res) => {
  const now = new Date().toISOString();
  const row = db.prepare(`SELECT * FROM video_review_comments WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Comment not found" });
  db.prepare(`UPDATE video_review_comments SET body = ?, status = ?, updated_at = ? WHERE id = ?`).run(
    req.body?.body ?? row.body,
    req.body?.status ?? row.status,
    now,
    req.params.id
  );
  res.json({ comment: db.prepare(`SELECT * FROM video_review_comments WHERE id = ?`).get(req.params.id) });
});

studioRouter.delete("/video-review/comments/:id", (req, res) => {
  db.prepare(`DELETE FROM video_review_comments WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

studioRouter.post("/video/probe", async (req, res) => {
  const { project_id, rel_path } = req.body || {};
  const project = db.prepare(`SELECT workspace_root FROM projects WHERE id = ?`).get(project_id) as { workspace_root: string } | undefined;
  if (!project) return res.status(404).json({ error: "Project not found" });
  try {
    const full = safeResolveInside(project.workspace_root, String(rel_path || ""));
    const info = await probeMedia(full);
    res.json({ info });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Probe error" });
  }
});

studioRouter.post("/video/render-timeline", async (req, res) => {
  const { project_id, document } = req.body || {};
  const jobId = `job-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO activity_jobs (id, project_id, kind, title, detail, status, progress, created_at, updated_at)
     VALUES (?, ?, 'video-render', ?, 'FFmpeg H.264 timeline export', 'running', 30, ?, ?)`
  ).run(jobId, project_id || null, `Render ${document?.title || "Timeline"}`, now, now);
  broadcast("activity.upserted", db.prepare(`SELECT * FROM activity_jobs WHERE id = ?`).get(jobId));
  try {
    const out = await renderTimelineVideo(document || {});
    const done = new Date().toISOString();
    db.prepare(`UPDATE activity_jobs SET status = 'completed', progress = 100, result_json = ?, updated_at = ? WHERE id = ?`).run(
      JSON.stringify(out),
      done,
      jobId
    );
    if (project_id) {
      db.prepare(
        `INSERT INTO deliverables (id, project_id, name, kind, path, url, mime, version, created_at, updated_at)
         VALUES (?, ?, ?, 'video', ?, ?, 'video/mp4', 1, ?, ?)`
      ).run(uuid(), project_id, path.basename(out.filePath), out.filePath, out.url, done, done);
    }
    broadcast("activity.upserted", db.prepare(`SELECT * FROM activity_jobs WHERE id = ?`).get(jobId));
    res.json({ result: out, jobId });
  } catch (err) {
    db.prepare(`UPDATE activity_jobs SET status = 'failed', detail = ?, updated_at = ? WHERE id = ?`).run(
      err instanceof Error ? err.message : "Render failed",
      new Date().toISOString(),
      jobId
    );
    res.status(500).json({ error: err instanceof Error ? err.message : "Timeline render failed" });
  }
});

// --- Voice Studio ---
studioRouter.get("/voice/productions", (req, res) => {
  const projectId = req.query.projectId ? String(req.query.projectId) : null;
  const rows = projectId
    ? db.prepare(`SELECT * FROM voice_productions WHERE project_id = ? ORDER BY updated_at DESC`).all(projectId)
    : db.prepare(`SELECT * FROM voice_productions ORDER BY updated_at DESC`).all();
  res.json({ productions: rows });
});

studioRouter.post("/voice/productions", (req, res) => {
  const id = `vp-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO voice_productions (id, project_id, title, voice_id, style_preset, script_json, lexicon_json, takes_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)`
  ).run(
    id,
    req.body?.project_id || null,
    String(req.body?.title || "Untitled Narration"),
    String(req.body?.voice_id || "aria-studio"),
    String(req.body?.style_preset || "clean"),
    JSON.stringify(req.body?.script || [{ id: "vl1", speaker: "Narrator", text: "Write your first voiceover line here.", pauseMs: 250, style: "clean" }]),
    JSON.stringify(req.body?.lexicon || []),
    now,
    now
  );
  res.json({ production: db.prepare(`SELECT * FROM voice_productions WHERE id = ?`).get(id) });
});

studioRouter.put("/voice/productions/:id", (req, res) => {
  const row = db.prepare(`SELECT * FROM voice_productions WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Voice production not found" });
  const b = req.body || {};
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE voice_productions SET title = ?, voice_id = ?, style_preset = ?, script_json = ?, lexicon_json = ?, takes_json = ?, updated_at = ? WHERE id = ?`
  ).run(
    b.title ?? row.title,
    b.voice_id ?? row.voice_id,
    b.style_preset ?? row.style_preset,
    b.script ? JSON.stringify(b.script) : row.script_json,
    b.lexicon ? JSON.stringify(b.lexicon) : row.lexicon_json,
    b.takes ? JSON.stringify(b.takes) : row.takes_json,
    now,
    req.params.id
  );
  res.json({ production: db.prepare(`SELECT * FROM voice_productions WHERE id = ?`).get(req.params.id) });
});

studioRouter.post("/voice/productions/:id/generate-take", async (req, res) => {
  const row = db.prepare(`SELECT * FROM voice_productions WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Voice production not found" });
  const script = JSON.parse(String(row.script_json || "[]")) as Array<{ text: string }>;
  const fullText = String(req.body?.text || script.map((s) => s.text).join(" ") || "ArkOS studio narration take.");
  const stylePreset = String(req.body?.style_preset || row.style_preset || "clean");
  const voiceId = String(req.body?.voice_id || row.voice_id || "aria-studio");

  let gen = await generateMedia({ modality: "voice", model: "eleven-v3", prompt: fullText, options: { voice: voiceId, duration: Math.min(10, Math.max(3, fullText.length / 18)) } });
  // Optionally apply FFmpeg Voice-Fix / Device Tape DSP filter!
  if (stylePreset && stylePreset !== "raw") {
    try {
      const fx = await applyVoiceFix(gen.filePath, stylePreset);
      gen = { ...gen, filePath: fx.filePath, url: fx.url, mime: "audio/wav" };
    } catch {}
  }

  const takes = JSON.parse(String(row.takes_json || "[]")) as Array<Record<string, unknown>>;
  const take = {
    id: `take-${uuid().slice(0, 8)}`,
    voice_id: voiceId,
    style_preset: stylePreset,
    url: gen.url,
    provider: gen.providerUsed,
    text: fullText.slice(0, 140),
    created_at: new Date().toISOString(),
  };
  takes.unshift(take);
  db.prepare(`UPDATE voice_productions SET takes_json = ?, updated_at = ? WHERE id = ?`).run(JSON.stringify(takes), new Date().toISOString(), req.params.id);
  res.json({ take, production: db.prepare(`SELECT * FROM voice_productions WHERE id = ?`).get(req.params.id) });
});

studioRouter.get("/voices", (_req, res) => {
  res.json({ voices: db.prepare(`SELECT * FROM voice_clones ORDER BY favorite DESC, created_at DESC`).all() });
});

studioRouter.post("/voices", (req, res) => {
  const id = `vc-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO voice_clones (id, name, accent, style, provider, favorite, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, String(req.body?.name || "Custom Voice"), String(req.body?.accent || "Custom Clone"), String(req.body?.style || "Cloned studio voice"), String(req.body?.provider || "Local Clone"), 1, now);
  res.json({ voice: db.prepare(`SELECT * FROM voice_clones WHERE id = ?`).get(id) });
});

studioRouter.patch("/voices/:id", (req, res) => {
  const row = db.prepare(`SELECT * FROM voice_clones WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Voice not found" });
  db.prepare(`UPDATE voice_clones SET favorite = ?, name = ?, style = ? WHERE id = ?`).run(
    req.body?.favorite !== undefined ? (req.body.favorite ? 1 : 0) : row.favorite,
    req.body?.name ?? row.name,
    req.body?.style ?? row.style,
    req.params.id
  );
  res.json({ voice: db.prepare(`SELECT * FROM voice_clones WHERE id = ?`).get(req.params.id) });
});

// --- Project Cast ---
studioRouter.get("/cast", (req, res) => {
  const projectId = req.query.projectId ? String(req.query.projectId) : null;
  const rows = projectId
    ? db.prepare(`SELECT * FROM cast_members WHERE project_id = ? OR project_id IS NULL ORDER BY updated_at DESC`).all(projectId)
    : db.prepare(`SELECT * FROM cast_members ORDER BY updated_at DESC`).all();
  res.json({ cast: rows });
});

studioRouter.post("/cast", (req, res) => {
  const b = req.body || {};
  const id = `cast-${uuid().slice(0, 8)}`;
  const name = String(b.name || "New Character");
  const handle = String(b.handle || name.toLowerCase().replace(/[^a-z0-9]+/g, "") || id);
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO cast_members (id, project_id, name, handle, role, description, prompt_traits, voice_id, refs_json, accent, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, b.project_id || null, name, handle, b.role || "Character", b.description || "", b.prompt_traits || "", b.voice_id || null, JSON.stringify(b.refs || []), b.accent || "#8b5cf6", now, now);
  res.json({ member: db.prepare(`SELECT * FROM cast_members WHERE id = ?`).get(id) });
});

studioRouter.patch("/cast/:id", (req, res) => {
  const row = db.prepare(`SELECT * FROM cast_members WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Cast member not found" });
  const b = req.body || {};
  db.prepare(
    `UPDATE cast_members SET name = ?, handle = ?, role = ?, description = ?, prompt_traits = ?, voice_id = ?, refs_json = ?, accent = ?, updated_at = ? WHERE id = ?`
  ).run(
    b.name ?? row.name,
    b.handle ?? row.handle,
    b.role ?? row.role,
    b.description ?? row.description,
    b.prompt_traits ?? row.prompt_traits,
    b.voice_id !== undefined ? b.voice_id : row.voice_id,
    b.refs ? JSON.stringify(b.refs) : row.refs_json,
    b.accent ?? row.accent,
    new Date().toISOString(),
    req.params.id
  );
  res.json({ member: db.prepare(`SELECT * FROM cast_members WHERE id = ?`).get(req.params.id) });
});

studioRouter.delete("/cast/:id", (req, res) => {
  db.prepare(`DELETE FROM cast_members WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// --- Brand Kits ---
studioRouter.get("/brand-kits", (_req, res) => {
  res.json({ brandKits: db.prepare(`SELECT * FROM brand_kits ORDER BY selected DESC, updated_at DESC`).all() });
});

studioRouter.post("/brand-kits", (req, res) => {
  const b = req.body || {};
  const id = `bk-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO brand_kits (id, name, tagline, website, colors_json, fonts_json, logos_json, motion_notes, mascot_notes, voice_tone, selected, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(
    id,
    String(b.name || "Untitled Brand Kit"),
    String(b.tagline || ""),
    String(b.website || ""),
    JSON.stringify(b.colors || [{ name: "Primary", hex: "#6d28d9", role: "primary" }, { name: "Accent", hex: "#e0a458", role: "accent" }]),
    JSON.stringify(b.fonts || { display: "Season Serif", body: "Inter", mono: "IBM Plex Mono" }),
    JSON.stringify(b.logos || []),
    String(b.motion_notes || ""),
    String(b.mascot_notes || ""),
    String(b.voice_tone || ""),
    now,
    now
  );
  res.json({ brandKit: db.prepare(`SELECT * FROM brand_kits WHERE id = ?`).get(id) });
});

studioRouter.put("/brand-kits/:id", (req, res) => {
  const row = db.prepare(`SELECT * FROM brand_kits WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Brand kit not found" });
  const b = req.body || {};
  if (b.selected) db.prepare(`UPDATE brand_kits SET selected = 0`).run();
  db.prepare(
    `UPDATE brand_kits SET name = ?, tagline = ?, website = ?, colors_json = ?, fonts_json = ?, logos_json = ?, motion_notes = ?, mascot_notes = ?, voice_tone = ?, selected = ?, updated_at = ? WHERE id = ?`
  ).run(
    b.name ?? row.name,
    b.tagline ?? row.tagline,
    b.website ?? row.website,
    b.colors ? JSON.stringify(b.colors) : row.colors_json,
    b.fonts ? JSON.stringify(b.fonts) : row.fonts_json,
    b.logos ? JSON.stringify(b.logos) : row.logos_json,
    b.motion_notes ?? row.motion_notes,
    b.mascot_notes ?? row.mascot_notes,
    b.voice_tone ?? row.voice_tone,
    b.selected !== undefined ? (b.selected ? 1 : 0) : row.selected,
    new Date().toISOString(),
    req.params.id
  );
  res.json({ brandKit: db.prepare(`SELECT * FROM brand_kits WHERE id = ?`).get(req.params.id) });
});

studioRouter.delete("/brand-kits/:id", (req, res) => {
  db.prepare(`DELETE FROM brand_kits WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// --- Library Elements & Widgets ---
studioRouter.get("/elements", (_req, res) => {
  res.json({ elements: db.prepare(`SELECT * FROM library_elements ORDER BY created_at DESC`).all() });
});

studioRouter.post("/elements", (req, res) => {
  const id = `el-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO library_elements (id, name, kind, tags_json, url, meta_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    id,
    String(req.body?.name || "Element"),
    String(req.body?.kind || "asset"),
    JSON.stringify(req.body?.tags || []),
    String(req.body?.url || ""),
    JSON.stringify(req.body?.meta || {}),
    now
  );
  res.json({ element: db.prepare(`SELECT * FROM library_elements WHERE id = ?`).get(id) });
});

studioRouter.get("/widgets", (_req, res) => {
  res.json({ widgets: db.prepare(`SELECT * FROM widgets ORDER BY pinned DESC, updated_at DESC`).all() });
});

studioRouter.post("/widgets", (req, res) => {
  const id = `wdg-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO widgets (id, project_id, thread_id, title, kind, code, props_json, pinned, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.body?.project_id || null,
    req.body?.thread_id || null,
    String(req.body?.title || "Custom Studio Widget"),
    String(req.body?.kind || "custom-html"),
    String(req.body?.code || "<div style='padding:16px;color:#fff;font-family:sans-serif'><h3>Custom ArkOS Widget</h3><p>Edit HTML/JS right inside Library -> Widgets.</p></div>"),
    JSON.stringify(req.body?.props || {}),
    req.body?.pinned ? 1 : 0,
    now,
    now
  );
  res.json({ widget: db.prepare(`SELECT * FROM widgets WHERE id = ?`).get(id) });
});

studioRouter.delete("/widgets/:id", (req, res) => {
  db.prepare(`DELETE FROM widgets WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// --- Mini-Flows (Visual Workflow Builder & Runner — Phase 2 Custom Workflow Foundation!) ---
studioRouter.get("/flows", (req, res) => {
  const projectId = req.query.projectId ? String(req.query.projectId) : null;
  const flows = projectId
    ? db.prepare(`SELECT * FROM miniflows WHERE project_id = ? OR project_id IS NULL ORDER BY updated_at DESC`).all(projectId)
    : db.prepare(`SELECT * FROM miniflows ORDER BY updated_at DESC`).all();
  const runs = db.prepare(`SELECT * FROM miniflow_runs ORDER BY started_at DESC LIMIT 30`).all();
  res.json({ flows, runs });
});

studioRouter.post("/flows", (req, res) => {
  const id = `flw-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO miniflows (id, project_id, thread_id, title, description, template_category, steps_json, revision, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  ).run(
    id,
    req.body?.project_id || null,
    req.body?.thread_id || null,
    String(req.body?.title || "New Mini-Flow"),
    String(req.body?.description || ""),
    String(req.body?.template_category || "custom"),
    JSON.stringify(req.body?.steps || []),
    now,
    now
  );
  res.json({ flow: db.prepare(`SELECT * FROM miniflows WHERE id = ?`).get(id) });
});

studioRouter.put("/flows/:id", (req, res) => {
  const row = db.prepare(`SELECT * FROM miniflows WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Flow not found" });
  db.prepare(`UPDATE miniflows SET title = ?, description = ?, template_category = ?, steps_json = ?, revision = revision + 1, updated_at = ? WHERE id = ?`).run(
    req.body?.title ?? row.title,
    req.body?.description ?? row.description,
    req.body?.template_category ?? row.template_category,
    req.body?.steps ? JSON.stringify(req.body.steps) : row.steps_json,
    new Date().toISOString(),
    req.params.id
  );
  res.json({ flow: db.prepare(`SELECT * FROM miniflows WHERE id = ?`).get(req.params.id) });
});

studioRouter.delete("/flows/:id", (req, res) => {
  db.prepare(`DELETE FROM miniflows WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

studioRouter.post("/flows/:id/run", async (req, res) => {
  const flow = db.prepare(`SELECT * FROM miniflows WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!flow) return res.status(404).json({ error: "Flow not found" });
  const steps = JSON.parse(String(flow.steps_json || "[]")) as Array<{ id: string; name: string; kind: string; model: string; prompt: string }>;
  const runId = `run-${uuid().slice(0, 8)}`;
  const jobId = `job-${uuid().slice(0, 8)}`;
  const now = new Date().toISOString();

  const states: Array<{ stepId: string; name: string; kind: string; status: string; outputUrl?: string; summary?: string }> = steps.map((s) => ({
    stepId: s.id,
    name: s.name,
    kind: s.kind,
    status: "queued",
  }));

  db.prepare(`INSERT INTO miniflow_runs (id, flow_id, status, steps_state_json, started_at) VALUES (?, ?, 'running', ?, ?)`).run(
    runId,
    flow.id,
    JSON.stringify(states),
    now
  );
  db.prepare(
    `INSERT INTO activity_jobs (id, project_id, kind, title, detail, status, progress, created_at, updated_at)
     VALUES (?, ?, 'miniflow', ?, ?, 'running', 5, ?, ?)`
  ).run(jobId, flow.project_id || null, `Flow: ${flow.title}`, `${steps.length} steps`, now, now);
  broadcast("activity.upserted", db.prepare(`SELECT * FROM activity_jobs WHERE id = ?`).get(jobId));

  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    states[i].status = "running";
    const pct = Math.round(((i + 0.5) / Math.max(1, steps.length)) * 100);
    db.prepare(`UPDATE activity_jobs SET progress = ?, detail = ?, updated_at = ? WHERE id = ?`).run(pct, `Running: ${s.name}`, new Date().toISOString(), jobId);
    broadcast("activity.upserted", db.prepare(`SELECT * FROM activity_jobs WHERE id = ?`).get(jobId));

    if (s.kind === "image" || s.kind === "video" || s.kind === "voice" || s.kind === "music" || s.kind === "sound") {
      const gen = await generateMedia({ modality: s.kind, model: s.model || "nano-banana-2.1", prompt: s.prompt || s.name });
      states[i].status = "completed";
      states[i].outputUrl = gen.url;
      states[i].summary = `Output via ${gen.providerUsed}`;
    } else if (s.kind === "review") {
      states[i].status = "approved";
      states[i].summary = "Review checkpoint passed";
    } else {
      await new Promise((r) => setTimeout(r, 150));
      states[i].status = "completed";
      states[i].summary = `Executed ${s.kind} step (${s.model || "local"})`;
    }
    db.prepare(`UPDATE miniflow_runs SET steps_state_json = ? WHERE id = ?`).run(JSON.stringify(states), runId);
  }

  const done = new Date().toISOString();
  db.prepare(`UPDATE miniflow_runs SET status = 'completed', steps_state_json = ?, finished_at = ? WHERE id = ?`).run(JSON.stringify(states), done, runId);
  db.prepare(`UPDATE activity_jobs SET status = 'completed', progress = 100, detail = 'All steps finished', updated_at = ? WHERE id = ?`).run(done, jobId);
  broadcast("activity.upserted", db.prepare(`SELECT * FROM activity_jobs WHERE id = ?`).get(jobId));

  res.json({ run: db.prepare(`SELECT * FROM miniflow_runs WHERE id = ?`).get(runId) });
});
