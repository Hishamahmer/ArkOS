// The front desk with a stand-in assistant: no CLI, no quota. It proves what a typed message leads to, and that the production it
// starts holds everything that was said and attached.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "arkos-desk-"));
process.env.ARKOS_APP_ROOT = process.cwd();
process.env.ARKOS_DATA_DIR = path.join(root, "data");
process.env.ARKOS_ENV_PATH = path.join(root, "none.env");
const { db, initDatabase } = await import("../server/dist/db.js");
initDatabase();
await import("../server/dist/routes/templateStudio.js"); // the tables of brands, files and productions
const { comesToDesk, frontDesk, readDecision, startWish, wishOf } = await import("../server/dist/studio/desk.js");
const { templates } = await import("../server/dist/providers/production.js");
test.after(() => { setTimeout(() => process.exit(), 50).unref(); });

const work = path.join(root, "work"), now = new Date().toISOString();
fs.mkdirSync(path.join(work, "uploads"), { recursive: true });
db.prepare("INSERT INTO projects (id,title,slug,workspace_root,created_at,updated_at) VALUES ('p1','Test','test',?,?,?)").run(work, now, now);
const make = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { windowsHide: true });
make("-f", "lavfi", "-i", "color=c=red:s=320x640:d=1", "-frames:v", "1", path.join(work, "uploads", "bottle.jpg"));
make("-f", "lavfi", "-i", "color=c=blue:s=320x640:d=1", "-frames:v", "1", path.join(work, "uploads", "one.png"));
make("-f", "lavfi", "-i", "color=c=gray:s=320x640:r=5:d=1", path.join(work, "uploads", "clip.mp4"));
make("-f", "lavfi", "-i", "sine=f=300:d=1", path.join(work, "uploads", "song.mp3"));

const files = (...names) => JSON.stringify(names.map(name => ({ name, path: "uploads/" + name })));
const they = (content, ...names) => ({ role: "user", content, attachments_json: files(...names), token_usage_json: "{}" });
const we = (content, usage = {}) => ({ role: "assistant", content, attachments_json: "[]", token_usage_json: JSON.stringify(usage) });
const decision = more => JSON.stringify({ do: "make", template: "commercial", title: "A title", say: "I make it.", shape: "", outputs: [], facts: "", files: {}, brand: "", ...more });
/** Answers in order, and keeps every request. */
function desk(rows, ...replies) {
  const asked = [];
  return frontDesk({ rows, workspace: work, turn: async t => {
    asked.push(t);
    assert.ok(replies.length, "asked once too often");
    const r = replies.shift();
    return { content: "", providerUsed: "codex-cli", inputTokens: 10, outputTokens: 1, ...(typeof r === "string" ? { content: r } : r) };
  } }).then(seen => ({ ...seen, asked, left: replies.length }));
}
const start = async (rows, more) => { const d = JSON.parse(decision(more)), made = await startWish(d, wishOf(rows), "p1"); return { made, dir: path.join(work, made.folder), job: n => JSON.parse(fs.readFileSync(path.join(work, made.folder, "jobs", String(n).padStart(3, "0") + ".json"), "utf8")), all: JSON.parse(fs.readFileSync(path.join(work, made.folder, "production.json"), "utf8")) }; };

test("the desk knows every template, and no other", () => {
  const text = fs.readFileSync("resources/template-studio/studio/guides/desk.md", "utf8");
  const named = [...text.matchAll(/^\| ([a-z][a-z-]*) \| /gm)].map(m => m[1]).filter(id => id !== "id");
  for (const id of ["research", "idea"]) if (text.includes("`" + id + "`")) named.push(id);
  assert.deepEqual([...named].sort(), templates().map(t => t.id).sort());
  assert.equal(new Set(named).size, named.length);
});

test("which messages come to the desk", () => {
  assert.ok(comesToDesk([they("hello")]), "the first one, whatever it says");
  assert.ok(comesToDesk([they("make a video"), we("What about?", { desk: "ask" }), they("bees")]), "an answer to the desk");
  assert.ok(comesToDesk([they("bees please"), we("", { state: "stopped" }), they("again")]), "after a run that broke off");
  assert.ok(comesToDesk([they("what is 2+2"), we("4"), they("now make me a promo for my shop")]), "a wish in an ordinary chat");
  assert.ok(comesToDesk([they("what is 2+2"), we("4"), they("quiero un vídeo de mi perro")]));
  assert.ok(comesToDesk([they("what is 2+2"), we("4"), they("this one", "clip.mp4")]), "a video that is dropped in");
  assert.ok(!comesToDesk([they("what is 2+2"), we("4"), they("and 3+3?")]), "ordinary talk stays ordinary talk");
});

test("a wish is everything said and attached since the last ordinary answer", () => {
  const wish = wishOf([they("old question", "one.png"), we("old answer"), they("make a video", "bottle.jpg"), we("What about?", { desk: "ask" }), they("my drink Hibi", "clip.mp4")]);
  assert.equal(wish.words, "make a video\n\nmy drink Hibi");
  assert.deepEqual(wish.files.map(f => f.path), ["uploads/bottle.jpg", "uploads/clip.mp4"]);
  assert.equal(wish.asked, true);
});

test("the answer is found with words or a fence around it", () => {
  assert.equal(readDecision("Sure!\n```json\n" + decision({ template: "drink" }) + "\n```").template, "drink");
  assert.equal(readDecision("no idea"), null);
  assert.equal(readDecision('{"do":"dance"}'), null);
});

test("a wish becomes a production with the request, the format, the files under their names and what was settled", async () => {
  const rows = [they("an ad for my drink", "bottle.jpg", "clip.mp4", "song.mp3")];
  const { made, dir, job, all } = await start(rows, { template: "drink", shape: "4:5", facts: "The third idea: a bottle opens by itself.", files: { "uploads/bottle.jpg": "product", "clip.mp4": "footage" } });
  assert.match(made.folder, /^Productions\/drink-/);
  assert.equal(all.request, "an ad for my drink");
  assert.equal(all.settings.shape, "4:5");
  assert.deepEqual(fs.readdirSync(path.join(dir, "inputs")).filter(f => f !== "README.md").sort(), ["footage.mp4", "product.png", "song.mp3"]);
  assert.equal(fs.readFileSync(path.join(dir, "inputs", "product.png")).subarray(1, 4).toString(), "PNG", "a JPG really becomes a PNG");
  assert.match(JSON.stringify(job(1)) + JSON.stringify(all.settings), /The third idea/);
});

test("several films are several outputs", async () => {
  const { made, job } = await start([they("three ads for my course")], { outputs: ["for beginners", "for parents", "for retired people"] });
  assert.equal(made.count ?? made.outputs?.length ?? 3, 3);
  assert.match(JSON.stringify(job(1)), /for beginners/); assert.match(JSON.stringify(job(3)), /for retired people/);
});

test("the screens of an app ad are in place, and a format the template doesn't have is left out", async () => {
  const app = await start([they("an ad for my app", "one.png", "bottle.jpg")], { template: "saas", shape: "16:9", files: { "uploads/one.png": "screen", "uploads/bottle.jpg": "screen" } });
  assert.deepEqual(fs.readdirSync(path.join(app.dir, "inputs")).filter(f => f.startsWith("screen")).sort(), ["screen-001.png", "screen-002.png"]);
  assert.equal(app.all.settings.ratio, "9:16");
  const white = await start([they("why we wait")], { template: "white", shape: "16:9" });
  assert.equal(white.all.settings.shape, undefined);
});

test("a video to follow is the reference, also when the desk forgot to say so", async () => {
  const { dir } = await start([they("like this one, for my gym", "clip.mp4")], { template: "reference" });
  assert.ok(fs.existsSync(path.join(dir, "inputs", "reference-only.mp4")));
});

test("an answer that can't be used is asked for once more, with the reason", async () => {
  const seen = await desk([they("a promo for my shop")], decision({ template: "shop" }), decision({}));
  assert.equal(seen.asked.length, 2); assert.match(seen.asked[1].prompt, /There is no template "shop"/);
  assert.equal(seen.decision.template, "commercial"); assert.equal(seen.input, 20);
});

test("unusable twice: a wish is made all the same, and talk goes to the ordinary assistant", async () => {
  assert.equal((await desk([they("a video about bees")], "hm", "hm")).decision.template, "idea");
  assert.equal((await desk([they("good morning")], "hm", "hm")).decision.do, "chat");
  assert.equal((await desk([they("an ad for my app")], decision({ template: "saas" }), decision({ template: "saas" }))).decision.template, "commercial");
});

test("copying a video that isn't there asks for it", async () => {
  const seen = await desk([they("an ad like the one from Nike")], decision({ template: "reference" }), decision({ template: "reference" }));
  assert.equal(seen.decision.do, "ask"); assert.match(seen.decision.say, /Drop the video/);
});

test("a question is looked at twice when files are attached or it was asked before, and then it stands", async () => {
  const ask = JSON.stringify({ do: "ask", say: "Send me screenshots." });
  const found = await desk([they("an ad for my app", "one.png")], ask, decision({ template: "saas" }));
  assert.equal(found.decision.template, "saas"); assert.match(found.asked[1].prompt, /attached a file/); assert.deepEqual(found.asked[0].images, ["uploads/one.png"]);
  const stands = await desk([they("an ad for my app", "one.png")], ask, ask);
  assert.equal(stands.decision.do, "ask");
  const broken = await desk([they("an ad for my app", "one.png")], ask, "hm");
  assert.equal(broken.decision.do, "ask");
  const once = await desk([they("an ad for my app")], ask);
  assert.equal(once.asked.length, 1); assert.equal(once.decision.do, "ask");
  const again = await desk([they("an ad for my app"), we("Send me screenshots.", { desk: "ask" }), they("have none")], ask, decision({}));
  assert.equal(again.decision.do, "make"); assert.match(again.asked[0].prompt, /You have asked already/);
});

test("an assistant that can't answer is reported, not hidden", async () => {
  const seen = await desk([they("a video about bees")], { content: "Out of credits.", providerUsed: "error" });
  assert.equal(seen.failed.content, "Out of credits.");
});
