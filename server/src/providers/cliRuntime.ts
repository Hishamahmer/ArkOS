import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { v4 as uuid } from "uuid";
import { APP_ROOT, DATA_DIR, PORT } from "../config.js";
import { db, type SqlRow } from "../db.js";
import { broadcast } from "../wsHub.js";
import { exportRuntimeMcpConfigFile } from "./mcpManager.js";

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
}

export interface CliTurnRequest {
  threadId: string;
  projectId?: string;
  workspaceRoot: string;
  model: string;
  effort: string;
  runtimeMode: string;
  systemPrompt: string;
  userPrompt: string;
  history: Array<{ role: string; content: string }>;
  cliSessionId?: string | null;
  onDelta: (chunk: string) => void;
  onToolCall?: (tool: { id: string; name: string; status: string; summary: string }) => void;
}

export interface CliTurnResponse {
  content: string;
  reasoning: string;
  toolCalls: Array<{ id: string; name: string; status: string; summary: string }>;
  providerUsed: string;
  sessionId?: string | null;
  inputTokens: number;
  outputTokens: number;
  commandPreview: string;
}

const activeRuns = new Map<string, ChildProcess>();

export function stopActiveCliRun(threadId: string): boolean {
  const proc = activeRuns.get(threadId);
  if (!proc || proc.killed) return false;
  try {
    proc.kill();
    activeRuns.delete(threadId);
    return true;
  } catch {
    return false;
  }
}

function logToCliTerminal(text: string): void {
  broadcast("terminal.data", { termId: "cli-live", data: text });
}

function whichBin(name: string, fallbacks: string[] = []): string | null {
  try {
    const out = execFileSync(process.platform === "win32" ? "where" : "which", [name], {
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 2000,
    });
    const first = out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !l.endsWith(".ps1"));
    if (first && fs.existsSync(first)) return first;
  } catch {}
  for (const p of fallbacks) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function runQuickCmd(bin: string, args: string[], timeoutMs = 4000): { ok: boolean; out: string } {
  try {
    const r = spawnSync(bin, args, {
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: timeoutMs,
      windowsHide: true,
    });
    const combined = `${r.stdout || ""}\n${r.stderr || ""}`.trim();
    return { ok: r.status === 0, out: combined };
  } catch (err) {
    return { ok: false, out: err instanceof Error ? err.message : "" };
  }
}

let cachedRuntimes: { ts: number; list: CliRuntimeInfo[] } | null = null;

export function detectCliRuntimes(force = false): CliRuntimeInfo[] {
  if (!force && cachedRuntimes && Date.now() - cachedRuntimes.ts < 20_000) {
    return cachedRuntimes.list;
  }

  const home = os.homedir();
  const localApp = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  const appData = process.env.APPDATA || path.join(home, "AppData", "Roaming");

  // 1. Claude Code CLI
  const claudeBin = whichBin("claude", [
    path.join(home, ".local", "bin", "claude.exe"),
    path.join(appData, "npm", "claude.cmd"),
  ]);
  let claudeVer = "";
  let claudeAuth = false;
  let claudeSummary = "Not installed";
  if (claudeBin) {
    claudeVer = runQuickCmd(claudeBin, ["--version"]).out.split(/\r?\n/)[0] || "installed";
    const authRes = runQuickCmd(claudeBin, ["auth", "status"], 5000);
    try {
      const parsed = JSON.parse(authRes.out) as { loggedIn?: boolean; authMethod?: string; apiProvider?: string };
      claudeAuth = Boolean(parsed.loggedIn);
      claudeSummary = claudeAuth
        ? `Logged in (${parsed.authMethod || "claude.ai"} subscription)`
        : "Installed — click Login in Terminal to authenticate";
    } catch {
      claudeAuth = /logged\s*in|authenticated/i.test(authRes.out);
      claudeSummary = claudeAuth ? "Logged in via Claude Code CLI" : "Installed — run `claude auth login`";
    }
  }

  // 2. OpenAI Codex CLI
  const codexBin = whichBin("codex", [
    path.join(localApp, "Programs", "OpenAI", "Codex", "bin", "codex.exe"),
    path.join(appData, "npm", "codex.cmd"),
  ]);
  let codexVer = "";
  let codexAuth = false;
  let codexSummary = "Not installed";
  if (codexBin) {
    codexVer = runQuickCmd(codexBin, ["--version"]).out.split(/\r?\n/)[0] || "installed";
    const loginRes = runQuickCmd(codexBin, ["login", "status"], 4000);
    codexAuth = /logged\s*in/i.test(loginRes.out);
    codexSummary = codexAuth
      ? loginRes.out.split(/\r?\n/)[0] || "Logged in using ChatGPT"
      : "Installed — run `codex login` in Terminal";
  }

  // 3. Gemini CLI
  const geminiBin = whichBin("gemini", [
    path.join(appData, "npm", "gemini.cmd"),
    path.join(home, ".local", "bin", "gemini.exe"),
  ]);
  let geminiVer = "";
  let geminiAuth = false;
  let geminiSummary = "Not installed (install: npm i -g @google/gemini-cli)";
  if (geminiBin) {
    geminiVer = runQuickCmd(geminiBin, ["--version"]).out.split(/\r?\n/)[0] || "installed";
    geminiAuth = fs.existsSync(path.join(home, ".gemini", "oauth_creds.json")) || Boolean(process.env.GEMINI_API_KEY);
    geminiSummary = geminiAuth ? "Ready via Gemini CLI" : "Installed — run `gemini` in Terminal to sign in";
  }

  // 4. OpenCode CLI
  const opencodeBin = whichBin("opencode", [
    path.join(home, ".opencode", "bin", "opencode.exe"),
    path.join(home, ".local", "bin", "opencode.exe"),
    path.join(appData, "npm", "opencode.cmd"),
  ]);
  let opencodeVer = "";
  if (opencodeBin) {
    opencodeVer = runQuickCmd(opencodeBin, ["--version"]).out.split(/\r?\n/)[0] || "installed";
  }

  // 5. Antigravity CLI (agy)
  const agyBin = whichBin("agy", [
    path.join(localApp, "Programs", "Antigravity", "bin", "agy.cmd"),
    path.join(home, ".local", "bin", "agy.exe"),
  ]);
  const agyVer = agyBin ? runQuickCmd(agyBin, ["--version"]).out.split(/\r?\n/)[0] || "installed" : "";

  // 6. Cursor CLI
  const cursorBin = whichBin("cursor", [
    path.join(localApp, "Programs", "cursor", "resources", "app", "bin", "cursor.cmd"),
  ]);
  const cursorVer = cursorBin ? runQuickCmd(cursorBin, ["--version"]).out.split(/\r?\n/)[0] || "installed" : "";

  // 7. Ollama Local
  const ollamaBin = whichBin("ollama", [path.join(localApp, "Programs", "Ollama", "ollama.exe")]);
  let ollamaVer = "";
  let ollamaModels: string[] = [];
  if (ollamaBin) {
    ollamaVer = runQuickCmd(ollamaBin, ["--version"]).out.split(/\r?\n/)[0] || "installed";
    const ls = runQuickCmd(ollamaBin, ["list"], 3000);
    if (ls.ok) {
      ollamaModels = ls.out
        .split(/\r?\n/)
        .slice(1)
        .map((line) => line.trim().split(/\s+/)[0])
        .filter(Boolean);
    }
  }

  const list: CliRuntimeInfo[] = [
    {
      id: "claude",
      name: "Claude Code CLI",
      command: "claude",
      installed: Boolean(claudeBin),
      path: claudeBin,
      version: claudeVer,
      authenticated: claudeAuth,
      authSummary: claudeSummary,
      loginCommand: "claude auth login",
      installHint: "irm https://claude.ai/install.ps1 | iex",
      models: ["opus", "sonnet", "haiku", "fable"],
    },
    {
      id: "codex",
      name: "OpenAI Codex CLI",
      command: "codex",
      installed: Boolean(codexBin),
      path: codexBin,
      version: codexVer,
      authenticated: codexAuth,
      authSummary: codexSummary,
      loginCommand: "codex login",
      installHint: "npm i -g @openai/codex",
      models: ["gpt-5.3-codex", "gpt-5.2", "o3", "o4-mini"],
    },
    {
      id: "gemini",
      name: "Gemini CLI",
      command: "gemini",
      installed: Boolean(geminiBin),
      path: geminiBin,
      version: geminiVer,
      authenticated: geminiAuth,
      authSummary: geminiSummary,
      loginCommand: "gemini",
      installHint: "npm i -g @google/gemini-cli",
      models: ["gemini-2.5-pro", "gemini-2.5-flash"],
    },
    {
      id: "antigravity",
      name: "Antigravity CLI (agy)",
      command: "agy",
      installed: Boolean(agyBin),
      path: agyBin,
      version: agyVer,
      authenticated: Boolean(agyBin),
      authSummary: agyBin ? `Installed (${agyVer})` : "Not installed on PATH",
      loginCommand: "agy --version",
      installHint: "Install Antigravity CLI (`agy`) from Google Antigravity IDE",
      models: ["gemini-4-neon", "claude-opus-5-5"],
    },
    {
      id: "cursor",
      name: "Cursor CLI",
      command: "cursor",
      installed: Boolean(cursorBin),
      path: cursorBin,
      version: cursorVer,
      authenticated: Boolean(cursorBin),
      authSummary: cursorBin ? `Installed (${cursorVer})` : "Not installed",
      loginCommand: "cursor --version",
      installHint: "Install Cursor shell command from Cursor IDE",
      models: [],
    },
    {
      id: "opencode",
      name: "OpenCode CLI",
      command: "opencode",
      installed: Boolean(opencodeBin),
      path: opencodeBin,
      version: opencodeVer,
      authenticated: Boolean(opencodeBin),
      authSummary: opencodeBin ? `Installed (${opencodeVer})` : "Not installed",
      loginCommand: "opencode auth login",
      installHint: "npm i -g opencode-ai",
      models: [],
    },
    {
      id: "ollama",
      name: "Ollama Local LLMs",
      command: "ollama",
      installed: Boolean(ollamaBin),
      path: ollamaBin,
      version: ollamaVer,
      authenticated: Boolean(ollamaBin && ollamaModels.length > 0),
      authSummary: ollamaBin
        ? ollamaModels.length > 0
          ? `${ollamaModels.length} local model(s): ${ollamaModels.slice(0, 3).join(", ")}`
          : "Installed — pull a model with `ollama pull qwen2.5-coder`"
        : "Not installed",
      loginCommand: "ollama list",
      installHint: "winget install Ollama.Ollama",
      models: ollamaModels,
    },
  ];

  cachedRuntimes = { ts: Date.now(), list };
  return list;
}

function resolveClaudeAlias(model: string): string {
  const m = (model || "").toLowerCase();
  if (m.includes("fable")) return "opus";
  if (m.includes("opus")) return "opus";
  if (m.includes("haiku")) return "haiku";
  if (m.includes("sonnet")) return "sonnet";
  return "sonnet";
}

function resolveClaudeEffort(effort: string): string {
  const e = (effort || "").toLowerCase();
  if (e === "low" || e === "medium" || e === "high") return e;
  if (e === "xhigh" || e === "max") return "high";
  return "medium";
}

function buildCompactHistoryPrompt(req: CliTurnRequest): string {
  if (req.cliSessionId || req.history.length === 0) return req.userPrompt;
  const recent = req.history.slice(-8);
  const lines = recent.map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${m.content.slice(0, 900)}`);
  return `Previous conversation context:\n${lines.join("\n\n")}\n\nLatest User Message:\n${req.userPrompt}`;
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

export async function runClaudeCliTurn(req: CliTurnRequest): Promise<CliTurnResponse> {
  const runtimes = detectCliRuntimes(false);
  const claude = runtimes.find((r) => r.id === "claude");
  const profile = getActiveCliProfile("claude");
  const binPath = (profile?.binaryPath && fs.existsSync(profile.binaryPath) ? profile.binaryPath : claude?.path) || null;
  if (!binPath) throw new Error("Claude Code CLI is not installed.");

  const cwd = req.workspaceRoot && fs.existsSync(req.workspaceRoot) ? req.workspaceRoot : DATA_DIR;
  const alias = resolveClaudeAlias(req.model);
  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--model",
    alias,
    "--effort",
    resolveClaudeEffort(req.effort),
    "--permission-mode",
    req.runtimeMode === "plan" ? "plan" : "acceptEdits",
    ...(profile?.launchArgs || []),
  ];

  if (req.systemPrompt) {
    args.push("--append-system-prompt", req.systemPrompt.slice(0, 3500));
  }
  if (req.cliSessionId) {
    args.push("--resume", req.cliSessionId);
  }

  // Wire ArkOS Orchestrator MCP + ArkOS-managed MCP servers directly into the Claude CLI session
  const mcpConfigPath = exportRuntimeMcpConfigFile({ threadId: req.threadId, projectId: req.projectId });
  if (mcpConfigPath) {
    args.push("--mcp-config", mcpConfigPath);
  }

  const commandPreview = `claude -p --model ${alias} --effort ${resolveClaudeEffort(req.effort)} (cwd: ${cwd})`;
  logToCliTerminal(`\r\n$ ${commandPreview}\r\n`);

  const childEnv: Record<string, string | undefined> = { ...process.env, ...(profile?.env || {}) };
  if (profile?.homeDir) childEnv.CLAUDE_CONFIG_DIR = profile.homeDir;
  delete childEnv.CLAUDECODE;

  return await new Promise<CliTurnResponse>((resolve, reject) => {
    const proc = spawn(binPath, args, {
      cwd,
      env: childEnv,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    activeRuns.set(req.threadId, proc);

    let buffer = "";
    let streamedText = "";
    let finalResultText = "";
    let sessionId: string | null = req.cliSessionId || null;
    let inputTokens = 0;
    let outputTokens = 0;
    let stderrText = "";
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
              logToCliTerminal(delta.text);
            }
          }
        } else if (obj.type === "assistant") {
          const msg = obj.message as { content?: Array<Record<string, unknown>> } | undefined;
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
                logToCliTerminal(`\r\n[tool] ${tc.name} ${tc.summary}\r\n`);
              }
            } else if (block.type === "text" && typeof block.text === "string" && !streamedText) {
              finalResultText += block.text;
            }
          }
        } else if (obj.type === "result") {
          if (typeof obj.result === "string" && obj.result) {
            finalResultText = obj.result;
          }
          const usage = obj.usage as { input_tokens?: number; output_tokens?: number } | undefined;
          if (usage) {
            inputTokens = usage.input_tokens || 0;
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
      logToCliTerminal(s);
    });

    proc.on("error", (err) => {
      activeRuns.delete(req.threadId);
      reject(err);
    });

    proc.on("close", (code) => {
      activeRuns.delete(req.threadId);
      if (buffer.trim()) handleJsonLine(buffer);
      const content = (streamedText || finalResultText).trim();
      logToCliTerminal(`\r\n[claude exited: ${code ?? 0}]\r\n`);
      if (!content && code !== 0) {
        reject(new Error(`Claude Code CLI exited (${code}): ${stderrText.slice(0, 400) || "No output"}`));
        return;
      }
      if (!streamedText && content) {
        req.onDelta(content);
      }
      resolve({
        content: content || "(Claude Code completed with no text output.)",
        reasoning: `Executed live via local Claude Code CLI (${claude?.version || "custom profile"}) using your authenticated claude.ai subscription in ${cwd}${mcpConfigPath ? " with ArkOS Orchestrator MCP attached" : ""}.`,
        toolCalls,
        providerUsed: "claude-cli",
        sessionId,
        inputTokens,
        outputTokens,
        commandPreview,
      });
    });

    proc.stdin.write(buildCompactHistoryPrompt(req));
    proc.stdin.end();
  });
}

export async function runCodexCliTurn(req: CliTurnRequest): Promise<CliTurnResponse> {
  const runtimes = detectCliRuntimes(false);
  const codex = runtimes.find((r) => r.id === "codex");
  const profile = getActiveCliProfile("codex");
  const binPath = (profile?.binaryPath && fs.existsSync(profile.binaryPath) ? profile.binaryPath : codex?.path) || null;
  if (!binPath) throw new Error("OpenAI Codex CLI is not installed.");

  const cwd = req.workspaceRoot && fs.existsSync(req.workspaceRoot) ? req.workspaceRoot : DATA_DIR;
  const args = [
    "exec",
    "--json",
    "--skip-git-repo-check",
    "-C",
    cwd,
    "-s",
    req.runtimeMode === "plan" ? "read-only" : "workspace-write",
    ...(profile?.launchArgs || []),
  ];

  // Attach ArkOS Orchestrator MCP to Codex CLI via -c overrides so Codex can delegate to Claude/Ollama too
  const orchestratorJs = path.join(APP_ROOT, "server", "dist", "providers", "orchestratorMcp.js");
  if (fs.existsSync(orchestratorJs)) {
    const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    args.push(
      "-c",
      `mcp_servers.arkos_orchestrator.command="${esc(process.execPath)}"`,
      "-c",
      `mcp_servers.arkos_orchestrator.args=["${esc(orchestratorJs)}"]`,
      "-c",
      `mcp_servers.arkos_orchestrator.env.ARKOS_API_BASE="http://127.0.0.1:${PORT}"`
    );
    if (req.threadId) args.push("-c", `mcp_servers.arkos_orchestrator.env.ARKOS_PARENT_THREAD_ID="${esc(req.threadId)}"`);
    if (req.projectId) args.push("-c", `mcp_servers.arkos_orchestrator.env.ARKOS_PROJECT_ID="${esc(req.projectId)}"`);
  }

  // Only pass -m if user picked a real Codex/OpenAI slug; otherwise let ChatGPT Codex pick its subscribed default
  if (/^(gpt-5(\.\d+)?(-codex|-mini)?|gpt-4\.1|o[34](-mini)?)$/i.test(req.model)) {
    args.push("-m", req.model);
  }
  args.push("-");

  const commandPreview = `codex exec --json -C "${cwd}"`;
  logToCliTerminal(`\r\n$ ${commandPreview}\r\n`);

  const promptPayload = [
    req.systemPrompt ? `[Studio Context]\n${req.systemPrompt.slice(0, 2200)}\n` : "",
    buildCompactHistoryPrompt(req),
  ]
    .filter(Boolean)
    .join("\n\n");

  const childEnv: Record<string, string | undefined> = { ...process.env, ...(profile?.env || {}) };
  if (profile?.homeDir) childEnv.CODEX_HOME = profile.homeDir;

  return await new Promise<CliTurnResponse>((resolve, reject) => {
    const proc = spawn(binPath, args, {
      cwd,
      env: childEnv,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    activeRuns.set(req.threadId, proc);

    let buffer = "";
    let finalText = "";
    let stderrText = "";
    let sessionId: string | null = req.cliSessionId || null;
    let inputTokens = 0;
    let outputTokens = 0;
    const toolCalls: Array<{ id: string; name: string; status: string; summary: string }> = [];

    const handleLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("{")) return;
      try {
        const ev = JSON.parse(trimmed) as Record<string, unknown>;
        if (ev.type === "thread.started" && typeof ev.thread_id === "string") {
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
              req.onDelta(delta);
              logToCliTerminal(delta + "\r\n");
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
            logToCliTerminal(`[codex ${tc.name}] ${tc.summary}\r\n`);
          }
        } else if (ev.type === "turn.completed") {
          const usage = ev.usage as { input_tokens?: number; output_tokens?: number } | undefined;
          if (usage) {
            inputTokens = usage.input_tokens || 0;
            outputTokens = usage.output_tokens || 0;
          }
        }
      } catch {}
    };

    proc.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf-8");
      let nl = buffer.indexOf("\n");
      while (nl !== -1) {
        handleLine(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf("\n");
      }
    });

    proc.stderr.on("data", (chunk: Buffer) => {
      const s = chunk.toString("utf-8");
      stderrText += s;
      logToCliTerminal(s);
    });

    proc.on("error", (err) => {
      activeRuns.delete(req.threadId);
      reject(err);
    });

    proc.on("close", (code) => {
      activeRuns.delete(req.threadId);
      if (buffer.trim()) handleLine(buffer);
      logToCliTerminal(`\r\n[codex exited: ${code ?? 0}]\r\n`);
      const content = finalText.trim();
      if (!content && code !== 0) {
        reject(new Error(`Codex CLI exited (${code}): ${stderrText.slice(0, 400) || "No output"}`));
        return;
      }
      resolve({
        content: content || "(Codex CLI completed with no text output.)",
        reasoning: `Executed live via local OpenAI Codex CLI (${codex?.version || "custom profile"}) using your authenticated ChatGPT subscription in ${cwd} with ArkOS Orchestrator MCP attached.`,
        toolCalls,
        providerUsed: "codex-cli",
        sessionId,
        inputTokens,
        outputTokens,
        commandPreview,
      });
    });

    proc.stdin.write(promptPayload);
    proc.stdin.end();
  });
}

export async function runGeminiCliTurn(req: CliTurnRequest): Promise<CliTurnResponse> {
  const runtimes = detectCliRuntimes(false);
  const gemini = runtimes.find((r) => r.id === "gemini");
  if (!gemini?.path) throw new Error("Gemini CLI is not installed.");

  const cwd = req.workspaceRoot && fs.existsSync(req.workspaceRoot) ? req.workspaceRoot : DATA_DIR;
  const isCmd = gemini.path.toLowerCase().endsWith(".cmd");
  const args = ["-p", buildCompactHistoryPrompt(req)];
  const commandPreview = `gemini -p "..." (cwd: ${cwd})`;
  logToCliTerminal(`\r\n$ ${commandPreview}\r\n`);

  return await new Promise<CliTurnResponse>((resolve, reject) => {
    const proc = spawn(gemini.path!, args, {
      cwd,
      shell: isCmd,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    activeRuns.set(req.threadId, proc);

    let out = "";
    let errText = "";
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
      activeRuns.delete(req.threadId);
      reject(err);
    });
    proc.on("close", (code) => {
      activeRuns.delete(req.threadId);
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
  const runtimes = detectCliRuntimes(false);
  const ollama = runtimes.find((r) => r.id === "ollama");
  const targetModel = modelName || ollama?.models[0] || "qwen4:35b-a3b";

  const messages = [
    { role: "system", content: req.systemPrompt },
    ...req.history.slice(-12).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content })),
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

export async function testLiveCliRuntime(id: "claude" | "codex" | "gemini" | "ollama"): Promise<{ ok: boolean; status: string; latencyMs: number; sample?: string }> {
  const start = Date.now();
  try {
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
