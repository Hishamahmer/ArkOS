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
    text = (film / "src/film.html").read_text()
    if "fails" in text:
        print("The page has errors"); sys.exit(1)
    out.write_text(text + " " * 100); (rev / f"{name}-film.jpg").write_text("sheet"); check()
elif verb == "check": check()
elif verb == "compare": (rev / f"side-by-side-{job:03d}.mp4").write_text("both")
`);
process.env.ARKOS_APP_ROOT = root;
process.env.ARKOS_DATA_DIR = path.join(root, "data");
process.env.ARKOS_ENV_PATH = path.join(root, "none.env");
const { produce, progressOf } = await import("../server/dist/studio/loop.js");
const { failureText } = await import("../server/dist/providers/llmRouter.js");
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
  const asked = [];
  const turn = async t => {
    asked.push(t);
    const next = replies.shift();
    assert.ok(next !== undefined, "asked once too often: " + t.prompt.slice(0, 200));
    const r = typeof next === "function" ? await next() : next;
    return { content: "", reasoning: "", toolCalls: [], widgets: [], providerUsed: "codex-cli", inputTokens: 1, outputTokens: 1, cliSessionId: "session-1", ...(typeof r === "string" ? { content: r } : r) };
  };
  return { asked, turn, left: replies };
}
const run = (job, who, more = {}) => produce({ job, threadId: "t-" + job.id, request: "A film about bees", extra: "", first: true, retry: false, history: [], provider: "codex-cli", turn: who.turn, alive: () => true, say() {}, ...more });
const broke = text => ({ content: failureText(text, "codex-cli", "gpt"), providerUsed: "error" });
const NOCREDIT = "Codex CLI exited (1): Your workspace is out of credits. Ask your workspace owner to refill in order to continue.";

test("a first run is made, rendered, reviewed, repaired in the same session, and looked at once more", async () => {
  const job = production();
  const who = assistant(() => { film(job, "one"); return "made"; }, review(3, ["must", "the word is cut off"]), () => { film(job, "two"); return "repaired"; }, review(5));
  const r = await run(job, who);
  assert.deepEqual(who.asked.map(a => a.access), ["make", "look", "make", "look"]);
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
  assert.match(r.content, /version 1 was kept, film and source/);
});

test("a still end card or a little loudness doesn't throw a better film away", async () => {
  const job = production();
  const who = assistant(() => { film(job, "first"); return "made"; }, review(3, ["must", "x"]), () => { film(job, "better\nmust: a frozen picture"); return "repaired"; }, review(4, ["should", "y"]), () => { film(job, "best\nmust: loudness"); return "again"; }, review(4));
  await run(job, who);
  assert.equal(exported(job).split(/\r?\n/)[0], "best");
});

test("a repair that can't be rendered gives the version before it back", async () => {
  const job = production();
  const who = assistant(() => { film(job, "works"); return "made"; }, review(3, ["must", "x"]), () => { film(job, "fails"); return "one"; }, () => { film(job, "fails too"); return "two"; });
  const r = await run(job, who);
  assert.match(who.asked[3].prompt, /The final render doesn't work: The page has errors/);
  assert.equal(source(job), "works");
  assert.match(r.content, /could not be rendered, so version 1 was kept/);
});

test("out of credits in a repair: the film is there, and another assistant goes on with the same repairs", async () => {
  const job = production();
  const one = assistant(() => { film(job, "one"); return "made"; }, review(3, ["must", "the clock has no time"]), broke(NOCREDIT));
  const r = await run(job, one);
  assert.equal(r.unfinished, true);
  assert.match(r.content, /Codex has no credits left[^]*Press Resume/);
  assert.equal(exported(job), "one");
  assert.equal(session(job).open.at, "repair");
  const two = assistant(() => { film(job, "two"); return "repaired"; }, review(5));
  const again = await run(job, two, { first: false, retry: true, provider: "claude-cli" });
  assert.equal(two.asked[0].resume, undefined);
  assert.match(two.asked[0].prompt, /interrupted in the middle[^]*Read STUDIO\.md[^]*the clock has no time/);
  assert.equal(exported(job), "two");
  assert.ok(!again.unfinished);
  assert.equal(session(job).open, null);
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
  const better = assistant(review(4, ["must", "z"]), () => { film(job, "bluer"); return "ok"; }, review(5));
  await run(job, better, { first: false, retry: true, request: "make it blue" });
  assert.deepEqual(better.asked.map(a => a.access), ["look", "make", "look"]);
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

test("limits and logins are said in plain words", () => {
  assert.match(failureText("Claude Code CLI exited (1): You've hit your limit · resets 7pm", "claude-cli", "x"), /^\*\*Claude Code has reached its usage limit/);
  assert.match(failureText("Claude Code CLI exited (1): Not logged in · Please run /login", "claude-cli", "x"), /isn't signed in any more/);
  assert.match(failureText("spawn EPERM", "codex-cli", "x"), /^\*\*Codex stopped with an error/);
});
