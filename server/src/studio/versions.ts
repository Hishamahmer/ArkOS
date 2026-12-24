// Every rendered version keeps the work behind it, so going back to an earlier film also goes back to its source. A file is stored
// once, however many versions use it.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export interface Version { job: number; n: number; turn: string; at: string; file: string; hard: number; match: number | null; seen?: { must: number; score: number }; files: Record<string, string> }
const KEEP = 5;
const SKIP = new Set(["renders", "hf", "node_modules", "_tmp"]);
const home = (dir: string) => path.join(dir, "review", "versions");

export function versionsOf(dir: string): Version[] {
  try { return JSON.parse(fs.readFileSync(path.join(home(dir), "index.json"), "utf8")) as Version[]; } catch { return []; }
}
function save(dir: string, all: Version[]): void {
  fs.writeFileSync(path.join(home(dir), "index.json"), JSON.stringify(all, null, 1));
}
async function sha(file: string): Promise<string> {
  const h = createHash("sha256");
  for await (const part of fs.createReadStream(file)) h.update(part);
  return h.digest("hex").slice(0, 40);
}
async function filesOf(root: string, folder = ""): Promise<string[]> {
  const found: string[] = [];
  for (const e of await fs.promises.readdir(path.join(root, folder), { withFileTypes: true }).catch(() => [])) {
    if (e.name.startsWith(".") || e.isSymbolicLink() || SKIP.has(e.name)) continue;
    const rel = folder ? folder + "/" + e.name : e.name;
    if (e.isDirectory()) found.push(...await filesOf(root, rel)); else if (e.isFile()) found.push(rel);
  }
  return found;
}

export async function keepVersion(dir: string, film: string, output: string, about: Pick<Version, "job" | "turn" | "hard" | "match">): Promise<Version> {
  const store = path.join(home(dir), "store");
  await fs.promises.mkdir(store, { recursive: true });
  const files: Record<string, string> = {};
  for (const rel of await filesOf(film)) {
    const from = path.join(film, rel), id = files[rel] = await sha(from), to = path.join(store, id);
    if (!fs.existsSync(to)) await fs.promises.copyFile(from, to);
  }
  const old = versionsOf(dir), n = Math.max(0, ...old.filter(v => v.job === about.job).map(v => v.n)) + 1;
  const version: Version = { ...about, n, at: new Date().toISOString(), file: `output-${String(about.job).padStart(3, "0")}-v${n}${path.extname(output)}`, files };
  await fs.promises.copyFile(output, path.join(home(dir), version.file));
  const mine = [...old.filter(v => v.job === about.job), version], gone = mine.slice(0, -KEEP);
  const all = [...old, version].filter(v => !gone.includes(v));
  save(dir, all);
  // Only this folder's own copies go, and only those that no kept version uses.
  const used = new Set(all.flatMap(v => Object.values(v.files)));
  for (const v of gone) await fs.promises.rm(path.join(home(dir), path.basename(v.file)), { force: true });
  if (gone.length) for (const id of await fs.promises.readdir(store)) if (/^[a-f\d]{40}$/.test(id) && !used.has(id)) await fs.promises.rm(path.join(store, id), { force: true });
  return version;
}

/** What the reviewer said about a version, once it has been looked at. */
export function judged(dir: string, version: Version, seen: Version["seen"]): void {
  version.seen = seen;
  save(dir, versionsOf(dir).map(v => v.job === version.job && v.n === version.n ? { ...v, seen } : v));
}

/** Put a version's film and its source back. Files that came later stay; the restored source doesn't use them. */
export async function restoreVersion(dir: string, film: string, output: string, version: Version): Promise<void> {
  for (const [rel, id] of Object.entries(version.files)) {
    const to = path.join(film, rel), from = path.join(home(dir), "store", id);
    if (path.relative(film, to).startsWith("..") || !fs.existsSync(from) || (fs.existsSync(to) && await sha(to) === id)) continue;
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await fs.promises.copyFile(from, to);
  }
  await fs.promises.copyFile(path.join(home(dir), path.basename(version.file)), output);
}

/** A repair answers what the version before it lacked, so the later one wins, unless something broke in it or a reviewer liked the earlier one clearly better. */
export function bestOf(all: Version[]): Version | undefined {
  const mark = (v: Version) => v.seen && v.seen.score - 0.4 * v.seen.must;
  return all.length ? all.reduce((a, b) => {
    const [x, y] = [mark(a), mark(b)];
    return b.hard > a.hard || (b.hard === a.hard && x !== undefined && y !== undefined && x - y >= 0.5) ? a : b;
  }) : undefined;
}
