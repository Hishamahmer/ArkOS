// The production loop with a stand-in assistant and a stand-in studio: no CLI, no render, no quota. It proves who is asked what,
// what a broken-off run goes on with, and which version is handed over.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "arkos-production-"));
const studio = path.join(root, "resources", "template-studio", "studio");
fs.mkdirSync(path.join(studio, "tools"), { recursive: true });
fs.cpSync("resources/template-studio/studio/guides", path.join(studio, "guides"), { recursive: true });
fs.copyFileSync("resources/template-studio/studio/studio.json", path.join(studio, "studio.json"));
// The film's "source" says itself how it will measure: "must: a, b" and "fails".
fs.writeFileSync(path.join(studio, "tools", "studio.py"), `
import json, re, sys
from pathlib import Path
verb, args = sys.argv[1], sys.argv[2:]
job = int(args[args.index("--job") + 1]) if "--job" in args else 1
film = Path("film" if job == 1 else f"film-{job:03d}")
out, rev = Path(f"exports/output-{job:03d}.mp4"), Path("review")
name = "final" if job == 1 else f"final-{job}"
def check():
    text = out.read_text()
    must = [x.strip() for x in (re.search(r"must: (.*)", text) or [0, ""])[1].split(",") if x.strip()]
    (rev / f"check-{job:03d}.json").write_text(json.dumps({"ok": not must, "style_match": 90, "file": str(out), "sha256": "x", "must": [{"check": m, "value": "1", "want": "0", "do": "repair it"} for m in must],
        "should": [], "numbers": {"seconds": 30, "width": 1080, "height": 1920, "fps": 30}, "sound": {"lufs": -14.4, "peak_dbtp": -1.5}}))
if verb == "final":
    with open(rev / "finals.txt", "a") as log: log.write(str(job))
    text = (film / "src/film.html").read_text()
    if "fails" in text:
        print("The page has errors"); sys.exit(1)
    out.write_text(text + " " * 100); (rev / f"{name}-film.jpg").write_text(text); check()
elif verb == "check":
    check()
    if "--sheets" in args: (rev / f"{name}-film.jpg").write_text(out.read_text().strip())
elif verb == "compare": (rev / f"side-by-side-{job:03d}.mp4").write_text("both")
`);
process.env.ARKOS_APP_ROOT = root;
process.env.ARKOS_DATA_DIR = path.join(root, "data");
process.env.ARKOS_ENV_PATH = path.join(root, "none.env");
const { produce, progressOf } = await import("../server/dist/studio/loop.js");
const { runTool } = await import("../server/dist/studio/bridge.js");
const { failureText } = await import("../server/dist/providers/llmRouter.js");
const { isEmpty, isLimit, limitEnds, whenText } = await import("../server/dist/providers/limits.js");
const { isLight, strongerOne } = await import("../server/dist/studio/makers.js");
(await import("../server/dist/db.js")).initDatabase();
test.after(() => { setTimeout(() => process.exit(), 50).unref(); });

let count = 0;
function production(outputs = 1) {
  const id = "job-" + ++count, dir = path.join(root, "work", id);
  for (const d of ["review", "exports", "inputs", "jobs"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  fs.writeFileSync(path.join(dir, "production.json"), JSON.stringify({ template: "Clean Studio", recipe: "white", request: "A film about bees", settings: {}, outputs: Array(outputs).fill("x") }));
  return { id, dir, folder: "Productions/" + id, title: "Bees", recipe: "white", count: outputs, format: "mp4" };
}
const film = (job, text, n = 1) => { const f = path.join(job.dir, n === 1 ? "film" : "film-" + String(n).padStart(3, "0"), "src", "film.html"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const source = job => fs.readFileSync(path.join(job.dir, "film", "src", "film.html"), "utf8");
const exported = job => fs.readFileSync(path.join(job.dir, "exports", "output-001.mp4"), "utf8").trim();
const session = job => JSON.parse(fs.readFileSync(path.join(job.dir, "review", "session.json"), "utf8"));
const review = (score, ...defects) => JSON.stringify({ verdict: defects.length ? "fix" : "ship", scores: { idea: score, look: score }, defects: defects.map(([severity, what]) => ({ at: 3, severity, what, fix: "do it" })), best: "the opening" });
/** Answers in order. A string is a reply, a function does something first. Every request is kept. */
function assistant(...replies) {
  const asked = [], who = { asked, left: replies, ideas: [], idea: "" };
  who.turn = async t => {
    // Whoever looks for the idea is asked apart from the rest. Without an answer the maker finds one itself.
    if (/^You find ideas/.test(t.system ?? "")) { who.ideas.push(t); return { content: who.idea, reasoning: "", toolCalls: [], widgets: [], providerUsed: "codex-cli", inputTokens: 1, outputTokens: 1 }; }
    asked.push(t);
    const next = replies.shift();
    assert.ok(next !== undefined, "asked once too often: " + t.prompt.slice(0, 200));
    const r = typeof next === "function" ? await next(t) : next;
    return { content: "", reasoning: "", toolCalls: [], widgets: [], providerUsed: "codex-cli", inputTokens: 1, outputTokens: 1, cliSessionId: "session-1", ...(typeof r === "string" ? { content: r } : r) };
  };
  return who;
}
/** What lies under each letter: the first line of the film those stills are from. */
const cuts = (job, t) => t.images.map(f => { assert.match(f, /^review\/versions\/cut-[A-E]-1\.jpg$/); return { letter: f.at(-7), shows: fs.readFileSync(path.join(job.dir, f), "utf8").split(/\r?\n/)[0] }; });
/** A judge who ranks the versions by what their stills show, the best first, and one who likes whatever lies first. */
const prefer = (job, ...best) => t => JSON.stringify({ order: cuts(job, t).sort((a, b) => best.indexOf(a.shows) - best.indexOf(b.shows)).map(c => c.letter), why: "It shows more. And so on." });
const likesTheFirst = job => t => JSON.stringify({ order: cuts(job, t).map(c => c.letter), why: "Nice opening." });
const run = (job, who, more = {}) => produce({ job, threadId: "t-" + job.id, request: "A film about bees", extra: "", first: true, retry: false, history: [], provider: "codex-cli", turn: who.turn, alive: () => true, say() {}, ...more });
const broke = text => ({ content: failureText(text, "codex-cli", "gpt"), providerUsed: "error" });
const NOCREDIT = "Codex CLI exited (1): Your workspace is out of credits. Ask your workspace owner to refill in order to continue.";

const IDEA = JSON.stringify({ films: [{ output: 1, ideas: ["a", "b"], idea: "A bee pays for every flower with a coin of pollen.", why: "Only bees trade like this.", world: "A meadow as a market.", scenes: [{ from: 0, to: 2, see: "A coin lands on a petal.", words: "One, please." }], voice: "", sound: "A till.", seconds: 14 }] });
test("the idea is found first, by somebody who hears nothing of the tools, and the maker and the reviewer both get it", async () => {
  const job = production(), who = assistant(() => { film(job, "one"); return "made"; }, review(5)), heard = [];
  who.idea = "Here it is: " + IDEA;
  await run(job, who, { say: x => heard.push(x) });
  assert.equal(who.ideas.length, 1);
  assert.equal(who.ideas[0].access, "look");
  assert.match(who.ideas[0].prompt, /A film about bees/);
  assert.doesNotMatch(who.ideas[0].prompt, /studio\.cmd|STUDIO\.md|film\.html/);
  assert.match(fs.readFileSync(path.join(job.dir, "film", "idea.md"), "utf8"), /coin of pollen[^]*0 to 2 s: A coin lands on a petal\. Words: "One, please\."/);
  assert.match(who.asked[0].prompt, /Build this idea, whole[^]*coin of pollen/);
  assert.match(who.asked[1].prompt, /The idea it was built on:[^]*coin of pollen/);
  assert.match(heard.join(""), /\*\*The idea:\*\* A bee pays for every flower/);
});
test("no idea can be had: the maker goes on by itself, and a film that is there is never asked about again", async () => {
  const job = production(), who = assistant(() => { film(job, "one"); return "made"; }, review(5), "It lasts fourteen seconds.");
  who.idea = "I would rather not.";
  await run(job, who);
  assert.equal(who.ideas.length, 1);
  assert.doesNotMatch(who.asked[0].prompt, /The idea is there already/);
  assert.equal(exported(job), "one");
  await run(job, who, { first: false, request: "How long is it?" });
  assert.equal(who.ideas.length, 1);
});
test("a light maker's idea comes from the stronger model, and from its own when that one can't be had", async () => {
  const job = production(), who = assistant(() => { film(job, "one"); return "made"; }, review(5)), reviewer = { model: "strong", effort: "medium", name: "Strong" };
  who.idea = IDEA;
  await run(job, who, { reviewer });
  assert.equal(who.ideas[0].as.model, "strong");
});

test("a first run is made, rendered, reviewed, repaired in the same session, and looked at once more", async () => {
  const job = production();
  const who = assistant(() => { film(job, "one"); return "made"; }, review(3, ["must", "the word is cut off"]), () => { film(job, "two"); return "repaired"; }, review(5), prefer(job, "two", "one"), prefer(job, "two", "one"));
  const r = await run(job, who);
  assert.deepEqual(who.asked.map(a => a.access), ["make", "look", "make", "look", "look", "look"]);
  assert.match(who.asked[0].prompt, /STUDIO\.md[^]*A film about bees/);
  assert.equal(who.asked[2].resume, "session-1");
  assert.match(who.asked[2].prompt, /MUST be repaired[^]*the word is cut off/);
  assert.equal(exported(job), "two");
  assert.match(r.content, /repaired[^]*Checked by ArkOS[^]*1 repair round/);
  assert.equal(session(job).open, null);
  assert.equal(progressOf("t-" + job.id).stage, "done");
});

test("a repair that makes it worse is taken back, film and source", async () => {
  const job = production();
  const who = assistant(() => { film(job, "good"); return "made"; }, review(4, ["should", "small thing"], ["should", "b"], ["should", "c"]), () => { film(job, "bad\nmust: sound"); return "repaired"; }, review(4, ["must", "silent"]), () => { film(job, "worse\nmust: sound, empty frames"); return "again"; }, review(2));
  const r = await run(job, who);
  assert.equal(exported(job), "good");
  assert.equal(source(job), "good");
  assert.match(r.content, /broke something \(sound, empty frames\), so version 1 was kept, film and source/);
  assert.match(r.content, /What could still be better[^]*small thing/);
});

test("versions that measure the same are compared blind, twice, in opposite order; what the review counted doesn't decide", async () => {
  const job = production();
  const who = assistant(() => { film(job, "one"); return "made"; }, review(3, ["must", "a"]), () => { film(job, "two"); fs.writeFileSync(path.join(job.dir, "film", "sound.json"), "{}"); return "again"; }, review(3, ["must", "b"], ["must", "c"], ["must", "the cube floats"]),
    () => { film(job, "three"); fs.writeFileSync(path.join(job.dir, "film", "captions.json"), "{}"); return "and again"; }, review(4, ["must", "d"]), prefer(job, "two", "three", "one"), prefer(job, "two", "one", "three"));
  const r = await run(job, who);
  const [a, b] = who.asked.slice(-2);
  assert.deepEqual([a.images.length, b.images.length], [3, 3]);
  assert.ok(!fs.readdirSync(path.join(job.dir, "review", "versions")).some(f => f.startsWith("cut-")));
  assert.doesNotMatch(a.prompt + b.prompt, /version [123]|-v[123]\b|the cube floats/);
  assert.equal(exported(job), "two");
  assert.equal(source(job), "two");
  // A file that only came with the third version would have changed the second one's film.
  assert.deepEqual(["film/sound.json", "film/captions.json", "film/_aside/captions.json"].map(f => fs.existsSync(path.join(job.dir, f))), [true, false, true]);
  assert.match(r.content, /3 versions were compared side by side twice[^]*Version 2 won and is the one you get, film and source\. It shows more\.[^]*belongs to version 3[^]*output-001-v3\.mp4[^]*What could still be better[^]*the cube floats/);
});

test("judges who like whatever lies first cancel each other out, and the last version stays", async () => {
  const job = production();
  const who = assistant(() => { film(job, "one"); return "made"; }, review(3, ["must", "a"]), () => { film(job, "two"); return "again"; }, review(4, ["must", "b"]), () => { film(job, "three"); return "and again"; }, review(4), likesTheFirst(job), likesTheFirst(job));
  const r = await run(job, who);
  assert.equal(exported(job), "three");
  assert.match(r.content, /It was close, so the last one stays/);
});

test("the creator takes another version: it is back at once, nothing is rendered, reviewed or repaired", async () => {
  const job = production();
  await run(job, assistant(() => { film(job, "one"); return "made"; }, review(3, ["must", "a"]), () => { film(job, "two"); return "again"; }, review(3, ["should", "b"], ["should", "c"], ["should", "d"]), () => { film(job, "three"); return "and again"; }, review(4), prefer(job, "two", "three", "one"), prefer(job, "two", "three", "one")));
  let list = "";
  const who = assistant(async () => { const l = runTool(job.id, ["version"]); await l.done; list = l.text; const t = runTool(job.id, ["version", "3"]); assert.equal(await t.done, 0); return "Version 3 is back."; });
  const r = await run(job, who, { first: false, request: "I liked the last one better" });
  assert.match(list, /Version 1,[^]*Version 2,[^]*<- the one in exports\/ now[^]*Version 3,/);
  assert.equal(exported(job), "three");
  assert.equal(source(job), "three");
  assert.match(r.content, /Version 3 is back\.[^]*Checked by ArkOS/);
  assert.equal(fs.readdirSync(path.join(job.dir, "review", "versions")).filter(f => /-v\d+\.mp4$/.test(f)).length, 3);
  // The button (or the same words typed) needs no assistant at all, and works in the middle of anything.
  const nobody = assistant(), again = await run(job, nobody, { first: false, request: "Take version 1" });
  assert.equal(nobody.asked.length, 0);
  assert.equal(source(job), "one");
  assert.match(again.content, /^Version 1 is back, film and source: `Productions[^]*output-001\.mp4`[^]*Checked by ArkOS[^]*What could still be better/);
  assert.deepEqual(progressOf("t-" + job.id).outputs[0].versions.map(v => [v.n, v.now]), [[1, true], [2, false], [3, false]]);
  assert.match((await run(job, assistant(), { first: false, request: "use version 9" })).content, /There is no version 9\. Kept are: 1, 2, 3/);
  // Whoever goes on is told that the source isn't what the last turn left behind.
  const told = assistant("It says one.");
  await run(job, told, { first: false, request: "what does it say?" });
  assert.match(told.asked[0].prompt, /earlier version was put back: film\/ holds version 1 again[^]*in version 2 and 3, is not in it\. Read the source again/);
  await run(job, assistant(), { first: false, request: "please take version 3." });
  // Improving it from here compares with the one taken, not with the one put aside.
  const more = assistant(review(4, ["must", "e"]), () => { film(job, "four"); return "better"; }, review(4), prefer(job, "four", "three"), prefer(job, "four", "three"));
  await run(job, more, { first: false, retry: true, request: "please take version 3." });
  assert.equal(exported(job), "four");
});

test("a small change stays small: only what went wrong with it is repaired, once, and it isn't compared with the film before it", async () => {
  const job = production();
  await run(job, assistant(() => { film(job, "one"); return "made"; }, review(5)));
  const who = assistant(() => { film(job, "one, music"); return "music added"; }, review(3, ["should", "the type could be larger"], ["should", "x"], ["should", "y"]));
  const r = await run(job, who, { first: false, request: "add music" });
  assert.match(who.asked[1].prompt, /Later: add music[^]*already and then wrote:[^]*add music/);
  assert.match(r.content, /What could still be better[^]*the type could be larger/);
  const next = assistant(() => { film(job, "one, music, logo"); return "logo added"; }, review(3, ["must", "the logo covers the word"], ["should", "x"]), () => { film(job, "one, music, logo below"); return "moved"; }, review(3, ["must", "still a bit close"]));
  await run(job, next, { first: false, request: "add my logo" });
  assert.match(next.asked[1].prompt, /Later: add music[^]*Later: add my logo/);
  assert.match(next.asked[2].prompt, /This has to be put right[^]*the logo covers the word/);
  assert.doesNotMatch(next.asked[2].prompt, /SHOULD/);
  assert.equal(exported(job), "one, music, logo below");
});

test("a change to one output of a batch leaves the others alone", async () => {
  const job = production(3);
  await run(job, assistant(() => { film(job, "a"); film(job, "b", 2); film(job, "c", 3); return "all"; }, review(5), review(5), review(5)));
  const at = n => fs.statSync(path.join(job.dir, "exports", `output-00${n}.mp4`)).mtimeMs, before = [1, 2, 3].map(at);
  const who = assistant(() => { film(job, "b, blue", 2); return "the second one is blue"; }, review(5));
  const r = await run(job, who, { first: false, request: "make the second one blue" });
  assert.deepEqual([1, 2, 3].map(n => at(n) === before[n - 1]), [true, false, true]);
  assert.match(r.content, /Output 1: not touched[^]*Output 2: 30\.0 s[^]*Output 3: not touched/);
});

test("a still end card or a little loudness doesn't throw a better film away", async () => {
  const job = production();
  const who = assistant(() => { film(job, "first"); return "made"; }, review(3, ["must", "x"]), () => { film(job, "better\nmust: a frozen picture"); return "repaired"; }, review(4, ["should", "y"], ["should", "z"], ["should", "w"]), () => { film(job, "best\nmust: loudness"); return "again"; }, review(4), prefer(job, "best", "better", "first"), prefer(job, "best", "better", "first"));
  await run(job, who);
  assert.equal(exported(job).split(/\r?\n/)[0], "best");
});

test("a repair that can't be rendered gives the version before it back", async () => {
  const job = production();
  const fail = text => () => { film(job, "fails " + text); return text; };
  const who = assistant(() => { film(job, "works"); return "made"; }, review(3, ["must", "x"]), fail("one"), fail("two"), fail("three"), fail("four"));
  const r = await run(job, who);
  assert.match(who.asked[3].prompt, /no file came out[^]*The page has errors/);
  assert.equal(source(job), "works");
  assert.match(r.content, /could not be rendered, so version 1 was kept/);
  assert.equal(progressOf("t-" + job.id).label, "Ready for you");
  assert.equal(r.unfinished, false);
});

test("what stops the final render is put right first: no reviewer sees it, and it costs no round of review", async () => {
  const job = production();
  const who = assistant(() => { film(job, "fails"); return "made"; }, () => { film(job, "one"); return "put right"; }, review(3, ["must", "a"]), () => { film(job, "two"); return "b"; }, review(3, ["must", "c"]), () => { film(job, "three"); return "d"; }, review(5),
    prefer(job, "three", "two", "one"), prefer(job, "three", "two", "one"));
  const r = await run(job, who);
  assert.deepEqual(who.asked.slice(0, 7).map(a => a.access), ["make", "make", "look", "make", "look", "make", "look"]);
  assert.match(who.asked[1].prompt, /no file came out[^]*The page has errors/);
  assert.doesNotMatch(who.asked[1].prompt, /MUST be repaired|round \d of/);
  assert.match(who.asked[3].prompt, /Repair round 1 of 2/);
  assert.equal(exported(job), "three");
  assert.match(r.content, /2 repair rounds/);
});

test("a film whose final can't be rendered is never handed over as finished, whatever lies in exports, and Resume tries again", async () => {
  const job = production(), fail = () => { film(job, "fails"); fs.writeFileSync(path.join(job.dir, "exports", "output-001.mp4"), "made by hand"); return "here it is"; };
  const r = await run(job, assistant(fail, fail, fail, fail));
  assert.equal(r.unfinished, true);
  assert.equal(progressOf("t-" + job.id).label, "The film isn't finished yet");
  assert.match(r.content, /not finished:[^]*The page has errors[^]*Resume[^]*not a checked version/);
  assert.doesNotMatch(r.content, /What could still be better/);
  assert.ok(session(job).open);
  const who = assistant(() => { film(job, "works"); return "now"; }, review(5));
  const again = await run(job, who, { first: false, retry: true });
  assert.match(who.asked[0].prompt, /no file came out/);
  assert.equal(exported(job), "works");
  assert.equal(again.unfinished, false);
  assert.equal(session(job).open, null);
});

test("when one output of a batch can't be rendered, only that one is rendered again", async () => {
  const job = production(3);
  const who = assistant(() => { film(job, "a"); film(job, "fails", 2); film(job, "c", 3); return "all"; }, () => { film(job, "b", 2); return "put right"; }, review(5), review(5), review(5));
  const r = await run(job, who);
  assert.match(who.asked[1].prompt, /Output 2 \(exports\/output-002\.mp4\)/);
  assert.doesNotMatch(who.asked[1].prompt, /Output [13] /);
  assert.equal(fs.readFileSync(path.join(job.dir, "review", "finals.txt"), "utf8"), "1232");
  assert.equal(r.unfinished, false);
});

test("the creator gets the maker's last words, in plain language, and not what it said to itself on the way", async () => {
  const job = production();
  const who = assistant(() => { film(job, "one"); return { content: "I'll open STUDIO.md.\n\nYour film shows how bees dance.", closing: "Your film shows how bees dance." }; }, review(5));
  const r = await run(job, who);
  assert.match(who.asked[0].prompt, /last message goes to the creator[^]*No file names/);
  assert.match(r.content, /^Your film shows how bees dance\.\n\n\*\*Checked by ArkOS/);
});

test("out of credits in a repair: the film is there, and another assistant goes on with the same repairs", async () => {
  const job = production();
  const one = assistant(() => { film(job, "one"); return "made"; }, review(3, ["must", "the clock has no time"]), broke(NOCREDIT));
  const r = await run(job, one);
  assert.equal(r.unfinished, true);
  assert.match(r.content, /Codex has no credits left[^]*Press Resume/);
  assert.equal(exported(job), "one");
  assert.equal(session(job).open.at, "repair");
  const two = assistant(() => { film(job, "two"); return "repaired"; }, review(5), prefer(job, "two", "one"), prefer(job, "two", "one"));
  const again = await run(job, two, { first: false, retry: true, provider: "claude-cli" });
  assert.equal(two.asked[0].resume, undefined);
  assert.match(two.asked[0].prompt, /interrupted in the middle[^]*Read STUDIO\.md[^]*the clock has no time/);
  assert.equal(exported(job), "two");
  assert.ok(!again.unfinished);
  assert.equal(session(job).open, null);
});

test("the plan is used up in the middle: ArkOS waits for the reset and goes on by itself, in the same session", async () => {
  const job = production(), usedUp = more => () => ({ ...broke("Claude Code CLI exited (1): You've hit your 5-hour limit · resets 3:50am"), cliSessionId: "session-9", limit: { until: Date.now() + 700 }, ...more });
  const seen = [];
  const who = assistant(usedUp(), () => { film(job, "one"); return "made"; }, usedUp({ cliSessionId: null }), review(3, ["must", "the word is cut off"]), () => { seen.push(progressOf("t-" + job.id).label); return usedUp()(); }, () => { film(job, "two"); return "repaired"; }, review(5), prefer(job, "two", "one"), prefer(job, "two", "one"));
  const going = run(job, who, { provider: "claude-cli" });
  await new Promise(r => setTimeout(r, 300));
  const waiting = progressOf("t-" + job.id);
  assert.equal(waiting.stage, "make");
  assert.equal(waiting.wait.who, "Claude Code");
  assert.match(waiting.label, /^Waiting for Claude Code's limit to reset /);
  assert.equal(session(job).id, "session-9");
  const r = await going;
  assert.deepEqual(who.asked.map(a => a.access), ["make", "make", "look", "look", "make", "make", "look", "look", "look"]);
  assert.match(who.asked[1].prompt, /cut you off[^]*Go on from where you stopped/);
  assert.equal(who.asked[1].resume, "session-9");
  assert.equal(who.asked[3].prompt, who.asked[2].prompt);                      // a review has nothing to go on with: it is simply asked again
  assert.equal(who.asked[5].resume, "session-9");
  assert.equal(exported(job), "two");
  assert.ok(!r.unfinished);
  assert.equal(progressOf("t-" + job.id).wait, undefined);
});

test("a limit that lasts for days isn't waited for: it says when, and Resume goes on in the same session", async () => {
  const job = production(), until = Date.now() + 3 * 86_400_000;
  const one = assistant(() => { film(job, "one"); return "made"; }, review(3, ["must", "the clock has no time"]), { content: failureText("You've hit your weekly limit", "claude-cli", "x", until), providerUsed: "error", cliSessionId: "session-7", limit: { until } });
  const r = await run(job, one, { provider: "claude-cli" });
  assert.match(r.content, /Claude Code has reached its usage limit\. It resets on \w+, \w+ \d+ at [^]*Press Resume then, or choose another assistant/);
  const two = assistant(() => { film(job, "two"); return "repaired"; }, review(5), prefer(job, "two", "one"), prefer(job, "two", "one"));
  await run(job, two, { first: false, retry: true, provider: "claude-cli" });
  assert.equal(two.asked[0].resume, "session-1");
  assert.equal(exported(job), "two");
});

test("Stop works while ArkOS waits for a limit", async () => {
  const job = production();
  let on = true;
  const who = assistant({ ...broke("usage limit"), limit: { until: Date.now() + 3_600_000 } }), going = run(job, who, { alive: () => on });
  setTimeout(() => { on = false; }, 200);
  await assert.rejects(going, /Stopped/);
});

test("broken off before a draft: another assistant gets the whole brief and what is there", async () => {
  const job = production();
  const r = await run(job, assistant(() => { film(job, "half"); return broke(NOCREDIT); }));
  assert.match(r.content, /^\*\*Codex has no credits left\.\*\*/);
  const two = assistant(() => { film(job, "whole"); return "made"; }, review(5));
  await run(job, two, { first: false, retry: false, request: "please go on", provider: "claude-cli" });
  assert.match(two.asked[0].prompt, /interrupted before its first draft[^]*A film about bees[^]*please go on/);
  assert.equal(exported(job), "whole");
});

test("asks the creator, waits, and goes on with the answer", async () => {
  const job = production();
  const r = await run(job, assistant("NEED FROM YOU\n- the logo"));
  assert.match(r.content, /the logo/);
  assert.equal(progressOf("t-" + job.id).stage, "waiting");
  const two = assistant(() => { film(job, "with logo"); return "made"; }, review(5));
  await run(job, two, { first: false, request: "it is in inputs/" });
  assert.equal(two.asked[0].resume, "session-1");
  assert.match(two.asked[0].prompt, /It waited for the creator[^]*They answer:[^]*it is in inputs/);
});

test("a question about a finished film changes and renders nothing; a change is made; Improve goes straight to the review", async () => {
  const job = production();
  await run(job, assistant(() => { film(job, "one"); return "made"; }, review(5)));
  const asked = assistant("It is 30 seconds long.");
  const r = await run(job, asked, { first: false, request: "how long is it?" });
  assert.equal(r.content, "It is 30 seconds long.");
  const change = assistant(() => { film(job, "blue"); return "blue now"; }, review(5));
  await run(job, change, { first: false, request: "make it blue" });
  assert.match(change.asked[0].prompt, /make exactly that change/);
  assert.equal(exported(job), "blue");
  const better = assistant(review(4, ["must", "z"]), () => { film(job, "bluer"); return "ok"; }, review(5), prefer(job, "bluer", "blue"), prefer(job, "bluer", "blue"));
  await run(job, better, { first: false, retry: true, request: "make it blue" });
  assert.deepEqual(better.asked.map(a => a.access), ["look", "make", "look", "look", "look"]);
  assert.equal(exported(job), "bluer");
});

test("stopping leaves a production that can go on", async () => {
  const job = production();
  let alive = true;
  await assert.rejects(run(job, assistant(() => { film(job, "half"); alive = false; return "…"; }), { alive: () => alive }), /Stopped/);
  assert.equal(progressOf("t-" + job.id).stage, "stopped");
  assert.equal(session(job).open.at, "make");
});

test("every output of a batch is made, checked and handed over", async () => {
  const job = production(3);
  const who = assistant(() => { film(job, "a"); return "only one"; }, () => { film(job, "b", 2); film(job, "c", 3); return "all"; }, review(5), review(5), review(5));
  const r = await run(job, who);
  assert.match(who.asked[1].prompt, /output 2, 3/);
  for (const n of [1, 2, 3]) assert.ok(fs.existsSync(path.join(job.dir, "exports", `output-00${n}.mp4`)));
  assert.match(r.content, /Output 3:/);
});

test("an unreadable review doesn't stop a delivery", async () => {
  const job = production();
  const r = await run(job, assistant(() => { film(job, "one"); return "made"; }, "I think it is nice."));
  assert.match(r.content, /could not be read/);
  assert.equal(exported(job), "one");
});

test("a light model's work is looked at by the everyday model of the same account", async () => {
  const o = (id, ...levels) => ({ id, name: id.toUpperCase(), levels, defaultLevel: levels[0] });
  const codex = [o("gpt-6.3-astra", "low", "medium"), o("gpt-6.2-sol", "low", "medium"), o("gpt-6-sol", "medium"), o("gpt-6-luna", "medium")];
  assert.deepEqual(strongerOne("gpt-6-luna", codex), { model: "gpt-6.2-sol", name: "GPT-6.2-SOL", effort: "medium" });
  assert.equal(strongerOne("claude-haiku-5-5", [o("claude-opus-5-6", "low"), o("claude-sonnet-5-6", "low", "medium"), o("claude-haiku-5-5", "low")]).model, "claude-sonnet-5-6");
  for (const m of ["gpt-6.2-sol", "claude-opus-5-6", "gemini-4-neon"]) assert.equal(strongerOne(m, codex), undefined);
  assert.equal(strongerOne("gpt-6-luna", [o("gpt-6-luna"), o("codex-default")]), undefined);
  assert.ok(isLight("gpt-5.6-luna") && !isLight("claude-sonnet-5-6"));

  const reviewer = { model: "gpt-6.2-sol", effort: "medium", name: "GPT-6.2 Sol" }, job = production();
  const who = assistant(() => { film(job, "one"); return "made"; }, review(3, ["must", "too small"]), () => { film(job, "two"); return "repaired"; }, review(5), prefer(job, "two", "one"), prefer(job, "two", "one"));
  const r = await run(job, who, { reviewer });
  assert.deepEqual(who.asked.map(a => [a.access, a.as?.model]), [["make", undefined], ["look", "gpt-6.2-sol"], ["make", undefined], ["look", "gpt-6.2-sol"], ["look", "gpt-6.2-sol"], ["look", "gpt-6.2-sol"]]);
  assert.match(r.content, /A light model made this, so GPT-6\.2 Sol reviewed it/);
});

test("a stronger reviewer that can't be had is not asked twice, and the maker looks itself", async () => {
  const job = production(), reviewer = { model: "gpt-6.2-sol", effort: "medium", name: "GPT-6.2 Sol" };
  const who = assistant(() => { film(job, "one"); return "made"; }, broke("model not available on your plan"), review(3, ["must", "too small"]), () => { film(job, "two"); return "repaired"; }, review(5), prefer(job, "two", "one"), prefer(job, "two", "one"));
  const r = await run(job, who, { reviewer });
  assert.deepEqual(who.asked.map(a => a.as?.model ?? a.access), ["make", "gpt-6.2-sol", "look", "make", "look", "look", "look"]);
  assert.match(r.content, /A light model made this\. For films/);
  assert.equal(exported(job), "two");
});

test("limits and logins are said in plain words", () => {
  assert.match(failureText("Claude Code CLI exited (1): You've hit your limit · resets 7pm", "claude-cli", "x"), /^\*\*Claude Code has reached its usage limit/);
  assert.match(failureText("Claude Code CLI exited (1): Not logged in · Please run /login", "claude-cli", "x"), /isn't signed in any more/);
  assert.match(failureText("spawn EPERM", "codex-cli", "x"), /^\*\*Codex stopped with an error/);
});

test("when a limit is over is read from what the assistant says", () => {
  const now = new Date(2026, 11, 25, 1, 20).getTime(), at = (...d) => new Date(2026, ...d).getTime(), h = 3_600_000;
  for (const [text, want] of [
    ["You've hit your 5-hour limit · resets 3:50am (Asia/Kolkata)", at(11, 25, 3, 50)],
    ["You've hit your limit · resets 12am", at(11, 26, 0, 0)],
    ["You've hit your weekly limit · resets Dec 27, 4:30pm (Asia/Kolkata)", at(11, 27, 16, 30)],
    ["Claude AI usage limit reached|1798150800", 1798150800000],
    ["You've hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro) or try again in 3 hours 12 minutes.", now + 3.2 * h],
    ["You've hit your usage limit. Try again in 2 days 4 hours.", now + 52 * h],
    ["You've hit your usage limit. To get more access now, send a request to your admin or try again at 5:31 PM.", at(11, 25, 17, 31)],
    ["You've hit your usage limit, try again at Jan 2nd, 2027 9:05 AM.", new Date(2027, 0, 2, 9, 5).getTime()],
    ["You've hit your weekly limit · resets Jan 2, 9am", new Date(2027, 0, 2, 9, 0).getTime()],
    ["429 Too Many Requests", undefined], ["You've hit your limit. Resets Monday", undefined], ["Try again 3 times", undefined],
  ]) { assert.ok(isLimit(text) || /3 times/.test(text), text); assert.equal(limitEnds(text, now), want, text); }
  assert.ok(isEmpty(NOCREDIT) && !isEmpty("You've hit your 5-hour limit"));
  assert.ok(!isLimit("The film has no time limit"));
  assert.match(whenText(at(11, 25, 3, 50), now), /^at 3:50/);
  assert.match(whenText(at(11, 26, 3, 50), now), /^tomorrow at 3:50/);
  assert.match(whenText(at(11, 27, 16, 30), now), /^on Sunday, December 27 at 4:30/);
});
