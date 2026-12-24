import { execFile, type ChildProcess } from "node:child_process";

/** Stop a process ArkOS started, together with everything it started itself (ffmpeg, a renderer's browser). */
export function stopTree(proc: ChildProcess | undefined): boolean {
  if (!proc?.pid || proc.exitCode !== null || proc.signalCode) return false;
  if (process.platform === "win32") execFile("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { windowsHide: true }, () => { try { proc.kill(); } catch { /* already gone */ } });
  else proc.kill("SIGTERM");
  return true;
}
