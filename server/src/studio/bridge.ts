// The studio's tools, offered to whichever CLI works in a production folder. The agent runs ./studio.cmd <tool>; ArkOS does the work
// outside the agent's sandbox, with its own copy of the tools, and streams back what they say.
import fs from "node:fs";
import path from "node:path";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import express, { type Express } from "express";
import { PORT } from "../config.js";
import { stopTree } from "./processes.js";
import { STUDIO_DIR, STUDIO_ENTRY, setUpTools, toolchain, toolEnv } from "./toolchain.js";

export const VERBS = ["help", "status", "start", "format", "vary", "inputs", "photo", "voices", "voice", "words", "cuts", "apart", "edit", "beats", "art", "image", "build", "look", "example", "sounds", "sound",
  "draft", "final", "check", "sheet", "frames", "compare"] as const;
// These change or render the film, so one waits for the other. The rest may run side by side.
const ONE_AT_A_TIME = new Set(["start", "vary", "edit", "build", "look", "sound", "draft", "final", "compare"]);

export interface ToolRun { verb: string; args: string[]; text: string; code: number | null; startedAt: number; done: Promise<number> }
type Live = ToolRun & { key: string; proc?: ChildProcess; watchers: Set<(text: string) => void>; stopped?: boolean };
type Session = { token: string; dir: string; paid: { voice?: boolean; images?: string }; runs: Live[]; line: Promise<unknown>; watch?: (run: ToolRun, state: "started" | "said" | "done", text?: string) => void };
const sessions = new Map<string, Session>();

const CLIENT = `// Calls one of ArkOS's studio tools for this production and prints what it says. Written by ArkOS; nothing here needs changing.
import fs from "node:fs";
import http from "node:http";
const {url, token} = JSON.parse(fs.readFileSync(new URL(".studio.json", import.meta.url), "utf8"));
const body = Buffer.from(JSON.stringify({args: process.argv.slice(2)}));
const req = http.request(url, {method: "POST", headers: {"Content-Type": "application/json", "Content-Length": body.length, "X-Arkos-Tool": token}}, res => {
  let ended = "";
  process.exitCode = 1;
  res.setEncoding("utf8");
  res.on("data", d => {
    const [text, end] = d.replaceAll("\\0", "").split("\\u0001");
    if (ended) ended += text; else if (text) process.stdout.write(text);
    if (end !== undefined) ended = "#" + end;
  });
  res.on("end", () => { process.exitCode = ended ? Number(ended.slice(1)) || 0 : 1; });
});
req.on("error", () => { console.log("ArkOS can't be reached, so its studio tools can't run. Is ArkOS open?"); process.exitCode = 1; });
req.end(body);
`;

/** Put the command into the production folder and give it a fresh key. Called before every turn: ArkOS may have started on another port. */
export function openBridge(id: string, dir: string, paid: Session["paid"] = {}): void {
  const old = sessions.get(id);
  const s: Session = { token: old?.token ?? randomBytes(24).toString("hex"), dir, paid, runs: old?.runs ?? [], line: old?.line ?? Promise.resolve(), watch: old?.watch };
  sessions.set(id, s);
  const write = (name: string, text: string) => fs.writeFileSync(path.join(dir, name), text);
  write(".studio.json", JSON.stringify({ url: `http://127.0.0.1:${PORT}/api/studio-tools/${encodeURIComponent(id)}`, token: s.token }));
  write("studio.mjs", CLIENT);
  write("studio.cmd", `@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"${process.execPath}" "%~dp0studio.mjs" %*\r\n`);
}

export function watchTools(id: string, watch: Session["watch"]): void {
  const s = sessions.get(id);
  if (s) s.watch = watch;
}

/** Run one tool for a production. The same call made twice while it runs is one run: both callers hear it to its end. */
export function runTool(id: string, args: string[], hear?: (text: string) => void): Live {
  const s = sessions.get(id);
  if (!s) throw Error("This production isn't open.");
  const verb = args[0] || "help";
  const wait = verb === "wait";
  const key = JSON.stringify(args);
  const same = wait ? s.runs.at(-1) : s.runs.find(r => r.code === null && r.key === key);
  if (same) {
    if (hear) { if (same.text) hear(same.text); same.watchers.add(hear); }
    return same;
  }
  if (!(VERBS as readonly string[]).includes(verb)) {
    const text = wait ? "Nothing is running.\n" : `"${verb.slice(0, 40)}" is not a studio tool. Run: ./studio.cmd help\n`;
    hear?.(text);
    return { verb, args, key, text, code: 1, startedAt: Date.now(), watchers: new Set(), done: Promise.resolve(1) };
  }
  const run: Live = { verb, args, key, text: "", code: null, startedAt: Date.now(), watchers: new Set(hear ? [hear] : []), done: Promise.resolve(1) };
  const say = (text: string) => {
    run.text = (run.text + text).slice(-60_000);
    for (const w of run.watchers) w(text);
    s.watch?.(run, "said", text);
  };
  const work = async (): Promise<number> => {
    if (run.stopped) return 1;
    const t = await toolchain();
    if (!t.python) { say(t.missing.map(m => m.text).join(" ") + " ArkOS gets what it can when the message is sent again.\n"); return 1; }
    const env = await toolEnv(s.dir, s.paid);
    return new Promise<number>(resolve => {
      s.watch?.(run, "started");
      const proc = run.proc = spawn(t.python!, ["-I", "-X", "utf8", STUDIO_ENTRY, ...args], { cwd: s.dir, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
      for (const stream of [proc.stdout, proc.stderr]) stream.setEncoding("utf8").on("data", say);
      proc.on("error", err => { say("The tool could not start: " + err.message + "\n"); resolve(1); });
      proc.on("close", code => resolve(run.stopped ? 1 : code ?? 1));
    });
  };
  run.done = (ONE_AT_A_TIME.has(verb) ? (s.line = s.line.then(work, work)) as Promise<number> : work())
    .catch(err => { say((err instanceof Error ? err.message : "The tool failed.") + "\n"); return 1; })
    .then(code => { run.code = code; run.watchers.clear(); s.watch?.(run, "done"); return code; });
  s.runs = [...s.runs.filter(r => r.code === null), ...s.runs.filter(r => r.code !== null).slice(-6), run];
  return run;
}

export function stopTools(id: string): void {
  for (const r of sessions.get(id)?.runs ?? []) if (r.code === null) { r.stopped = true; stopTree(r.proc); }
}
export function stopAllTools(): void {
  for (const id of sessions.keys()) stopTools(id);
}

export function attachStudioTools(app: Express): void {
  app.post("/api/studio-tools/:run", express.json({ limit: "200kb" }), (req, res) => {
    const s = sessions.get(String(req.params.run));
    const given = Buffer.from(String(req.get("x-arkos-tool") || "")), real = Buffer.from(s?.token || "");
    // A browser always says where a request comes from; the command never does.
    if (!s || req.get("origin") || given.length !== real.length || !timingSafeEqual(given, real)) return void res.status(403).type("text").send("This production's tools are closed. Continue it in ArkOS first.");
    const args = Array.isArray(req.body?.args) ? req.body.args : [];
    if (args.length > 60 || args.some((a: unknown) => typeof a !== "string" || a.length > 4000)) return void res.status(400).type("text").send("Too many or too long options.");
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    res.flushHeaders();
    const beat = setInterval(() => res.write("\0"), 5000);
    const hear = (text: string) => { res.write(text.replaceAll("\u0001", "")); };
    const run = runTool(String(req.params.run), args, hear);
    // The caller may give up waiting; the work goes on, and "studio wait" or the same command picks it up again.
    res.on("close", () => { clearInterval(beat); run.watchers.delete(hear); });
    run.done.then(code => { clearInterval(beat); res.end("\u0001" + code); });
  });
}

/** For the app's own screens: what is there, and the button that gets what is missing. */
export function attachToolSetup(router: express.Router): void {
  router.get("/video-tools", async (req, res) => {
    const t = await toolchain(req.query.refresh === "1");
    res.json({ ready: !t.missing.length, version: t.version, missing: t.missing, folder: fs.existsSync(STUDIO_DIR) });
  });
  let last: string[] = [], busy = false, failed = "";
  router.post("/video-tools/setup", (_req, res) => {
    if (!busy) {
      busy = true; last = []; failed = "";
      setUpTools(line => { last = [...last.slice(-30), line]; }).catch(err => { failed = err instanceof Error ? err.message : "Setup failed."; }).finally(() => { busy = false; });
    }
    res.json({ started: true });
  });
  router.get("/video-tools/setup", (_req, res) => res.json({ busy, failed, lines: last.slice(-6) }));
}
