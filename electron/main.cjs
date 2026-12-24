// ArkOS Native Windows Desktop Application (Electron Main Process)
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");

const isPackaged = app.isPackaged;
const APP_ROOT = isPackaged
  ? path.join(process.resourcesPath, "app")
  : path.resolve(__dirname, "..");
const ISOLATED_USER_DATA = isPackaged
  ? path.join(app.getPath("appData"), "ArkOS")
  : path.join(APP_ROOT, ".arkos-electron-data");

app.setPath("userData", ISOLATED_USER_DATA);
app.setName("ArkOS");

const DATA_DIR = isPackaged
  ? path.join(ISOLATED_USER_DATA, "data")
  : path.join(APP_ROOT, ".arkos-data");
const ENV_PATH = isPackaged
  ? path.join(ISOLATED_USER_DATA, ".env")
  : path.join(APP_ROOT, ".env");
const SERVER_ENTRY = path.join(APP_ROOT, "server", "dist", "index.js");
const SERVER_ENTRY_ALT = path.join(process.resourcesPath, "app.asar.unpacked", "server", "dist", "index.js");
const WEB_DIST_DIR = path.join(APP_ROOT, "web", "dist");
const LOG_PATH = path.join(ISOLATED_USER_DATA, "arkos.log"); // what the server said since the last start: the file to send along with a problem
const ICON_PATH = isPackaged
  ? path.join(process.resourcesPath, "build", "icon.ico")
  : path.join(APP_ROOT, "build", "icon.ico");

let serverProc = null;
let mainWindow = null;
let serverUrl = "http://127.0.0.1:4780";

function findFreePort(preferred = 4780) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => {
      const srv2 = net.createServer();
      srv2.listen(0, "127.0.0.1", () => {
        const port = srv2.address().port;
        srv2.close(() => resolve(port));
      });
    });
    srv.listen(preferred, "127.0.0.1", () => {
      srv.close(() => resolve(preferred));
    });
  });
}

/** A page of the window's own, for the moments when the server can't show one. */
const plainPage = (title, text, detail = "") => {
  const safe = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  return "data:text/html;charset=utf-8," + encodeURIComponent(`<!doctype html><title>ArkOS</title><style>
    html,body{height:100%;margin:0}body{display:grid;place-content:center;justify-items:center;gap:12px;padding:0 40px;box-sizing:border-box;text-align:center;background:#fff;color:#1b1b1b;font:15px/1.55 "Segoe UI",sans-serif;-webkit-app-region:drag}
    h1{margin:0;font-size:21px;font-weight:600}p{margin:0;max-width:560px;color:#5b5b5b}pre{max-width:640px;max-height:180px;overflow:auto;margin:6px 0 0;padding:12px 14px;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere;background:#f5f5f5;border-radius:10px;font:12px/1.5 Consolas,monospace;-webkit-app-region:no-drag}
    div{display:flex;gap:10px;margin-top:8px}button{padding:8px 16px;border:1px solid #d6d6d6;border-radius:999px;background:#fff;font:inherit;cursor:pointer;-webkit-app-region:no-drag}button:first-child{background:#111;border-color:#111;color:#fff}</style>
    <h1>${safe(title)}</h1><p>${safe(text)}</p>${detail ? `<pre>${safe(detail)}</pre><div><button onclick="desktopBridge.restartApp()">Start again</button><button onclick="desktopBridge.windowControls.close()">Close</button></div>` : ""}`);
};
const stoppedPage = (title) => {
  let last = "";
  try { last = fs.readFileSync(LOG_PATH, "utf8").trim().split(/\r?\n/).slice(-12).join("\n"); } catch {}
  return plainPage(title, "Starting it again often helps. If this keeps coming back, send the file named below to the people who make ArkOS.", LOG_PATH + (last ? "\n\n" + last : ""));
};

/** True as soon as the server answers, false when it ended or never answered. */
async function startEmbeddedServer() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const port = await findFreePort(Number(process.env.ARKOS_PORT || "4780"));
  serverUrl = `http://127.0.0.1:${port}`;

  const entry = fs.existsSync(SERVER_ENTRY) ? SERVER_ENTRY : SERVER_ENTRY_ALT;
  serverProc = spawn(process.execPath, [entry], {
    cwd: isPackaged ? ISOLATED_USER_DATA : APP_ROOT,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      ARKOS_WINDOW: "1",
      ARKOS_PORT: String(port),
      ARKOS_HOST: "127.0.0.1",
      ARKOS_APP_ROOT: APP_ROOT,
      ARKOS_DATA_DIR: DATA_DIR,
      ARKOS_ENV_PATH: ENV_PATH,
      ARKOS_WEB_DIST: WEB_DIST_DIR,
    },
    stdio: "pipe",
    windowsHide: true,
  });

  let log = null;
  try { fs.writeFileSync(LOG_PATH, `ArkOS ${app.getVersion()} started ${new Date().toISOString()}\n`); log = fs.createWriteStream(LOG_PATH, { flags: "a" }).on("error", () => {}); } catch {}
  serverProc.stdout?.on("data", (d) => { log?.write(d); process.stdout.write(`[server] ${d}`); });
  serverProc.stderr?.on("data", (d) => { log?.write(d); process.stderr.write(`[server-err] ${d}`); });

  const proc = serverProc;
  let ended = false, answered = false;
  proc.on("error", (err) => { ended = true; log?.write(`\n${err.message}\n`); });
  proc.on("exit", (code) => {
    ended = true;
    log?.write(`\nThe server ended (${code}).\n`);
    // Not closed by the person: say so, instead of a window in which nothing works any more.
    if (answered && serverProc === proc && mainWindow) setTimeout(() => mainWindow?.loadURL(stoppedPage("ArkOS has stopped")), 300);
  });

  // The very first start is the slowest: Windows checks every new file once. Slow PCs get their time.
  const start = Date.now();
  while (!ended && Date.now() - start < 120000) {
    try {
      const r = await fetch(`${serverUrl}/api/health`);
      if (r.ok) return (answered = true);
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  await new Promise((r) => setTimeout(r, 300));
  return false;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1020,
    minHeight: 660,
    title: "ArkOS (Beta)",
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    backgroundColor: "#ffffff",
    frame: false,
    titleBarStyle: "hidden",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.on("maximize", () => mainWindow?.webContents.send("window:maximized", true));
  mainWindow.on("unmaximize", () => mainWindow?.webContents.send("window:maximized", false));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith(serverUrl)) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// Native Windows IPC Handlers
ipcMain.handle("window:minimize", () => mainWindow?.minimize());
ipcMain.handle("window:maximize", () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
  return mainWindow.isMaximized();
});
ipcMain.handle("window:is-maximized", () => Boolean(mainWindow?.isMaximized()));
ipcMain.handle("window:close", () => mainWindow?.close());

ipcMain.handle("desktop:pick-folder", async (_ev, opts = {}) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: opts.title || "Choose Project Folder",
    properties: ["openDirectory", "createDirectory"],
  });
  return res.canceled ? null : res.filePaths[0] || null;
});

ipcMain.handle("desktop:pick-executable", async (_ev, opts = {}) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: opts.title || "Locate Application Executable",
    filters: [{ name: "Applications", extensions: ["exe", "bat", "cmd", "lnk"] }, { name: "All Files", extensions: ["*"] }],
    properties: ["openFile"],
  });
  return res.canceled ? null : res.filePaths[0] || null;
});

ipcMain.handle("desktop:open-external", async (_ev, url) => {
  if (typeof url === "string" && /^https?:\/\//i.test(url)) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

ipcMain.handle("desktop:open-path", async (_ev, targetPath) => {
  if (typeof targetPath === "string" && targetPath.length > 0) {
    const err = await shell.openPath(targetPath);
    return err === "";
  }
  return false;
});

ipcMain.handle("desktop:reveal-path", async (_ev, targetPath) => {
  if (typeof targetPath === "string" && targetPath.length > 0) {
    shell.showItemInFolder(targetPath);
    return true;
  }
  return false;
});

ipcMain.handle("desktop:get-app-branding", () => ({
  appName: "ArkOS",
  version: app.getVersion(),
  isElectron: true,
  isPackaged,
  dataDir: DATA_DIR,
  envPath: ENV_PATH,
  platform: process.platform,
}));

ipcMain.handle("desktop:restart-app", () => {
  app.relaunch();
  app.exit(0);
  return true;
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    createWindow(); // stays hidden until it has something to show
    let ready = true;
    if (process.env.ARKOS_EXTERNAL_URL) {
      serverUrl = process.env.ARKOS_EXTERNAL_URL;
    } else {
      const slow = setTimeout(() => mainWindow?.loadURL(plainPage("ArkOS is starting", "The first start after installing can take a minute.")), 1500);
      ready = await startEmbeddedServer();
      clearTimeout(slow);
    }
    mainWindow?.loadURL(ready ? serverUrl : stoppedPage("ArkOS could not start"));
  });
}

// Closing the pipe tells the server to stop what it started: assistants, renders, terminals. Killing it would leave those running.
function stopServer() {
  const proc = serverProc;
  serverProc = null;
  if (!proc || proc.exitCode !== null) return;
  try { proc.stdin.end(); } catch {}
  setTimeout(() => { try { proc.kill(); } catch {} }, 4000).unref();
}
app.on("before-quit", stopServer);
app.on("window-all-closed", () => {
  stopServer();
  if (process.platform !== "darwin") app.quit();
});
