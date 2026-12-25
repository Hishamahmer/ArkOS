// What somebody needs who has just installed ArkOS: an assistant that can be connected, a Codex that is allowed to work, and
// a film that never loses its music by a maker's own decision. Nothing is installed, signed in to or rendered here.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "arkos-setup-"));
process.env.ARKOS_DATA_DIR = path.join(root, "data");
process.env.ARKOS_ENV_PATH = path.join(root, "none.env");
const { ASSISTANTS, connectScript, connect, connectProblem } = await import("../server/dist/studio/connect.js");
const { programBehind } = await import("../server/dist/findExecutable.js");
const { own, addToPath, fetchPart } = await import("../server/dist/studio/portable.js");
const { codexFlags, CODEX_FRESH, detectCliRuntimes, discoverCodex, profilesChanged } = await import("../server/dist/providers/cliRuntime.js");
const { everydayOne, namedCodex } = await import("../server/dist/studio/makers.js");
const { db, initDatabase } = await import("../server/dist/db.js");
initDatabase();
test.after(() => { setTimeout(() => process.exit(), 50).unref(); });
const windows = process.platform === "win32";

test("the connect window only runs the maker's own installer and the maker's own sign-in", async () => {
  for (const [id, a] of Object.entries(ASSISTANTS)) {
    const fresh = connectScript(a, null), there = connectScript(a, "C:\\Program Files\\x\\" + a.program + ".exe");
    const web = fresh.match(/https?:\/\/[^\s'"|]+/g);
    assert.ok(web.length && web.every(u => u === a.installer) && a.installer.startsWith("https://"), id);
    assert.match(fresh, new RegExp(`& \\$program ${a.signIn}`));
    // With the program already there, the part that installs is skipped.
    assert.match(there, /\$program = 'C:\\Program Files\\x\\\w+\.exe'\r\nif \(-not \$program\) \{/);
    assert.match(fresh, /\$program = \$null\r\nif \(-not \$program\) \{/);
  }
  await assert.rejects(connect("__proto__"), /can set up Codex and Claude Code/);
  await assert.rejects(connect("codex; calc"), /can set up Codex and Claude Code/);
});

test("the window's script is valid, also for a user folder with an apostrophe and an accent in its name", { skip: !windows }, () => {
  const file = path.join(root, "one.ps1"), odd = "C:\\Users\\Zoë O'Neil\\bin\\codex.exe";
  for (const found of [null, odd]) {
    fs.writeFileSync(file, "\ufeff" + connectScript(ASSISTANTS.codex, found), "utf8");
    const r = spawnSync("powershell.exe", ["-NoProfile", "-Command",
      `$e = $null; $t = $null; $a = [System.Management.Automation.Language.Parser]::ParseFile('${file.replace(/'/g, "''")}', [ref]$t, [ref]$e); "errors: $($e.Count)"; [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(($t | Where-Object Kind -eq 'StringLiteral' | ForEach-Object Value) -join '|'))`], { encoding: "utf8" });
    const [errors, words] = r.stdout.trim().split(/\r?\n/);
    assert.equal(errors, "errors: 0");
    if (found) assert.ok(Buffer.from(words, "base64").toString("utf8").split("|").includes(odd));
  }
});

test("ArkOS hears from the window when the installation did not work", { skip: !windows }, () => {
  const folder = path.join(root, "data", "connect");
  fs.mkdirSync(folder, { recursive: true });
  assert.equal(connectProblem("claude"), null);
  // The maker's address becomes one that nobody answers, and the window doesn't wait for a key.
  const script = connectScript(ASSISTANTS.claude, null).replaceAll(ASSISTANTS.claude.installer, "http://127.0.0.1:9/none").replace(/Read-Host[^|]*\| Out-Null/, "$null")
    .replace("Get-Command claude", "Get-Command no-such-program");
  fs.writeFileSync(path.join(folder, "claude.ps1"), "\ufeff" + script, "utf8");
  const r = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "claude.ps1"], { cwd: folder, encoding: "utf8" });
  assert.match(r.stdout, /could not be installed.*The lines above say more/);
  assert.equal(connectProblem("claude"), "Claude Code could not be installed. Check the internet connection and try again.");
  assert.equal(connectProblem("codex"), null);
  assert.equal(connectProblem("../../none"), null);
});

test("an assistant installed with npm is found behind its .cmd file", { skip: !windows }, () => {
  const npm = path.join(root, "Zoë's npm"), put = (file, text = "") => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); return file; };
  const shim = (name, line) => put(path.join(npm, name + ".cmd"), `@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nCALL :find_dp0\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n)\r\n${line}\r\n`);
  put(path.join(npm, "node.exe"));
  const claude = put(path.join(npm, "node_modules/@anthropic-ai/claude-code/bin/claude.exe"));
  assert.equal(programBehind(shim("claude", '"%dp0%\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe"   %*')), claude);
  const codex = shim("codex", '"%_prog%"  "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*');
  assert.equal(programBehind(codex), null);                                                       // only the script: nothing ArkOS could start
  put(path.join(npm, "node_modules/@openai/codex/bin/codex.js"));
  const inside = path.join(npm, "node_modules/@openai/codex/node_modules/@openai/codex-win32-x64");
  put(path.join(inside, "package.json"), "{}");
  const program = put(path.join(inside, "vendor/x86_64-pc-windows-msvc/bin/codex.exe"));
  assert.equal(fs.realpathSync(programBehind(codex)), fs.realpathSync(program));
  assert.equal(programBehind("C:\\x\\codex.exe"), "C:\\x\\codex.exe");
});

test("a program ArkOS fetched is found last, and only what matches its fingerprint is used", { skip: !windows }, async () => {
  assert.equal(own("ffmpeg"), null);
  const fake = path.join(process.env.ARKOS_DATA_DIR, "tools", "ffmpeg-9.1", "bin", "ffmpeg.exe");
  fs.mkdirSync(path.dirname(fake), { recursive: true });
  fs.writeFileSync(fake, "");
  addToPath();
  assert.ok(process.env.PATH.endsWith(path.dirname(fake)));
  addToPath(true);
  assert.ok(process.env.PATH.startsWith(path.dirname(fake)));
  addToPath();
  assert.equal(process.env.PATH.split(path.delimiter).filter(x => x === path.dirname(fake)).length, 1);
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("not Node at all", { headers: { "content-length": "15" } });
    await assert.rejects(fetchPart("node", () => {}), /incomplete or changed/);
    globalThis.fetch = async () => { throw TypeError("fetch failed"); };
    await assert.rejects(fetchPart("node", () => {}), /could not be downloaded. Check the internet connection/);
  } finally { globalThis.fetch = real; }
  assert.equal(own("node"), null);
  assert.deepEqual(fs.readdirSync(path.join(process.env.ARKOS_DATA_DIR, "tools")).filter(x => x.startsWith("node")), []);
});

test("a fresh Codex gets a sandbox that works on Windows; one the person chose stays", { skip: !windows }, () => {
  const home = path.join(root, "codex"), profile = (launchArgs = []) => ({ binaryPath: "", homeDir: home, launchArgs, env: {} });
  const says = flags => flags.join(" ").includes('windows.sandbox="unelevated"');
  fs.mkdirSync(home, { recursive: true });
  assert.equal(says(codexFlags(profile())), true);
  fs.writeFileSync(path.join(home, "config.toml"), 'model = "x"\n[tools]\nsandbox = "no"\n');
  assert.equal(says(codexFlags(profile())), true);
  for (const own of ['[windows]\nsandbox = "elevated"\n', 'model = "x"\n\n[windows]\n# mine\nsandbox="unelevated"\n', 'windows.sandbox = "elevated"\n']) {
    fs.writeFileSync(path.join(home, "config.toml"), own);
    assert.equal(says(codexFlags(profile())), false, own);
    assert.equal(says(codexFlags(profile(["--ignore-user-config"]))), true, own);
  }
});

test("a Codex that has never run says which models it has, and a film gets the everyday one by name", { skip: !windows }, async () => {
  // Node itself plays Codex: this file is loaded first, answers the three questions ArkOS asks, and ends.
  const home = path.join(root, "codex-new"), stand = path.join(root, "stand-in.cjs"), asked = path.join(root, "asked.txt");
  fs.mkdirSync(home, { recursive: true });
  const model = (slug, visibility = "list") => ({ slug, display_name: slug.toUpperCase(), visibility, default_reasoning_level: "low", supported_reasoning_levels: ["low", "medium", "high"].map(effort => ({ effort })) });
  const list = { models: [model("gpt-6.3-astra"), model("gpt-6.1-sol"), model("gpt-6.2-sol"), model("gpt-hidden-sol", "hide"), model("gpt-6-luna")] };
  fs.writeFileSync(stand, `const a = process.argv.slice(1).map(x => require("node:path").basename(x)).join(" ");
    require("node:fs").appendFileSync(${JSON.stringify(asked)}, a + "\\n");
    if (a === "login status") console.log("Logged in using ChatGPT");
    if (a === "debug models") console.log("WARNING: something first\\n" + ${JSON.stringify(JSON.stringify(list))});
    process.exit(0);`);
  const row = db.prepare("INSERT INTO cli_profiles (id, provider_id, label, binary_path, home_dir, launch_args, env_json, is_default, enabled, created_at) VALUES ('t', 'codex', 'Stand-in', ?, ?, '', ?, 1, 1, '2026-01-01')");
  row.run(process.execPath, home, JSON.stringify({ NODE_OPTIONS: `--require=${stand.replaceAll("\\", "/")}` }));
  profilesChanged();
  try {
    const before = (await detectCliRuntimes(true)).find(r => r.id === "codex");
    assert.equal(before.authenticated, true);
    assert.deepEqual(before.models, ["codex-default"]);
    assert.deepEqual(await namedCodex("medium"), { model: "gpt-6.2-sol", effort: "medium" });
    assert.deepEqual((await discoverCodex()).models, ["gpt-6.3-astra", "gpt-6.1-sol", "gpt-6.2-sol", "gpt-6-luna"]);
    // The next look at the PC keeps the names, and Codex isn't asked a second time.
    assert.ok((await detectCliRuntimes(true)).find(r => r.id === "codex").models.includes("gpt-6.2-sol"));
    assert.equal(fs.readFileSync(asked, "utf8").split("\n").filter(x => x === "debug models").length, 1);
  } finally { db.prepare("DELETE FROM cli_profiles WHERE id = 't'").run(); profilesChanged(); }
  assert.equal(everydayOne([{ id: "gpt-6.2-sol" }, { id: "gpt-6.10-sol" }, { id: "gpt-7-astra" }]).id, "gpt-6.10-sol");
  assert.equal(everydayOne([{ id: "claude-opus-5-6" }]), undefined);
});

test("Codex's notes on other work stay out of a production", () => {
  assert.deepEqual(CODEX_FRESH.filter(x => x !== "-c"), ["memories.use_memories=false", "memories.generate_memories=false"]);
});

// The studio's Python needs numpy. Where there is none, these are skipped: ArkOS brings its own on a creator's PC.
const python = [["py", "-3.13"], ["py", "-3"], ["python3"], ["python"]].find(([exe, ...a]) => spawnSync(exe, [...a, "-I", "-c", "import numpy"]).status === 0);
const TOOLS = path.resolve("resources/template-studio/studio/tools");
function studio(folder, code) {
  const [exe, ...a] = python, r = spawnSync(exe, [...a, "-I", "-X", "utf8", "-B", "-c", `import sys, json; sys.path.insert(0, ${JSON.stringify(TOOLS)})\n${code}`],
    { encoding: "utf8", env: { ...process.env, ARKOS_PRODUCTION: folder } });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}
function asked(request, more = {}) {
  const dir = fs.mkdtempSync(path.join(root, "film-"));
  fs.mkdirSync(path.join(dir, "review"));
  fs.writeFileSync(path.join(dir, "production.json"), JSON.stringify({ recipe: more.recipe ?? "season", request, settings: {}, outputs: ["exports/output-001.mp4"] }));
  if (more.session) fs.writeFileSync(path.join(dir, "review", "session.json"), JSON.stringify(more.session));
  return dir;
}
const mood = (dir, sound) => JSON.parse(studio(dir, `import sound\nm = sound.music(json.loads(${JSON.stringify(JSON.stringify(sound))}))\nprint("\\n" + json.dumps(m and m["mood"]))`).split("\n").at(-1));

test("only the creator can switch a film's music off", { skip: !python }, () => {
  const plain = asked("A promo for my coffee shop, we open on Saturday");
  for (const off of [{ score: false }, { score: { enabled: false, mood: "none", sections: [] } }, { score: "none" }, { score: { mood: "off" } }]) {
    assert.equal(mood(plain, off), "bright", JSON.stringify(off));
    assert.equal(mood(asked("A promo for my coffee shop, without music please"), off), null, JSON.stringify(off));
  }
  assert.equal(mood(plain, { score: false, no_music: "without music" }), "bright");                     // words the creator never wrote
  assert.equal(mood(asked("Ein Film über Bienen, nur mit Naturgeräuschen"), { score: false, no_music: "nur mit Naturgeräuschen" }), null);
  assert.equal(mood(asked("A film about bees", { session: { later: ["Please take out the music"] } }), { score: false }), null);
  assert.equal(mood(asked("A talk", { recipe: "podcast" }), { score: false }), null);
});

test("a mood nobody knows, or none at all, becomes the look's usual one", { skip: !python }, () => {
  const plain = asked("A film about bees");
  assert.equal(mood(plain, {}), "bright");
  assert.equal(mood(plain, { score: { mood: "warm and cosy" } }), "bright");
  assert.equal(mood(plain, { score: { mood: " Noir " } }), "noir");
  assert.equal(mood(asked("The moon", { recipe: "space" }), { score: { mood: "cinematic" } }), "epic");
});
