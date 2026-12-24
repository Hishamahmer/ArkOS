import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parentPort, workerData } from "node:worker_threads";
import { findExecutable as whichBin, programBehind } from "../findExecutable.js";
import type { CliRuntimeInfo } from "./cliRuntime.js";

const runProbe = promisify(execFile);
type Profiles=Record<string,{binaryPath:string;homeDir:string;overrides:Record<string,string>}|null>;
async function runQuickCmd(bin: string, args: string[], timeout = 4000,profile?:Profiles[string]) {
  try {
    const {stdout, stderr} = await runProbe(bin, args, { env:{...process.env,...profile?.overrides}, encoding: "utf8", timeout, windowsHide: true });
    return { ok: true, out: [stdout,stderr].join("\n").trim() };
  } catch {
    return { ok: false, out: "" };
  }
}

export async function scanRuntimes(profiles:Profiles={}): Promise<CliRuntimeInfo[]> {

  const home = os.homedir();
  const localApp = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  const appData = process.env.APPDATA || path.join(home, "AppData", "Roaming");

  const resolve=(id:string,bin:string,defaults:string[])=>{
    const custom=profiles[id]?.binaryPath;
    if(custom)return fs.existsSync(custom)?custom:null;
    return whichBin(bin,defaults);
  };
  // Installed with npm, these two are a .cmd file. One without a program behind it counts as missing: the panel then offers the maker's own installer.
  const program=async(id:string,bin:string,defaults:string[])=>{
    const file=await resolve(id,bin,defaults),real=file&&programBehind(file);
    return real||(file&&defaults.find(p=>/\.exe$/i.test(p)&&fs.existsSync(p)))||null;
  };
  const [claudeBin, codexBin, geminiBin, opencodeBin, agyBin, cursorBin, ollamaBin] = await Promise.all([
    program("claude","claude", [
      path.join(home, ".local", "bin", "claude.exe"),
      path.join(appData, "npm", "claude.cmd"),
    ]),
    program("codex","codex", [
      path.join(localApp, "Programs", "OpenAI", "Codex", "bin", "codex.exe"),
      path.join(appData, "npm", "codex.cmd"),
    ]),
    resolve("gemini","gemini", [
      path.join(appData, "npm", "gemini.cmd"),
      path.join(home, ".local", "bin", "gemini.exe"),
    ]),
    whichBin("opencode", [
      path.join(home, ".opencode", "bin", "opencode.exe"),
      path.join(home, ".local", "bin", "opencode.exe"),
      path.join(appData, "npm", "opencode.cmd"),
    ]),
    resolve("antigravity","agy", [
      path.join(localApp, "agy", "bin", "agy.exe"),
      path.join(localApp, "Programs", "Antigravity", "bin", "agy.cmd"),
      path.join(home, ".local", "bin", "agy.exe"),
    ]),
    whichBin("cursor", [
      path.join(localApp, "Programs", "cursor", "resources", "app", "bin", "cursor.cmd"),
    ]),
    whichBin("ollama", [path.join(localApp, "Programs", "Ollama", "ollama.exe")]),
  ]);
  const version = async (bin: string | null) => bin ? (await runQuickCmd(bin, ["--version"])).out.split(/\r?\n/)[0] || "installed" : "";
  const [claudeVer,codexVer,geminiVer,opencodeVer,agyVer,cursorVer,ollamaVer,authRes,loginRes,ls] = await Promise.all([
    version(claudeBin),version(codexBin),version(geminiBin),version(opencodeBin),
    version(agyBin),version(cursorBin),version(ollamaBin),
    claudeBin ? runQuickCmd(claudeBin, ["auth","status"], 5000,profiles.claude) : null,
    codexBin ? runQuickCmd(codexBin, ["login","status"],4000,profiles.codex) : null,
    ollamaBin ? runQuickCmd(ollamaBin, ["list"], 3000) : null,
  ]);

  // 1. Claude Code CLI
  let claudeAuth = false;
  let claudeSummary = "Not installed";
  if (authRes) {
    try {
      const parsed = JSON.parse(authRes.out) as { loggedIn?: boolean; authMethod?: string; apiProvider?: string };
      claudeAuth = Boolean(parsed.loggedIn);
      claudeSummary = claudeAuth
        ? `Logged in (${parsed.authMethod || "claude.ai"} subscription)`
        : "Installed — click Login in Terminal to authenticate";
    } catch {
      claudeAuth = authRes.ok && /^\s*(logged\s+in|authenticated)\b/im.test(authRes.out);
      claudeSummary = claudeAuth ? "Logged in via Claude Code CLI" : "Installed — run `claude auth login`";
    }
  }

  // 2. OpenAI Codex CLI
  let codexAuth = false;
  let codexSummary = "Not installed";
  if (loginRes) {
    codexAuth = loginRes.ok && /^\s*logged\s+in\b/im.test(loginRes.out);
    codexSummary = codexAuth
      ? loginRes.out.split(/\r?\n/)[0] || "Logged in using ChatGPT"
      : "Installed — run `codex login` in Terminal";
  }

  // 3. Gemini CLI
  let geminiAuth = false;
  let geminiSummary = "Not installed (install: npm i -g @google/gemini-cli)";
  if (geminiBin) {
    geminiAuth = fs.existsSync(path.join(profiles.gemini?.homeDir || home, ".gemini", "oauth_creds.json")) || Boolean(process.env.GEMINI_API_KEY);
    geminiSummary = geminiAuth ? "Ready via Gemini CLI" : "Installed — run `gemini` in Terminal to sign in";
  }

  // 7. Ollama Local
  let ollamaModels: string[] = [];
  if (ls) {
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
      installHint: "irm https://chatgpt.com/codex/install.ps1 | iex",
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
      authenticated: false,
      authSummary: agyBin ? "Checking available models…" : "Not installed on PATH",
      loginCommand: "agy",
      installHint: "Install the Antigravity CLI from Google Antigravity",
      models: [],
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

  return list;
}

if (workerData?.task === "arkos-desktop-probe") {
  void scanRuntimes(workerData.profiles).then(list => parentPort?.postMessage(list));
}
