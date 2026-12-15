import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findExecutable as whichCommand } from "./findExecutable.js";
import { spawn } from "node:child_process";
import extractedAppsJson from "./extractedApps.json" with { type: "json" };
import { getSetting, setSetting } from "./db.js";

export interface AppCatalogEntry {
  id: string;
  name: string;
  description: string;
  category: "Video" | "Motion" | "Design" | "3D" | "Audio" | "Games" | "Libraries & files";
  categories: string[];
  desktop: boolean;
  icon: string;
  skill?: string;
  website?: string;
  example?: string;
  envKey?: string;
  installed: boolean;
  connected: boolean;
  detectedPath: string | null;
}

const LIBRARIES_AND_FILES: Array<{
  id: string;
  name: string;
  description: string;
  icon: string;
  website: string;
  envKey?: string;
}> = [
  { id: "airtable", name: "Airtable", description: "Shot logs and schedules", icon: "/icons/providers/airtable.svg", website: "https://airtable.com", envKey: "AIRTABLE_API_KEY" },
  { id: "ambientcg", name: "ambientCG", description: "Textures and materials", icon: "/icons/tiles/ambientcg.svg", website: "https://ambientcg.com" },
  { id: "box", name: "Box", description: "Shared team folders", icon: "/icons/tiles/box.svg", website: "https://box.com", envKey: "BOX_TOKEN" },
  { id: "dropbox", name: "Dropbox", description: "Find and save your files", icon: "/icons/providers/dropbox.svg", website: "https://dropbox.com", envKey: "DROPBOX_TOKEN" },
  { id: "freesound", name: "Freesound", description: "Sound effects library", icon: "/icons/tiles/freesound.svg", website: "https://freesound.org", envKey: "FREESOUND_API_KEY" },
  { id: "game-icons", name: "game-icons.net", description: "Icons for games", icon: "/icons/tiles/game-icons.svg", website: "https://game-icons.net" },
  { id: "google-drive", name: "Google Drive", description: "Find and save your files", icon: "/icons/tiles/google-drive.svg", website: "https://drive.google.com", envKey: "GOOGLE_DRIVE_TOKEN" },
  { id: "incompetech", name: "Incompetech", description: "Music for videos", icon: "/icons/tiles/incompetech.svg", website: "https://incompetech.com" },
  { id: "kenney", name: "Kenney", description: "Game art, sprites and sounds", icon: "/icons/tiles/kenney.svg", website: "https://kenney.nl" },
  { id: "notion", name: "Notion", description: "Briefs, shot lists and notes", icon: "/icons/providers/notion.svg", website: "https://notion.so", envKey: "NOTION_API_KEY" },
  { id: "onedrive", name: "OneDrive", description: "Files from Microsoft 365", icon: "/icons/providers/onedrive.svg", website: "https://onedrive.live.com", envKey: "ONEDRIVE_TOKEN" },
  { id: "polyhaven", name: "Poly Haven", description: "Skies, textures and 3D models", icon: "/icons/tiles/polyhaven.svg", website: "https://polyhaven.com" },
];

const EXTRA_APPS: Array<{
  id: string;
  name: string;
  description: string;
  category: AppCatalogEntry["category"];
  desktop: boolean;
  icon: string;
  skill?: string;
  website?: string;
  envKey?: string;
}> = [
  { id: "canva", name: "Canva", description: "Designs and brand kits", category: "Design", desktop: false, icon: "/icons/tiles/canva.svg", website: "https://canva.com" },
  { id: "figma", name: "Figma", description: "Design files and live edits", category: "Design", desktop: true, icon: "/icons/tiles/figma.svg", skill: "figma", website: "https://figma.com", envKey: "FIGMA_API_KEY" },
  { id: "frameio", name: "Frame.io", description: "Review links and comments", category: "Video", desktop: false, icon: "/icons/tiles/sonilo.svg", skill: "frameio", website: "https://frame.io", envKey: "FRAMEIO_API_KEY" },
  { id: "vimeo", name: "Vimeo", description: "Upload and share videos", category: "Video", desktop: false, icon: "/icons/tiles/vimeo.svg", skill: "publish-video", website: "https://vimeo.com" },
  { id: "x-social", name: "X", description: "Post your videos", category: "Video", desktop: false, icon: "/icons/tiles/x.svg", skill: "publish-video", website: "https://x.com" },
  { id: "youtube", name: "YouTube", description: "Publish videos and read comments", category: "Video", desktop: false, icon: "/icons/tiles/youtube.svg", skill: "publish-video", website: "https://studio.youtube.com" },
];

const ICON_BY_APP_ID: Record<string, string> = {
  "after-effects": "/icons/tiles/after-effects.svg",
  blender: "/icons/tiles/blender.svg",
  avid: "/icons/tiles/avid.svg",
  capcut: "/icons/tiles/capcut.svg",
  resolve: "/icons/tiles/resolve.svg",
  descript: "/icons/tiles/descript.svg",
  ffmpeg: "/icons/tiles/ffmpeg.svg",
  "final-cut": "/icons/tiles/final-cut.svg",
  "instagram-edits": "/icons/tiles/instagram-edits.svg",
  kdenlive: "/icons/kdenlive.svg",
  natron: "/icons/tiles/natron.svg",
  nuke: "/icons/tiles/nuke.svg",
  obs: "/icons/tiles/obs.svg",
  premiere: "/icons/tiles/premiere.svg",
  shotcut: "/icons/tiles/shotcut.svg",
  vegas: "/icons/tiles/vegas.svg",
  motion: "/icons/tiles/motion.svg",
  cavalry: "/icons/tiles/cavalry.svg",
  effectcraft: "/icons/tiles/effectcraft.svg",
  fframes: "/icons/tiles/fframes.svg",
  hyperframes: "/icons/tiles/hyperframes.svg",
  manim: "/icons/tiles/manim.svg",
  remotion: "/icons/tiles/remotion.svg",
  tesseract: "/icons/tiles/tesseract.svg",
  touchdesigner: "/icons/tiles/touchdesigner.svg",
  comfyui: "/icons/tiles/comfyui.svg",
  illustrator: "/icons/tiles/illustrator.svg",
  lightcraft: "/icons/tiles/lightcraft.svg",
  photocraft: "/icons/tiles/photocraft.svg",
  photoshop: "/icons/tiles/photoshop.svg",
  vectorcraft: "/icons/tiles/vectorcraft.svg",
  "cinema-4d": "/icons/cinema-4d.svg",
  houdini: "/icons/tiles/houdini.svg",
  unreal: "/icons/unreal.svg",
  ableton: "/icons/tiles/ableton.svg",
  "logic-pro": "/icons/tiles/logic-pro.svg",
  reaper: "/icons/tiles/reaper.svg",
  babylonjs: "/icons/babylonjs.svg",
  bevy: "/icons/bevy.svg",
  defold: "/icons/tiles/defold.svg",
  gamemaker: "/icons/gamemaker.svg",
  godot: "/icons/godot.svg",
  kaplay: "/icons/tiles/kaplay.svg",
  love: "/icons/tiles/love.svg",
  phaser: "/icons/tiles/phaser.svg",
  pixijs: "/icons/tiles/pixijs.svg",
  playcanvas: "/icons/playcanvas.svg",
  pygame: "/icons/tiles/pygame.svg",
  roblox: "/icons/tiles/roblox.svg",
  threejs: "/icons/threejs.svg",
  unity: "/icons/unity.svg",
  moda: "/icons/tiles/moda.svg",
};

function firstExisting(paths: string[]): string | null {
  for (const p of paths) {
    if (!p) continue;
    try {
      if (p.includes("*")) {
        const dir = path.dirname(p);
        const prefix = path.basename(p).split("*")[0];
        if (fs.existsSync(dir)) {
          const match = fs.readdirSync(dir).find((d) => d.startsWith(prefix));
          if (match) {
            const rest = p.slice(p.indexOf("*") + 1).replace(/^[\\/]/, "");
            const full = rest ? path.join(dir, match, rest) : path.join(dir, match);
            if (fs.existsSync(full)) return full;
          }
        }
      } else if (fs.existsSync(p)) {
        return p;
      }
    } catch {}
  }
  return null;
}

const pf = process.env["ProgramFiles"] || "C:\\Program Files";
const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
const localApp = process.env["LOCALAPPDATA"] || path.join(os.homedir(), "AppData", "Local");
const appData = process.env["APPDATA"] || path.join(os.homedir(), "AppData", "Roaming");

const WINDOWS_DETECTORS: Record<string, () => string | null | Promise<string | null>> = {
  "after-effects": () => firstExisting([`${pf}\\Adobe\\Adobe After Effects*\\Support Files\\AfterFX.exe`]),
  premiere: () => firstExisting([`${pf}\\Adobe\\Adobe Premiere Pro*\\Adobe Premiere Pro.exe`]),
  photoshop: () => firstExisting([`${pf}\\Adobe\\Adobe Photoshop*\\Photoshop.exe`]),
  illustrator: () => firstExisting([`${pf}\\Adobe\\Adobe Illustrator*\\Support Files\\Contents\\Windows\\Illustrator.exe`]),
  blender: () => firstExisting([`${pf}\\Blender Foundation\\Blender*\\blender.exe`, `${localApp}\\Programs\\Blender\\blender.exe`]) || whichCommand("blender"),
  resolve: () => firstExisting([`${pf}\\Blackmagic Design\\DaVinci Resolve\\Resolve.exe`]),
  capcut: () => firstExisting([`${localApp}\\CapCut\\Apps\\CapCut.exe`, `${localApp}\\CapCut\\CapCut.exe`]),
  obs: () => firstExisting([`${pf}\\obs-studio\\bin\\64bit\\obs64.exe`]),
  ffmpeg: () => whichCommand("ffmpeg"),
  comfyui: () => firstExisting([process.env.COMFYUI_PATH || "", `${localApp}\\Programs\\@comfyorgcomfyui-electron\\ComfyUI.exe`, `${pf}\\ComfyUI\\ComfyUI.exe`].filter(Boolean)),
  figma: () => firstExisting([`${localApp}\\Figma\\Figma.exe`]),
  godot: () => firstExisting([`${pf}\\Godot\\Godot.exe`, `${localApp}\\Programs\\Godot\\Godot.exe`]) || whichCommand("godot"),
  unity: () => firstExisting([`${pf}\\Unity Hub\\Unity Hub.exe`]),
  unreal: () => firstExisting([`${pf}\\Epic Games\\UE_*\\Engine\\Binaries\\Win64\\UnrealEditor.exe`]),
  ableton: () => firstExisting([`${appData}\\Ableton\\Live*\\Program\\Ableton Live*.exe`, `C:\\ProgramData\\Ableton\\Live*\\Program\\Ableton Live*.exe`]),
  reaper: () => firstExisting([`${pf}\\REAPER (x64)\\reaper.exe`, `${pf86}\\REAPER\\reaper.exe`]),
  roblox: () => firstExisting([`${localApp}\\Roblox\\Versions\\version-*\\RobloxStudioBeta.exe`]),
  kdenlive: () => firstExisting([`${pf}\\kdenlive\\bin\\kdenlive.exe`]),
  shotcut: () => firstExisting([`${pf}\\Shotcut\\shotcut.exe`]),
  "cinema-4d": () => firstExisting([`${pf}\\Maxon Cinema 4D*\\Cinema 4D.exe`]),
  houdini: () => firstExisting([`${pf}\\Side Effects Software\\Houdini*\\bin\\houdini.exe`]),
  descript: () => firstExisting([`${localApp}\\Programs\\Descript\\Descript.exe`]),
  hyperframes: () => whichCommand("hyperframes"),
  threejs: () => "Built-in WebGL / Three.js Engine",
  manim: () => whichCommand("manim"),
  remotion: () => whichCommand("remotion"),
};

let cachedDetection: Record<string, string | null> | null = null;
let cachedAt = 0;

let pendingDetection: Promise<Record<string, string | null>> | undefined;
async function detectInstalledApps(force = false) {
  if (pendingDetection) return pendingDetection;
  if (!force && cachedDetection && Date.now() - cachedAt < 60_000) return cachedDetection;
  pendingDetection = Promise.all(Object.entries(WINDOWS_DETECTORS).map(async ([id, detect]) => {
    try { return [id, await detect()] as const; }
    catch { return [id, null] as const; }
  })).then(entries => {
    cachedAt = Date.now();
    return cachedDetection = Object.fromEntries(entries);
  }).finally(() => { pendingDetection = undefined; });
  return pendingDetection;
}

function mapCategory(cats: string[]): AppCatalogEntry["category"] {
  const first = (cats[0] || "Video").toLowerCase();
  if (first === "motion") return "Motion";
  if (first === "design" || first === "graphics" || first === "image") return "Design";
  if (first === "3d") return "3D";
  if (first === "audio" || first === "music") return "Audio";
  if (first === "gaming" || first === "games") return "Games";
  return "Video";
}

export async function getFullAppsCatalog(forceProbe = false): Promise<AppCatalogEntry[]> {
  const detected = await detectInstalledApps(forceProbe);
  const overrides = getSetting<Record<string, { exePath?: string; connected?: boolean }>>("appOverrides", {});

  const rawExtracted = extractedAppsJson as Array<{
    id: string;
    name: string;
    description: string;
    categories?: string[];
    desktop?: boolean;
    skill?: string;
    website?: string;
    example?: string;
  }>;

  const seen = new Set<string>();
  const out: AppCatalogEntry[] = [];

  for (const app of rawExtracted) {
    if (seen.has(app.id)) continue;
    seen.add(app.id);
    const ov = overrides[app.id];
    const detectedPath = ov?.exePath || detected[app.id] || null;
    const installed = Boolean(detectedPath);
    const connected = ov?.connected !== undefined ? ov.connected : installed;
    out.push({
      id: app.id,
      name: app.name,
      description: app.description,
      category: mapCategory(app.categories || []),
      categories: app.categories || [],
      desktop: Boolean(app.desktop),
      icon: ICON_BY_APP_ID[app.id] || "/arkos-logo.png",
      skill: app.skill,
      website: app.website,
      example: app.example,
      installed,
      connected,
      detectedPath,
    });
  }

  for (const extra of EXTRA_APPS) {
    if (seen.has(extra.id)) continue;
    seen.add(extra.id);
    const ov = overrides[extra.id];
    const envConfigured = Boolean(extra.envKey && process.env[extra.envKey]?.trim());
    const detectedPath = ov?.exePath || detected[extra.id] || null;
    const installed = Boolean(detectedPath);
    const connected = ov?.connected !== undefined ? ov.connected : installed || envConfigured;
    out.push({
      ...extra,
      categories: [extra.category],
      installed,
      connected,
      detectedPath,
    });
  }

  for (const lib of LIBRARIES_AND_FILES) {
    if (seen.has(lib.id)) continue;
    seen.add(lib.id);
    const ov = overrides[lib.id];
    const envConfigured = Boolean(lib.envKey && process.env[lib.envKey]?.trim());
    const connected = ov?.connected !== undefined ? ov.connected : envConfigured || ["ambientcg", "polyhaven", "kenney", "game-icons", "incompetech"].includes(lib.id);
    out.push({
      id: lib.id,
      name: lib.name,
      description: lib.description,
      category: "Libraries & files",
      categories: ["Libraries & files"],
      desktop: false,
      icon: lib.icon,
      website: lib.website,
      envKey: lib.envKey,
      installed: false,
      connected,
      detectedPath: null,
    });
  }

  return out;
}

export function configureAppOverride(appId: string, patch: { exePath?: string; connected?: boolean }): void {
  const current = getSetting<Record<string, { exePath?: string; connected?: boolean }>>("appOverrides", {});
  current[appId] = { ...(current[appId] || {}), ...patch };
  setSetting("appOverrides", current);
}

export async function launchNativeApp(appId: string, projectDir?: string): Promise<{ launched: boolean; message: string; path?: string }> {
  const catalog = await getFullAppsCatalog(false);
  const app = catalog.find((a) => a.id === appId);
  if (!app) return { launched: false, message: `Unknown app: ${appId}` };

  if (app.detectedPath && fs.existsSync(app.detectedPath) && /\.(exe|bat|cmd)$/i.test(app.detectedPath)) {
    try {
      const child = spawn(app.detectedPath, projectDir ? [projectDir] : [], {
        cwd: projectDir && fs.existsSync(projectDir) ? projectDir : path.dirname(app.detectedPath),
        detached: true,
        stdio: "ignore",
      });
      child.unref();
      return { launched: true, message: `Launched ${app.name}`, path: app.detectedPath };
    } catch (err) {
      return { launched: false, message: err instanceof Error ? err.message : "Failed to spawn app" };
    }
  }
  return { launched: false, message: app.detectedPath ? `Ready at ${app.detectedPath}` : `Locate ${app.name}.exe in Configure to launch directly.` };
}

export async function detectLocalCLIs(): Promise<{ claudeCli: boolean; codexCli: boolean; opencodeCli: boolean; gitCli: boolean; ffmpegCli: boolean }> {
  return {
    claudeCli: Boolean(await whichCommand("claude")),
    codexCli: Boolean(await whichCommand("codex")),
    opencodeCli: Boolean(await whichCommand("opencode")),
    gitCli: Boolean(await whichCommand("git")),
    ffmpegCli: Boolean(await whichCommand("ffmpeg")),
  };
}
