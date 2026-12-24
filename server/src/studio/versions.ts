// Every rendered version keeps the work behind it, so going back to an earlier film also goes back to its source. A file is stored
// once, however many versions use it.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export type Finding = { what: string; fix?: string; at?: number };
export type Defect = Finding & { severity: "must" | "should" };
export type Review = { verdict: "ship" | "fix"; scores: Record<string, number>; defects: Defect[]; best?: string };
export interface Version {
  job: number; n: number; turn: string; at: string; file: string; hard: number; match: number | null; files: Record<string, string>;
  /** Its stills, to be laid beside another version's. */
  sheets?: string[];
  /** What the independent review said about it. */
  review?: Review;
  /** Another version was preferred to it. */
  aside?: boolean;
}
const KEEP = 5;
const SKIP = new Set(["renders", "hf", "node_modules", "_tmp", "_aside"]);
// A picture that lies there unused changes nothing. A sound plan or a page does, by being there.
const LOOSE = /^(art|photos|clips|src\/assets)\/|\.md$/;
const home = (dir: string) => path.join(dir, "review", "versions");
const pad = (n: number) => String(n).padStart(3, "0");
export const filmFolder = (dir: string, job: number) => path.join(dir, job === 1 ? "film" : "film-" + pad(job));
export const versionFile = (dir: string, file: string) => path.join(home(dir), path.basename(file));

export function versionsOf(dir: string): Version[] {
  try { return JSON.parse(fs.readFileSync(path.join(home(dir), "index.json"), "utf8")) as Version[]; } catch { return []; }
}
function save(dir: string, all: Version[]): void {
  fs.writeFileSync(path.join(home(dir), "index.json"), JSON.stringify(all, null, 1));
}
/** The first forty letters of a file's SHA-256. */
export async function sha(file: string): Promise<string> {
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

export async function keepVersion(dir: string, output: string, about: Pick<Version, "job" | "turn" | "hard" | "match">, sheets: string[] = []): Promise<Version> {
  const store = path.join(home(dir), "store"), film = filmFolder(dir, about.job);
  await fs.promises.mkdir(store, { recursive: true });
  const files: Record<string, string> = {};
  for (const rel of await filesOf(film)) {
    const from = path.join(film, rel), id = files[rel] = await sha(from), to = path.join(store, id);
    if (!fs.existsSync(to)) await fs.promises.copyFile(from, to);
  }
  const old = versionsOf(dir), n = Math.max(0, ...old.filter(v => v.job === about.job).map(v => v.n)) + 1, name = `output-${pad(about.job)}-v${n}`;
  const version: Version = { ...about, n, at: new Date().toISOString(), file: name + path.extname(output), files, sheets: sheets.map((s, i) => `${name}-sheet-${i + 1}${path.extname(s)}`) };
  await fs.promises.copyFile(output, versionFile(dir, version.file));
  for (const [i, s] of sheets.entries()) await fs.promises.copyFile(s, versionFile(dir, version.sheets![i]));
  // The oldest go first, and those that lost a comparison before those that didn't.
  const mine = old.filter(v => v.job === about.job), gone = [...mine.filter(v => v.aside), ...mine.filter(v => !v.aside)].slice(0, Math.max(0, mine.length + 1 - KEEP));
  const all = [...old.filter(v => !gone.includes(v)), version];
  save(dir, all);
  // Only this folder's own copies go, and only those that no kept version uses.
  const used = new Set(all.flatMap(v => Object.values(v.files)));
  for (const v of gone) for (const f of [v.file, ...v.sheets ?? []]) await fs.promises.rm(versionFile(dir, f), { force: true });
  if (gone.length) for (const id of await fs.promises.readdir(store)) if (/^[a-f\d]{40}$/.test(id) && !used.has(id)) await fs.promises.rm(path.join(store, id), { force: true });
  return version;
}

/** Write something down about a version: its review, or that another one was preferred. */
export function note(dir: string, version: Version, news: Partial<Pick<Version, "review" | "aside" | "turn">>): void {
  Object.assign(version, news);
  save(dir, versionsOf(dir).map(v => v.job === version.job && v.n === version.n ? { ...v, ...news } : v));
}

/** Put a version's film and its source back. What came later and would change the film by being there moves to _aside/. */
export async function restoreVersion(dir: string, output: string, version: Version): Promise<void> {
  const film = filmFolder(dir, version.job);
  for (const rel of await filesOf(film)) {
    if (rel in version.files || LOOSE.test(rel)) continue;
    const to = path.join(film, "_aside", rel);
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await fs.promises.rename(path.join(film, rel), to);
  }
  for (const [rel, id] of Object.entries(version.files)) {
    const to = path.join(film, rel), from = path.join(home(dir), "store", id);
    if (path.relative(film, to).startsWith("..") || !fs.existsSync(from) || (fs.existsSync(to) && await sha(to) === id)) continue;
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await fs.promises.copyFile(from, to);
  }
  await fs.promises.copyFile(versionFile(dir, version.file), output);
}

/** The version that lies there now, untouched, film and source. Undefined as soon as anything that shows was changed. */
export async function unchanged(dir: string, output: string, job: number): Promise<Version | undefined> {
  const mine = versionsOf(dir).filter(v => v.job === job).reverse();
  if (!mine.length || !fs.existsSync(output)) return undefined;
  const film = filmFolder(dir, job), size = fs.statSync(output).size, now = await sha(output);
  const there = await filesOf(film), ids = new Map<string, string>();
  for (const v of mine) {
    const kept = versionFile(dir, v.file);
    if (!fs.existsSync(kept) || fs.statSync(kept).size !== size || await sha(kept) !== now) continue;
    if (there.some(rel => !(rel in v.files) && !LOOSE.test(rel))) continue;
    let same = true;
    for (const [rel, id] of Object.entries(v.files)) {
      if (rel.endsWith(".md")) continue;
      if (!there.includes(rel)) { same = false; break; }
      if (!ids.has(rel)) ids.set(rel, await sha(path.join(film, rel)));
      if (ids.get(rel) !== id) { same = false; break; }
    }
    if (same) return v;
  }
  return undefined;
}

/** ./studio.cmd version: which ones there are. With a number: that one is back, film and source, and counts from now on. */
export async function versionTool(dir: string, args: string[]): Promise<{ text: string; code: number }> {
  const rest = args.slice(1), at = rest.indexOf("--job"), job = at < 0 ? 1 : Number(rest.splice(at, 2)[1]) || 1;
  const mine = versionsOf(dir).filter(v => v.job === job && fs.existsSync(versionFile(dir, v.file))), wish = Number(rest[0]?.replace(/^v/i, ""));
  if (!mine.length) return { text: "No finished version is kept yet.\n", code: 1 };
  const output = path.join(dir, "exports", `output-${pad(job)}${path.extname(mine[0].file)}`), again = `./studio.cmd version${job > 1 ? ` --job ${job}` : ""}`;
  if (!rest.length) {
    const now = await unchanged(dir, output, job), count = (v: Version, s: string) => v.review?.defects.filter(d => d.severity === s).length;
    const rows = mine.map(v => `Version ${v.n}, made ${new Date(v.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}${v.review ? `, the review named ${count(v, "must")} things to repair and ${count(v, "should")} to improve` : ""}: review/versions/${v.file}${v.n === now?.n ? "   <- the one in exports/ now" : ""}`);
    return { text: [...rows, now ? "" : "What lies in film/ and exports/ now was changed after the last of these.", `${again} ${mine[0].n} brings version ${mine[0].n} back, film and source.`].filter(Boolean).join("\n") + "\n", code: 0 };
  }
  const chosen = mine.find(v => v.n === wish);
  if (!chosen) return { text: `There is no version ${rest[0]}. Kept are: ${mine.map(v => v.n).join(", ")}.\n`, code: 1 };
  await restoreVersion(dir, output, chosen);
  for (const v of mine) if (!!v.aside !== (v.n !== wish)) note(dir, v, { aside: v.n !== wish });
  return { text: `Version ${wish} is back: exports/${path.basename(output)} and its source in ${path.basename(filmFolder(dir, job))}/. Nothing has to be rendered. The other versions are still kept.\n`, code: 0 };
}

/** Those that measured no worse than any other. A film that broke in a repair isn't worth a comparison. */
export function standing(all: Version[]): Version[] {
  const least = Math.min(...all.map(v => v.hard));
  return all.filter(v => v.hard === least);
}

/** Put them in an order that says nothing about which came first. Always the same one for the same versions. */
export function shuffled(all: Version[]): Version[] {
  const key = (v: Version) => createHash("sha1").update(`${v.at}|${v.job}|${v.n}`).digest("hex");
  return [...all].sort((a, b) => key(a) < key(b) ? -1 : 1);
}

/** Two judges ranked them, best first. The lowest sum of places wins. If that is even, the later one stays: it answers what the one before it lacked. */
export function winner(one: Version[], two: Version[]): { best: Version; close: boolean } {
  const sum = (v: Version) => one.findIndex(x => x.n === v.n) + two.findIndex(x => x.n === v.n);
  const best = one.reduce((a, b) => sum(b) < sum(a) || (sum(b) === sum(a) && b.n > a.n) ? b : a);
  return { best, close: one[0].n !== two[0].n };
}
