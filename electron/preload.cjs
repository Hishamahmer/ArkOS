const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopBridge", {
  isElectron: true,
  getClientPlatform: () => process.platform,
  getAppBranding: () => ipcRenderer.invoke("desktop:get-app-branding"),
  pickFolder: (options) => ipcRenderer.invoke("desktop:pick-folder", options),
  pickExecutable: (options) => ipcRenderer.invoke("desktop:pick-executable", options),
  openExternal: (url) => ipcRenderer.invoke("desktop:open-external", url),
  openPath: (targetPath) => ipcRenderer.invoke("desktop:open-path", targetPath),
  revealPath: (targetPath) => ipcRenderer.invoke("desktop:reveal-path", targetPath),
  restartApp: () => ipcRenderer.invoke("desktop:restart-app"),
  windowControls: {
    minimize: () => ipcRenderer.invoke("window:minimize"),
    maximize: () => ipcRenderer.invoke("window:maximize"),
    isMaximized: () => ipcRenderer.invoke("window:is-maximized"),
    close: () => ipcRenderer.invoke("window:close"),
    onMaximizedChange: (cb) => {
      const handler = (_e, val) => cb(Boolean(val));
      ipcRenderer.on("window:maximized", handler);
      return () => ipcRenderer.removeListener("window:maximized", handler);
    },
  },
});
