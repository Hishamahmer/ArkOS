import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { APP_ROOT, DATA_DIR } from "../config.js";
import { getSetting, setSetting } from "../db.js";

export const DEFAULT_UPDATE_REPO = "Hishamahmer/ArkOS";

export interface UpdateAssetInfo {
  name: string;
  size: number;
  downloadUrl: string;
}

export interface UpdateCheckResult {
  ok: boolean;
  repo: string;
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  status: "up-to-date" | "update-available" | "no-releases-yet" | "error";
  releaseName: string;
  releaseNotes: string;
  publishedAt: string | null;
  releaseUrl: string;
  otaAsset: UpdateAssetInfo | null;
  installerAsset: UpdateAssetInfo | null;
  checksumAsset: UpdateAssetInfo | null;
  checkedAt: string;
  error?: string;
}

export function getCurrentAppVersion(): string {
  try {
    const pkgPath = path.join(APP_ROOT, "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8")) as { version?: string };
    return String(pkg.version || "1.0.0").replace(/^v/i, "");
  } catch {
    return "1.0.0";
  }
}

export function getConfiguredUpdateRepo(): string {
  const configured = String(getSetting<string>("updateRepo", DEFAULT_UPDATE_REPO) || DEFAULT_UPDATE_REPO).trim();
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(configured)) {
    return configured;
  }
  return DEFAULT_UPDATE_REPO;
}

export function setConfiguredUpdateRepo(repo: string): string {
  const clean = repo
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(clean)) {
    throw new Error("Repository must be in owner/repo format (for example: Hishamahmer/ArkOS)");
  }
  setSetting("updateRepo", clean);
  return clean;
}

export function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, "");
  const cleanB = b.replace(/^v/i, "");
  const [coreA, preA = ""] = cleanA.split("-");
  const [coreB, preB = ""] = cleanB.split("-");
  const pa = coreA.split(".").map((n) => Number(n) || 0);
  const pb = coreB.split(".").map((n) => Number(n) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  if (!preA && preB) return 1;
  if (preA && !preB) return -1;
  if (preA && preB && preA !== preB) {
    return preA.localeCompare(preB, undefined, { numeric: true });
  }
  return 0;
}

function githubHeaders(version: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": `ArkOS-Desktop/${version}`,
  };
  const token = (process.env.GITHUB_UPDATE_TOKEN || "").trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function isAllowedGithubDownloadUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    return (
      h === "github.com" ||
      h === "api.github.com" ||
      h === "objects.githubusercontent.com" ||
      h === "release-assets.githubusercontent.com" ||
      h.endsWith(".githubusercontent.com")
    );
  } catch {
    return false;
  }
}

interface GitHubRelease {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: Array<{ name?: string; size?: number; browser_download_url?: string }>;
}

// GitHub's latest endpoint omits pre-releases. Only beta builds opt into the beta channel.
function selectRelease(releases: GitHubRelease[], currentVersion: string): GitHubRelease | undefined {
  const beta = /-beta\.\d+$/i.test(currentVersion);
  return releases
    .filter((release) => {
      const tag = release.tag_name || "";
      if (release.draft || compareSemver(tag, currentVersion) < 0) return false;
      if (/^v?\d+\.\d+\.\d+$/i.test(tag)) return !release.prerelease;
      return beta && /^v?\d+\.\d+\.\d+-beta\.\d+$/i.test(tag);
    })
    .sort((a, b) => compareSemver(b.tag_name!, a.tag_name!))[0];
}

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  const repo = getConfiguredUpdateRepo();
  const currentVersion = getCurrentAppVersion();
  const checkedAt = new Date().toISOString();
  const fallbackReleaseUrl = `https://github.com/${repo}/releases`;

  try {
    const endpoint = /-beta\.\d+$/i.test(currentVersion) ? "releases?per_page=50" : "releases/latest";
    const res = await fetch(`https://api.github.com/repos/${repo}/${endpoint}`, {
      headers: githubHeaders(currentVersion),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok && res.status !== 404) throw new Error(`GitHub API returned HTTP ${res.status}`);
    const payload: GitHubRelease | GitHubRelease[] = res.status === 404 ? [] : await res.json();
    const data = selectRelease(Array.isArray(payload) ? payload : [payload], currentVersion);
    if (!data) {
      return {
        ok: true,
        repo,
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: false,
        status: "no-releases-yet",
        releaseName: `v${currentVersion}`,
        releaseNotes: "No matching release is available for this build.",
        publishedAt: null,
        releaseUrl: fallbackReleaseUrl,
        otaAsset: null,
        installerAsset: null,
        checksumAsset: null,
        checkedAt,
      };
    }

    const latestVersion = String(data.tag_name || currentVersion).replace(/^v/i, "");
    const assets = Array.isArray(data.assets) ? data.assets : [];

    const findAsset = (pred: (name: string) => boolean): UpdateAssetInfo | null => {
      const hit = assets.find((a) => a.name && a.browser_download_url && pred(a.name));
      if (!hit || !hit.name || !hit.browser_download_url) return null;
      return {
        name: hit.name,
        size: Number(hit.size || 0),
        downloadUrl: hit.browser_download_url,
      };
    };

    const otaAsset = findAsset((n) => /ArkOS-OTA-Bundle.*\.zip$/i.test(n) || /\.zip$/i.test(n));
    const installerAsset = findAsset((n) => /ArkOS-Setup.*\.exe$/i.test(n) || /\.exe$/i.test(n));
    const checksumAsset = findAsset((n) => /sha256.*\.txt$/i.test(n));

    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
    return {
      ok: true,
      repo,
      currentVersion,
      latestVersion,
      hasUpdate,
      status: hasUpdate ? "update-available" : "up-to-date",
      releaseName: String(data.name || `ArkOS v${latestVersion}`),
      releaseNotes: String(data.body || ""),
      publishedAt: data.published_at || null,
      releaseUrl: data.html_url || fallbackReleaseUrl,
      otaAsset,
      installerAsset,
      checksumAsset,
      checkedAt,
    };
  } catch (err) {
    return {
      ok: false,
      repo,
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      status: "error",
      releaseName: `v${currentVersion}`,
      releaseNotes: "",
      publishedAt: null,
      releaseUrl: fallbackReleaseUrl,
      otaAsset: null,
      installerAsset: null,
      checksumAsset: null,
      checkedAt,
      error: err instanceof Error ? err.message : "Unable to check GitHub Releases",
    };
  }
}

function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(s, d);
    } else if (entry.isFile()) {
      fs.copyFileSync(s, d);
    }
  }
}

export async function applyOtaUpdate(): Promise<{
  ok: boolean;
  previousVersion: string;
  updatedTo: string;
  restartRequired: boolean;
  backupDir?: string;
  message: string;
}> {
  const check = await checkForUpdates();
  if (!check.ok) {
    throw new Error(check.error || "Failed to query GitHub Releases");
  }
  if (!check.otaAsset) {
    throw new Error("This release does not contain an ArkOS-OTA-Bundle .zip asset. Download the Windows installer (.exe) from GitHub Releases instead.");
  }
  if (!isAllowedGithubDownloadUrl(check.otaAsset.downloadUrl)) {
    throw new Error("Blocked download URL outside GitHub release hosts.");
  }

  const updatesDir = path.join(DATA_DIR, "updates");
  const stamp = Date.now();
  const zipPath = path.join(updatesDir, `arkos-update-${check.latestVersion}-${stamp}.zip`);
  const stageDir = path.join(updatesDir, `stage-${stamp}`);
  const backupDir = path.join(DATA_DIR, "backups", `v${check.currentVersion}-${stamp}`);
  fs.mkdirSync(updatesDir, { recursive: true });
  fs.mkdirSync(stageDir, { recursive: true });

  const headers = githubHeaders(check.currentVersion);
  const resp = await fetch(check.otaAsset.downloadUrl, { headers, redirect: "follow", signal: AbortSignal.timeout(120_000) });
  if (!resp.ok) {
    throw new Error(`Failed to download update bundle (HTTP ${resp.status})`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  fs.writeFileSync(zipPath, buf);

  // Verify SHA-256 checksum if sha256.txt was published with the release
  if (check.checksumAsset && isAllowedGithubDownloadUrl(check.checksumAsset.downloadUrl)) {
    const csResp = await fetch(check.checksumAsset.downloadUrl, { headers, redirect: "follow", signal: AbortSignal.timeout(20_000) });
    if (csResp.ok) {
      const csText = await csResp.text();
      const expectedLine = csText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.toLowerCase().includes(check.otaAsset!.name.toLowerCase()));
      if (expectedLine) {
        const expectedHash = expectedLine.split(/\s+/)[0].toLowerCase();
        const actualHash = crypto.createHash("sha256").update(buf).digest("hex").toLowerCase();
        if (/^[a-f0-9]{64}$/.test(expectedHash) && expectedHash !== actualHash) {
          throw new Error(`SHA-256 verification failed for ${check.otaAsset.name} (expected ${expectedHash.slice(0, 12)}…, got ${actualHash.slice(0, 12)}…)`);
        }
      }
    }
  }

  // Extract bundle safely into staged directory
  if (process.platform === "win32") {
    const ps = spawnSync(
      "powershell",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${stageDir.replace(/'/g, "''")}' -Force`,
      ],
      { encoding: "utf-8", windowsHide: true, timeout: 90_000 }
    );
    if (ps.status !== 0) {
      throw new Error(`Failed to extract OTA archive: ${ps.stderr || ps.stdout || "Expand-Archive failed"}`);
    }
  } else {
    const uz = spawnSync("unzip", ["-o", zipPath, "-d", stageDir], { encoding: "utf-8", timeout: 90_000 });
    if (uz.status !== 0) {
      throw new Error(`Failed to extract OTA archive: ${uz.stderr || uz.stdout || "unzip failed"}`);
    }
  }

  // Detect whether files are at stageDir root or nested inside one top-level folder
  let payloadRoot = stageDir;
  if (!fs.existsSync(path.join(payloadRoot, "package.json"))) {
    const entries = fs.readdirSync(stageDir, { withFileTypes: true }).filter((e) => e.isDirectory());
    if (entries.length === 1 && fs.existsSync(path.join(stageDir, entries[0].name, "package.json"))) {
      payloadRoot = path.join(stageDir, entries[0].name);
    }
  }
  if (!fs.existsSync(path.join(payloadRoot, "server", "dist")) || !fs.existsSync(path.join(payloadRoot, "web", "dist"))) {
    throw new Error("Update bundle is missing server/dist or web/dist.");
  }

  // Back up current compiled assets before swapping (never touching .env or .arkos-data)
  fs.mkdirSync(backupDir, { recursive: true });
  for (const rel of ["server/dist", "web/dist", "resources/template-studio", "desktop", "package.json"]) {
    const existing = path.join(APP_ROOT, rel);
    if (!fs.existsSync(existing)) continue;
    const dst = path.join(backupDir, rel);
    const stat = fs.statSync(existing);
    if (stat.isDirectory()) copyDirRecursive(existing, dst);
    else {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(existing, dst);
    }
  }

  // Apply ONLY clean application files — .env, .arkos-data/, and user projects are NEVER touched
  const ALLOWED_DIRS = ["server/dist", "web/dist", "resources/template-studio", "desktop", "electron", "build"];
  const ALLOWED_FILES = ["package.json", "Install-ArkOS.ps1"];

  for (const relDir of ALLOWED_DIRS) {
    const src = path.join(payloadRoot, relDir);
    if (fs.existsSync(src)) {
      copyDirRecursive(src, path.join(APP_ROOT, relDir));
    }
  }
  for (const relFile of ALLOWED_FILES) {
    const src = path.join(payloadRoot, relFile);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(APP_ROOT, relFile));
    }
  }

  return {
    ok: true,
    previousVersion: check.currentVersion,
    updatedTo: check.latestVersion,
    restartRequired: true,
    backupDir,
    message: `Updated ArkOS from v${check.currentVersion} to v${check.latestVersion}. Restart ArkOS to load the new version.`,
  };
}
