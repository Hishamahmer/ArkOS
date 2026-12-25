import {conversationPrompt} from "./conversation.js";
import { initialAgyModels, parseAgyModels, parseCodexModels, checkedLevel, claudeModels, codexModels, unnamed, type CliModelOption } from "./cliModels.js";
import fs from "node:fs";
import os from "node:os";
import { Worker } from "node:worker_threads";
import path from "node:path";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { v4 as uuid } from "uuid";
import { APP_ROOT, AS_NODE, DATA_DIR, PORT } from "../config.js";
import { db, type SqlRow } from "../db.js";
import { broadcast } from "../wsHub.js";
import { exportRuntimeMcpConfigFile } from "./mcpManager.js";
import { stopTree } from "../studio/processes.js";

export interface CliRuntimeInfo {
  id: "claude" | "codex" | "gemini" | "antigravity" | "cursor" | "opencode" | "ollama";
  name: string;
  command: string;
  installed: boolean;
  path: string | null;
  version: string;
  authenticated: boolean;
  authSummary: string;
  loginCommand: string;
  installHint: string;
  models: string[];
  modelOptions?: CliModelOption[];
}

export interface CliTurnRequest {
  signal?: AbortSignal;
  threadId: string;
  projectId?: string;
  workspaceRoot: string;
  model: string;
  effort: string;
  runtimeMode: string;
  systemPrompt: string;
  userPrompt: string;
  history: Array<{ role: string; content: string }>;
  /** Continue this native session: only the new words are sent, not the transcript. */
  resume?: string | null;
  /** Pictures to look at, as paths from the working folder. */
  images?: string[];
  /** A production's own turns. "make" may also run ArkOS's studio tools and ffmpeg without asking; "look" may only read. */
  access?: "make" | "look";
  onDelta: (chunk: string) => void;
  onToolCall?: (tool: { id: string; name: string; status: string; summary: string }) => void;
}

export interface CliTurnResponse {
  content: string;
  /** The last message alone, without what was said on the way there. */
  closing?: string;
  reasoning: string;
  toolCalls: Array<{ id: string; name: string; status: string; summary: string }>;
  providerUsed: string;
  sessionId?: string | null;
  inputTokens: number;
  outputTokens: number;
  commandPreview: string;
}

const activeRuns = new Map<string, ChildProcess>();

// What a production may run without asking, and nothing beyond it. Codex needs no list: it works inside its own sandbox.
const CLAUDE_MAY = ["Bash(./studio.cmd:*)", "Bash(studio.cmd:*)", "PowerShell(./studio.cmd:*)", "PowerShell(.\\studio.cmd:*)", "PowerShell(studio.cmd:*)",
  "Bash(ffmpeg:*)", "Bash(ffprobe:*)", "PowerShell(ffmpeg:*)", "PowerShell(ffprobe:*)", "WebSearch", "WebFetch"];
// On Windows Antigravity matches a whole command line, so each rule is a pattern.
const AGY_MAY = JSON.stringify({ permissions: { allow: ["command(regex:(\\.[\\\\/])?studio\\.cmd( .*)?)", "command(regex:ffmpeg( .*)?)", "command(regex:ffprobe( .*)?)"] } });

export function stopActiveCliRun(threadId: string): boolean {
  const proc = activeRuns.get(threadId);
  if (!proc || proc.killed) return false;
  try {
    // The CLI's own children (a shell, a render) must stop with it.
    if (!stopTree(proc)) proc.kill();
    activeRuns.delete(threadId);
    return true;
  } catch {
    return false;
  }
}

export function stopAllCliRuns(): void {
  for (const id of [...activeRuns.keys()]) stopActiveCliRun(id);
}

function logToCliTerminal(text: string): void {
  broadcast("terminal.data", { termId: "cli-live", data: text });
}

let cachedRuntimes: { ts: number; list: CliRuntimeInfo[] } | null = null;

let agyCache: {path: string; ts: number; items: CliModelOption[]} | undefined;
let agyPending: {path: string; promise: Promise<CliModelOption[]>} | undefined;

function showAgyCatalog(runtime: CliRuntimeInfo, items: CliModelOption[], verified: boolean) {
  runtime.modelOptions = items;
  runtime.models = items.map(m => m.id);
  runtime.authenticated = verified;
  if (verified) runtime.authSummary = "Listed " + items.length + " models via agy models";
}

// agy models can take several seconds. Only the dedicated discovery request
// waits for it. Other endpoints and the first paint can use the local list.
export async function discoverAgy(force = false): Promise<CliRuntimeInfo | undefined> {
  const runtime = (await detectCliRuntimes()).find(r => r.id === "antigravity");
  if (!runtime?.path) return runtime;
  const bin = runtime.path;
  const generation = catalogGeneration;
  const profile = getActiveCliProfile("antigravity");
  if (!force && agyCache?.path === bin && Date.now() - agyCache.ts < 600_000) {
    showAgyCatalog(runtime, agyCache.items, true);
    return runtime;
  }
  if (agyPending?.path !== bin) {
    const promise = new Promise<CliModelOption[]>(resolve => {
      execFile(bin, ["models"], { env:profileEnv("antigravity",profile), encoding: "utf8", timeout: 30_000, windowsHide: true }, (err, out) => {
        resolve(err ? [] : parseAgyModels(out));
      });
    }).finally(() => { if (generation === catalogGeneration && agyPending?.path === bin) agyPending = undefined; });
    agyPending = { path: bin, promise };
  }
  const items = await agyPending.promise;
  if (generation !== catalogGeneration) return undefined;
  if (items.length) agyCache = {path: bin, ts: Date.now(), items};
  for (const r of new Set([runtime, cachedRuntimes?.list.find(r => r.id === "antigravity")])) {
    if (!r || r.path !== bin) continue;
    if (items.length) showAgyCatalog(r, items, true);
    else {
      r.authenticated = false;
      r.authSummary = "Could not refresh agy models. Check access in Antigravity.";
    }
  }
  return runtime;
}

let codexCache: CliModelOption[] = [];
let codexAsked: { at: number; answer: Promise<CliModelOption[]> } | undefined;
/** Right after signing in, Codex has no list of its models yet. Without a name it takes its largest one, and a single film can use up most of a
 *  five-hour limit. It can print the list without a run, which costs nothing. Asked again after a minute when there was no answer. */
export async function discoverCodex(): Promise<CliRuntimeInfo | undefined> {
  const runtime = (await detectCliRuntimes()).find(r => r.id === "codex");
  if (!runtime?.path || !runtime.authenticated || !unnamed(runtime.modelOptions)) return runtime;
  const generation = catalogGeneration, bin = runtime.path, env = profileEnv("codex", getActiveCliProfile("codex"));
  if (!codexAsked || Date.now() - codexAsked.at > 60_000) codexAsked = { at: Date.now(), answer: new Promise(resolve => {
    execFile(bin, ["debug", "models"], { env, encoding: "utf8", timeout: 20_000, windowsHide: true, maxBuffer: 32 << 20 }, (err, out) => resolve(err ? [] : parseCodexModels(out)));
  }) };
  const items = await codexAsked.answer;
  if (generation !== catalogGeneration || !items.length) return runtime;
  codexCache = items;
  for (const r of new Set([runtime, cachedRuntimes?.list.find(r => r.id === "codex")])) if (r) { r.modelOptions = items; r.models = items.map(m => m.id); }
  return runtime;
}

let pending: Promise<CliRuntimeInfo[]> | undefined;
let catalogGeneration = 0;
export function profilesChanged(){
  catalogGeneration++;
  cachedRuntimes = null;
  agyCache = undefined;
  agyPending = undefined;
  codexCache = [];
  codexAsked = undefined;
  pending = undefined;
}

// Startup, provider settings and Studio share one scan. Never block chat, the
// renderer or unrelated API calls while a local executable starts up.
export async function detectCliRuntimes(force = false): Promise<CliRuntimeInfo[]> {
  if (pending) return pending;
  if (!force && cachedRuntimes && Date.now() - cachedRuntimes.ts < 20_000) {
    return cachedRuntimes.list;
  }
  const generation = catalogGeneration;
  pending = scanRuntimes().finally(() => { if (generation === catalogGeneration) pending = undefined; });
  return pending;
}

async function scanRuntimes(): Promise<CliRuntimeInfo[]> {
  // Windows process creation can stall even the async child_process APIs.
  // Run probes away from the server event loop, without importing the DB in the worker.
  const generation = catalogGeneration;
  const profiles=Object.fromEntries(["claude","codex","gemini","antigravity"].map(id=>{
    const p=getActiveCliProfile(id);
    return [id,p?{binaryPath:p.binaryPath,homeDir:p.homeDir,overrides:profileOverrides(id,p)}:null];
  }));
  const list = import.meta.url.endsWith(".ts")
    ? await (await import("./runtimeProbe.js")).scanRuntimes(profiles)
    : await new Promise<CliRuntimeInfo[]>((resolve,reject)=>{
        const worker=new Worker(new URL("./runtimeProbe.js",import.meta.url),{workerData:{task:"arkos-desktop-probe",profiles}});
        worker.once("message",resolve);
        worker.once("error",reject);
        worker.once("exit",code=>reject(new Error("Provider scan exited "+code)));
      });
  if(generation!==catalogGeneration)return detectCliRuntimes();
  for (const runtime of list) {
    if (runtime.id === "antigravity" && runtime.path) {
      const profile = getActiveCliProfile("antigravity");
      if (profile?.binaryPath && fs.existsSync(profile.binaryPath)) runtime.path = profile.binaryPath;
      const known = agyCache?.path === runtime.path ? agyCache.items : undefined;
      showAgyCatalog(runtime, known ?? initialAgyModels(), !!known);
    }
    if (runtime.id === "codex") {
      const profile = getActiveCliProfile("codex");
      runtime.modelOptions = codexModels(profile?.homeDir || profile?.env.CODEX_HOME);
      if (unnamed(runtime.modelOptions) && codexCache.length) runtime.modelOptions = codexCache;
    }
    if (runtime.id === "claude") runtime.modelOptions = claudeModels();
    if (runtime.modelOptions) runtime.models = runtime.modelOptions.map(m => m.id);
  }
  cachedRuntimes = { ts: Date.now(), list };
  return list;
}

function effortArgs(effort: string, flag: "--effort" | "-c"): string[] {
  if (!effort || effort === "default") return [];
  if (!/^(none|minimal|low|medium|high|xhigh|max|ultra|persistent)$/.test(effort)) {
    throw new Error("Unsupported reasoning effort.");
  }
  return flag === "-c" ? ["-c", 'model_reasoning_effort="' + effort + '"'] : ["--effort", effort];
}

function transcript(req:CliTurnRequest) {
  return req.resume ? req.userPrompt : conversationPrompt(req.history,req.userPrompt);
}
/** The home folder of the account chosen for a CLI, when it isn't the usual one. */
export function cliHome(id: string): string {
  return getActiveCliProfile(id)?.homeDir || "";
}

type Profile=ReturnType<typeof getActiveCliProfile>;
function profileOverrides(id:string,p:Profile):Record<string,string>{
  const env={...p?.env};
  if(p?.homeDir) {
    if(id==="claude")env.CLAUDE_CONFIG_DIR=p.homeDir;
    else if(id==="codex")env.CODEX_HOME=p.homeDir;
    else {
      env.HOME=p.homeDir;
      env.USERPROFILE=p.homeDir;
      if(id==="gemini")env.GEMINI_CLI_HOME=p.homeDir;
    }
  }
  return env;
}
function profileEnv(id:string,p:Profile){
  return {...process.env,...profileOverrides(id,p)};
}
function launchOptions(id:string,profile:Profile){
  const args=profile?.launchArgs||[];
  if(args.some(a=>/^(--resume|--conversation|--continue|--session-id|-r)(=|$)/.test(a)||(id!=="codex"&&a==="-c")))
    throw Error("Remove resume or continue options from this CLI profile. ArkOS supplies the current chat.");
  return args;
}

/**
 * On Windows, Codex refuses every command in "workspace-write" until one of its two sandboxes has been chosen, and nobody has chosen one after a fresh
 * installation: a production would come to nothing. "unelevated" needs no administrator. Whoever has chosen one keeps it.
 */
function codexSandbox(profile: Profile): string[] {
  if (process.platform !== "win32") return [];
  if (!profile?.launchArgs.includes("--ignore-user-config")) {
    try {
      const own = fs.readFileSync(path.join(profile?.homeDir || process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), "config.toml"), "utf8");
      if (/^[ \t]*windows\.sandbox[ \t]*=/m.test(own) || /^[ \t]*\[windows\][^[]*?^[ \t]*sandbox[ \t]*=/m.test(own)) return [];
    } catch { /* A fresh installation has no settings file yet. */ }
  }
  return ["-c", 'windows.sandbox="unelevated"'];
}
/** Codex can take notes on its earlier runs and read them in later ones. A production is made from its own folder: what went wrong in
 *  somebody's film last week, or was tried out in another project, has no say in it. */
export const CODEX_FRESH = ["-c", "memories.use_memories=false", "-c", "memories.generate_memories=false"];
/** What every run of Codex starts with: the account's own launch options and a sandbox that works. The picture tool uses the same. */
export function codexFlags(profile = getActiveCliProfile("codex")): string[] {
  return [...launchOptions("codex", profile), ...codexSandbox(profile)];
}

function getActiveCliProfile(providerId: string): {
  binaryPath: string;
  homeDir: string;
  launchArgs: string[];
  env: Record<string, string>;
} | null {
  try {
    const row = db
      .prepare(`SELECT * FROM cli_profiles WHERE provider_id = ? AND enabled = 1 ORDER BY is_default DESC, created_at ASC LIMIT 1`)
      .get(providerId) as SqlRow | undefined;
    if (!row) return null;
    const env = (() => {
      try { return JSON.parse(String(row.env_json || "{}")) as Record<string, string>; } catch { return {}; }
    })();
    const launchArgs = String(row.launch_args || "").trim() ? String(row.launch_args).trim().split(/\s+/) : [];
    return {
      binaryPath: String(row.binary_path || "").trim(),
      homeDir: String(row.home_dir || "").trim(),
      launchArgs,
      env,
    };
  } catch {
    return null;
  }
}

// A person's own plugins, skills, connectors and CLAUDE.md files can add 200,000 tokens to every start, and can give a film's maker other work to do.
// A production gets the tools it needs and ArkOS's own connections. Measured on one PC: 211,639 tokens before, 15,690 after.
const CLAUDE_LEAN = ["--setting-sources", "local", "--disable-slash-commands", "--strict-mcp-config"];
const CLAUDE_TOOLS = "Bash,PowerShell,Read,Edit,Write,Glob,Grep,WebSearch,WebFetch,TodoWrite";

export async function runClaudeCliTurn(req: CliTurnRequest, lean = Boolean(req.access)): Promise<CliTurnResponse> {
  const runtimes = await detectCliRuntimes(false);
  const claude = runtimes.find((r) => r.id === "claude");
  const profile = getActiveCliProfile("claude");
  const binPath = (profile?.binaryPath && fs.existsSync(profile.binaryPath) ? profile.binaryPath : claude?.path) || null;
  if (!binPath) throw new Error("Claude Code CLI is not installed.");

  if (req.signal?.aborted) throw Error("Stopped.");
  const cwd = req.workspaceRoot && fs.existsSync(req.workspaceRoot) ? req.workspaceRoot : DATA_DIR;
  const alias = /^(?:claude-(?:opus|sonnet|haiku|fable)-[\w.-]+|sonnet|opus|haiku|fable)$/i.test(req.model) ? req.model : "sonnet";
  const level = effortArgs(req.effort, "--effort");
  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    ...(lean ? CLAUDE_LEAN : []),
    ...(lean && req.access === "make" ? ["--tools", CLAUDE_TOOLS] : []),
    ...launchOptions("claude",profile),
    "--model",
    alias,
    ...level,
    "--permission-mode",
    req.access === "look" ? "default" : req.runtimeMode === "plan" ? "plan" : req.runtimeMode === "approval-required" ? "default" : "acceptEdits",
    ...(req.access === "look" ? ["--tools", "Read"] : req.access === "make" && req.runtimeMode === "full-access" ? ["--allowedTools", ...CLAUDE_MAY] : []),
    ...(req.resume ? ["--resume", req.resume] : []),
  ];

  if (req.systemPrompt) {
    args.push("--append-system-prompt", req.systemPrompt.slice(0, 3500));
  }

  // Wire ArkOS Orchestrator MCP + ArkOS-managed MCP servers directly into the Claude CLI session
  const mcpConfigPath = req.access === "look" ? null : exportRuntimeMcpConfigFile({ threadId: req.threadId, projectId: req.projectId });
  if (mcpConfigPath) {
    args.push("--mcp-config", mcpConfigPath);
  }

  const commandPreview = `claude -p --model ${alias} ${level.join(" ")} (cwd: ${cwd})`;
  if (!req.signal) logToCliTerminal(`\r\n$ ${commandPreview}\r\n`);

  const childEnv = profileEnv("claude",profile);
  delete childEnv.CLAUDECODE;
  // A final render takes minutes. Its command must not be cut off at the usual two.
  if (req.access) Object.assign(childEnv, { BASH_DEFAULT_TIMEOUT_MS: "1800000", BASH_MAX_TIMEOUT_MS: "3600000" });

  return await new Promise<CliTurnResponse>((resolve, reject) => {
    const proc = spawn(binPath, args, {
      signal: req.signal,
      cwd,
      env: childEnv,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    activeRuns.set(req.threadId, proc);

    let buffer = "";
    let streamedText = "";
    let finalResultText = "";
    let sessionId: string | null = null;
    let inputTokens = 0;
    let outputTokens = 0;
    let stderrText = "";
    // Why it broke off, in its own last sentence. That one comes after everything it said on the way there.
    let failure = "";
    let resetsAt: number | undefined;
    const toolCalls: Array<{ id: string; name: string; status: string; summary: string }> = [];
    const seenToolIds = new Set<string>();

    const handleJsonLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("{")) return;
      try {
        const obj = JSON.parse(trimmed) as Record<string, unknown>;
        if (typeof obj.session_id === "string" && obj.session_id) {
          sessionId = obj.session_id;
        }
        if (obj.type === "stream_event") {
          const ev = obj.event as Record<string, unknown> | undefined;
          if (ev?.type === "content_block_delta") {
            const delta = ev.delta as { type?: string; text?: string } | undefined;
            if (delta?.type === "text_delta" && delta.text) {
              streamedText += delta.text;
              req.onDelta(delta.text);
              if (!req.signal) logToCliTerminal(delta.text);
            }
          }
        } else if (obj.type === "rate_limit_event") {
          const info = obj.rate_limit_info as { status?: string; resetsAt?: number } | undefined;
          if (info?.status === "rejected" && info.resetsAt) resetsAt = info.resetsAt * 1000;
        } else if (obj.type === "assistant") {
          const msg = obj.message as { content?: Array<Record<string, unknown>> } | undefined;
          if (obj.error) {
            failure = (msg?.content || []).map((b) => (typeof b.text === "string" ? b.text : "")).join(" ").trim() || String(obj.error);
            return;
          }
          for (const block of msg?.content || []) {
            if (block.type === "tool_use") {
              const id = String(block.id || `tc-${uuid().slice(0, 6)}`);
              if (!seenToolIds.has(id)) {
                seenToolIds.add(id);
                const tc = {
                  id,
                  name: String(block.name || "tool"),
                  status: "completed",
                  summary: JSON.stringify(block.input || {}).slice(0, 140),
                };
                toolCalls.push(tc);
                req.onToolCall?.(tc);
                if (!req.signal) logToCliTerminal(`\r\n[tool] ${tc.name} ${tc.summary}\r\n`);
              }
            } else if (block.type === "text" && typeof block.text === "string" && !streamedText) {
              finalResultText += block.text;
            }
          }
        } else if (obj.type === "result") {
          if (typeof obj.result === "string" && obj.result) {
            if (obj.is_error) failure = obj.result;
            else finalResultText = obj.result;
          }
          const usage = obj.usage as { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; output_tokens?: number } | undefined;
          if (usage) {
            // What it read, cached or not. The first number alone leaves out nearly everything.
            inputTokens = (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0) + (usage.cache_read_input_tokens || 0);
            outputTokens = usage.output_tokens || 0;
          }
        }
      } catch {}
    };

    proc.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf-8");
      let nl = buffer.indexOf("\n");
      while (nl !== -1) {
        handleJsonLine(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf("\n");
      }
    });

    proc.stderr.on("data", (chunk: Buffer) => {
      const s = chunk.toString("utf-8");
      stderrText += s;
      if (!req.signal) logToCliTerminal(s);
    });

    proc.on("error", (err) => {
      if (activeRuns.get(req.threadId) === proc) activeRuns.delete(req.threadId);
      reject(err);
    });

    proc.on("close", (code) => {
      if (activeRuns.get(req.threadId) === proc) activeRuns.delete(req.threadId);
      if (buffer.trim()) handleJsonLine(buffer);
      const content = (streamedText || finalResultText).trim();
      if (!req.signal) logToCliTerminal(`\r\n[claude exited: ${code ?? 0}]\r\n`);
      // Some people sign in through their own settings file (a key helper, a gateway). Leaving that file out must not lock them out.
      if (code !== 0 && lean && !toolCalls.length && /log ?in|api key|authenticat|credential|\b40[13]\b/i.test(stderrText + failure + content)) {
        runClaudeCliTurn(req, false).then(resolve, reject);
        return;
      }
      if (code !== 0) {
        reject(Object.assign(new Error(`Claude Code CLI exited (${code}): ${(failure || stderrText.trim() || content || "No output").slice(-400)}`), { sessionId, resetsAt }));
        return;
      }
      if (!streamedText && content) {
        req.onDelta(content);
      }
      resolve({
        content: content || "(Claude Code completed with no text output.)",
        closing: finalResultText.trim() || undefined,
        reasoning: `Executed live via local Claude Code CLI (${claude?.version || "custom profile"}) with ${alias} in ${cwd}${mcpConfigPath ? " with ArkOS Orchestrator MCP attached" : ""}.`,
        toolCalls,
        providerUsed: "claude-cli",
        sessionId,
        inputTokens,
        outputTokens,
        commandPreview,
      });
    });

    proc.stdin.on("error", err => { stderrText ||= err.message; });
    proc.stdin.write(transcript(req));
    proc.stdin.end();
  });
}

export async function runCodexCliTurn(req: CliTurnRequest): Promise<CliTurnResponse> {
  const runtimes = await detectCliRuntimes(false);
  const codex = runtimes.find((r) => r.id === "codex");
  const profile = getActiveCliProfile("codex");
  const binPath = (profile?.binaryPath && fs.existsSync(profile.binaryPath) ? profile.binaryPath : codex?.path) || null;
  if (!binPath) throw new Error("OpenAI Codex CLI is not installed.");

  if (req.signal?.aborted) throw Error("Stopped.");
  const cwd = req.workspaceRoot && fs.existsSync(req.workspaceRoot) ? req.workspaceRoot : DATA_DIR;
  const args = [
    "exec",
    "--json",
    "-C",
    cwd,
    "-s",
    req.runtimeMode === "plan" || req.access === "look" ? "read-only" : "workspace-write",
    // A film may only state facts whose source was opened. Codex otherwise searches a stored copy of the web.
    ...(req.access === "make" ? ["-c", 'web_search="live"'] : []),
    ...(req.access ? CODEX_FRESH : []),
    ...codexFlags(profile),
  ];

  // Attach ArkOS Orchestrator MCP to Codex CLI via -c overrides so Codex can delegate to Claude/Ollama too
  const orchestratorJs = path.join(APP_ROOT, "server", "dist", "providers", "orchestratorMcp.js");
  if (fs.existsSync(orchestratorJs) && req.access !== "look") {
    const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    args.push(
      "-c",
      `mcp_servers.arkos_orchestrator.command="${esc(process.execPath)}"`,
      "-c",
      `mcp_servers.arkos_orchestrator.args=["${esc(orchestratorJs)}"]`,
      "-c",
      `mcp_servers.arkos_orchestrator.env.ARKOS_API_BASE="http://127.0.0.1:${PORT}"`,
      ...Object.entries(AS_NODE).flatMap(([k, v]) => ["-c", `mcp_servers.arkos_orchestrator.env.${k}="${v}"`])
    );
    if (req.threadId) args.push("-c", `mcp_servers.arkos_orchestrator.env.ARKOS_PARENT_THREAD_ID="${esc(req.threadId)}"`);
    if (req.projectId) args.push("-c", `mcp_servers.arkos_orchestrator.env.ARKOS_PROJECT_ID="${esc(req.projectId)}"`);
  }

  const modelArgs = /^(?:gpt-|o[1-9]|codex-)[a-z0-9._-]*$/i.test(req.model) && req.model !== "codex-default" ? ["-m", req.model] : [];
  const level = effortArgs(req.effort, "-c");
  args.push(...modelArgs, ...level, ...(req.resume ? ["resume"] : []));
  // -i takes every plain value after it, so a flag must stand between the pictures and what follows.
  for (const image of req.images || []) args.push("-i", path.join(cwd, image));
  args.push("--skip-git-repo-check", ...(req.resume ? [req.resume] : []), "-");

  const commandPreview = `codex exec --json ${[...modelArgs, ...level].join(" ")} -C "${cwd}"`;
  if (!req.signal) logToCliTerminal(`\r\n$ ${commandPreview}\r\n`);

  const promptPayload = [
    req.systemPrompt ? `[Studio Context]\n${req.systemPrompt.slice(0, 2200)}\n` : "",
    transcript(req),
  ]
    .filter(Boolean)
    .join("\n\n");

  const childEnv = profileEnv("codex",profile);

  return await new Promise<CliTurnResponse>((resolve, reject) => {
    const proc = spawn(binPath, args, {
      signal: req.signal,
      cwd,
      env: childEnv,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    activeRuns.set(req.threadId, proc);

    let buffer = "";
    let finalText = "";
    let lastText = "";
    let stderrText = "";
    let providerError = "";
    let turnFailed = false;
    let sessionId: string | null = null;
    let inputTokens = 0;
    let outputTokens = 0;
    const toolCalls: Array<{ id: string; name: string; status: string; summary: string }> = [];

    const handleLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("{")) return;
      try {
        const ev = JSON.parse(trimmed) as Record<string, unknown>;
        if (ev.type === "turn.failed" || ev.type === "error") {
          const nested = ev.error as {message?:unknown} | undefined;
          const reason = nested?.message ?? ev.message ?? ev.error;
          if (typeof reason === "string" && reason.trim()) providerError = reason.trim().slice(0, 600);
          // A reconnect warning by itself does not invalidate a later successful turn.
          if (ev.type === "turn.failed") turnFailed = true;
        } else if (ev.type === "thread.started" && typeof ev.thread_id === "string") {
          sessionId = ev.thread_id;
        } else if (ev.type === "item.completed") {
          const item = ev.item as Record<string, unknown> | undefined;
          if (!item) return;
          if (item.type === "agent_message" || item.type === "message") {
            const text =
              typeof item.text === "string"
                ? item.text
                : Array.isArray(item.content)
                  ? (item.content as Array<{ text?: string }>).map((c) => c.text || "").join("")
                  : "";
            if (text) {
              const delta = finalText ? `\n\n${text}` : text;
              finalText += delta;
              lastText = text;
              req.onDelta(delta);
              if (!req.signal) logToCliTerminal(delta + "\r\n");
            }
          } else if (item.type === "command_execution" || item.type === "mcp_tool_call" || item.type === "file_change") {
            const tc = {
              id: String(item.id || `tc-${uuid().slice(0, 6)}`),
              name: String(item.type === "mcp_tool_call" ? item.tool || "mcp_tool" : item.type),
              status: String(item.status || "completed"),
              summary: String(item.command || item.path || JSON.stringify(item.arguments || "")).slice(0, 140),
            };
            toolCalls.push(tc);
            req.onToolCall?.(tc);
            if (!req.signal) logToCliTerminal(`[codex ${tc.name}] ${tc.summary}\r\n`);
          }
        } else if (ev.type === "turn.completed") {
          if (!turnFailed) providerError = "";
          const usage = ev.usage as { input_tokens?: number; output_tokens?: number } | undefined;
          if (usage) {
            inputTokens = usage.input_tokens || 0;
            outputTokens = usage.output_tokens || 0;
          }
        }
      } catch {}
    };

    proc.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      buffer += chunk;
      let nl = buffer.indexOf("\n");
      while (nl !== -1) {
        handleLine(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf("\n");
      }
    });

    proc.stderr.setEncoding("utf8").on("data", (s: string) => {
      stderrText = (stderrText + s).slice(-2400);
      if (!req.signal) logToCliTerminal(s);
    });

    proc.on("error", (err) => {
      if (activeRuns.get(req.threadId) === proc) activeRuns.delete(req.threadId);
      reject(err);
    });

    proc.on("close", (code) => {
      if (activeRuns.get(req.threadId) === proc) activeRuns.delete(req.threadId);
      if (buffer.trim()) handleLine(buffer);
      if (!req.signal) logToCliTerminal(`\r\n[codex exited: ${code ?? 0}]\r\n`);
      const content = finalText.trim();
      if (code !== 0 || turnFailed || (!content && providerError)) {
        const detail = providerError || (code === 0 && !turnFailed ? "No text response" : stderrText.trim().slice(-600)) || "No output";
        reject(Object.assign(new Error("Codex CLI exited (" + code + "): " + detail), { sessionId }));
        return;
      }
      resolve({
        content: content || "(Codex CLI completed with no text output.)",
        closing: lastText.trim() || undefined,
        reasoning: `Executed live via local OpenAI Codex CLI (${codex?.version || "custom profile"}) with ${modelArgs[1] || "the profile default"}${" in " + cwd + (fs.existsSync(orchestratorJs) ? " with ArkOS Orchestrator MCP attached" : "")}.`,
        toolCalls,
        providerUsed: "codex-cli",
        sessionId,
        inputTokens,
        outputTokens,
        commandPreview,
      });
    });

    proc.stdin.on("error", err => { stderrText ||= err.message; });
    proc.stdin.write(promptPayload);
    proc.stdin.end();
  });
}

export async function runAntigravityCliTurn(req: CliTurnRequest): Promise<CliTurnResponse> {
  const runtime = (await detectCliRuntimes()).find(r => r.id === "antigravity");
  const profile = getActiveCliProfile("antigravity");
  const bin = profile?.binaryPath || runtime?.path;
  if (!bin) throw new Error("Antigravity CLI (agy) is not installed.");
  const model = runtime?.modelOptions?.find(m => m.id === req.model);
  if (!model) throw new Error("This model is unavailable in agy. Refresh Apps & Models and select a listed Antigravity model.");
  const level = checkedLevel(model, req.effort);
  const variant = level ? model.variants?.[level] : model.id;
  if (!variant) throw new Error("Antigravity does not list that reasoning variant.");
  if (req.signal?.aborted) throw Error("Stopped.");
  const cwd = req.workspaceRoot && fs.existsSync(req.workspaceRoot) ? req.workspaceRoot : DATA_DIR;
  const args = [
    ...launchOptions("antigravity",profile),
    "--input-format", "stream-json", "--output-format", "stream-json",
    "--disable-slash-commands", "--model", variant,
    ...(level ? ["--effort", level] : []),
    "--mode", req.runtimeMode === "full-access" && req.access !== "look" ? "accept-edits" : "plan",
    ...(req.access === "make" && req.runtimeMode === "full-access" ? ["--settings", AGY_MAY] : []),
    ...(req.resume ? ["--conversation", req.resume] : []),
  ];
  const commandPreview = "agy --model " + variant + (level ? " --effort " + level : "");
  if (!req.signal) logToCliTerminal("\r\n$ " + commandPreview + "\r\n");
  // Pass one turn as NDJSON over stdin. No chat text in shell arguments or logs.
  const prompt = [req.systemPrompt, transcript(req)].filter(Boolean).join("\n\n");
  return new Promise<CliTurnResponse>((resolve, reject) => {
    const proc = spawn(bin, args, {
      signal: req.signal,
      cwd, env: profileEnv("antigravity",profile), windowsHide: true, stdio: ["pipe", "pipe", "pipe"],
    });
    activeRuns.set(req.threadId, proc);
    const release = () => { if (activeRuns.get(req.threadId) === proc) activeRuns.delete(req.threadId); };
    let buffer = "", stderr = "", streamed = "";
    let result: {status?: string; response?: string; conversation_id?: string; error?: string;
      usage?: {input_tokens?: number; output_tokens?: number}} | undefined;
    const toolCalls: CliTurnResponse["toolCalls"] = [];
    // Only public answer fields are displayable. Ignore reasoning, tool input and output.
    const answer = (v: unknown): string => {
      if (typeof v === "string") return v;
      if (Array.isArray(v)) return v.map(answer).join("");
      if (!v || typeof v !== "object") return "";
      const item = v as Record<string,unknown>;
      if (item.type && !["text","output_text","assistant","message","agent_response"].includes(String(item.type))) return "";
      return answer(item.text ?? item.content ?? item.response);
    };
    const seen = new Map<number,string>();
    let transcript = "";
    const handleLine = (line: string) => {
      if (!line.trim()) return;
      try {
        const event = JSON.parse(line);
        if (event.event === "result") {
          result = event.result;
          // End the single-turn input stream on completion. EOF mid-turn can end a tool sequence early.
          if(!proc.stdin.writableEnded)proc.stdin.end();
        }
        if (event.event === "assistant" && event.message?.role !== "user") {
          const text = answer(event.message?.content);
          if (text) transcript += (transcript ? "\n" : "") + text;
        }
        const step = event.event === "step_update" ? event.step_update : null;
        if (step && ["agent_response","assistant_response"].includes(step.step_type)) {
          const id = Number(step.step_index || 0);
          const prev = seen.get(id) || "";
          const full = answer(step.text ?? step.response ?? step.content);
          let delta = answer(step.text_delta);
          if (!delta && full.startsWith(prev)) delta = full.slice(prev.length);
          if (delta) {
            seen.set(id,prev + delta);
            if (!prev && streamed) delta = "\n\n" + delta;
            streamed += delta;
            req.onDelta(delta);
          }
        }
        if (step?.step_type === "tool") {
          const tool = {id:"agy-"+step.step_index, name:String(step.tool_name || "tool"),
            status:step.state === "DONE" ? "completed" : step.state === "ERROR" ? "failed" : "running", summary:""};
          const index = toolCalls.findIndex(t => t.id === tool.id);
          if (index < 0) toolCalls.push(tool);
          else if(toolCalls[index].status===tool.status) return;
          else toolCalls[index]=tool;
          req.onToolCall?.(tool);
        }
      } catch { /* Ignore non-JSON CLI notices. */ }
    };
    proc.stdout.setEncoding("utf8");
    proc.stdout.on("data", (chunk: string) => {
      const lines = (buffer + chunk).split("\n");
      buffer = lines.pop() || "";
      lines.forEach(handleLine);
    });
    proc.stderr.setEncoding("utf8");
    proc.stderr.on("data", chunk => { stderr = (stderr + chunk).slice(-1000); });
    proc.on("error", err => { release(); reject(err); });
    proc.stdin.on("error", err => { stderr ||= err.message; });
    proc.on("close", code => {
      release();
      if (buffer.trim()) handleLine(buffer);
      if (!req.signal) logToCliTerminal("\r\n[agy exited: " + code + "]\r\n");
      if (code !== 0 || result?.status !== "SUCCESS") {
        reject(new Error("Antigravity CLI failed. " + String(result?.error || stderr || result?.status || "Missing final result.").slice(0, 420)));
        return;
      }
      const responseText = answer(result.response).trim() || streamed.trim() || transcript.trim();
      const content = responseText ||
        (toolCalls.length ? "Antigravity ran " + toolCalls.length + " tools and returned no written answer. Check Files for changes or ask it to summarize this run."
                          : "Antigravity returned no answer. Check the model connection and try again.");
      if (!streamed && content) req.onDelta(content);
      resolve({content, reasoning: "Antigravity CLI (agy) · " + variant, providerUsed: "antigravity-cli",
        commandPreview, sessionId: result.conversation_id, toolCalls,
        inputTokens: result.usage?.input_tokens || 0, outputTokens: result.usage?.output_tokens || 0});
    });
    const input=JSON.stringify({event:"user",message:{content:prompt}})+"\n";
    proc.stdin.end(input);
  });
}

export async function runGeminiCliTurn(req: CliTurnRequest): Promise<CliTurnResponse> {
  const runtimes = await detectCliRuntimes(false);
  const gemini = runtimes.find((r) => r.id === "gemini");
  if (!gemini?.path) throw new Error("Gemini CLI is not installed.");

  const cwd = req.workspaceRoot && fs.existsSync(req.workspaceRoot) ? req.workspaceRoot : DATA_DIR;
  const isCmd = gemini.path.toLowerCase().endsWith(".cmd");
  const profile=getActiveCliProfile("gemini");
  // Large and multiline chats belong on stdin, never in Windows shell arguments.
  const args = ["-p", "Continue"];
  const commandPreview = `gemini -p "..." (cwd: ${cwd})`;
  logToCliTerminal(`\r\n$ ${commandPreview}\r\n`);

  return await new Promise<CliTurnResponse>((resolve, reject) => {
    const proc = spawn(gemini.path!, args, {
      cwd,
      shell: isCmd,
      env:profileEnv("gemini",profile),
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    activeRuns.set(req.threadId, proc);

    let out = "";
    let errText = "";
    proc.stdin.on("error",err=>{errText ||= err.message;});
    proc.stdin.end(transcript(req));
    proc.stdout.on("data", (d: Buffer) => {
      const s = d.toString("utf-8");
      out += s;
      req.onDelta(s);
      logToCliTerminal(s);
    });
    proc.stderr.on("data", (d: Buffer) => {
      errText += d.toString("utf-8");
    });
    proc.on("error", (err) => {
      if (activeRuns.get(req.threadId) === proc) activeRuns.delete(req.threadId);
      reject(err);
    });
    proc.on("close", (code) => {
      if (activeRuns.get(req.threadId) === proc) activeRuns.delete(req.threadId);
      if (!out.trim() && code !== 0) {
        reject(new Error(`Gemini CLI exited (${code}): ${errText.slice(0, 300)}`));
        return;
      }
      resolve({
        content: out.trim(),
        reasoning: `Executed live via local Gemini CLI (${gemini.version}) in ${cwd}.`,
        toolCalls: [],
        providerUsed: "gemini-cli",
        inputTokens: Math.ceil(req.userPrompt.length / 4),
        outputTokens: Math.ceil(out.length / 4),
        commandPreview,
      });
    });
  });
}

export async function runOllamaStreamingTurn(req: CliTurnRequest, modelName?: string): Promise<CliTurnResponse> {
  const base = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
  const runtimes = await detectCliRuntimes(false);
  const ollama = runtimes.find((r) => r.id === "ollama");
  const targetModel = modelName || ollama?.models[0] || "qwen4:35b-a3b";

  const messages = [
    { role: "system", content: req.systemPrompt },
    ...req.history.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content })),
    { role: "user", content: req.userPrompt },
  ];

  logToCliTerminal(`\r\n$ ollama run ${targetModel} (${base}/api/chat)\r\n`);
  const resp = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: targetModel, messages, stream: true }),
  });
  if (!resp.ok || !resp.body) {
    throw new Error(`Ollama HTTP ${resp.status}: ${await resp.text()}`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let full = "";
  let inputTokens = 0;
  let outputTokens = 0;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl = buf.indexOf("\n");
    while (nl !== -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) {
        try {
          const obj = JSON.parse(line) as { message?: { content?: string }; prompt_eval_count?: number; eval_count?: number };
          if (obj.message?.content) {
            full += obj.message.content;
            req.onDelta(obj.message.content);
          }
          if (obj.prompt_eval_count) inputTokens = obj.prompt_eval_count;
          if (obj.eval_count) outputTokens = obj.eval_count;
        } catch {}
      }
      nl = buf.indexOf("\n");
    }
  }

  return {
    content: full.trim(),
    reasoning: `Executed locally via Ollama (${targetModel}) on ${base}.`,
    toolCalls: [],
    providerUsed: "ollama",
    inputTokens,
    outputTokens,
    commandPreview: `ollama run ${targetModel}`,
  };
}

export async function testLiveCliRuntime(id: "claude" | "codex" | "gemini" | "antigravity" | "ollama"): Promise<{ ok: boolean; status: string; latencyMs: number; sample?: string }> {
  const start = Date.now();
  try {
    if (id === "antigravity") {
      const agy = await discoverAgy(true);
      return { ok: !!agy?.authenticated, status: agy?.authSummary || "Antigravity unavailable", latencyMs: Date.now() - start };
    }
    if (id === "claude") {
      const res = await runClaudeCliTurn({
        threadId: `test-${Date.now()}`,
        workspaceRoot: DATA_DIR,
        model: "haiku",
        effort: "low",
        runtimeMode: "plan",
        systemPrompt: "Reply with exactly: ARKOS_CLAUDE_OK",
        userPrompt: "Respond with ARKOS_CLAUDE_OK",
        history: [],
        onDelta: () => {},
      });
      const hasBillingOrAuthErr = /can't use your claude subscription|payment is past due|not logged in|please login|invalid api key/i.test(res.content);
      return {
        ok: !hasBillingOrAuthErr,
        status: hasBillingOrAuthErr ? res.content.slice(0, 180) : `Live Claude Code CLI responded (${res.content.slice(0, 60)})`,
        latencyMs: Date.now() - start,
        sample: res.content,
      };
    }
    if (id === "codex") {
      const res = await runCodexCliTurn({
        threadId: `test-${Date.now()}`,
        workspaceRoot: DATA_DIR,
        model: "",
        effort: "low",
        runtimeMode: "plan",
        systemPrompt: "Reply concisely.",
        userPrompt: "Reply with exactly: ARKOS_CODEX_OK",
        history: [],
        onDelta: () => {},
      });
      return { ok: true, status: `Live Codex CLI responded (${res.content.slice(0, 60)})`, latencyMs: Date.now() - start, sample: res.content };
    }
    if (id === "gemini") {
      const res = await runGeminiCliTurn({
        threadId: `test-${Date.now()}`,
        workspaceRoot: DATA_DIR,
        model: "gemini-2.5-flash",
        effort: "low",
        runtimeMode: "plan",
        systemPrompt: "",
        userPrompt: "Reply with ARKOS_GEMINI_OK",
        history: [],
        onDelta: () => {},
      });
      return { ok: true, status: `Live Gemini CLI responded (${res.content.slice(0, 60)})`, latencyMs: Date.now() - start, sample: res.content };
    }
    if (id === "ollama") {
      const base = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
      const r = await fetch(`${base}/api/tags`);
      if (!r.ok) return { ok: false, status: `Ollama HTTP ${r.status}`, latencyMs: Date.now() - start };
      const data = (await r.json()) as { models?: Array<{ name: string }> };
      return {
        ok: true,
        status: `Ollama online (${(data.models || []).map((m) => m.name).join(", ") || "no models pulled"})`,
        latencyMs: Date.now() - start,
      };
    }
    return { ok: false, status: "Unsupported runtime", latencyMs: Date.now() - start };
  } catch (err) {
    return { ok: false, status: err instanceof Error ? err.message : "Test failed", latencyMs: Date.now() - start };
  }
}
