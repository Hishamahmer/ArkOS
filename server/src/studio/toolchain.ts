// What the studio tools need on this PC: Python with three packages, ffmpeg, and the HyperFrames version the kits are built for.
// ArkOS uses what is already there. Anything missing goes into its own data folder, at the first production that needs it (loop.ts).
import fs from "node:fs";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { APP_ROOT, DATA_DIR, ENV_PROVIDER_KEYS, WEB_DIST_DIR } from "../config.js";
import { findExecutable } from "../findExecutable.js";
import { cliHome, detectCliRuntimes } from "../providers/cliRuntime.js";

const exec = promisify(execFile);
const win = process.platform === "win32";
const OWN = path.join(DATA_DIR, "tools");
const OWN_PYTHON = path.join(OWN, "python", ...(win ? ["Scripts", "python.exe"] : ["bin", "python"]));
export const STUDIO_DIR = path.join(APP_ROOT, "resources", "template-studio", "studio");
export const STUDIO_ENTRY = path.join(STUDIO_DIR, "tools", "studio.py");

export type StudioProfile = { builder?: string; base?: unknown; fps?: number; size?: [number, number]; fixed_size?: boolean; seconds?: [number, number]; guides?: string[]; level?: string };
export function studioConfig(): { hyperframes: string; recipes: Record<string, StudioProfile> } {
  return JSON.parse(fs.readFileSync(path.join(STUDIO_DIR, "studio.json"), "utf8"));
}

export interface Toolchain {
  python: string | null;
  /** The Python that can speak with Kokoro, the free voice. Often the same one. A film without a voice doesn't need it. */
  voice: string | null;
  hyperframes: string | null;
  ffmpeg: string | null;
  version: string;
  missing: Array<{ id: "python" | "packages" | "voice" | "hyperframes" | "ffmpeg"; text: string }>;
}

function hyperframesIn(root: string, version: string): string | null {
  try {
    const dir = path.join(root, "node_modules", "hyperframes");
    const p = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")) as { version?: string; bin?: string | Record<string, string> };
    const file = path.join(dir, (typeof p.bin === "string" ? p.bin : p.bin?.hyperframes) || "bin/hyperframes.mjs");
    return p.version === version && fs.existsSync(file) ? file : null;
  } catch {
    return null;
  }
}

function findHyperframes(version: string): string | null {
  if (process.env.ARKOS_HYPERFRAMES && fs.existsSync(process.env.ARKOS_HYPERFRAMES)) return process.env.ARKOS_HYPERFRAMES;
  const own = hyperframesIn(OWN, version);
  if (own) return own;
  // npx keeps every version it ever ran in its cache.
  const cache = path.join(process.env.npm_config_cache || path.join(process.env.LOCALAPPDATA || process.env.HOME || "", win ? "npm-cache" : ".npm"), "_npx");
  try {
    for (const name of fs.readdirSync(cache)) {
      const hit = hyperframesIn(path.join(cache, name), version);
      if (hit) return hit;
    }
  } catch { /* npx was never used here */ }
  return null;
}

async function pythons(): Promise<Array<[string, string[]]>> {
  const out: Array<[string, string[]]> = [];
  for (const own of [process.env.ARKOS_PYTHON, process.env.ARKOS_AUDIT_PYTHON, OWN_PYTHON]) if (own && fs.existsSync(own)) out.push([own, []]);
  const launcher = win ? await findExecutable("py") : null;
  if (launcher) for (const v of ["-3.13", "-3.12", "-3.11", "-3.14", "-3"]) out.push([launcher, [v]]);
  for (const name of ["python3", "python"]) {
    const p = await findExecutable(name);
    if (p) out.push([p, []]);
  }
  return out;
}

async function ask(bin: string, args: string[], code: string, alone = true): Promise<string | null> {
  try {
    const { stdout } = await exec(bin, [...args, ...(alone ? ["-I"] : []), "-c", code], { encoding: "utf8", timeout: 25_000, windowsHide: true });
    return stdout.trim().split(/\r?\n/).pop() || null;
  } catch {
    return null;
  }
}

let known: { at: number; value: Toolchain } | undefined;
let looking: Promise<Toolchain> | undefined;
export function toolchain(force = false): Promise<Toolchain> {
  if (!force && known && Date.now() - known.at < (known.value.missing.length ? 15_000 : 600_000)) return Promise.resolve(known.value);
  looking ??= look().finally(() => { looking = undefined; });
  return looking;
}

let voiceRefused = false;                                                   // it could not be installed: don't try again before every film
async function look(): Promise<Toolchain> {
  const version = studioConfig().hyperframes;
  const [ffmpeg, ffprobe, tries] = await Promise.all([findExecutable("ffmpeg"), findExecutable("ffprobe"), pythons()]);
  let python: string | null = null, voice: string | null = null;
  for (const [bin, args] of tries) {
    python ??= await ask(bin, args, "import sys,numpy,cv2,PIL;print(sys.executable)");
    voice ??= await ask(bin, args, "import sys,importlib.util as u;print(sys.executable if u.find_spec('kokoro_onnx') and u.find_spec('soundfile') else '')", false);
    if (python && voice) break;
  }
  const hyperframes = findHyperframes(version);
  const missing: Toolchain["missing"] = [];
  if (!python) missing.push(tries.length
    ? { id: "packages", text: "Python is here, but without NumPy, Pillow and OpenCV." }
    : { id: "python", text: "Python 3.11 or newer is not installed. Get it from python.org." });
  if (!voice && !voiceRefused) missing.push({ id: "voice", text: "The free voice, Kokoro, is not on this PC yet." });
  if (!hyperframes) missing.push({ id: "hyperframes", text: `HyperFrames ${version}, which turns the page into video, is not on this PC yet.` });
  if (!ffmpeg || !ffprobe) missing.push({ id: "ffmpeg", text: "FFmpeg is not installed, or Windows can't find it. " + (win ? "Open a terminal and run: winget install Gyan.FFmpeg" : "Get it from ffmpeg.org.") });
  const value = { python, voice, hyperframes, ffmpeg, version, missing };
  known = { at: Date.now(), value };
  return value;
}

function logged(bin: string, args: string[], log: (line: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { cwd: OWN, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let tail = "";
    const read = (d: string) => { tail = (tail + d).slice(-1500); for (const line of d.split(/\r?\n/)) if (line.trim()) log(line.trim().slice(0, 200)); };
    p.stdout.setEncoding("utf8").on("data", read);
    p.stderr.setEncoding("utf8").on("data", read);
    p.on("error", reject);
    p.on("close", code => code ? reject(Error(tail.trim().split(/\r?\n/).slice(-3).join(" ").slice(0, 400) || "It stopped with code " + code)) : resolve());
  });
}

/** Put what is missing into ArkOS's own data folder. Nothing on the system is changed. */
let working: Promise<Toolchain> | undefined;
export function setUpTools(log: (line: string) => void): Promise<Toolchain> {
  working ??= (async () => {
    fs.mkdirSync(OWN, { recursive: true });
    const have = await toolchain(true);
    if (!have.hyperframes) {
      log(`Getting HyperFrames ${have.version} ...`);
      const npm = await findExecutable("npm");
      const cli = [process.execPath, npm].filter(Boolean).map(p => path.join(path.dirname(String(p)), "node_modules", "npm", "bin", "npm-cli.js")).find(p => fs.existsSync(p));
      if (!cli) throw Error("npm is missing. Install Node.js from nodejs.org, then try again.");
      const node = /^node/i.test(path.basename(process.execPath)) ? process.execPath : await findExecutable("node");
      if (!node) throw Error("Node.js is missing. Install it from nodejs.org, then try again.");
      await logged(node, [cli, "install", "--prefix", OWN, "--no-audit", "--no-fund", "--loglevel=error", "hyperframes@" + have.version], log);
      const own = hyperframesIn(OWN, have.version);
      if (!own) throw Error("HyperFrames could not be installed.");
      log("Getting the browser that draws the film ...");
      await logged(node, [own, "browser", "ensure"], log);
    }
    if (!have.python || have.missing.some(m => m.id === "voice")) {
      const tries = await pythons();
      let base: string | null = null;
      for (const [bin, args] of tries) {
        base = await ask(bin, args, "import sys;print(sys.executable if sys.version_info>=(3,11) else '')");
        if (base) break;
      }
      if (!base) throw Error("Python 3.11 or newer is missing. Install it from python.org, then try again.");
      log("Making ArkOS's own Python ...");
      if (!fs.existsSync(OWN_PYTHON)) await logged(base, ["-m", "venv", path.join(OWN, "python")], log);
      const pip = (...names: string[]) => logged(OWN_PYTHON, ["-m", "pip", "install", "--disable-pip-version-check", "--only-binary=:all:", ...names], log);
      if (!have.python) await pip("numpy", "pillow", "opencv-python-headless");
      log("Getting the free voice ...");
      if (!have.voice) await pip("kokoro-onnx", "soundfile").catch(err => { voiceRefused = true; log("The free voice could not be added. " + (err as Error).message); });
    }
    return toolchain(true);
  })().finally(() => { working = undefined; });
  return working;
}

/** The environment of one tool call. No API key goes in unless the production was set to use that paid service. */
export async function toolEnv(dir: string, paid: { voice?: boolean; images?: string } = {}): Promise<NodeJS.ProcessEnv> {
  const t = await toolchain();
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of ENV_PROVIDER_KEYS) delete env[key];
  delete env.CLAUDECODE;
  for (const r of await detectCliRuntimes(false)) {
    if (r.id === "codex" && r.path && r.authenticated) env.ARKOS_CODEX = r.path;
    if (r.id === "antigravity" && r.path) env.ARKOS_AGY = r.path;
  }
  const home = cliHome("codex");
  if (home) env.CODEX_HOME = home;
  Object.assign(env, { ARKOS_PRODUCTION: dir, ARKOS_SHOWCASE: path.join(WEB_DIST_DIR, "showcase"), ARKOS_NODE: process.execPath, ARKOS_MODELS: path.join(OWN, "models"), PYTHONIOENCODING: "utf-8", PYTHONDONTWRITEBYTECODE: "1" });
  if (t.hyperframes) env.ARKOS_HYPERFRAMES = t.hyperframes;
  if (t.voice) env.HYPERFRAMES_PYTHON = t.voice;
  if (paid.images) env.ARKOS_IMAGE_ENGINE = paid.images;
  if (paid.voice && process.env.ELEVENLABS_API_KEY) Object.assign(env, { ARKOS_PAID: "1", ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY });
  return env;
}
