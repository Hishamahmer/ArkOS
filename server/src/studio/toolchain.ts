// What the studio tools need on this PC: Python with a few packages, FFmpeg, Node, and the HyperFrames version the kits are built for.
// ArkOS uses what is already there and good enough. Anything missing goes into its own data folder: when ArkOS is opened for the first time,
// or at the latest at the first production that needs it (loop.ts).
import fs from "node:fs";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { APP_ROOT, DATA_DIR, ENV_PROVIDER_KEYS, WEB_DIST_DIR } from "../config.js";
import { findExecutable } from "../findExecutable.js";
import { cliHome, CODEX_FRESH, codexFlags, detectCliRuntimes } from "../providers/cliRuntime.js";
import { addToPath, fetchPart, OWN, own, portable } from "./portable.js";

const exec = promisify(execFile);
const win = process.platform === "win32";
const VENV = path.join(OWN, "python", ...(win ? ["Scripts", "python.exe"] : ["bin", "python"]));
const ownPython = () => own("python") ?? (fs.existsSync(VENV) ? VENV : null);
// The versions the tools were tried with. A newer one can change a picture or a sound without a word.
const PICTURES = ["numpy==2.5.5", "pillow==13.0.0", "opencv-python-headless==5.1.0.95", "pypdf==7.4.2"], VOICE = ["kokoro-onnx==0.6.1", "soundfile==0.14.0", "onnxruntime==1.32.0"];
export const STUDIO_DIR = path.join(APP_ROOT, "resources", "template-studio", "studio");
export const STUDIO_ENTRY = path.join(STUDIO_DIR, "tools", "studio.py");

export type StudioProfile = { builder?: string; base?: unknown; fps?: number; size?: [number, number]; fixed_size?: boolean; seconds?: [number, number]; guides?: string[]; level?: string; idea?: boolean };
export function studioConfig(): { hyperframes: string; recipes: Record<string, StudioProfile> } {
  return JSON.parse(fs.readFileSync(path.join(STUDIO_DIR, "studio.json"), "utf8"));
}

export interface Toolchain {
  python: string | null;
  /** The Python that can speak with Kokoro, the free voice. Often the same one. A film without a voice doesn't need it. */
  voice: string | null;
  hyperframes: string | null;
  node: string | null;
  ffmpeg: string | null;
  version: string;
  /** "manual": ArkOS can't get this one by itself on this kind of computer. */
  missing: Array<{ id: "python" | "voice" | "hyperframes" | "ffmpeg"; text: string; manual?: true }>;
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
  for (const p of [process.env.ARKOS_PYTHON, process.env.ARKOS_AUDIT_PYTHON, ownPython()]) if (p && fs.existsSync(p)) out.push([p, []]);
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

/** The first Node that is new enough for HyperFrames. ArkOS itself may run inside its window's program, which is no ordinary Node. */
async function findNode(): Promise<string | null> {
  for (const p of [/^node/i.test(path.basename(process.execPath)) ? process.execPath : null, await findExecutable("node"), own("node")]) {
    const [, major, minor] = (p && await say(p, ["--version"]))?.match(/^v(\d+)\.(\d+)/)?.map(Number) ?? [];
    if (major > 22 || (major === 22 && minor >= 19)) return p;
  }
  return null;
}
const npmOf = (node: string) => { const cli = path.join(path.dirname(node), "node_modules", "npm", "bin", "npm-cli.js"); return fs.existsSync(cli) ? cli : null; };

/** Some programs bring an old or small FFmpeg along and put it in the search path. That one would fail in the middle of a film. */
async function findFfmpeg(): Promise<string | null> {
  const [ffmpeg, ffprobe] = await Promise.all([findExecutable("ffmpeg"), findExecutable("ffprobe")]);
  const about = ffmpeg && ffprobe ? await say(ffmpeg, ["-hide_banner", "-version"]) : null;
  if (about?.includes("--enable-libx264") && Number(/^ffmpeg version n?(\d+)\./.exec(about)?.[1] ?? 99) >= 6) return ffmpeg;
  const mine = own("ffmpeg");
  if (mine) addToPath(true);
  return mine;
}
async function say(bin: string, args: string[]): Promise<string | null> {
  try { return (await exec(bin, args, { encoding: "utf8", timeout: 25_000, windowsHide: true })).stdout; } catch { return null; }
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
  const [ffmpeg, node, tries] = await Promise.all([findFfmpeg(), findNode(), pythons()]);
  let python: string | null = null, voice: string | null = null;
  for (const [bin, args] of tries) {
    python ??= await ask(bin, args, "import sys,numpy,cv2,PIL;print(sys.executable if sys.version_info>=(3,11) and int(cv2.__version__.split('.')[0])>4 and int(numpy.__version__.split('.')[0])>1 else '')");
    voice ??= await ask(bin, args, "import sys,importlib.util as u;print(sys.executable if u.find_spec('kokoro_onnx') and u.find_spec('soundfile') else '')", false);
    if (python && voice) break;
  }
  const hyperframes = findHyperframes(version);
  const missing: Toolchain["missing"] = [];
  const get = (text: string, where: string) => portable ? { text } : { text: `${text} ${where}`, manual: true as const };
  if (!python) missing.push({ id: "python", ...(portable || tries.length ? { text: "Python and its picture tools are not on this PC yet." } : get("Python 3.11 or newer is not installed.", "Get it from python.org.")) });
  if (!voice && !voiceRefused) missing.push({ id: "voice", text: "The free voice, Kokoro, is not on this PC yet." });
  if (!hyperframes || !node) missing.push({ id: "hyperframes", ...(portable || node ? { text: `HyperFrames ${version}, which turns the page into video, is not on this PC yet.` } : get("Node.js 22 or newer is not installed.", "Get it from nodejs.org.")) });
  if (!ffmpeg) missing.push({ id: "ffmpeg", ...get("FFmpeg, which writes the video files, is not on this PC yet.", "Get it from ffmpeg.org.") });
  const value = { python, voice, hyperframes, node, ffmpeg, version, missing };
  known = { at: Date.now(), value };
  return value;
}

function logged(bin: string, args: string[], log: (line: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { cwd: OWN, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, DO_NOT_TRACK: "1" } });
    let tail = "";
    const read = (d: string) => { tail = (tail + d).slice(-1500); for (const line of d.split(/\r?\n/)) if (line.trim()) log(line.trim().slice(0, 200)); };
    p.stdout.setEncoding("utf8").on("data", read);
    p.stderr.setEncoding("utf8").on("data", read);
    p.on("error", reject);
    p.on("close", code => code ? reject(Error(tail.trim().split(/\r?\n/).slice(-3).join(" ").slice(0, 400) || "It stopped with code " + code)) : resolve());
  });
}

/** How the setup stands, for the app's own screens. "step" is a line ArkOS wrote itself, not one of the installers'. */
export const setup = { busy: false, failed: "", step: "", lines: [] as string[] };
export const toolsReady = () => known ? !known.value.missing.length : null;
const listeners = new Set<(line: string) => void>();
const log = (line: string) => {
  setup.lines = [...setup.lines.slice(-30), line];
  if (/^(?:Getting|Unpacking|Making) .*(?:\.\.\.|%)$/.test(line)) setup.step = line.replace(/ \.\.\.$/, "");
  for (const hear of listeners) hear(line);
};

/** Put what is missing into ArkOS's own data folder. Nothing on the system is changed. Whoever asks while it runs hears the rest of it. */
let working: Promise<Toolchain> | undefined;
export function setUpTools(hear: (line: string) => void = () => {}): Promise<Toolchain> {
  listeners.add(hear);
  working ??= (async () => {
    Object.assign(setup, { busy: true, failed: "", step: "", lines: [] });
    fs.mkdirSync(OWN, { recursive: true });
    const have = await toolchain(true);
    if (!have.ffmpeg && portable) await fetchPart("ffmpeg", log);
    let node = have.node;
    if (!node && portable) node = await fetchPart("node", log);
    if (!node) throw Error("Node.js 22 or newer is missing. Install it from nodejs.org, then try again.");
    if (!have.hyperframes) {
      // npm stands beside its Node. A version manager can keep it elsewhere: then ArkOS takes its own pair.
      const found = await findExecutable("npm");
      let npm = npmOf(node) ?? (found && npmOf(found));
      if (!npm && portable) npm = npmOf(node = await fetchPart("node", log));
      if (!npm) throw Error("npm is missing. Install Node.js from nodejs.org, then try again.");
      log("Getting HyperFrames, which draws the film ...");
      await logged(node, [npm, "install", "--prefix", OWN, "--no-audit", "--no-fund", "--loglevel=error", "hyperframes@" + have.version], log);
      const mine = hyperframesIn(OWN, have.version);
      if (!mine) throw Error("HyperFrames could not be installed.");
      log("Getting the browser it draws in ...");
      await logged(node, [mine, "browser", "ensure"], log);
    }
    if (!have.python || have.missing.some(m => m.id === "voice")) {
      let python = ownPython();
      if (!python && portable) python = await fetchPart("python", log);
      if (!python) {
        let base: string | null = null;
        for (const [bin, args] of await pythons()) {
          base = await ask(bin, args, "import sys;print(sys.executable if sys.version_info>=(3,11) else '')");
          if (base) break;
        }
        if (!base) throw Error("Python 3.11 or newer is missing. Install it from python.org, then try again.");
        log("Making ArkOS's own Python ...");
        await logged(base, ["-m", "venv", path.join(OWN, "python")], log);
        python = VENV;
      }
      const pip = (names: string[]) => logged(python!, ["-m", "pip", "install", "--disable-pip-version-check", "--no-warn-script-location", "--only-binary=:all:", ...names], log);
      if (!have.python) { log("Getting the picture tools ..."); await pip(PICTURES); }
      log("Getting the free voice ...");
      if (!have.voice) await pip(VOICE).catch(err => { voiceRefused = true; log("The free voice could not be added. " + err.message); });
    }
    return toolchain(true);
  })().catch(err => { setup.failed = err instanceof Error ? err.message : "The setup stopped."; throw err; })
    .finally(() => { working = undefined; setup.busy = false; listeners.clear(); });
  return working;
}

/** The environment of one tool call. No API key goes in unless the production was set to use that paid service. */
export async function toolEnv(dir: string, paid: { voice?: boolean; images?: string } = {}): Promise<NodeJS.ProcessEnv> {
  const t = await toolchain();
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of ENV_PROVIDER_KEYS) delete env[key];
  delete env.CLAUDECODE;
  for (const r of await detectCliRuntimes(false)) {
    if (r.id === "codex" && r.path && r.authenticated) Object.assign(env, { ARKOS_CODEX: r.path, ARKOS_CODEX_FLAGS: JSON.stringify([...codexFlags(), ...CODEX_FRESH]) });
    if (r.id === "antigravity" && r.path) env.ARKOS_AGY = r.path;
  }
  const home = cliHome("codex");
  if (home) env.CODEX_HOME = home;
  Object.assign(env, { ARKOS_PRODUCTION: dir, ARKOS_SHOWCASE: path.join(WEB_DIST_DIR, "showcase"), ARKOS_NODE: t.node ?? process.execPath, ARKOS_MODELS: path.join(OWN, "models"), PYTHONIOENCODING: "utf-8", PYTHONDONTWRITEBYTECODE: "1" });
  if (t.hyperframes) env.ARKOS_HYPERFRAMES = t.hyperframes;
  if (t.voice) env.HYPERFRAMES_PYTHON = t.voice;
  if (paid.images) env.ARKOS_IMAGE_ENGINE = paid.images;
  if (paid.voice && process.env.ELEVENLABS_API_KEY) Object.assign(env, { ARKOS_PAID: "1", ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY });
  return env;
}
