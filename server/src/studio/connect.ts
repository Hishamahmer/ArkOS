import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { DATA_DIR } from "../config.js";
import { detectCliRuntimes } from "../providers/cliRuntime.js";

/**
 * Putting an assistant on this PC and signing in, for somebody who has never seen a terminal.
 * ArkOS opens one visible window. It runs the maker's own installer, then the maker's own sign-in in the browser.
 * Every command is written here: nothing that comes from a request gets into the window.
 */
interface Assistant { name: string; maker: string; installer: string; home: string; program: string; signIn: string }

export const ASSISTANTS: Record<string, Assistant> = {
  codex: {
    name: "Codex", maker: "OpenAI",
    installer: "https://chatgpt.com/codex/install.ps1",
    home: "$env:LOCALAPPDATA\\Programs\\OpenAI\\Codex\\bin", program: "codex", signIn: "login",
  },
  claude: {
    name: "Claude Code", maker: "Anthropic",
    installer: "https://claude.ai/install.ps1",
    home: "$env:USERPROFILE\\.local\\bin", program: "claude", signIn: "auth login",
  },
};

/** The script of the window. The installers may end their own PowerShell, so each runs in one of its own and the window stays readable. */
export function connectScript(a: Assistant, found: string | null): string {
  const quoted = (s: string) => "'" + s.replace(/'/g, "''") + "'";
  return [
    `$Host.UI.RawUI.WindowTitle = 'ArkOS: connect ${a.name}'`,
    `function Finish([string]$words, [bool]$good, [string]$here = '') {`,
    `  if (-not $good) { [IO.File]::WriteAllText((Join-Path $PSScriptRoot '${a.program}.problem.txt'), $words) }`,
    `  Write-Host ''`,
    `  Write-Host "$words $here" -ForegroundColor $(if ($good) { 'Green' } else { 'Yellow' })`,
    `  if ($good) { Start-Sleep -Seconds 6 } else { Read-Host 'Press Enter to close this window' | Out-Null }`,
    `  exit`,
    `}`,
    `$program = ${found ? quoted(found) : "$null"}`,
    `if (-not $program) {`,
    `  Write-Host 'Step 1 of 2: getting ${a.name} from ${a.maker}. This can take a few minutes.' -ForegroundColor Cyan`,
    `  Write-Host 'Source: ${a.installer}'`,
    `  $env:CODEX_NON_INTERACTIVE = '1'`,
    `  & (Join-Path $PSHOME 'powershell.exe') -NoProfile -ExecutionPolicy Bypass -Command "irm ${a.installer} | iex"`,
    `  $env:Path = "${a.home};" + [Environment]::GetEnvironmentVariable('Path', 'User') + ';' + [Environment]::GetEnvironmentVariable('Path', 'Machine')`,
    `  $command = Get-Command ${a.program} -ErrorAction SilentlyContinue | Select-Object -First 1`,
    `  if (-not $command) { Finish '${a.name} could not be installed. Check the internet connection and try again.' $false 'The lines above say more.' }`,
    `  $program = $command.Source`,
    `}`,
    `Write-Host ''`,
    `Write-Host '${found ? "" : "Step 2 of 2: "}Sign in to ${a.name} in the browser window that opens.' -ForegroundColor Cyan`,
    `& $program ${a.signIn}`,
    `if ($LASTEXITCODE -ne 0) { Finish 'The sign-in was not finished. Press the button in ArkOS to try again.' $false }`,
    `Finish 'All set. Go back to ArkOS: it notices by itself.' $true`,
    "",
  ].join("\r\n");
}

/** Opens the window. Resolves as soon as it is open: the person is busy in it for a while, and ArkOS keeps looking for the result. */
export async function connect(id: string): Promise<{ name: string; step: "install" | "sign-in" }> {
  const a = Object.hasOwn(ASSISTANTS, id) ? ASSISTANTS[id] : undefined;
  if (!a) throw new Error("ArkOS can set up Codex and Claude Code.");
  if (process.platform !== "win32") throw new Error(`Install ${a.name} from ${a.maker}, sign in, and come back.`);
  const known = (await detectCliRuntimes(true)).find(r => r.id === id);
  if (known?.installed && known.authenticated) return { name: a.name, step: "sign-in" };
  const folder = path.join(DATA_DIR, "connect");
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, id + ".ps1");
  fs.rmSync(problemFile(id), { force: true });
  // PowerShell 5 reads a script without this mark in the PC's own code page, and a user folder may have an accent in its name.
  fs.writeFileSync(file, "\ufeff" + connectScript(a, known?.path ?? null), "utf8");
  await open(file, folder);
  return { name: a.name, step: known?.path ? "sign-in" : "install" };
}

const problemFile = (id: string) => path.join(DATA_DIR, "connect", id + ".problem.txt");

/** What went wrong in the window, in its own words. Null while it is still open, or when all went well. */
export function connectProblem(id: string): string | null {
  if (!Object.hasOwn(ASSISTANTS, id)) return null;
  try { return fs.readFileSync(problemFile(id), "utf8").trim() || null; } catch { return null; }
}

/** "start" gives the script a console window of its own, also when ArkOS itself runs without one. */
function open(file: string, cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // The first thing in quotes is the title for "start". Without the quotes it would look for a program of that name.
    const shell = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const p = spawn(process.env.ComSpec || "cmd.exe", [`/d /s /c "start "ArkOS" "${shell}" -NoProfile -ExecutionPolicy Bypass -File "${path.basename(file)}""`],
      { cwd, windowsVerbatimArguments: true, windowsHide: true, stdio: "ignore", timeout: 15_000 });
    p.once("error", reject);
    p.once("exit", code => code === 0 ? resolve() : reject(new Error("Windows could not open the window.")));
  });
}
