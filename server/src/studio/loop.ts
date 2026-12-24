// One production, from the brief to a checked film. The agent makes it. ArkOS renders and measures it. Someone who didn't make it
// compares it with the reference. The same agent repairs what was found. Only then does the creator see it.
import fs from "node:fs";
import path from "node:path";
import { getSetting } from "../db.js";
import { broadcast } from "../wsHub.js";
import type { TurnResult } from "../providers/llmRouter.js";
import { cliHome } from "../providers/cliRuntime.js";
import { openBridge, runTool, stopTools, watchTools } from "./bridge.js";
import { reviewRules, writeGuide } from "./guide.js";
import { setUpTools, toolchain } from "./toolchain.js";
import { bestOf, judged, keepVersion, restoreVersion, versionsOf, type Version } from "./versions.js";

type Message = { role: string; content: string };
export type Turn = { prompt: string; history?: Message[]; resume?: string | null; images?: string[]; access: "make" | "look"; system?: string; quiet?: boolean };
export type Finding = { what: string; fix?: string; at?: number };
type Defect = Finding & { severity: "must" | "should" };
type Review = { verdict: "ship" | "fix"; scores: Record<string, number>; defects: Defect[]; best?: string };
type Check = {
  ok: boolean; style_match: number | null; file: string; sha256: string;
  must: Array<{ check: string; value: string; want: string; do: string }>; should: Array<{ check: string; value: string; want: string; do: string }>;
  numbers: Record<string, number>; sound: { lufs: number; peak_dbtp: number } | null;
};
type Output = { job: number; file: string; check?: Check; review?: Review; error?: string };
export interface Progress {
  id: string; threadId: string; title: string; folder: string;
  stage: "make" | "render" | "review" | "repair" | "done" | "waiting" | "stopped" | "failed";
  label: string; tool?: string; since: string; startedAt: string; round: number; rounds: number;
  outputs: Array<{ job: number; file: string; ok: boolean; match: number | null; seconds?: number; lufs?: number; open: string[]; compare?: string; sheets: string[]; verdict?: string; scores?: Record<string, number> }>;
  log: Array<{ at: string; text: string }>;
}
export interface Job { id: string; dir: string; folder: string; title: string; recipe: string; count: number; format: string }
// The step that was under way. It is written down before the step begins, so that a run which breaks off can go on from there,
// with the same assistant or with another one.
type Open = { at: "make" | "change" | "repair" | "render"; ask?: string; round?: number; asked?: boolean };
type Saved = { id?: string; provider?: string; home?: string; brief?: string; turn?: string; open?: Open | null };

const DOING: Record<string, string> = {
  start: "Setting up the style's working files", voice: "Recording the voice", art: "Making the pictures", image: "Making a picture", build: "Building and checking the page",
  look: "Looking at stills", sound: "Mixing voice, music and sound", draft: "Rendering a draft", final: "Rendering the final film", check: "Measuring the film",
  compare: "Putting it beside the reference", words: "Timing every word", cuts: "Finding every cut", inputs: "Looking at your files", photo: "Finding photographs", edit: "Cutting your footage",
  beats: "Finding the beats", apart: "Taking the reference apart", example: "Studying a finished film",
};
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
      if (e.name.startsWith(".") || e.isSymbolicLink() || ["renders", "node_modules", "_tmp"].includes(e.name)) continue;
      const p = path.join(folder, e.name);
      if (e.isDirectory()) { if (depth < 6) walk(p, depth + 1); continue; }
      const s = fs.statSync(p);
      rows.push(`${path.relative(dir, p)}|${s.size}|${Math.round(s.mtimeMs)}`);
    }
  };
  for (const name of fs.readdirSync(dir)) if (/^film(-\d{3})?$|^exports$/.test(name)) walk(path.join(dir, name), 0);
  return rows.sort().join("\n");
}
const filmDir = (job: Job, n: number) => path.join(job.dir, n === 1 ? "film" : "film-" + String(n).padStart(3, "0"));
const exportName = (job: Job, n: number) => `exports/output-${String(n).padStart(3, "0")}.${job.format}`;
const madeSomething = (job: Job, n: number) => ["src/film.html", "src/index.html", "index.html"].some(f => fs.existsSync(path.join(filmDir(job, n), f))) || fs.existsSync(path.join(job.dir, exportName(job, n)));
const drafted = (job: Job, n: number) => fs.existsSync(path.join(job.dir, exportName(job, n))) || ["draft", "delivery"].some(q => fs.existsSync(path.join(filmDir(job, n), "renders", `picture-${q}.mp4`)));
const tagOf = (n: number) => n === 1 ? "final" : "final-" + n;
function sheetsOf(job: Job, n: number): string[] {
  if (job.format === "png") return fs.existsSync(path.join(job.dir, exportName(job, n))) ? [exportName(job, n)] : [];
  const mine = new RegExp(`^${tagOf(n)}-(film(-\\d+)?|beside-(reference(-\\d+)?|example)|cuts)\\.jpg$`);
  try { return fs.readdirSync(path.join(job.dir, "review")).filter(f => mine.test(f)).sort().map(f => "review/" + f); } catch { return []; }
}

const quoted = (text: string) => `"""\n${text.trim()}\n"""`;
const AFTER = "When you stop, ArkOS renders the final version, measures it, and has someone who didn't make it compare it with the reference. What they find comes back to you to repair.";
function firstPrompt(job: Job, request: string): string {
  return [
    `Make this production: "${job.title}". ${job.count > 1 ? `It has ${job.count} outputs, one for each file in jobs/. Finish the first one completely before you start the next. If STUDIO.md says they are versions of one ${job.format === "mp4" ? "film" : "design"}, each further one starts as a copy (./studio.cmd vary) and changes only what its brief changes. Otherwise each one has its own idea, its own pictures and its own build, not the same page with other words.` : "It has one output."}`,
    "Read STUDIO.md from top to bottom first, then production.json. STUDIO.md is the whole procedure, in order. Follow it.",
    `Carry it through to ${job.format === "mp4" ? "a finished draft" : "a finished result"} that you have looked at yourself and would defend beside the reference. Don't stop to ask for approval: decide, and say in your reply what you decided. Only if something is missing that nobody but the creator can give, end your reply with a line that starts with NEED FROM YOU: and says exactly what.`,
    AFTER,
    "What the creator asked for, in their own words:",
    quoted(request),
  ].join("\n\n");
}
function nextPrompt(request: string, resumed: boolean): string {
  return [
    resumed ? "The creator now says:" : "This production is already under way. Read STUDIO.md, then run ./studio.cmd status to see what is there. The creator now says:",
    quoted(request),
    "If this is a question, answer it and change nothing. If it asks for a change, make exactly that change and whatever it directly touches, keep everything else as it is, then run ./studio.cmd draft and look at every sheet before you stop.",
  ].join("\n\n");
}
/** For a run that broke off: the assistant that goes on may be another one, which has seen nothing of it. */
function carryOn(job: Job, left: Open, brief: string, said: string, same: boolean): string {
  const catchUp = same ? "" : "Read STUDIO.md from top to bottom first, then production.json. Then run ./studio.cmd status, and open film/plan.md, film/sources.md and the film's source, to see what is there and why.";
  const rows = left.at === "make" ? [
    left.asked ? `Go on with this production: "${job.title}". It waited for the creator.` : `Go on with this production: "${job.title}". It was interrupted before its first draft was finished.`,
    catchUp,
    `Keep what is done and good, and don't make it a second time. Go on from there in STUDIO.md's order, through to ${job.format === "mp4" ? "a finished draft" : "a finished result"} that you have looked at yourself and would defend beside the reference. Don't stop to ask for approval. ${AFTER}`,
    "What the creator asked for at the start, in their own words:", quoted(brief),
  ] : [
    `Go on with this production: "${job.title}". It was interrupted in the middle of the work below, so some of it may be done already: look first, then finish the rest.`,
    catchUp, left.ask ?? "",
  ];
  if (said) rows.push(left.asked ? "You asked the creator for something. They answer:" : "The creator now says (if it is only a question, answer it and change nothing):", quoted(said));
  return rows.filter(Boolean).join("\n\n");
}
function repairPrompt(job: Job, outs: Output[], round: number, rounds: number): string {
  const lines: string[] = [];
  for (const o of outs) {
    const { must, should } = findings(o);
    if (!must.length && !should.length) continue;
    if (outs.length > 1) lines.push(`Output ${o.job} (${o.file})`);
    const row = (f: Finding, i: number) => `${i + 1}. ${f.at !== undefined ? `At ${f.at} s: ` : ""}${f.what}${f.fix ? ` → ${f.fix}` : ""}`;
    if (must.length) lines.push("MUST be repaired", ...must.map(row));
    if (should.length) lines.push("SHOULD be better, most visible first", ...should.map(row));
    if (o.review?.best) lines.push("Keep as it is: " + o.review.best);
  }
  const sheets = outs.flatMap(o => sheetsOf(job, o.job));
  return [
    `ArkOS rendered your work, measured it and had it reviewed beside the reference. Repair round ${round} of ${rounds}.`,
    sheets.length ? "First look at the same sheets yourself: " + sheets.join(", ") + "." : "",
    lines.join("\n"),
    "Repair the cause in the source, not the symptom, and don't trade one fault for another. Every MUST has to be gone. Work through the SHOULD list from the top; if you leave one, say why. Look at each repaired moment with ./studio.cmd look, then run ./studio.cmd draft and look at all its sheets. Then stop with a short list of what you changed.",
  ].filter(Boolean).join("\n\n");
}

const REVIEWER = "You review films that someone else made, before the client sees them. You only look and report; you change no file and run no command. You are exact, demanding and fair: you name what is visible, with its time, and how to repair it. You don't praise, and you never report something you can't point to in the pictures or the numbers.";
function reviewPrompt(job: Job, o: Output, request: string, sheets: string[]): string {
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
    lines?.length ? "What the voice says, with its times in seconds:\n" + lines.map(l => `${l.start.toFixed(1)}-${l.end.toFixed(1)}  ${l.text}`).join("\n") : "",
    o.check ? "Measured by ArkOS (already known, don't repeat it): " + JSON.stringify({ ...o.check.numbers, sound: o.check.sound, style_match: o.check.style_match, must: o.check.must.map(m => m.check), should: o.check.should.map(m => m.check) }) : "",
    ...rules,
    `Reply with only this JSON:\n{"verdict":"ship or fix","scores":{"idea":1-5,"look":1-5,"movement":1-5,"type":1-5,"level":1-5},"defects":[{"at":12.5,"severity":"must or should","what":"what is visible and why a viewer notices","fix":"the exact change"}],"best":"one sentence: what already works and must stay"}\n"must" is for what a client would send back: wrong or cut-off words, things covering each other, empty or broken moments, a picture that doesn't fit what is said, the reference's own content or brand. "should" is for what separates it from the reference. At most 10 defects, the most visible first. "level" is how close it comes to the reference as a finished piece; 5 means you could not tell which one the professional made. "ship" means you would put it beside the reference today.`,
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

export async function produce(p: {
  job: Job; threadId: string; request: string; extra: string; first: boolean; retry: boolean; history: Message[]; provider: string;
  turn: (t: Turn) => Promise<TurnResult>; alive: () => boolean; say: (text: string) => void;
}): Promise<TurnResult & { unfinished?: boolean }> {
  const { job, threadId } = p;
  const order = readJson<{ request?: string; settings?: Record<string, unknown> }>(path.join(job.dir, "production.json"));
  const settings = (order?.settings ?? {}) as { paidVoice?: boolean; passes?: number; imageEngine?: string };
  const rounds = Math.max(0, Math.min(4, Number(settings.passes ?? getSetting<number>("studioReviewRounds", 2)) || 0));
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
    progress.tool = state === "started" ? DOING[run.verb] : undefined;
    if (state === "started") progress.log = [...progress.log.slice(-60), { at: now(), text: DOING[run.verb] }];
    show();
  });
  const stopIfAsked = () => { if (!p.alive()) throw Error("Stopped."); };
  const broken = (r: TurnResult) => ["error", "unconfigured"].includes(r.providerUsed);
  const total = { input: 0, output: 0, tools: [] as TurnResult["toolCalls"] };
  const turn = async (t: Turn) => {
    stopIfAsked();
    const r = await p.turn(t);
    total.input += r.inputTokens; total.output += r.outputTokens;
    if (!t.quiet) total.tools.push(...r.toolCalls);
    stopIfAsked();
    return r;
  };
  const finish = (r: TurnResult, content = r.content): TurnResult => ({ ...r, content, toolCalls: total.tools, inputTokens: total.input, outputTokens: total.output });

  try {
    if (job.format !== "md") {
      let t = await toolchain(), trouble = "";
      if (t.missing.some(m => m.id !== "ffmpeg")) {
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
    const before = fingerprint(job.dir);
    const sessionFile = path.join(job.dir, "review", "session.json");
    const saved: Saved = p.first ? {} : readJson<Saved>(sessionFile) ?? {};
    const keep = (x: Partial<Saved>) => { Object.assign(saved, x); try { fs.writeFileSync(sessionFile, JSON.stringify(saved)); } catch { /* the chat still has it */ } };
    const left: Open | undefined = p.first ? undefined : saved.open ?? (jobs.every(n => drafted(job, n)) ? undefined : { at: "make" });
    const brief = p.first ? p.request : saved.brief || order?.request || p.request;
    // Resume sends the last message again. It is only news if the work that goes on doesn't hold it already.
    const said = p.retry && (p.request.trim() === brief.trim() || left?.ask?.includes(p.request.trim())) ? "" : p.request;
    // Resume, when only the render or the review was cut off, and "Improve" on a finished film: straight to render, review and repair.
    const straight = p.retry && job.format !== "md" && (!left || left.at === "render") && jobs.some(n => madeSomething(job, n));
    const cli = p.provider.replace(/-cli$/, "");
    const same = saved.id && saved.provider === p.provider && saved.home === cliHome(cli) ? saved.id : null;
    const ask = (known: boolean) => (p.first ? firstPrompt(job, p.request) : left && left.at !== "render" ? carryOn(job, left, brief, said, known) : nextPrompt(p.request, known)) + p.extra;
    let r: TurnResult = { content: "", reasoning: "", toolCalls: [], widgets: [], providerUsed: p.provider, inputTokens: 0, outputTokens: 0 };
    let session = same;
    const remember = () => { if (session) keep({ id: session, provider: p.provider, home: cliHome(cli) }); };
    if (!straight) {
      keep({ brief, turn: left?.at === "repair" && saved.turn ? saved.turn : now(), open: left && left.at !== "render" ? left : { at: p.first ? "make" : "change", ask: p.first ? undefined : nextPrompt(p.request, true) } });
      stage("make", p.first ? film ? "Making the film" : "Making it" : left ? "Going on where it stopped" : "Working on your message");
      r = await turn(same ? { prompt: ask(true), resume: same, access: "make" } : { prompt: ask(false), history: p.history, access: "make" });
      // A session can be gone (another account, a cleaned-up CLI). The saved chat and the files carry the work on.
      if (same && broken(r) && fingerprint(job.dir) === before) r = await turn({ prompt: ask(false), history: p.history, access: "make" });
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
    if (asks(r) || !jobs.some(n => madeSomething(job, n))) { keep({ open: { ...(jobs.every(n => drafted(job, n)) ? { at: "change", ask: saved.open?.ask } : { at: "make" }), asked: asks(r) } as Open }); stage("waiting", "Waiting for you"); return finish(r); }

    // ---- render, check, review, repair
    const versions = new Map<number, Version>();
    const notes: string[] = [];
    let outs: Output[] = [], repaired = 0, stopped = false;
    for (let round = !straight && left?.at === "repair" ? left.round ?? 0 : 0; ; round++) {
      progress.round = Math.min(round, rounds);
      keep({ open: { at: "render" } });
      outs = [];
      for (const n of jobs.filter(n => madeSomething(job, n))) {
        stopIfAsked();
        stage("render", (repaired ? "Rendering the repaired version" : film ? "Rendering the final film" : "Making the final picture") + (job.count > 1 ? ` (${n} of ${job.count})` : ""));
        const started = Date.now() - 1000, run = runTool(job.id, ["final", "--job", String(n)]);
        const code = await run.done;
        stopIfAsked();
        const file = exportName(job, n), checkFile = path.join(job.dir, "review", `check-${String(n).padStart(3, "0")}.json`);
        const fresh = fs.existsSync(checkFile) && fs.statSync(checkFile).mtimeMs >= started;
        const o: Output = { job: n, file, check: fresh ? readJson<Check>(checkFile) : undefined, error: code ? run.text.trim().split("\n").slice(-14).join("\n").slice(-1200) : undefined };
        outs.push(o);
        versions.delete(n);
        if (!code && fs.existsSync(path.join(job.dir, file))) versions.set(n, await keepVersion(job.dir, filmDir(job, n), path.join(job.dir, file), {
          job: n, turn: saved.turn!, hard: (o.check?.must ?? []).filter(m => !SOFT.has(m.check)).length, match: o.check?.style_match ?? null }));
      }
      list();
      // The last version is looked at too, although nothing is repaired after it: that decides which version is handed over, and says honestly what is still open.
      if (rounds) for (const o of outs.filter(o => !o.error && sheetsOf(job, o.job).length).slice(0, 4)) {
        stage("review", (round >= rounds ? "A last look beside the reference" : "A second pair of eyes compares it with the reference") + (job.count > 1 ? ` (${o.job} of ${job.count})` : ""));
        const sheets = sheetsOf(job, o.job);
        const seen = await turn({ prompt: reviewPrompt(job, o, brief + (said && said !== brief ? "\n\nLater: " + said : ""), sheets), images: sheets, access: "look", system: REVIEWER, quiet: true });
        o.review = broken(seen) ? undefined : readReview(seen.content) ?? undefined;
        const v = versions.get(o.job), scores = Object.values(o.review?.scores ?? {}).map(Number).filter(Number.isFinite);
        if (v && o.review && scores.length) judged(job.dir, v, { must: o.review.defects.filter(d => d.severity === "must").length, score: scores.reduce((a, b) => a + b, 0) / scores.length });
        if (!o.review) notes.push(`The independent review of version ${v?.n ?? round + 1} could not be read, so it was judged by the measured checks only.`);
      }
      list();
      if (round >= rounds) break;
      const open = outs.map(findings);
      if (!open.some(f => f.must.length) && outs.every(o => !o.review || o.review.verdict === "ship") && open.reduce((s, f) => s + f.should.length, 0) <= 2 * outs.length) break;
      stage("repair", `Repairing ${open.reduce((s, f) => s + f.must.length + f.should.length, 0)} points from the review` + (rounds > 1 ? ` (round ${round + 1} of ${rounds})` : ""));
      p.say("\n\n---\n\n");
      const mark = fingerprint(job.dir), repair = repairPrompt(job, outs, round + 1, rounds);
      keep({ open: { at: "repair", ask: repair, round: round + 1 } });
      const fixed = await turn({ prompt: repair, resume: session, access: "make" });
      if (broken(fixed)) { stopped = true; notes.push("The repairs stopped before they were finished. " + fixed.content.replace(/\*\*/g, "").split("\n").filter(Boolean)[0].slice(0, 200) + " Press Resume to go on with them, with another assistant if you like."); break; }
      r = fixed; session = r.cliSessionId ?? session; remember();
      if (fingerprint(job.dir) === mark) break;
      repaired++;
    }

    // ---- a repair may never leave a worse film behind
    for (const o of outs) {
      const best = bestOf(versionsOf(job.dir).filter(v => v.job === o.job && v.turn === saved.turn)), last = versions.get(o.job);
      if (!best || stopped || (last && best.n === last.n)) continue;
      await restoreVersion(job.dir, filmDir(job, o.job), path.join(job.dir, o.file), best);
      await runTool(job.id, ["check", "--sheets", "--job", String(o.job)]).done;
      o.check = readJson<Check>(path.join(job.dir, "review", `check-${String(o.job).padStart(3, "0")}.json`));
      o.review = undefined;
      notes.push(`${o.error ? "The last repair could not be rendered" : "The last repair made it worse"}, so version ${best.n}${job.count > 1 ? " of output " + o.job : ""} was kept, film and source.`);
      o.error = undefined;
    }
    if (film) for (const o of outs.slice(0, 6)) {
      if (!fs.existsSync(path.join(job.dir, o.file))) continue;
      stage("render", "Putting it beside the reference");
      await runTool(job.id, ["compare", "--job", String(o.job)]).done;
      stopIfAsked();
    }
    list();
    if (!stopped) keep({ open: null });
    stage("done", !outs.every(o => fs.existsSync(path.join(job.dir, o.file))) ? "Not all outputs could be made" : stopped ? "Ready to watch, the repairs aren't finished" : "Ready for you");
    return { ...finish(r, [r.content.trim(), report(outs, repaired, notes)].filter(Boolean).join("\n\n")), unfinished: stopped };

    function list() {
      progress.outputs = outs.map(o => {
        const f = findings(o), side = `review/side-by-side-${String(o.job).padStart(3, "0")}.mp4`;
        return { job: o.job, file: o.file, ok: !f.must.length, match: o.check?.style_match ?? null, seconds: o.check?.numbers.seconds, lufs: o.check?.sound?.lufs, open: [...f.must, ...f.should].map(x => x.what).slice(0, 12),
          compare: fs.existsSync(path.join(job.dir, side)) ? side : undefined, sheets: sheetsOf(job, o.job), verdict: o.review?.verdict, scores: o.review?.scores };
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

/** The honest lines under a delivery: what was measured, what was repaired, what is still open. */
function report(outs: Output[], repaired: number, notes: string[]): string {
  const rows: string[] = [];
  for (const o of outs) {
    const c = o.check, n = c?.numbers, name = outs.length > 1 ? `Output ${o.job}: ` : "";
    const facts = n ? [`${n.seconds.toFixed(1)} s`, `${n.width}×${n.height}`, `${Math.round(n.fps)} fps`, c?.sound ? `${c.sound.lufs} LUFS` : "no sound"] : [];
    if (name || facts.length) rows.push(`- ${name}${facts.join(", ")}${c?.style_match != null ? `. Movement, pace, detail and colour measure ${c.style_match}% of the style's own films` : ""}`);
    if (o.error) rows.push(`- ${name}it could not be rendered: ${o.error.split("\n").filter(Boolean).slice(-2).join(" ")}`);
    const open = [...(c?.must ?? []), ...(c?.should ?? [])].slice(0, 4).map(x => `${x.check} (${x.value})`), seen = (o.review?.defects ?? []).slice(0, 4).map(d => (d.at !== undefined ? `at ${d.at} s, ` : "") + d.what.replace(/\.$/, "").replace(/^(.{150})\S*[^]*$/, "$1 …"));
    if (open.length) rows.push(`- ${name}still open in the measurements: ${open.join("; ")}`);
    if (seen.length) rows.push(`- ${name}what the reviewer would still improve: ${seen.join("; ")}`);
  }
  return ["**Checked by ArkOS**", ...rows, repaired ? `- ${repaired} repair ${repaired > 1 ? "rounds" : "round"} after an independent review beside the reference` : "", ...notes.map(n => "- " + n)].filter(Boolean).join("\n");
}
