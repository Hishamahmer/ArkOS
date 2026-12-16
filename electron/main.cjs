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

  serverProc.stdout?.on("data", (d) => process.stdout.write(`[server] ${d}`));
  serverProc.stderr?.on("data", (d) => process.stderr.write(`[server-err] ${d}`));

  const start = Date.now();
  while (Date.now() - start < 20000) {
    try {
      const r = await fetch(`${serverUrl}/api/health`);
      if (r.ok) return serverUrl;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  return serverUrl;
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

  // Grant an explicit window recording only for our own top-level ArkOS page.
  // Never offer the desktop, other applications or system audio.
  const win = mainWindow;
  win.webContents.session.setDisplayMediaRequestHandler(async (request, callback) => {
    const allowed = () => !win.isDestroyed() && request.frame === win.webContents.mainFrame &&
      request.securityOrigin.replace(/\/$/, "") === new URL(serverUrl).origin &&
      request.userGesture && request.videoRequested && !request.audioRequested;
    try {
      if (!allowed()) return callback({});
      const result = await dialog.showMessageBox(win, {
        type: "question", title: "Record comparison", message: "Record the ArkOS window?",
        detail: "Everything visible in this window will be recorded without audio. Stop recording to save a WebM on this device.",
        buttons: ["Record window", "Cancel"], defaultId: 0, cancelId: 1,
      });
      callback(result.response === 0 && allowed() ? {video: request.frame} : {});
    } catch { callback({}); }
  });
  mainWindow.loadURL(serverUrl);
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
    if (process.env.ARKOS_EXTERNAL_URL) {
      serverUrl = process.env.ARKOS_EXTERNAL_URL;
    } else {
      await startEmbeddedServer();
    }
    createWindow();
  });
}

app.on("before-quit", () => {
  if (serverProc && !serverProc.killed) {
    try { serverProc.kill(); } catch {}
  }
});

app.on("window-all-closed", () => {
  if (serverProc && !serverProc.killed) {
    try { serverProc.kill(); } catch {}
  }
  if (process.platform !== "darwin") app.quit();
});
