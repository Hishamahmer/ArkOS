// Node, Python and FFmpeg for a PC that has none of them, which is most PCs. Each is its maker's own build, checked against a fingerprint and
// unpacked into ArkOS's data folder. Nothing is installed and no setting of Windows changes. What the person already has is used first.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { DATA_DIR } from "../config.js";

const run = promisify(execFile);
export const OWN = path.join(DATA_DIR, "tools");
const PARTS = {
  ffmpeg: { name: "FFmpeg", version: "9.1", inside: "ffmpeg-9.1-essentials_build", program: "bin/ffmpeg.exe",
    url: "https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip",
    sha256: "b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd" },
  node: { name: "Node.js", version: "26.15.1", inside: "node-v26.15.1-win-x64", program: "node.exe",
    url: "https://nodejs.org/dist/v26.15.1/node-v26.15.1-win-x64.zip",
    sha256: "d2547f11d5f9b9d227c73ae32ce7c47ea9acfdf1fe77421268909c5e0c37de1e" },
  python: { name: "Python", version: "3.13.17", inside: "tools", program: "python.exe",
    url: "https://api.nuget.org/v3-flatcontainer/python/3.13.17/python.3.13.17.nupkg",
    sha256: "dce409744b088f94c6e37ba41f8100c384c27e029e843237364c602d30d475e5" },
};
export type Part = keyof typeof PARTS;
export const portable = process.platform === "win32";
const place = (id: Part) => path.join(OWN, `${id}-${PARTS[id].version}`);

/** The program ArkOS fetched, if it did. */
export function own(id: Part): string | null {
  const file = path.join(place(id), PARTS[id].program);
  return portable && fs.existsSync(file) ? path.normalize(file) : null;
}

/** What ArkOS fetched stands last in the search path, so every part of it finds FFmpeg by its name. "first": the PC's own can't be used. */
export function addToPath(first = false): void {
  const mine = (["ffmpeg", "node"] as const).flatMap(id => own(id) ?? []).map(file => path.dirname(file));
  const rest = (process.env.PATH || "").split(path.delimiter).filter(dir => dir && !mine.includes(dir));
  process.env.PATH = (first ? [...mine, ...rest] : [...rest, ...mine]).join(path.delimiter);
}
addToPath();

/** A virus scanner may still hold a file that was written a moment ago. */
async function patiently(work: () => void): Promise<void> {
  for (let turn = 0; ; turn++) {
    try { return work(); } catch (err) { if (turn > 20) throw err; await new Promise(r => setTimeout(r, 500)); }
  }
}

export async function fetchPart(id: Part, log: (line: string) => void): Promise<string> {
  const have = own(id);
  if (have) return have;
  const p = PARTS[id], zip = path.join(OWN, id + ".zip"), raw = path.join(OWN, id + ".unpacking");
  fs.mkdirSync(OWN, { recursive: true });
  log(`Getting ${p.name} ...`);
  const res = await fetch(p.url, { signal: AbortSignal.timeout(30 * 60_000) }).catch(() => { throw Error(`${p.name} could not be downloaded. Check the internet connection and try again.`); });
  if (!res.ok || !res.body) throw Error(`${p.name} could not be downloaded (answer ${res.status}). Try again later.`);
  const size = Number(res.headers.get("content-length")) || 0, hash = createHash("sha256"), file = fs.openSync(zip, "w");
  let got = 0, told = 0;
  try {
    for await (const chunk of res.body) {
      hash.update(chunk);
      fs.writeSync(file, chunk);
      got += chunk.length;
      const tenth = size ? Math.floor(got / size * 10) : 0;
      if (tenth > told && tenth < 10) { told = tenth; log(`Getting ${p.name}: ${tenth}0 %`); }
    }
  } finally { fs.closeSync(file); }
  if (hash.digest("hex") !== p.sha256) {
    fs.rmSync(zip, { force: true });
    throw Error(`${p.name} arrived incomplete or changed, so ArkOS didn't use it. Try again.`);
  }
  log(`Unpacking ${p.name} ...`);
  fs.rmSync(raw, { recursive: true, force: true });
  fs.mkdirSync(raw);
  // Windows brings this program along. Short relative names: it doesn't read every letter a user folder can have.
  await run(path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe"), ["-xf", path.basename(zip), "-C", path.basename(raw)], { cwd: OWN, windowsHide: true, timeout: 600_000 });
  await patiently(() => fs.renameSync(path.join(raw, p.inside), place(id)));
  await patiently(() => { fs.rmSync(raw, { recursive: true, force: true }); fs.rmSync(zip, { force: true }); }).catch(() => { /* a leftover harms nobody */ });
  addToPath();
  const made = own(id);
  if (!made) throw Error(`${p.name} could not be unpacked.`);
  return made;
}
