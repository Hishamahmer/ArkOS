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
    `CREATE TABLE IF NOT EXISTS slack_channels (
      channel_id TEXT PRIMARY KEY,
      channel_name TEXT NOT NULL DEFAULT '',
      project_id TEXT NOT NULL,
      role_persona TEXT NOT NULL DEFAULT 'creative-team',
      trigger_mode TEXT NOT NULL DEFAULT 'mention',
      auto_post_deliverables INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS slack_thread_links (
      slack_key TEXT PRIMARY KEY,
      channel_id TEXT NOT NULL,
      thread_ts TEXT NOT NULL,
      arkos_thread_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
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

  // 4. Create one empty workspace on first launch.
  const projCount = (db.prepare(`SELECT COUNT(*) AS c FROM projects`).get() as { c: number }).c;
  if (projCount === 0) {
    const projectId = "proj-starter-studio";
    const workspaceRoot = path.join(WORKSPACES_DIR, "arkos-studio-demo");
    // Start empty. Editors create files only when the creator asks.
    fs.mkdirSync(workspaceRoot, { recursive: true });

    db.prepare(
      `INSERT INTO projects (id, title, slug, workspace_root, icon, color, default_model, brief, brand_kit_id, scripts_json, pinned, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      projectId,
      "My workspace",
      "arkos-demo",
      workspaceRoot,
      "sparkles",
      "#c026d3",
      "claude-sonnet-4-6",
      "",
      null,
      "[]",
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
