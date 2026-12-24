import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Support running from dev src/, compiled dist/, or inside packaged Electron resources!
export const APP_ROOT = process.env.ARKOS_APP_ROOT
  ? path.resolve(process.env.ARKOS_APP_ROOT)
  : path.resolve(__dirname, "..", "..");

export const DATA_DIR = process.env.ARKOS_DATA_DIR
  ? path.resolve(APP_ROOT, process.env.ARKOS_DATA_DIR)
  : path.join(APP_ROOT, ".arkos-data");

export const ENV_PATH = process.env.ARKOS_ENV_PATH
  ? path.resolve(process.env.ARKOS_ENV_PATH)
  : path.join(APP_ROOT, ".env");

if (fs.existsSync(ENV_PATH)) {
  dotenv.config({ path: ENV_PATH });
}

// The installed app runs this server inside its window's own program, which works as Node only while this is set. Left in the environment it would
// also turn every other program of that kind into a bare Node: an editor opened from ArkOS would never show a window. So it is given where it is needed.
delete process.env.ELECTRON_RUN_AS_NODE;
export const AS_NODE: Record<string, string> = process.versions.electron ? { ELECTRON_RUN_AS_NODE: "1" } : {};

export const PORT = Number(process.env.ARKOS_PORT || "4780");
export const HOST = process.env.ARKOS_HOST || "127.0.0.1";
export const DB_PATH = path.join(DATA_DIR, "arkos.db");
export const STORAGE_DIR = path.join(DATA_DIR, "storage");
export const WORKSPACES_DIR = process.env.ARKOS_DEFAULT_WORKSPACE_DIR
  ? path.resolve(APP_ROOT, process.env.ARKOS_DEFAULT_WORKSPACE_DIR)
  : path.join(DATA_DIR, "workspaces");
export const UPLOADS_DIR = path.join(STORAGE_DIR, "uploads");
export const GENERATED_DIR = path.join(STORAGE_DIR, "generated");
export const RENDERS_DIR = path.join(STORAGE_DIR, "renders");
export const CUSTOM_SKILLS_DIR = path.join(DATA_DIR, "skills");
export const WEB_DIST_DIR = process.env.ARKOS_WEB_DIST
  ? path.resolve(process.env.ARKOS_WEB_DIST)
  : path.join(APP_ROOT, "web", "dist");

for (const dir of [DATA_DIR, STORAGE_DIR, WORKSPACES_DIR, UPLOADS_DIR, GENERATED_DIR, RENDERS_DIR, CUSTOM_SKILLS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

// The model a new chat starts with until a person picks another.
export const DEFAULT_MODEL = "claude-opus-5-6";

export const ENV_PROVIDER_KEYS = [
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "OPENROUTER_API_KEY",
  "XAI_API_KEY",
  "HUGGINGFACE_API_KEY",
  "FAL_API_KEY",
  "ELEVENLABS_API_KEY",
  "RUNWAY_API_KEY",
  "FISHAUDIO_API_KEY",
  "INWORLD_API_KEY",
  "HIGGSFIELD_API_KEY",
  "BYTEPLUS_API_KEY",
  "SUME_API_KEY",
  "OLLAMA_URL",
  "COMFYUI_URL",
  "COLAB_GPU_URL",
  "FIGMA_API_KEY",
  "FRAMEIO_API_KEY",
  "FREESOUND_API_KEY",
  "NOTION_API_KEY",
  "AIRTABLE_API_KEY",
  "GOOGLE_DRIVE_TOKEN",
  "DROPBOX_TOKEN",
  "BOX_TOKEN",
  "ONEDRIVE_TOKEN",
] as const;

export type ProviderEnvKey = (typeof ENV_PROVIDER_KEYS)[number];

export function readEnvStatus(): Record<string, { configured: boolean; masked: string; isUrl: boolean }> {
  const out: Record<string, { configured: boolean; masked: string; isUrl: boolean }> = {};
  for (const key of ENV_PROVIDER_KEYS) {
    const val = (process.env[key] || "").trim();
    const isUrl = key.endsWith("_URL");
    out[key] = {
      configured: val.length > 0,
      masked: isUrl ? val : val.length > 8 ? `${val.slice(0, 4)}••••${val.slice(-4)}` : val.length > 0 ? "••••••••" : "",
      isUrl,
    };
  }
  return out;
}

export function updateIsolatedEnvKey(key: string, value: string): void {
  if (!(ENV_PROVIDER_KEYS as readonly string[]).includes(key)) {
    throw new Error(`Unsupported environment key: ${key}`);
  }
  const clean = value.replace(/[\r\n]/g, "").trim();
  process.env[key] = clean;

  fs.mkdirSync(path.dirname(ENV_PATH), { recursive: true });
  let lines: string[] = [];
  if (fs.existsSync(ENV_PATH)) {
    lines = fs.readFileSync(ENV_PATH, "utf-8").split(/\r?\n/);
  }
  let found = false;
  const updated = lines.map((line) => {
    if (line.startsWith(`${key}=`)) {
      found = true;
      return `${key}=${clean}`;
    }
    return line;
  });
  if (!found) {
    updated.push(`${key}=${clean}`);
  }
  fs.writeFileSync(ENV_PATH, updated.join("\n"), "utf-8");
}

export function safeResolveInside(root: string, relPath: string): string {
  const normalizedRoot = path.resolve(root);
  const candidate = path.resolve(normalizedRoot, relPath || ".");
  const rel = path.relative(normalizedRoot, candidate);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Path escapes project workspace root");
  }
  return candidate;
}
