import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { v4 as uuid } from "uuid";
import { DB_PATH, WORKSPACES_DIR } from "./config.js";
import { BUNDLED_SKILLS, CREATIVE_APP_CONNECTORS, DEFAULT_KEYBINDINGS, PET_SPECIES, STOCK_VOICES } from "./catalogData.js";

export type SqlRow = Record<string, SQLInputValue>;
export const sqlVal = (v: unknown): SQLInputValue => (v === undefined ? null : (v as SQLInputValue));
export const db = new DatabaseSync(DB_PATH);

db.exec(`PRAGMA journal_mode = WAL;`);
db.exec(`PRAGMA foreign_keys = ON;`);

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      slug TEXT NOT NULL,
      workspace_root TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'sparkles',
      color TEXT NOT NULL DEFAULT '#7c3aed',
      default_model TEXT NOT NULL DEFAULT 'claude-sonnet-4-6',
      brief TEXT NOT NULL DEFAULT '',
      brand_kit_id TEXT,
      scripts_json TEXT NOT NULL DEFAULT '[]',
      auto_pull INTEGER NOT NULL DEFAULT 0,
      hidden INTEGER NOT NULL DEFAULT 0,
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS threads (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      model TEXT NOT NULL DEFAULT 'claude-sonnet-4-6',
      provider TEXT NOT NULL DEFAULT 'auto',
      runtime_mode TEXT NOT NULL DEFAULT 'full-access',
      effort TEXT NOT NULL DEFAULT 'medium',
      branch TEXT,
      status TEXT NOT NULL DEFAULT 'ready',
      pinned_at TEXT,
      settled_at TEXT,
      snoozed_until TEXT,
      archived_at TEXT,
      unread INTEGER NOT NULL DEFAULT 0,
      private_chat INTEGER NOT NULL DEFAULT 0,
      side_chat_of TEXT,
      forked_from TEXT,
      latest_excerpt TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL,
      turn_id TEXT,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      reasoning TEXT NOT NULL DEFAULT '',
      attachments_json TEXT NOT NULL DEFAULT '[]',
      tool_calls_json TEXT NOT NULL DEFAULT '[]',
      widgets_json TEXT NOT NULL DEFAULT '[]',
      model TEXT,
      token_usage_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS proposed_plans (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL,
      title TEXT NOT NULL,
      markdown TEXT NOT NULL,
      steps_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'proposed',
      implemented_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pending_approvals (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'approval',
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'pending',
      decision TEXT,
      answer_json TEXT,
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS deliverables (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      thread_id TEXT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'media',
      path TEXT NOT NULL,
      url TEXT NOT NULL,
      mime TEXT NOT NULL DEFAULT 'application/octet-stream',
      version INTEGER NOT NULL DEFAULT 1,
      picked INTEGER NOT NULL DEFAULT 0,
      promoted INTEGER NOT NULL DEFAULT 0,
      verdict TEXT NOT NULL DEFAULT 'unreviewed',
      notes TEXT NOT NULL DEFAULT '',
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS video_review_comments (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      file_path TEXT NOT NULL,
      time_seconds REAL NOT NULL DEFAULT 0,
      frame INTEGER NOT NULL DEFAULT 0,
      author TEXT NOT NULL DEFAULT 'You',
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      color TEXT NOT NULL DEFAULT '#f43f5e',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS canvas_boards (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      title TEXT NOT NULL,
      document_json TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cast_members (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      name TEXT NOT NULL,
      handle TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Character',
      description TEXT NOT NULL DEFAULT '',
      prompt_traits TEXT NOT NULL DEFAULT '',
      voice_id TEXT,
      refs_json TEXT NOT NULL DEFAULT '[]',
      accent TEXT NOT NULL DEFAULT '#8b5cf6',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS brand_kits (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      colors_json TEXT NOT NULL DEFAULT '[]',
      fonts_json TEXT NOT NULL DEFAULT '{}',
      logos_json TEXT NOT NULL DEFAULT '[]',
      motion_notes TEXT NOT NULL DEFAULT '',
      mascot_notes TEXT NOT NULL DEFAULT '',
      voice_tone TEXT NOT NULL DEFAULT '',
      selected INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS voice_productions (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      title TEXT NOT NULL,
      voice_id TEXT NOT NULL DEFAULT 'aria-studio',
      style_preset TEXT NOT NULL DEFAULT 'clean',
      script_json TEXT NOT NULL DEFAULT '[]',
      lexicon_json TEXT NOT NULL DEFAULT '[]',
      takes_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS voice_clones (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      accent TEXT NOT NULL DEFAULT 'Custom',
      style TEXT NOT NULL DEFAULT '',
      sample_path TEXT,
      provider TEXT NOT NULL DEFAULT 'Local',
      favorite INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS library_elements (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'asset',
      tags_json TEXT NOT NULL DEFAULT '[]',
      url TEXT NOT NULL DEFAULT '',
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS widgets (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      thread_id TEXT,
      title TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'custom-html',
      code TEXT NOT NULL DEFAULT '',
      props_json TEXT NOT NULL DEFAULT '{}',
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS miniflows (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      thread_id TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      template_category TEXT NOT NULL DEFAULT 'custom',
      steps_json TEXT NOT NULL DEFAULT '[]',
      revision INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS miniflow_runs (
      id TEXT PRIMARY KEY,
      flow_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      steps_state_json TEXT NOT NULL DEFAULT '[]',
      started_at TEXT NOT NULL,
      finished_at TEXT
    );

    CREATE TABLE IF NOT EXISTS scheduled_tasks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      prompt TEXT NOT NULL,
      cron_expr TEXT NOT NULL DEFAULT '0 9 * * *',
      schedule_label TEXT NOT NULL DEFAULT 'Every day at 9:00 AM',
      model TEXT NOT NULL DEFAULT 'claude-sonnet-4-6',
      enabled INTEGER NOT NULL DEFAULT 1,
      last_run_at TEXT,
      last_status TEXT,
      next_run_at TEXT,
      runs_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS skills (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      content TEXT NOT NULL,
      bundled INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mcp_servers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      transport TEXT NOT NULL DEFAULT 'stdio',
      command TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL DEFAULT '',
      env_json TEXT NOT NULL DEFAULT '{}',
      enabled INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'configured',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_connectors (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      base_url TEXT NOT NULL,
      docs_url TEXT NOT NULL DEFAULT '',
      auth_header TEXT NOT NULL DEFAULT 'Authorization',
      secret_masked TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'ready',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      thread_id TEXT,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'running',
      progress INTEGER NOT NULL DEFAULT 0,
      result_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS collaboration_tasks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      requester_thread_id TEXT NOT NULL,
      executor_thread_id TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS usage_events (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      thread_id TEXT,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      modality TEXT NOT NULL DEFAULT 'chat',
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      estimated_cost REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_themes (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      appearance TEXT NOT NULL DEFAULT 'dark',
      colors_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      species_id TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'egg',
      xp INTEGER NOT NULL DEFAULT 0,
      mood TEXT NOT NULL DEFAULT 'curious',
      active INTEGER NOT NULL DEFAULT 1,
      hatched_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pairing_tokens (
      id TEXT PRIMARY KEY,
      token TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL DEFAULT 'Phone Remote',
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      revoked_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_threads_project ON threads(project_id, updated_at);
    CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(thread_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_deliverables_project ON deliverables(project_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_comments_file ON video_review_comments(project_id, file_path);
    CREATE INDEX IF NOT EXISTS idx_usage_created ON usage_events(created_at);
  `);

  const safeMigrations = [
    `ALTER TABLE threads ADD COLUMN cli_session_id TEXT`,
    `ALTER TABLE threads ADD COLUMN cli_provider TEXT`,
    `ALTER TABLE threads ADD COLUMN parent_thread_id TEXT`,
    `ALTER TABLE threads ADD COLUMN delegated_by_model TEXT`,
    `ALTER TABLE threads ADD COLUMN handoff_history_json TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE mcp_servers ADD COLUMN args_json TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE mcp_servers ADD COLUMN headers_json TEXT NOT NULL DEFAULT '{}'`,
    `ALTER TABLE mcp_servers ADD COLUMN cwd TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE mcp_servers ADD COLUMN source TEXT NOT NULL DEFAULT 'arkos'`,
    `ALTER TABLE mcp_servers ADD COLUMN tools_json TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE mcp_servers ADD COLUMN last_error TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE mcp_servers ADD COLUMN last_checked_at TEXT`,
    `CREATE TABLE IF NOT EXISTS prompt_stashes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      project_id TEXT,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS cli_profiles (
      id TEXT PRIMARY KEY,
      provider_id TEXT NOT NULL,
      label TEXT NOT NULL,
      binary_path TEXT NOT NULL DEFAULT '',
      home_dir TEXT NOT NULL DEFAULT '',
      launch_args TEXT NOT NULL DEFAULT '',
      env_json TEXT NOT NULL DEFAULT '{}',
      is_default INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS installed_drops (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      kind TEXT NOT NULL,
      category TEXT NOT NULL,
      version TEXT NOT NULL DEFAULT '1.0.0',
      source TEXT NOT NULL DEFAULT 'open-source',
      skill_id TEXT,
      flow_id TEXT,
      composer_prompt TEXT NOT NULL DEFAULT '',
      bundle_path TEXT NOT NULL DEFAULT '',
      installed_at TEXT NOT NULL
    )`,
    `UPDATE projects SET title = 'ArkOS Demo' WHERE title = 'ArkOS Studio Demo'`,
    `UPDATE threads SET title = 'Welcome to ArkOS' WHERE title = 'Welcome to ArkOS Studio'`,
    `UPDATE brand_kits SET name = 'ArkOS' WHERE name = 'ArkOS Studio'`,
  ];
  for (const sql of safeMigrations) {
    try { db.exec(sql); } catch {}
  }

  seedInitialData();
}

export function getSetting<T>(key: string, fallback: T): T {
  const row = db.prepare(`SELECT value_json FROM settings WHERE key = ?`).get(key) as { value_json: string } | undefined;
  if (!row) return fallback;
  try {
    return JSON.parse(row.value_json) as T;
  } catch {
    return fallback;
  }
}

export function setSetting(key: string, value: unknown): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run(key, JSON.stringify(value), now);
}

function seedInitialData(): void {
  const now = new Date().toISOString();

  // 1. Seed all 66 bundled Voyager skills if missing
  const insertSkill = db.prepare(
    `INSERT OR IGNORE INTO skills (id, name, category, description, content, bundled, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const s of BUNDLED_SKILLS) {
    insertSkill.run(s.id, s.name, s.category, s.description, s.content, s.bundled ? 1 : 0, s.enabled ? 1 : 0, now, now);
  }

  // 2. Seed default settings if missing
  const defaultSettings: Record<string, unknown> = {
    themeId: "default-white",
    appearance: "light",
    reducedMotion: false,
    builtinEngines: { motion: true, video: true, design: true, music: true },
    watchedGuides: { "get-started": true },
    transcriptTextSize: "medium",
    sidebarGrouping: "project",
    defaultModel: "claude-sonnet-4-6",
    defaultProvider: "auto",
    defaultRuntimeMode: "full-access",
    defaultEffort: "medium",
    autoSettleThreads: false,
    conversationCollaboration: true,
    learningEnabled: true,
    soundNotifications: true,
    creativeMotionTool: "hyperframes",
    creativeEditingTool: "arkos-video",
    creative3dTool: "blender",
    creativeDesignTool: "arkos-design",
    creativeSlidesTool: "arkos-design",
    creativeAudioTool: "arkos-daw",
    creativeGamingTool: "threejs",
    creativeAspectRatios: ["9:16", "16:9", "1:1"],
    creativeVoiceEngine: "elevenlabs",
    creativeDefaultVoice: "aria-studio",
    creativeDeliveryFolder: "exports",
    creativeRenderMinutesLimit: 30,
    creativeGenerationCreditLimit: 50,
    voiceFixDenoise: true,
    voiceFixTargetLufs: -16,
    voiceFixTruePeak: -1.5,
    sourceControlAutoFetch: true,
    sourceControlDefaultMerge: "squash",
    privacyTelemetry: false,
    privacyLocalOnlyHistory: true,
    permissionsAutoApproveRead: true,
    permissionsConfirmDestructive: true,
    permissionsAllowShell: true,
    labsMiniFlowsGraph: true,
    labsCompanionPet: true,
    labsCanvasGenerators: true,
    labsLivePreviewPicker: true,
    labsMultiChatCollab: true,
    labsPhoneRemote: true,
    welcomeCompleted: true,
    keybindings: DEFAULT_KEYBINDINGS,
  };
  for (const [k, v] of Object.entries(defaultSettings)) {
    const exists = db.prepare(`SELECT 1 FROM settings WHERE key = ?`).get(k);
    if (!exists) setSetting(k, v);
  }
  // Ensure clean white Voyager theme default for fresh desktop upgrade
  if (!db.prepare(`SELECT 1 FROM settings WHERE key = 'whiteDefaultMigrated'`).get()) {
    setSetting("themeId", "default-white");
    setSetting("appearance", "light");
    setSetting("whiteDefaultMigrated", true);
  }

  // 3. Seed starter Brand Kit if empty
  const brandCount = (db.prepare(`SELECT COUNT(*) AS c FROM brand_kits`).get() as { c: number }).c;
  let defaultBrandId = "brand-arkos-studio";
  if (brandCount === 0) {
    db.prepare(
      `INSERT INTO brand_kits (id, name, tagline, website, colors_json, fonts_json, logos_json, motion_notes, mascot_notes, voice_tone, selected, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      defaultBrandId,
      "ArkOS",
      "AI operating system without boundaries",
      "https://arkos.local",
      JSON.stringify([
        { name: "Cosmos Indigo", hex: "#2d1f6b", role: "primary" },
        { name: "Solar Gold", hex: "#e0a458", role: "accent" },
        { name: "Nebula Pink", hex: "#d9468f", role: "highlight" },
        { name: "Obsidian Ink", hex: "#141118", role: "background" },
        { name: "Cloud Paper", hex: "#f7f5fb", role: "surface" },
      ]),
      JSON.stringify({ display: "Instrument Serif", body: "Inter", mono: "IBM Plex Mono" }),
      JSON.stringify([]),
      "Spring-pop headlines at 24fps, crisp 6-frame wipes, zero muddy crossfades.",
      "Nova Fox companion emblem in clay 3D aesthetic.",
      "Confident, crisp, zero fluff, creator-first.",
      now,
      now
    );
  }

  // 4. Seed starter Project + Workspace files + Starter Thread + Canvas + Flow + Cast + Voice Production if empty
  const projCount = (db.prepare(`SELECT COUNT(*) AS c FROM projects`).get() as { c: number }).c;
  if (projCount === 0) {
    const projectId = "proj-starter-studio";
    const workspaceRoot = path.join(WORKSPACES_DIR, "arkos-studio-demo");
    fs.mkdirSync(path.join(workspaceRoot, "scripts"), { recursive: true });
    fs.mkdirSync(path.join(workspaceRoot, "exports"), { recursive: true });
    fs.mkdirSync(path.join(workspaceRoot, "scenes"), { recursive: true });

    // Create sample files inside the isolated demo project
    const sampleFiles: Record<string, string> = {
      "README.md": `# ArkOS Demo\n\nWelcome to your isolated **ArkOS** workspace.\n\n- Edit scripts, code, and creative documents right in the Files panel\n- Open \`.vcanvas\`, \`.vvideo\`, \`.vdesign\`, and \`.vdaw\` files natively\n- Chain multi-step generations in **Flows**\n- Review cuts frame-by-frame in **Video Review**\n- Configure your AI provider keys in **Settings -> Connections** (stored strictly in \`.env\`)\n`,
      "scripts/launch-hook.md": `# Launch Reel Script (9:16 · 24fps)\n\n## Beat 1 (0:00 - 0:03) — Scroll-Stop Hook\n"What if your entire video studio, timeline, canvas, and AI pipeline lived in one local workspace?"\n\n## Beat 2 (0:03 - 0:10) — Live Proof\nShow infinite canvas moodboard snapping into a 4-track timeline with live voiceover takes.\n\n## Beat 3 (0:10 - 0:15) — CTA\n"Built for speed. Ready for your custom workflows. Welcome to ArkOS."\n`,
      "scenes/demo.vvideo": JSON.stringify({
        version: 1,
        title: "Launch Reel Cut v1",
        fps: 24,
        width: 1080,
        height: 1920,
        duration: 15,
        tracks: [
          { id: "v1", name: "Video 1", type: "video", muted: false, clips: [
            { id: "c1", label: "Hook Intro Card", start: 0, duration: 3.5, color: "#7c3aed", text: "ONE STUDIO. ZERO LIMITS." },
            { id: "c2", label: "Canvas Showcase", start: 3.5, duration: 6.0, color: "#2563eb", text: "INFINITE CANVAS + MINI-FLOWS" },
            { id: "c3", label: "End Card CTA", start: 9.5, duration: 5.5, color: "#db2777", text: "ARKOS" },
          ]},
          { id: "t1", name: "Captions", type: "text", muted: false, clips: [
            { id: "k1", label: "Hook Caption", start: 0.2, duration: 3.0, color: "#e0a458", text: "YOUR ENTIRE AI STUDIO" },
            { id: "k2", label: "Feature Caption", start: 4.0, duration: 5.0, color: "#e0a458", text: "TIMELINE · CANVAS · VOICE · FLOWS" },
          ]},
          { id: "a1", name: "Voiceover", type: "audio", muted: false, clips: [
            { id: "a1c", label: "Aria VO Take 1", start: 0, duration: 14.5, color: "#10b981", text: "Studio VO (-16 LUFS)" },
          ]},
        ],
      }, null, 2),
      "scenes/poster.vdesign": JSON.stringify({
        version: 1,
        title: "ArkOS Hero Card",
        width: 1080,
        height: 1080,
        background: "#161124",
        layers: [
          { id: "l1", type: "rect", name: "Nebula Glow", x: 120, y: 120, w: 840, h: 840, fill: "#2e1b5b", radius: 48, opacity: 0.85 },
          { id: "l2", type: "circle", name: "Solar Accent", x: 700, y: 180, w: 220, h: 220, fill: "#e0a458", opacity: 0.9 },
          { id: "l3", type: "text", name: "Headline", x: 180, y: 420, w: 720, h: 120, text: "ARKOS", fontSize: 96, fill: "#ffffff", fontWeight: 700 },
          { id: "l4", type: "text", name: "Subhead", x: 185, y: 550, w: 700, h: 60, text: "Creative AI Production Workspace", fontSize: 34, fill: "#d8b4fe", fontWeight: 500 },
        ],
      }, null, 2),
      "scenes/theme-beat.vdaw": JSON.stringify({
        version: 1,
        title: "Studio Pulse 120 BPM",
        bpm: 120,
        steps: 16,
        tracks: [
          { id: "kick", name: "Kick", instrument: "kick", volume: 0.85, muted: false, color: "#f43f5e", pattern: [1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0] },
          { id: "snare", name: "Snare", instrument: "snare", volume: 0.7, muted: false, color: "#f59e0b", pattern: [0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0] },
          { id: "hat", name: "Hi-Hat", instrument: "hat", volume: 0.55, muted: false, color: "#38bdf8", pattern: [1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,1] },
          { id: "synth", name: "Pluck Synth", instrument: "synth", volume: 0.65, muted: false, color: "#a855f7", pattern: [1,0,0,1,0,0,1,0,0,1,0,0,1,0,1,0], notes: [261.6, 329.6, 392.0, 523.25] },
        ],
      }, null, 2),
      "scenes/preview-demo.html": `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>ArkOS Live Preview Demo</title>
  <style>
    body { margin:0; min-height:100vh; display:grid; place-items:center; background:radial-gradient(circle at 30% 20%, #3b1d7a, #0e0a1a 70%); color:#fff; font-family:system-ui,sans-serif; }
    .card { padding:36px 44px; border-radius:24px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); backdrop-filter:blur(16px); text-align:center; max-width:440px; }
    h1 { margin:0 0 10px; font-size:32px; letter-spacing:-0.02em; }
    p { margin:0 0 22px; color:#cfc7e8; line-height:1.5; }
    button { background:#e0a458; color:#141118; border:0; padding:12px 22px; border-radius:999px; font-weight:700; cursor:pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>ArkOS Preview</h1>
    <p>Live interactive workspace preview with device emulation, color-scheme toggle, and DOM Element Picker.</p>
    <button onclick="this.textContent='Picked & Interactive ✓'">Test Interactive Control</button>
  </div>
</body>
</html>`,
    };
    for (const [rel, content] of Object.entries(sampleFiles)) {
      const full = path.join(workspaceRoot, rel);
      if (!fs.existsSync(full)) fs.writeFileSync(full, content, "utf-8");
    }

    db.prepare(
      `INSERT INTO projects (id, title, slug, workspace_root, icon, color, default_model, brief, brand_kit_id, scripts_json, pinned, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      projectId,
      "ArkOS Demo",
      "arkos-demo",
      workspaceRoot,
      "sparkles",
      "#c026d3",
      "claude-sonnet-4-6",
      "Starter project showcasing ArkOS: threaded AI chat, Files/Code/Diff, Live Preview, Infinite Canvas (.vcanvas), Timeline Video (.vvideo), Design Artboard (.vdesign), Music DAW (.vdaw), Voice, Cast, Mini-Flows, and 66 Skills.",
      defaultBrandId,
      JSON.stringify([
        { name: "List workspace files", command: "dir" },
        { name: "Check FFmpeg", command: "ffmpeg -version" },
      ]),
      now,
      now
    );

    // Starter thread with real interactive Clip Review & Proposed Plan examples
    const threadId = "thread-welcome-studio";
    db.prepare(
      `INSERT INTO threads (id, project_id, title, model, provider, runtime_mode, effort, status, pinned_at, latest_excerpt, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, ?)`
    ).run(
      threadId,
      projectId,
      "Welcome to ArkOS",
      "claude-sonnet-4-6",
      "auto",
      "full-access",
      "medium",
      now,
      "Your ArkOS workspace is ready.",
      now,
      now
    );

    db.prepare(
      `INSERT INTO messages (id, thread_id, turn_id, role, content, reasoning, attachments_json, tool_calls_json, widgets_json, model, token_usage_json, created_at, updated_at)
       VALUES (?, ?, ?, 'assistant', ?, ?, '[]', ?, ?, 'arkos-studio', '{}', ?, ?)`
    ).run(
      uuid(),
      threadId,
      "turn-init",
      `Welcome to **ArkOS** — your local-first desktop AI operating system.\n\nEverything is live and ready to explore:\n- **Right Dock (16 surfaces):** Open **Files**, **Canvas (.vcanvas)**, **Voice**, **Cast**, **Flows**, **Diff**, **Live Preview**, **Assets**, **Plan**, **Lineage**, or **Side Chat** from the top bar.\n- **Native Editors:** Click \`scenes/demo.vvideo\`, \`scenes/poster.vdesign\`, or \`scenes/theme-beat.vdaw\` in **Files** to edit timelines, designs, and beats directly.\n- **Connect Any AI Subscription or API:** Open **Apps & Models → MCP & CLI** to use your local Claude Code, Codex, Gemini, and Ollama CLIs, or drop API keys into **Settings → Connections**.\n\nTry typing a prompt below, using \`@\` to mention files or cast members, \`$\` to invoke any of the **66 bundled skills**, or clicking the **Clip Review** card below:`,
      "Verified isolated SQLite store, seeded 66 creative skills, 9 OKLCH themes, sample .vvideo/.vdesign/.vdaw/.vcanvas documents, and default Brand Kit.",
      JSON.stringify([
        { id: "tc-1", name: "workspace.init", status: "completed", summary: "Mounted isolated workspace arkos-studio-demo (6 files)" },
        { id: "tc-2", name: "skills.load", status: "completed", summary: "Loaded 66 bundled studio skills + custom extension hooks" },
      ]),
      JSON.stringify([
        {
          id: "w-clip-1",
          type: "clip-review",
          title: "Launch Hook Takes — Quick Review",
          items: [
            { id: "take-a", label: "Take A · Studio Rim Light", duration: "0:05", score: "96% match", verdict: "keep", accent: "#7c3aed", notes: "Sharp eye contact, clean -16 LUFS audio" },
            { id: "take-b", label: "Take B · Handheld Zoom", duration: "0:05", score: "89% match", verdict: "refine", accent: "#2563eb", notes: "Tighten caption entrance by 4 frames" },
            { id: "take-c", label: "Take C · Wide Angle", duration: "0:06", score: "74% match", verdict: "drop", accent: "#db2777", notes: "Hook starts 0.8s late" },
          ],
        },
      ]),
      now,
      now
    );

    // Starter Proposed Plan
    db.prepare(
      `INSERT INTO proposed_plans (id, thread_id, title, markdown, steps_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'proposed', ?, ?)`
    ).run(
      "plan-starter-1",
      threadId,
      "Phase 1 → Phase 2 Production Pipeline",
      "1. Explore ArkOS surfaces (Chat, Files, Canvas, Video, Design, DAW, Voice, Cast, Flows)\n2. Connect your CLI subscriptions or API keys in **Apps & Models**\n3. Plug your custom workflows & templates into **Flows** and **Skills**",
      JSON.stringify([
        { id: "s1", label: "Explore 9 themes & studio panels", done: true },
        { id: "s2", label: "Connect preferred LLM / Media providers in .env", done: false },
        { id: "s3", label: "Add custom workflows & templates in Flows", done: false },
      ]),
      now,
      now
    );

    // Starter Canvas Board (.vcanvas)
    db.prepare(
      `INSERT INTO canvas_boards (id, project_id, title, document_json, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`
    ).run(
      "canvas-starter-1",
      projectId,
      "Launch Campaign Moodboard",
      JSON.stringify({
        viewport: { x: 0, y: 0, zoom: 1 },
        nodes: [
          { id: "n1", type: "note", x: 36, y: 48, w: 260, h: 170, title: "Visual Direction", body: "Deep cosmos indigo + solar gold accents. Crisp 24fps spring-pop typography, bold UGC pacing.", color: "#3b1d7a" },
          { id: "n2", type: "generator", x: 330, y: 48, w: 300, h: 220, title: "Hero Keyframe Generator", modality: "image", model: "nano-banana-2.1", prompt: "Minimalist cinematic creator desk with floating holographic timeline, warm solar rim light, 35mm film grain", status: "idle", outputUrl: null },
          { id: "n3", type: "card", x: 36, y: 260, w: 260, h: 150, title: "Hook Beat 01", body: "0:00–0:03 · Scroll-stop question + kinetic badge reveal", color: "#1e3a5f", kept: true },
          { id: "n4", type: "card", x: 330, y: 440, w: 300, h: 150, title: "Audio Spec", body: "-16.0 LUFS · True peak ≤ -1.5 dBTP · Zero mute holes", color: "#134e4a", kept: true },
        ],
        strokes: [],
        comments: [
          { id: "cm1", x: 650, y: 56, author: "Director", text: "Keep lighting warm on the hero frame!", resolved: false },
        ],
      }),
      now,
      now
    );

    // Starter Cast Member
    db.prepare(
      `INSERT INTO cast_members (id, project_id, name, handle, role, description, prompt_traits, voice_id, refs_json, accent, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?)`
    ).run(
      "cast-starter-1",
      projectId,
      "Maya Chen",
      "maya",
      "Lead Presenter",
      "Energetic studio creator & tech host for product demos and vertical ads.",
      "mid-20s East Asian woman, warm confident smile, matte charcoal hoodie, studio softbox key light + subtle violet rim light, natural skin texture, 35mm lens",
      "aria-studio",
      "#ec4899",
      now,
      now
    );

    // Starter Voice Production
    db.prepare(
      `INSERT INTO voice_productions (id, project_id, title, voice_id, style_preset, script_json, lexicon_json, takes_json, created_at, updated_at)
       VALUES (?, ?, ?, 'aria-studio', 'clean', ?, ?, '[]', ?, ?)`
    ).run(
      "voice-prod-1",
      projectId,
      "Launch Reel Narration",
      JSON.stringify([
        { id: "vl1", speaker: "Maya", text: "What if your entire video studio, canvas, and AI pipeline lived in one workspace?", pauseMs: 250, style: "clean" },
        { id: "vl2", speaker: "Maya", text: "Meet ArkOS — built for speed, creative control, and custom workflows.", pauseMs: 300, style: "clean" },
      ]),
      JSON.stringify([
        { id: "lx1", term: "ArkOS", pronunciation: "Ark-Voy-ij" },
        { id: "lx2", term: "LUFS", pronunciation: "luffs" },
      ]),
      now,
      now
    );

    // Starter Mini-Flow
    db.prepare(
      `INSERT INTO miniflows (id, project_id, thread_id, title, description, template_category, steps_json, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'video-ad', ?, 1, ?, ?)`
    ).run(
      "flow-starter-1",
      projectId,
      threadId,
      "AI Ad Production Mini-Flow",
      "Chain Hook Script → Hero Keyframe → Human Review Gate → Video Generation → Voiceover Mix → Final Deliverable.",
      JSON.stringify([
        { id: "st1", name: "Hook & Shot Script", kind: "prompt", model: "claude-sonnet-4-6", prompt: "Write a 3-beat 15s vertical ad script with visual cues.", x: 40, y: 80, dependsOn: [] },
        { id: "st2", name: "Generate Hero Keyframe", kind: "image", model: "nano-banana-2.1", prompt: "Cinematic 9:16 studio presenter frame with @maya, sharp softbox lighting.", x: 320, y: 80, dependsOn: ["st1"] },
        { id: "st3", name: "Clip / Frame Review Gate", kind: "review", model: "human", prompt: "Approve framing, lighting, and brand palette before video generation.", x: 600, y: 80, dependsOn: ["st2"] },
        { id: "st4", name: "Animate Shot (I2V)", kind: "video", model: "minimax-h3-dual", prompt: "Animate approved keyframe with natural presenter motion and lip-sync.", x: 880, y: 40, dependsOn: ["st3"] },
        { id: "st5", name: "Voiceover & Loudness Mix", kind: "voice", model: "eleven-v3", prompt: "Render Aria studio voiceover leveled to -16 LUFS.", x: 880, y: 200, dependsOn: ["st1"] },
        { id: "st6", name: "Assemble Final MP4", kind: "ffmpeg", model: "ffmpeg", prompt: "Mux video + leveled voiceover + captions into exports/final.mp4.", x: 1160, y: 120, dependsOn: ["st4", "st5"] },
      ]),
      now,
      now
    );

    // Starter Routine
    db.prepare(
      `INSERT INTO scheduled_tasks (id, project_id, title, prompt, cron_expr, schedule_label, model, enabled, runs_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, '0 9 * * 1', 'Every Monday at 9:00 AM', 'claude-sonnet-4-6', 0, '[]', ?, ?)`
    ).run(
      "routine-starter-1",
      projectId,
      "Weekly Creative Asset Audit",
      "Scan exports/ and scenes/ for finished deliverables, verify naming and audio specs, and post a short summary.",
      now,
      now
    );

    // Starter Widget
    db.prepare(
      `INSERT INTO widgets (id, project_id, thread_id, title, kind, code, props_json, pinned, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'before-after', '', ?, 1, ?, ?)`
    ).run(
      "widget-starter-1",
      projectId,
      threadId,
      "Color Grade Before / After",
      JSON.stringify({ beforeLabel: "Raw Log", afterLabel: "Studio Print LUT", split: 52 }),
      now,
      now
    );

    // Starter Companion Pet
    db.prepare(
      `INSERT INTO pets (id, name, species_id, stage, xp, mood, active, created_at)
       VALUES (?, ?, ?, 'egg', 40, 'curious', 1, ?)`
    ).run("pet-primary", "Nova", PET_SPECIES[0].id, now);

    // Starter Voice Clones bank
    const insClone = db.prepare(
      `INSERT OR IGNORE INTO voice_clones (id, name, accent, style, provider, favorite, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const v of STOCK_VOICES) {
      insClone.run(v.id, v.name, v.accent, v.style, v.provider, v.favorite ? 1 : 0, now);
    }

    // Starter MCP Server example
    db.prepare(
      `INSERT OR IGNORE INTO mcp_servers (id, name, transport, command, url, enabled, status, created_at)
       VALUES ('mcp-comfy', 'ComfyUI Bridge', 'http', '', 'http://127.0.0.1:8188', 1, 'ready', ?)`
    ).run(now);
  }
}

export { CREATIVE_APP_CONNECTORS };
