// One production, from the brief to a checked film. The agent makes it. ArkOS renders and measures it. Someone who didn't make it
// compares it with the reference. The same agent repairs what was found. Only then does the creator see it.
import fs from "node:fs";
import path from "node:path";
import { getSetting } from "../db.js";
import { broadcast } from "../wsHub.js";
import type { TurnResult } from "../providers/llmRouter.js";
import type { Reviewer } from "./makers.js";
import { cliHome } from "../providers/cliRuntime.js";
import { ASSISTANTS, whenText } from "../providers/limits.js";
import { openBridge, runTool, stopTools, watchTools } from "./bridge.js";
import { conceptPrompt, conceptText, DIRECTOR, readConcepts } from "./concept.js";
import { reviewRules, writeGuide } from "./guide.js";
import { setUpTools, toolchain, toolEnv } from "./toolchain.js";
import { filmFolder, keepVersion, note, restoreVersion, sha, shuffled, standing, unchanged, versionFile, versionsOf, winner, type Defect, type Finding, type Review, type Version } from "./versions.js";

type Message = { role: string; content: string };
export type Turn = { prompt: string; history?: Message[]; resume?: string | null; images?: string[]; access: "make" | "look"; system?: string; quiet?: boolean; as?: Reviewer };
type Check = {
  ok: boolean; style_match: number | null; file: string; sha256: string;
  must: Array<{ check: string; value: string; want: string; do: string }>; should: Array<{ check: string; value: string; want: string; do: string }>;
  numbers: Record<string, number>; sound: { lufs: number; peak_dbtp: number } | null;
};
/** `same`: the creator's change didn't touch this one, so it isn't rendered, reviewed or repaired again. */
type Output = { job: number; file: string; check?: Check; review?: Review; error?: string; same?: boolean };
export interface Progress {
  id: string; threadId: string; title: string; folder: string;
  stage: "make" | "render" | "review" | "repair" | "done" | "waiting" | "stopped" | "failed";
  label: string; tool?: string; since: string; startedAt: string; round: number; rounds: number;
  /** The newest sheet a tool left behind, so that the chat can show the film coming together. */
  sheet?: { file: string; what: string; at: string };
  /** The assistant's plan is used up. ArkOS goes on by itself then. */
  wait?: { who: string; until: string };
  outputs: Array<{ job: number; file: string; ok: boolean; match: number | null; seconds?: number; lufs?: number; open: string[]; compare?: string; sheets: string[]; verdict?: string; scores?: Record<string, number>;
    /** Every version that is still there. `now` marks the one in exports/. */
    versions?: Array<{ n: number; file: string; now: boolean }> }>;
  log: Array<{ at: string; text: string }>;
}
export interface Job { id: string; dir: string; folder: string; title: string; recipe: string; count: number; format: string }
// The step that was under way. It is written down before the step begins, so that a run which breaks off can go on from there,
// with the same assistant or with another one.
type Open = { at: "make" | "change" | "repair" | "render"; ask?: string; round?: number; asked?: boolean; change?: string };
/** `later`: what the creator asked for after the brief. A reviewer who only knew the brief would call those changes faults.
 *  `said`: the message being worked on. The studio's tools read all three, to know what the creator wants and what a maker made up. */
type Saved = { id?: string; provider?: string; home?: string; brief?: string; later?: string[]; said?: string; turn?: string; open?: Open | null };

const DOING: Record<string, string> = {
  start: "Setting up the style's working files", voice: "Recording the voice", art: "Making the pictures", image: "Making a picture", build: "Building and checking the page",
  look: "Looking at stills", sound: "Mixing voice, music and sound", draft: "Rendering a draft", final: "Rendering the final film", check: "Measuring the film",
  compare: "Putting it beside the reference", words: "Timing every word", cuts: "Finding every cut", inputs: "Looking at your files", photo: "Finding photographs", edit: "Cutting your footage",
  beats: "Finding the beats", apart: "Taking the reference apart", example: "Studying a finished film", world: "Setting up the 3D set",
};
const SHEET: Record<string, string> = {
  inputs: "Your files", photo: "Photographs found", apart: "The reference, taken apart", edit: "Your footage as cut", image: "The newest pictures", art: "The pictures for this film",
  look: "Stills from the film so far", draft: "The draft, one frame every half second", final: "The film, one frame every half second",
};
/** A plan that is used up for longer than this isn't waited for. */
const LONGEST_WAIT = 6 * 3_600_000;
const GO_ON = "Your plan's usage limit cut you off in the middle. It has reset now, and everything you made is still there. Go on from where you stopped, through to the end of what you were asked for.";
const live = new Map<string, Progress>();
const now = () => new Date().toISOString();
const readJson = <T>(file: string): T | undefined => { try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")) as T; } catch { return undefined; } };

/** What the chat shows about a production: the running one, or how the last one ended. */
export function progressOf(threadId: string, dir?: string): Progress | undefined {
  const now = live.get(threadId), then = now || !dir ? undefined : readJson<Progress>(path.join(dir, "review", "run.json"));
  // ArkOS was closed in the middle of it.
  return now ?? (then && ["make", "render", "review", "repair"].includes(then.stage) ? { ...then, stage: "stopped", label: "Interrupted", tool: undefined } : then);
}
export function stopProduction(id: string): void {
  stopTools(id);
}

// Which source files and exports are there, so that a turn that only answered a question isn't treated as a finished film.
function fingerprint(dir: string): string {
  const rows: string[] = [];
  const walk = (folder: string, depth: number) => {
    let items: fs.Dirent[];
    try { items = fs.readdirSync(folder, { withFileTypes: true }); } catch { return; }
    for (const e of items) {
      if (e.name.startsWith(".") || e.isSymbolicLink() || ["renders", "node_modules", "_tmp", "_aside"].includes(e.name)) continue;
      const p = path.join(folder, e.name);
      if (e.isDirectory()) { if (depth < 6) walk(p, depth + 1); continue; }
      const s = fs.statSync(p);
      rows.push(`${path.relative(dir, p)}|${s.size}|${Math.round(s.mtimeMs)}`);
    }
  };
  for (const name of fs.readdirSync(dir)) if (/^film(-\d{3})?$|^exports$/.test(name)) walk(path.join(dir, name), 0);
  return rows.sort().join("\n");
}
const filmDir = (job: Job, n: number) => filmFolder(job.dir, n);
const exportName = (job: Job, n: number) => `exports/output-${String(n).padStart(3, "0")}.${job.format}`;
const madeSomething = (job: Job, n: number) => ["src/film.html", "src/index.html", "index.html"].some(f => fs.existsSync(path.join(filmDir(job, n), f))) || fs.existsSync(path.join(job.dir, exportName(job, n)));
const drafted = (job: Job, n: number) => fs.existsSync(path.join(job.dir, exportName(job, n))) || ["draft", "delivery"].some(q => fs.existsSync(path.join(filmDir(job, n), "renders", `picture-${q}.mp4`)));
const tagOf = (n: number) => n === 1 ? "final" : "final-" + n;
function sheetsOf(job: Job, n: number): string[] {
  if (job.format === "png") return fs.existsSync(path.join(job.dir, exportName(job, n))) ? [exportName(job, n)] : [];
  const mine = new RegExp(`^${tagOf(n)}-(film(-\\d+)?|beside-(reference(-\\d+)?|example)|cuts)\\.jpg$`);
  try { return fs.readdirSync(path.join(job.dir, "review")).filter(f => mine.test(f)).sort().map(f => "review/" + f); } catch { return []; }
}

/** The stills one version is compared by: of a remake the pairs with the original, else the whole film. */
function stillsOf(job: Job, n: number): string[] {
  const mine = job.format === "png" ? [] : sheetsOf(job, n), pairs = job.recipe === "reference" ? mine.filter(f => f.includes("-beside-reference")) : [];
  return (pairs.length ? pairs : mine.filter(f => f.includes(tagOf(n) + "-film"))).map(f => path.join(job.dir, f));
}

/** What a tool is doing, in words that fit: a still picture has no film and no draft. */
const doing = (job: Job, verb: string) => job.format === "png" && (verb === "final" || verb === "draft") ? "Rendering the picture" : job.format === "png" && verb === "look" ? "Looking at the picture" : DOING[verb];

/** The sheet a tool has just written: in review/, or the board beside the film's pictures. */
function newSheet(job: Job, verb: string, since: number): Progress["sheet"] {
  const what = SHEET[verb], found: Array<{ file: string; at: number }> = [];
  if (!what) return undefined;
  const look = (rel: string, good: RegExp) => {
    try {
      for (const name of fs.readdirSync(path.join(job.dir, rel))) {
        if (!good.test(name)) continue;
        const at = fs.statSync(path.join(job.dir, rel, name)).mtimeMs;
        if (at >= since - 1000) found.push({ file: rel + "/" + name, at });
      }
    } catch { /* nothing there yet */ }
  };
  if (verb === "art" || verb === "image") for (let n = 1; n <= job.count; n++) look(path.relative(job.dir, filmDir(job, n)).replaceAll("\\", "/") + "/art", /^board.*\.jpg$/);
  else look("review", verb === "draft" || verb === "final" ? /-film(-1)?\.jpg$/ : verb === "look" ? /^look.*\.jpg$/ : /^(inputs|photos|reference-shots|edit).*\.jpg$/);
  const best = found.sort((a, b) => b.at - a.at)[0];
  return best && { file: best.file, what, at: new Date(best.at).toISOString() };
}

const quoted = (text: string) => `"""\n${text.trim()}\n"""`;
const AFTER = "When you stop, ArkOS renders the final version, measures it, and has someone who didn't make it compare it with the reference. What they find comes back to you to repair.";
/** Whoever ordered a film reads what its maker writes, and has never seen the folder it was made in. */
const PLAIN = "Your last message goes to the creator, who sees the film and nothing else of your work. Write it in plain words, in their language, in at most six sentences: what the film says and shows, what you decided for them, and what they could send to make it better. No file names, folders, links, tools, commands or measurements, and nothing about STUDIO.md, checks or repairs.";
/** The idea that was found for this production before its maker began (concept.ts). */
const ideaOf = (job: Job): string => { try { return fs.readFileSync(path.join(job.dir, "film", "idea.md"), "utf8").trim(); } catch { return ""; } };
const buildIdea = (job: Job): string => {
  const idea = ideaOf(job);
  return idea && "The idea is there already, and it stays in film/idea.md. Somebody found it who had only the creator's message in front of them and none of the tools in mind. Build this idea, whole. It decides over habits, and over the finished films you look at: take their craft, not their way of telling. Its times, lengths and exact words are a sketch: count, check the facts, make them right. Where a part can't be made well with what you have, find another way to show the same thing, never a row of pictures with a line on each. If it lives in one place with real things in it, ./studio.cmd world gives you a film set in real 3D.\n\n" + quoted(idea);
};
function firstPrompt(job: Job, request: string): string {
  return [
    `Make this production: "${job.title}". ${job.count > 1 ? `It has ${job.count} outputs, one for each file in jobs/. Finish the first one completely before you start the next. If STUDIO.md says they are versions of one ${job.format === "mp4" ? "film" : "design"}, each further one starts as a copy (./studio.cmd vary) and changes only what its brief changes. Otherwise each one has its own idea, its own pictures and its own build, not the same page with other words.` : "It has one output."}`,
    "Read STUDIO.md from top to bottom first, then production.json. STUDIO.md is the whole procedure, in order. Follow it.",
    `Carry it through to ${job.format === "mp4" ? "a finished draft" : "a finished result"} that you have looked at yourself and would defend beside the reference. Don't stop to ask for approval: decide, and say in your reply what you decided. Only if something is missing that nobody but the creator can give, end your reply with a line that starts with NEED FROM YOU: and says exactly what.`,
    AFTER,
    PLAIN,
    "What the creator asked for, in their own words:",
    quoted(request),
    buildIdea(job),
  ].filter(Boolean).join("\n\n");
}
const lookAgain = (job: Job) => job.format === "png" ? "run ./studio.cmd final and open the finished picture at full size" : "run ./studio.cmd draft and look at every sheet";
function nextPrompt(job: Job, request: string, resumed: boolean, back = ""): string {
  return [
    back,
    resumed ? "The creator now says:" : "This production is already under way. Read STUDIO.md, then run ./studio.cmd status to see what is there. The creator now says:",
    quoted(request),
    "If this is a question, answer it and change nothing. If it asks for a change, make exactly that change and whatever it directly touches, keep everything else as it is, then " + lookAgain(job) + " before you stop. If it asks for an earlier version, ./studio.cmd version lists them and ./studio.cmd version 2 brings the second one back, source and all: then stop, nothing has to be rendered. If it asks for another " + (job.format === "mp4" ? "film" : "design") + " about something else, change nothing: say in one sentence that this one stays as it is, and that they get the new one by writing the same message in a new chat.",
  ].filter(Boolean).join("\n\n");
}
/** For a run that broke off: the assistant that goes on may be another one, which has seen nothing of it. */
function carryOn(job: Job, left: Open, brief: string, said: string, same: boolean): string {
  const catchUp = same ? "" : "Read STUDIO.md from top to bottom first, then production.json. Then run ./studio.cmd status, and open film/plan.md, film/sources.md and the film's source, to see what is there and why.";
  const rows = left.at === "make" ? [
    left.asked ? `Go on with this production: "${job.title}". It waited for the creator.` : `Go on with this production: "${job.title}". It was interrupted before its first draft was finished.`,
    catchUp,
    `Keep what is done and good, and don't make it a second time. Go on from there in STUDIO.md's order, through to ${job.format === "mp4" ? "a finished draft" : "a finished result"} that you have looked at yourself and would defend beside the reference. Don't stop to ask for approval. ${AFTER}`,
    "What the creator asked for at the start, in their own words:", quoted(brief), buildIdea(job),
  ] : [
    `Go on with this production: "${job.title}". It was interrupted in the middle of the work below, so some of it may be done already: look first, then finish the rest.`,
    catchUp, left.ask ?? "",
  ];
  if (said) rows.push(left.asked ? "You asked the creator for something. They answer:" : "The creator now says (if it is only a question, answer it and change nothing):", quoted(said));
  return rows.filter(Boolean).join("\n\n");
}
function repairPrompt(job: Job, outs: Output[], round: number, rounds: number, change: string): string {
  const lines: string[] = [];
  for (const o of outs) {
    const { must, should: also } = findings(o), should = change ? [] : also;
    if (!must.length && !should.length) continue;
    if (outs.length > 1) lines.push(`Output ${o.job} (${o.file})`);
    const row = (f: Finding, i: number) => `${i + 1}. ${f.at !== undefined && job.format === "mp4" ? `At ${f.at} s: ` : ""}${f.what}${f.fix ? ` → ${f.fix}` : ""}`;
    if (must.length) lines.push("MUST be repaired", ...must.map(row));
    if (should.length) lines.push("SHOULD be better, most visible first", ...should.map(row));
    if (o.review?.best) lines.push("Keep as it is: " + o.review.best);
  }
  const sheets = outs.flatMap(o => sheetsOf(job, o.job));
  return [
    change ? "ArkOS rendered your change, measured it and had it looked at. This has to be put right; leave everything else as it is." : `ArkOS rendered your work, measured it and had it reviewed beside the reference. Repair round ${round} of ${rounds}.`,
    sheets.length ? "First look at the same sheets yourself: " + sheets.join(", ") + "." : "",
    lines.join("\n"),
    "Repair the cause in the source, not the symptom, and don't trade one fault for another. Every MUST has to be gone. " + (change ? "" : "Work through the SHOULD list from the top; if you leave one, say why. ") + "Look at each repaired moment with ./studio.cmd look, then " + lookAgain(job) + ". Then stop.",
    change ? "Your last message goes to the creator, who sees the film and nothing else of your work: in plain words, what is different now. No file names, tools, commands or measurements." : PLAIN + " They haven't seen any version yet, so describe the film as it is now, not what you repaired.",
  ].filter(Boolean).join("\n\n");
}
/** What stands between the source and a finished file. The maker puts it right. It is no matter for a reviewer and costs no round of review. */
function mendPrompt(job: Job, outs: Output[], change: string): string {
  return [
    `ArkOS tried to make the final ${job.format === "png" ? "picture" : "film"}, and no file came out. The tool said:`,
    outs.map(o => (job.count > 1 ? `Output ${o.job} (${o.file}):\n` : "") + quoted(o.error ?? "")).join("\n\n"),
    `Find the cause in the source and put it right. Change nothing else. Then ./studio.cmd ${job.format === "png" ? "final" : "draft"} has to run through to its sheets. Don't make the file another way: one that the studio's own final didn't write isn't measured, and the creator doesn't get it as finished.`,
    change ? "Your last message goes to the creator: in plain words, what is different in the film now. No file names, tools or commands." : PLAIN,
  ].join("\n\n");
}

/** "Take version 2", typed or pressed. That needs no assistant: the film and its source are both there. */
export function wishedVersion(text: string): { n: number; job: number } | undefined {
  const m = /^\W*(?:please\s+)?(?:take|use|keep|restore|bring back|go back to)\s+version\s+(\d{1,3})(?:\s+(?:of|for)\s+output\s+(\d{1,3}))?\W*$/i.exec(text);
  return m ? { n: Number(m[1]), job: Number(m[2] ?? 1) } : undefined;
}

const REVIEWER = "You review films that someone else made, before the client sees them. You only look and report; you change no file and run no command. You are exact, demanding and fair: you name what is visible, with its time, and how to repair it. You don't praise, and you never report something you can't point to in the pictures or the numbers.";
function reviewPrompt(job: Job, o: Output, request: string, sheets: string[], change: string): string {
  const lines = readJson<{ lines: Array<{ id: string; text: string; start: number; end: number }> }>(path.join(filmDir(job, o.job), "voice", "lines.json"))?.lines;
  const rules = reviewRules(job.dir);
  const what: Record<string, string> = {
    film: "the whole film, a still about every half second, left to right and top to bottom, each with its time",
    "beside-reference": job.recipe === "reference"
      ? "the same moments of both films: the UPPER row of each pair is this film, the LOWER row the original it follows. Size, place, cut, lettering and energy should be the same, everything shown another one"
      : "pairs at the same share of the running time: the UPPER row of each pair is this film, the LOWER row the reference. The reference shows the level and the look to reach. Its subject is meant to be different",
    "beside-example": "pairs at the same share of the running time: the UPPER row of each pair is this film, the LOWER row a finished film of the same studio about something else. It is here for its level only: how full, how large, how rich, how finished. Its subject, colours and layouts are not a model; where this page says reference, it means this film",
    cuts: "every cut: six frames before it, the last frame, the first frame, six frames after",
  };
  const name = (f: string) => what[Object.keys(what).find(k => f.includes("-" + k)) || ""] || "the finished picture, full size";
  return [
    `Review this ${job.format === "png" ? "design" : "film"}: "${job.title}".`,
    "The pictures, in this order (open every one):\n" + sheets.map((f, i) => `${i + 1}. ${f}: ${name(path.basename(f))}`).join("\n"),
    "What the creator asked for:\n" + quoted(request.slice(0, 4000)),
    ideaOf(job) && !change ? `The idea it was built on:\n${quoted(ideaOf(job).slice(0, 2400))}\nSomeone who sees only the film has to get this idea from it. Say so first if they don't, or if the film fell back into pictures with a line on each.` : "",
    change ? `The creator had this ${job.format === "png" ? "design" : "film"} already and then wrote:\n${quoted(change.slice(0, 2000))}\nCheck first whether exactly that was done, and done well. If it wasn't, that is a "must". Then whether it broke something around it. The rest was accepted: name it only where it is plainly broken.` : "",
    lines?.length ? "What the voice says, with its times in seconds:\n" + lines.map(l => `${l.start.toFixed(1)}-${l.end.toFixed(1)}  ${l.text}`).join("\n") : "",
    o.check ? "Measured by ArkOS (already known, don't repeat it): " + JSON.stringify({ ...o.check.numbers, sound: o.check.sound, style_match: o.check.style_match, must: o.check.must.map(m => m.check), should: o.check.should.map(m => m.check) }) : "",
    ...rules,
    `Reply with only this JSON:\n{"verdict":"ship or fix","scores":{"idea":1-5,"look":1-5,"movement":1-5,"type":1-5,"level":1-5},"defects":[{"at":12.5,"severity":"must or should","what":"what is visible and why a viewer notices","fix":"the exact change"}],"best":"one sentence: what already works and must stay"}\n"must" is for what a client would send back: wrong or cut-off words, things covering each other, empty or broken moments, a picture that doesn't fit what is said, the reference's own content or brand. "should" is for what separates it from the reference. At most 10 defects, the most visible first. "idea": 5 means that one thing only this subject could have carries it from the first moment and pays off at the end; 3 means good pictures that belong together, each with its line; 1 means none. "level" is how close it comes to the reference as a finished piece; 5 means you could not tell which one the professional made. "ship" means you would put it beside the reference today.`,
  ].filter(Boolean).join("\n\n");
}
function readReview(text: string): Review | null {
  const end = text.lastIndexOf("}") + 1;
  for (let a = text.indexOf("{"); a >= 0 && a < end; a = text.indexOf("{", a + 1)) {
    try {
      const r = JSON.parse(text.slice(a, end)) as Partial<Review>;
      if (!Array.isArray(r.defects)) continue;
      const defects = r.defects.filter(d => d && typeof d.what === "string").slice(0, 10).map(d => ({
        what: d.what.slice(0, 400), fix: typeof d.fix === "string" ? d.fix.slice(0, 400) : undefined, at: Number.isFinite(Number(d.at)) && d.at !== null ? Number(d.at) : undefined, severity: d.severity === "must" ? "must" as const : "should" as const,
      }));
      return { verdict: r.verdict === "ship" ? "ship" : "fix", scores: r.scores && typeof r.scores === "object" ? r.scores : {}, defects, best: typeof r.best === "string" ? r.best.slice(0, 300) : undefined };
    } catch { /* not the start of the JSON yet */ }
  }
  return null;
}
/** Several versions of the same film under letters. Nobody says which one came later, because then the later one is believed to be better. */
function choicePrompt(job: Job, request: string, pictures: Array<{ file: string; letter: string }>, letters: string[]): string {
  const film = job.format === "mp4", remake = film && job.recipe === "reference" && pictures.length > 0, it = film ? "cut" : "version";
  return [
    `There are ${letters.length} finished ${it}s of the same ${film ? "film" : "design"}, "${job.title}". One of them goes to the client. Decide which.`,
    `The pictures, in this order (open every one).${remake ? " Each shows pairs of the same moments: the UPPER row is that cut, the LOWER row the original it follows." : film ? " Each is a still about every half second, left to right and top to bottom, with its time." : ""}\n` + pictures.map((p, i) => `${i + 1}. ${p.file}: ${it} ${p.letter}`).join("\n"),
    "What the creator asked for:\n" + quoted(request.slice(0, 4000)),
    `Judge like the creator who looks at them one after the other and keeps one. What counts, in this order: nothing in it is broken, wrong or cut off in a way a viewer trips over; ${remake ? "size, place, cuts, lettering and energy are those of the original; " : ""}${film ? "the first second makes one stay; one idea that only this subject could have carries it and pays off at the end, in pictures that are rich and believable; things happen, and one moment leads into the next; " : "one thing is seen at once and one sentence understood at once; it looks real, rich and finished; "}what was asked for is said clearly. Don't add up small remarks: one plain mistake weighs more than ten of them, and a ${film ? "film that is alive" : "picture with an idea"} weighs more than a tidy dull one. The letters mean nothing: they say neither which ${it} came later nor which one was repaired.`,
    `Reply with only this JSON:\n{"order":["all the letters, best first"],"why":"one or two sentences for the creator: what the best ${it} has that the others don't, without naming a letter"}`,
  ].join("\n\n");
}
function readChoice(text: string, letters: string[]): { order: string[]; why: string } | null {
  const end = text.lastIndexOf("}") + 1;
  for (let a = text.indexOf("{"); a >= 0 && a < end; a = text.indexOf("{", a + 1)) {
    try {
      const r = JSON.parse(text.slice(a, end)) as { order?: unknown; why?: unknown };
      if (!Array.isArray(r.order)) continue;
      const order = [...new Set(r.order.map(x => String(x).trim().toUpperCase().slice(-1)))];
      if (order.length === letters.length && order.every(x => letters.includes(x))) return { order, why: typeof r.why === "string" ? firstSentence(r.why) : "" };
    } catch { /* not the start of the JSON yet */ }
  }
  return null;
}
function findings(o: Output): { must: Finding[]; should: Finding[] } {
  const measured = (m: Check["must"][number]): Finding => ({ what: `${m.check}: ${m.value} (wanted: ${m.want})`, fix: m.do });
  const seen = o.review?.defects ?? [];
  return {
    must: [...(o.error ? [{ what: "The final render doesn't work: " + o.error }] : []), ...(o.check?.must ?? []).map(measured), ...seen.filter(d => d.severity === "must")],
    should: [...seen.filter(d => d.severity === "should"), ...(o.check?.should ?? []).map(measured)],
  };
}

// A film with one of these is weak. With any other fault that must be repaired it is broken.
const SOFT = new Set(["a frozen picture", "the end card stands too long", "loudness", "true peak"]);
const broke = (o: Output) => (o.check?.must ?? []).filter(m => !SOFT.has(m.check));

export async function produce(p: {
  job: Job; threadId: string; request: string; extra: string; first: boolean; retry: boolean; history: Message[]; provider: string; reviewer?: Reviewer;
  turn: (t: Turn) => Promise<TurnResult>; alive: () => boolean; say: (text: string) => void;
}): Promise<TurnResult & { unfinished?: boolean }> {
  const { job, threadId } = p;
  const order = readJson<{ request?: string; settings?: Record<string, unknown> }>(path.join(job.dir, "production.json"));
  const settings = (order?.settings ?? {}) as { paidVoice?: boolean; passes?: number; imageEngine?: string };
  let rounds = Math.max(0, Math.min(4, Number(settings.passes ?? getSetting<number>("studioReviewRounds", 2)) || 0));
  const film = job.format === "mp4";
  openBridge(job.id, job.dir, { voice: settings.paidVoice === true, images: typeof settings.imageEngine === "string" ? settings.imageEngine : undefined });
  writeGuide(job.dir);
  const progress: Progress = { id: job.id, threadId, title: job.title, folder: job.folder, stage: "make", label: "", since: now(), startedAt: now(), round: 0, rounds, outputs: [], log: [] };
  live.set(threadId, progress);
  const show = () => broadcast("production.progress", progress);
  const stage = (s: Progress["stage"], label: string) => {
    Object.assign(progress, { stage: s, label, tool: undefined, since: now() });
    progress.log = [...progress.log.slice(-60), { at: now(), text: label }];
    try { fs.writeFileSync(path.join(job.dir, "review", "run.json"), JSON.stringify(progress, null, 1)); } catch { /* shown live anyway */ }
    show();
  };
  watchTools(job.id, (run, state) => {
    if (state === "said" || !DOING[run.verb]) return;
    const text = doing(job, run.verb);
    progress.tool = state === "started" ? text : undefined;
    if (state === "started") { if (progress.log.at(-1)?.text !== text) progress.log = [...progress.log.slice(-60), { at: now(), text }]; }
    else progress.sheet = newSheet(job, run.verb, run.startedAt) ?? progress.sheet;
    show();
  });
  const stopIfAsked = () => { if (!p.alive()) throw Error("Stopped."); };
  const broken = (r: TurnResult) => ["error", "unconfigured"].includes(r.providerUsed);
  const total = { input: 0, output: 0, tools: [] as TurnResult["toolCalls"] };
  const who = ASSISTANTS[p.provider] ?? "The assistant";
  let holdOn = (_session: string) => {};
  const turn = async (t: Turn): Promise<TurnResult> => {
    for (let ask = t; ;) {
      stopIfAsked();
      const r = await p.turn(ask);
      total.input += r.inputTokens; total.output += r.outputTokens;
      if (!t.quiet) total.tools.push(...r.toolCalls);
      stopIfAsked();
      // A film is long work, and a small plan can be used up in the middle of it. ArkOS keeps everything in place and goes on by itself.
      // A reviewer that was only borrowed isn't waited for: the maker's own model takes its place.
      const until = broken(r) && !t.as ? r.limit?.until : undefined;
      if (!until || until - Date.now() > LONGEST_WAIT) return r;
      if (r.cliSessionId && t.access === "make") holdOn(r.cliSessionId);
      await patience(until);
      ask = r.cliSessionId && t.access === "make" ? { ...t, prompt: GO_ON, history: undefined, resume: r.cliSessionId } : t;
    }
  };
  const patience = async (until: number) => {
    const { stage: at, label } = progress, margin = Math.min(45_000, Math.max(500, until - Date.now()));
    progress.wait = { who, until: new Date(until).toISOString() };
    stage(at, `Waiting for ${who}'s limit to reset ${whenText(until)}`);
    while (Date.now() < until + margin) { await new Promise(r => setTimeout(r, 500)); stopIfAsked(); }
    progress.wait = undefined;
    stage(at, label);
  };
  // The independent look. A light model is too mild with its own work, so a stronger one of the same account looks at it, if it can be had.
  let eyes = p.reviewer, saw = "";
  const look = async (prompt: string, images: string[]) => {
    const t: Turn = { prompt, images, access: "look", system: REVIEWER, quiet: true };
    if (eyes) {
      const r = await turn({ ...t, as: eyes });
      if (!broken(r)) { saw = eyes.name; return r; }
      eyes = undefined;
    }
    return turn(t);
  };
  const finish = (r: TurnResult, content = r.content): TurnResult => ({ ...r, content, toolCalls: total.tools, inputTokens: total.input, outputTokens: total.output });
  let outs: Output[] = [], shown = (_n: number): number | undefined => undefined;

  try {
    if (job.format !== "md") {
      let t = await toolchain(), trouble = "";
      if (t.missing.some(m => !m.manual)) {
        stage("make", "Getting the video tools (only once on this PC)");
        try { t = await setUpTools(line => { progress.tool = line.slice(0, 90); show(); }); }
        catch (err) { trouble = err instanceof Error ? err.message : ""; t = await toolchain(true); }
        stopIfAsked();
      }
      const lacking = t.missing.filter(m => m.id !== "voice");
      if (lacking.length) {
        stage("waiting", "Something ArkOS needs is not installed");
        return { content: ["**ArkOS can't make this yet: something is missing on this PC.**", ...lacking.map(m => "- " + m.text), ...(trouble ? ["", "What went wrong: " + trouble] : []), "", "Install it, start ArkOS again and press **Resume**. Your brief is saved."].join("\n"), reasoning: "", toolCalls: [], widgets: [], providerUsed: "unconfigured", inputTokens: 0, outputTokens: 0 };
      }
    }

    // ---- the assistant's own turn
    const jobs = Array.from({ length: job.count }, (_, i) => i + 1);
    let before = fingerprint(job.dir);
    const sessionFile = path.join(job.dir, "review", "session.json");
    const saved: Saved = p.first ? {} : readJson<Saved>(sessionFile) ?? {};
    const keep = (x: Partial<Saved>) => { Object.assign(saved, x); try { fs.writeFileSync(sessionFile, JSON.stringify(saved)); } catch { /* the chat still has it */ } };
    const left: Open | undefined = p.first ? undefined : saved.open ?? (jobs.every(n => drafted(job, n)) ? undefined : { at: "make" });
    const brief = p.first ? p.request : saved.brief || order?.request || p.request;
    // Resume sends the last message again. It is only news if the work that goes on doesn't hold it already.
    const said = p.retry && (brief.includes(p.request.trim()) || left?.ask?.includes(p.request.trim())) ? "" : p.request;
    // Resume, when only the render or the review was cut off, and "Improve" on a finished film: straight to render, review and repair.
    const straight = p.retry && job.format !== "md" && (!left || left.at === "render") && jobs.some(n => madeSomething(job, n));
    // A change to a finished film: what was accepted stays as it is, and only what went wrong with the change is repaired.
    const change = p.first || straight && !left ? "" : left ? left.change ?? "" : p.request;
    if (change) progress.rounds = rounds = Math.min(rounds, 1);
    const mark = (open: Open) => keep({ open: change ? { ...open, change } : open });
    const wanted = () => [brief, ...(saved.later ?? []).map(x => "Later: " + x)].join("\n\n");
    const cli = p.provider.replace(/-cli$/, "");
    const same = saved.id && saved.provider === p.provider && saved.home === cliHome(cli) ? saved.id : null;
    const versions = new Map<number, Version>();
    shown = n => versions.get(n)?.n;
    const wish = p.first || p.retry || job.format === "md" ? undefined : wishedVersion(p.request);
    if (wish && jobs.includes(wish.job)) {
      stage("render", `Bringing version ${wish.n} back`);
      const back = runTool(job.id, ["version", String(wish.n), "--job", String(wish.job)]), code = await back.done, file = exportName(job, wish.job);
      if (!code) for (const tool of film ? ["check", "compare"] : ["check"]) await runTool(job.id, [tool, ...(tool === "check" ? ["--sheets"] : []), "--job", String(wish.job)]).done;
      const it = versionsOf(job.dir).find(v => v.job === wish.job && v.n === wish.n);
      if (!code && it) versions.set(wish.job, it);
      outs = jobs.filter(n => fs.existsSync(path.join(job.dir, exportName(job, n)))).map(n => ({ job: n, file: exportName(job, n), check: readJson<Check>(path.join(job.dir, "review", `check-${String(n).padStart(3, "0")}.json`)), review: n === wish.job ? it?.review : undefined, same: n !== wish.job }));
      list();
      if (!code) keep({ open: null });
      stage(code && left ? "stopped" : "done", "Ready for you");
      const said = code ? back.text.trim() : `Version ${wish.n}${job.count > 1 ? " of output " + wish.job : ""} is back, film and source: \`${job.folder}/${file}\`. What you ask for next starts from it.`;
      return { content: code ? said : said + "\n\n" + report(job, outs.filter(o => !o.same), 0, []), reasoning: "", toolCalls: [], widgets: [], providerUsed: p.provider, inputTokens: 0, outputTokens: 0 };
    }
    // The assistant remembers what it did last. If an earlier version was put back since, that is no longer what lies there.
    const old: string[] = [];
    if (!p.first && job.format !== "md") for (const n of jobs) {
      const v = await unchanged(job.dir, path.join(job.dir, exportName(job, n)), n), later = versionsOf(job.dir).filter(x => x.job === n && v && x.n > v.n);
      if (v && later.length) old.push(`${path.basename(filmDir(job, n))}/ holds version ${v.n} again, film and source. What was changed after it, in version ${later.map(x => x.n).join(" and ")}, is not in it.`);
    }
    const back = old.length ? `Since your last turn an earlier version was put back: ${old.join(" ")} Read the source again before you change anything.` : "";
    const ask = (known: boolean) => (p.first ? firstPrompt(job, p.request) : left && left.at !== "render" ? carryOn(job, left, wanted(), said, known) : nextPrompt(job, p.request, known, back)) + p.extra;
    let r: TurnResult = { content: "", reasoning: "", toolCalls: [], widgets: [], providerUsed: p.provider, inputTokens: 0, outputTokens: 0 };
    let session = same;
    const remember = () => { if (session) keep({ id: session, provider: p.provider, home: cliHome(cli) }); };
    holdOn = id => { session = id; remember(); };
    // The idea comes first, from somebody who has read nothing about the tools. Where none can be had, the maker finds it, as STUDIO.md says.
    const findIdea = async () => {
      if (!film || straight || !(p.first || left?.at === "make") || ideaOf(job) || jobs.some(n => madeSomething(job, n)) || !conceptPrompt(job.dir, brief, job.count)) return;
      stage("make", "Finding the idea");
      let files = "", images: string[] = [];
      if ((readJson<{ inputs?: string[] }>(path.join(job.dir, "production.json"))?.inputs ?? []).some(f => !f.startsWith("reference-only."))) {
        const run = runTool(job.id, ["inputs"]);
        if (!await run.done) { files = run.text; images = fs.readdirSync(path.join(job.dir, "review")).filter(f => /^inputs.*\.jpg$/.test(f)).sort().slice(0, 6).map(f => "review/" + f); }
        stopIfAsked();
      }
      const env = await toolEnv(job.dir, { voice: settings.paidVoice === true, images: typeof settings.imageEngine === "string" ? settings.imageEngine : undefined });
      const t: Turn = { prompt: conceptPrompt(job.dir, brief, job.count, { files, pictures: images.length, paints: Boolean(env.ARKOS_CODEX || env.ARKOS_AGY) })!, images, access: "look", quiet: true, system: DIRECTOR };
      let r = await turn(eyes ? { ...t, as: eyes } : t);
      if (eyes && broken(r)) r = await turn(t);
      const all = broken(r) ? null : readConcepts(r.content, job.count);
      if (!all) return;
      fs.mkdirSync(path.join(job.dir, "film"), { recursive: true });
      fs.writeFileSync(path.join(job.dir, "film", "idea.md"), conceptText(all, job.count) + "\n");
      p.say(all.map(c => `**The idea${job.count > 1 ? " " + c.output : ""}:** ${c.idea}`).join("\n\n") + "\n\n");
      before = fingerprint(job.dir);
    };
    await findIdea();
    if (!straight) {
      keep({ brief, said: p.request, turn: left?.at === "repair" && saved.turn ? saved.turn : now() });
      mark(left && left.at !== "render" ? left : { at: p.first ? "make" : "change", ask: p.first ? undefined : nextPrompt(job, p.request, true) });
      stage("make", p.first ? film ? "Making the film" : "Making it" : left ? "Going on where it stopped" : "Working on your message");
      r = await turn(same ? { prompt: ask(true), resume: same, access: "make" } : { prompt: ask(false), history: p.history, access: "make" });
      // A session can be gone (another account, a cleaned-up CLI). The saved chat and the files carry the work on.
      if (same && broken(r) && !r.limit && fingerprint(job.dir) === before) r = await turn({ prompt: ask(false), history: p.history, access: "make" });
      session = r.cliSessionId ?? null;
      remember();
      if (broken(r)) { stage("failed", "The assistant stopped"); return finish(r); }
    } else keep({ brief, turn: saved.turn ?? now() });
    const asks = (x: TurnResult) => /^\W*NEED FROM YOU\b/im.test(x.content);
    if (job.format === "md") { keep({ open: null }); stage("done", "Answered"); return finish(r); }
    // Only a question was asked. What was unfinished before stays so.
    if (!straight && !p.first && fingerprint(job.dir) === before && !asks(r)) { keep({ open: left ?? null }); stage(left ? "stopped" : "done", "Answered"); return finish(r); }
    for (let i = 0; i < 2 && !asks(r); i++) {
      const open = jobs.filter(n => !madeSomething(job, n));
      if (!open.length) break;
      stage("make", "Carrying on: " + (job.count > 1 ? `${open.length} of ${job.count} still to make` : film ? "the film isn't made yet" : "it isn't made yet"));
      const more = await turn({ prompt: `This isn't finished: there is no ${film ? "film source" : "design"} yet for output ${open.join(", ")}. Run ./studio.cmd status and carry on from what is there, through to ./studio.cmd ${film ? "draft" : "final"}.`, resume: session, access: "make" });
      if (broken(more)) { stage("failed", "The assistant stopped"); return finish(more, r.content + "\n\n" + more.content); }
      r = more; session = r.cliSessionId ?? session; remember();
    }
    if (!p.first && !straight && said && !(saved.later ?? []).includes(said.trim())) keep({ later: [...saved.later ?? [], said.trim()].slice(-12) });
    if (asks(r) || !jobs.some(n => madeSomething(job, n))) { mark({ ...(jobs.every(n => drafted(job, n)) ? { at: "change", ask: saved.open?.ask } : { at: "make" }), asked: asks(r) } as Open); stage("waiting", "Waiting for you"); return finish(r); }

    // ---- render, check, review, repair
    const notes: string[] = [];
    const halted = (x: TurnResult) => `The repairs stopped before they were finished. ${x.content.replace(/\*\*/g, "").split("\n").filter(Boolean)[0].slice(0, 200)} ${x.limit ? "Press Resume then, or choose another assistant and press it now." : "Press Resume to go on with them, with another assistant if you like."}`;
    let repaired = 0, mended = 0, mending = false, stopped = false;
    for (let round = !straight && left?.at === "repair" ? left.round ?? 0 : 0; ; round++) {
      progress.round = Math.min(round, rounds);
      mark({ at: "render" });
      const prior = outs;
      outs = [];
      for (const n of jobs.filter(n => madeSomething(job, n))) {
        stopIfAsked();
        const there = path.join(job.dir, exportName(job, n)), rest = prior.find(o => o.job === n);
        // Rendered a moment ago, and what had to be put right was in another output.
        if (rest && (rest.same || mending && !rest.error && await unchanged(job.dir, there, n))) { outs.push(rest); continue; }
        // Nothing of this one was touched: it needs no new render, and no new review either, unless one was asked for.
        const old = round === 0 && !p.first && !mending ? await unchanged(job.dir, there, n) : undefined;
        if (old) {
          const measured = () => readJson<Check>(path.join(job.dir, "review", `check-${String(n).padStart(3, "0")}.json`));
          if (measured()?.sha256?.slice(0, 40) !== await sha(there) || !sheetsOf(job, n).length) await runTool(job.id, ["check", "--sheets", "--job", String(n)]).done;
          note(job.dir, old, { turn: saved.turn!, aside: false });
          versions.set(n, old);
          outs.push({ job: n, file: exportName(job, n), check: measured(), review: straight ? undefined : old.review, same: !straight });
          continue;
        }
        stage("render", (repaired ? "Rendering the repaired version" : film ? "Rendering the final film" : "Making the final picture") + (job.count > 1 ? ` (${n} of ${job.count})` : ""));
        const started = Date.now() - 1000, run = runTool(job.id, ["final", "--job", String(n)]);
        const code = await run.done;
        stopIfAsked();
        const file = exportName(job, n), checkFile = path.join(job.dir, "review", `check-${String(n).padStart(3, "0")}.json`);
        const fresh = fs.existsSync(checkFile) && fs.statSync(checkFile).mtimeMs >= started;
        const o: Output = { job: n, file, check: fresh ? readJson<Check>(checkFile) : undefined, error: code ? run.text.trim().split("\n").slice(-14).join("\n").slice(-1200) : undefined };
        outs.push(o);
        versions.delete(n);
        if (!code && fs.existsSync(path.join(job.dir, file))) versions.set(n, await keepVersion(job.dir, path.join(job.dir, file), {
          job: n, turn: saved.turn!, hard: broke(o).length, match: o.check?.style_match ?? null }, stillsOf(job, n)));
      }
      list();
      const failed = outs.filter(o => o.error);
      mending = failed.length > 0 && mended < 3;
      if (mending) {
        mended++;
        stage("repair", film ? "The final render stopped. Putting that right" : "The picture didn't come out. Putting that right");
        p.say("\n\n---\n\n");
        const mend = mendPrompt(job, failed, change);
        mark({ at: "repair", ask: mend, round });
        const fixed = await turn({ prompt: mend, resume: session, access: "make" });
        if (broken(fixed)) { stopped = true; notes.push(halted(fixed)); break; }
        r = fixed; session = r.cliSessionId ?? session; remember();
        round--;                                                                 // the same round once more
        continue;
      }
      if (failed.length === outs.length) break;
      // The last version is looked at too, although nothing is repaired after it: that decides which version is handed over, and says honestly what is still open.
      const toSee = outs.filter(o => !o.error && !o.same && sheetsOf(job, o.job).length);
      if (rounds && round === 0 && toSee.length > 4) notes.push(`The independent review looked at outputs ${toSee.slice(0, 4).map(o => o.job).join(", ")}. The others were ${film ? "only measured" : "not reviewed"}: ask for a review of the ones you care about.`);
      if (rounds) for (const o of toSee.slice(0, 4)) {
        stage("review", (!film ? round >= rounds ? "A last look" : "A second pair of eyes looks at it" : round >= rounds ? "A last look beside the reference" : "A second pair of eyes compares it with the reference") + (job.count > 1 ? ` (${o.job} of ${job.count})` : ""));
        const sheets = sheetsOf(job, o.job);
        const seen = await look(reviewPrompt(job, o, wanted(), sheets, change), sheets);
        o.review = broken(seen) ? undefined : readReview(seen.content) ?? undefined;
        const v = versions.get(o.job);
        if (v && o.review) note(job.dir, v, { review: o.review });
        if (!o.review) notes.push(`The independent review of version ${v?.n ?? round + 1} could not be read, so it was judged by the measured checks only.`);
      }
      list();
      if (round >= rounds) break;
      const work = outs.filter(o => !o.same), open = work.map(findings), musts = open.reduce((s, f) => s + f.must.length, 0), all = open.reduce((s, f) => s + f.should.length, musts);
      if (!musts && (change || work.every(o => !o.review || o.review.verdict === "ship") && all <= 2 * work.length)) break;
      const points = change ? musts : all;
      stage("repair", `Repairing ${points} ${points === 1 ? "point" : "points"} from the review` + (rounds > 1 ? ` (round ${round + 1} of ${rounds})` : ""));
      p.say("\n\n---\n\n");
      const were = fingerprint(job.dir), repair = repairPrompt(job, work, round + 1, rounds, change);
      mark({ at: "repair", ask: repair, round: round + 1 });
      const fixed = await turn({ prompt: repair, resume: session, access: "make" });
      if (broken(fixed)) { stopped = true; notes.push(halted(fixed)); break; }
      r = fixed; session = r.cliSessionId ?? session; remember();
      if (fingerprint(job.dir) === were) break;
      repaired++;
    }

    // ---- a repair may never leave a worse film behind
    if (!stopped) for (const o of outs) {
      const mine = versionsOf(job.dir).filter(v => v.job === o.job && v.turn === saved.turn && !v.aside), last = versions.get(o.job);
      if (o.same || !mine.length || mine.length === 1 && last) continue;
      const fit = standing(mine), of = job.count > 1 ? " of output " + o.job : "";
      const chosen = rounds && !change && fit.length > 1 && outs.indexOf(o) < 4 ? await choose(o, fit) : { best: fit.at(-1)!, why: "", close: false, seen: 0 };
      const best = chosen.best, back = !last || best.n !== last.n;
      for (const v of mine) if (v.n !== best.n) note(job.dir, v, { aside: true });
      const compared = `The ${fit.length} versions${of} were compared side by side twice, without a word on which was which.`;
      if (!back) { if (chosen.seen > 1) notes.push(`${compared} ${chosen.close ? "It was close, so the last one stays" : "The last one won"}. ${chosen.why}`.trim()); continue; }
      const ill = broke(o).map(m => m.check).join(", ");
      notes.push(o.error ? `The last repair could not be rendered, so version ${best.n}${of} was kept, film and source.`
        : last && !fit.some(v => v.n === last.n) ? `The last repair broke something (${ill || "it measured worse"}), so version ${best.n}${of} was kept, film and source.`
        : `${compared} Version ${best.n}${chosen.close ? " came out ahead" : " won"} and is the one you get, film and source. ${chosen.why}`.trim());
      if (last) notes.push(`The last list of changes above belongs to version ${last.n}. It is still there: ${job.folder}/review/versions/${last.file}. Write "take version ${last.n}" if you like it better.`);
      await restoreVersion(job.dir, path.join(job.dir, o.file), best);
      await runTool(job.id, ["check", "--sheets", "--job", String(o.job)]).done;
      Object.assign(o, { check: readJson<Check>(path.join(job.dir, "review", `check-${String(o.job).padStart(3, "0")}.json`)), review: best.review, error: undefined });
      versions.set(o.job, best);
    }
    const beside = (o: Output) => path.join(job.dir, "review", `side-by-side-${String(o.job).padStart(3, "0")}.mp4`);
    if (film) for (const o of outs.slice(0, 6)) {
      const made = path.join(job.dir, o.file);
      if (!fs.existsSync(made) || o.same && fs.existsSync(beside(o)) && fs.statSync(beside(o)).mtimeMs >= fs.statSync(made).mtimeMs) continue;
      stage("render", "Putting it beside the reference");
      await runTool(job.id, ["compare", "--job", String(o.job)]).done;
      stopIfAsked();
    }
    list();
    if (p.reviewer && film) notes.push(`A light model made this${saw ? `, so ${saw} reviewed it` : ""}. For films as rich as the examples, choose ${saw || p.reviewer.name} or a stronger model below the text box and press **Improve it**.`);
    // A file in exports/ proves nothing: it can be the film before this change, or one the assistant put there itself.
    const missing = outs.filter(o => o.error || !fs.existsSync(path.join(job.dir, o.file))).length + job.count - outs.length;
    if (!stopped && !missing) keep({ open: null });
    stage("done", !missing ? stopped ? "Ready to watch, the repairs aren't finished" : "Ready for you" : missing < job.count ? "Not all outputs could be made" : film ? "The film isn't finished yet" : "The picture isn't finished yet");
    return { ...finish(r, [(r.closing ?? r.content).trim(), report(job, outs, repaired, notes)].filter(Boolean).join("\n\n")), unfinished: stopped || missing > 0 };

    /** Two looks at all versions, in opposite order: whatever lies first is liked a little better, whoever looks. */
    async function choose(o: Output, all: Version[]): Promise<{ best: Version; why: string; close: boolean; seen: number }> {
      stage("review", "Comparing the versions side by side" + (job.count > 1 ? ` (${o.job} of ${job.count})` : ""));
      const looks: Array<{ order: Version[]; why: string }> = [], first = shuffled(all), copies = new Set<string>();
      for (const row of [first, [...first].reverse()]) {
        const letters = row.map((_, i) => String.fromCharCode(65 + i));
        const pictures = row.flatMap((v, i) => (v.sheets?.length ? v.sheets : film ? [] : [v.file]).map((f, k) => {
          const to = `review/versions/cut-${letters[i]}-${k + 1}${path.extname(f)}`;
          fs.copyFileSync(versionFile(job.dir, f), path.join(job.dir, to));
          copies.add(path.join(job.dir, to));
          return { file: to, letter: letters[i] };
        }));
        if (new Set(pictures.map(x => x.letter)).size < row.length) break;
        const seen = await look(choicePrompt(job, wanted(), pictures, letters), pictures.map(x => x.file));
        const said = broken(seen) ? null : readChoice(seen.content, letters);
        if (!said) break;
        looks.push({ order: said.order.map(x => row[letters.indexOf(x)]), why: said.why });
      }
      for (const f of copies) fs.rmSync(f, { force: true });
      if (looks.length < 2) return { best: all.at(-1)!, why: "", close: false, seen: looks.length };
      const { best, close } = winner(looks[0].order, looks[1].order);
      return { best, close, why: looks.find(l => l.order[0].n === best.n)?.why ?? "", seen: 2 };
    }
    function list() {
      progress.outputs = outs.map(o => {
        const f = findings(o), side = `review/side-by-side-${String(o.job).padStart(3, "0")}.mp4`;
        return { job: o.job, file: o.file, ok: !f.must.length, match: o.check?.style_match ?? null, seconds: o.check?.numbers.seconds, lufs: o.check?.sound?.lufs, open: [...f.must, ...f.should].map(x => x.what).slice(0, 12),
          compare: fs.existsSync(path.join(job.dir, side)) ? side : undefined, sheets: sheetsOf(job, o.job), verdict: o.review?.verdict, scores: o.review?.scores,
          versions: versionsOf(job.dir).filter(v => v.job === o.job && fs.existsSync(versionFile(job.dir, v.file))).map(v => ({ n: v.n, file: "review/versions/" + v.file, now: v.n === shown(o.job) })) };
      });
      show();
    }
  } catch (err) {
    // A new message can have taken over this production already. Then its tools and its progress aren't ours to touch.
    if (live.get(threadId) === progress) stopTools(job.id);
    const stopped = !p.alive();
    if (stopped) { if (live.get(threadId) === progress) stage("stopped", "Stopped"); }
    else stage("failed", err instanceof Error ? err.message.slice(0, 160) : "It could not be finished");
    throw err;
  } finally {
    if (live.get(threadId) === progress) watchTools(job.id, undefined);
    setTimeout(() => { if (live.get(threadId) === progress) live.delete(threadId); }, 60_000).unref();
  }
}

/** A finding's first sentence, whole. A point that breaks off in the middle of a word helps nobody. */
function firstSentence(text: string): string {
  const t = text.trim().replace(/\s+/g, " "), one = t.match(/^.{25,280}?[.!?](?=\s|$)/)?.[0];
  return one ?? (t.length > 280 ? t.slice(0, 280).replace(/\s+\S*$/, "") + " …" : t);
}

/** A finished picture's size, from the first bytes of the PNG. */
function pictureFacts(file: string): string[] {
  try {
    const head = Buffer.alloc(24), fd = fs.openSync(file, "r");
    try { fs.readSync(fd, head, 0, 24, 0); } finally { fs.closeSync(fd); }
    return head.toString("ascii", 12, 16) === "IHDR" ? [`${head.readUInt32BE(16)}×${head.readUInt32BE(20)}`, "PNG"] : [];
  } catch { return []; }
}

/** The honest lines under a delivery: what was measured, what was repaired, what is still open. */
function report(job: Job, outs: Output[], repaired: number, notes: string[]): string {
  const rows: string[] = [], better: string[] = [];
  for (const o of outs) {
    const c = o.check, n = c?.numbers, name = outs.length > 1 ? `Output ${o.job}: ` : "";
    if (o.same && outs.length > 1) { rows.push(`- ${name}not touched`); continue; }
    const facts = n ? [`${n.seconds.toFixed(1)} s`, `${n.width}×${n.height}`, `${Math.round(n.fps)} fps`, c?.sound ? `${c.sound.lufs} LUFS` : "no sound"] : job.format === "png" ? pictureFacts(path.join(job.dir, o.file)) : [];
    if (facts.length) rows.push(`- ${name}${facts.join(", ")}${c?.style_match != null ? `. Movement, pace, detail and colour measure ${c.style_match}% of the style's own films` : ""}`);
    if (o.error) rows.push(`- ${name}**not finished:** the final ${job.format === "png" ? "picture" : "film"} could not be made. The tool said: ${o.error.split("\n").filter(Boolean).slice(-2).join(" ").slice(0, 300)}`,
      `- Press **Resume** to try again, with another assistant if you like.${fs.existsSync(path.join(job.dir, o.file)) ? ` The file in ${job.folder}/exports is not a checked version.` : ""}`);
    const open = [...(c?.must ?? []), ...(c?.should ?? [])].slice(0, 4).map(x => `${x.check} (${x.value})`), seen = (o.review?.defects ?? []).slice(0, 4).map(d => (d.at !== undefined && job.format === "mp4" ? `At ${d.at} s: ` : "") + firstSentence(d.what));
    if (open.length) rows.push(`- ${name}still open in the measurements: ${open.join("; ")}`);
    better.push(...seen.map(x => `- ${name}${x}`));
  }
  return [["**Checked by ArkOS**", ...rows, repaired ? `- ${repaired} repair ${repaired > 1 ? "rounds" : "round"} after an independent review${job.format === "mp4" ? " beside the reference" : ""}` : "", ...notes.map(n => "- " + n)].filter(Boolean).join("\n"),
    better.length ? ["**What could still be better**", ...better, "", "Write which of these you want changed, or press **Improve it** for another review and repair."].join("\n") : ""].filter(Boolean).join("\n\n");
}
