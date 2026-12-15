type PyWebviewApi = {
  minimize: () => Promise<void>;
  toggle_maximize: () => Promise<boolean>;
  is_maximized: () => Promise<boolean>;
  close: () => Promise<void>;
  start_drag?: () => Promise<void>;
  start_resize?: (edge: string) => Promise<void>;
  pick_folder: (title?: string) => Promise<string | null>;
  pick_executable: (title?: string) => Promise<string | null>;
  open_external: (url: string) => Promise<boolean>;
  open_path: (targetPath: string) => Promise<boolean>;
  reveal_path: (targetPath: string) => Promise<boolean>;
  restart_app?: () => Promise<boolean>;
  get_app_branding: () => Promise<{
    appName: string;
    version: string;
    isElectron: boolean;
    isPackaged: boolean;
    dataDir: string;
    envPath: string;
  }>;
};

declare global {
  interface Window {
    pywebview?: { api?: PyWebviewApi };
  }
}

export function initDesktopBridge(): void {
  if (window.desktopBridge) return;

  const wirePyWebview = () => {
    const api = window.pywebview?.api;
    if (!api || window.desktopBridge) return;

    const maxListeners = new Set<(val: boolean) => void>();

    window.desktopBridge = {
      isElectron: true,
      getClientPlatform: () => "win32",
      getAppBranding: () => api.get_app_branding(),
      pickFolder: (options) => api.pick_folder(options?.title || "Choose Project Folder"),
      pickExecutable: (options) => api.pick_executable(options?.title || "Locate Application Executable"),
      openExternal: (url) => api.open_external(url),
      openPath: (targetPath) => api.open_path(targetPath),
      revealPath: (targetPath) => api.reveal_path(targetPath),
      restartApp: () => (api.restart_app ? api.restart_app() : Promise.resolve(false)),
      windowControls: {
        minimize: () => api.minimize(),
        maximize: async () => {
          const val = await api.toggle_maximize();
          maxListeners.forEach((cb) => cb(val));
          return val;
        },
        isMaximized: () => api.is_maximized(),
        close: () => api.close(),
        startDrag: api.start_drag ? () => api.start_drag!() : undefined,
        startResize: api.start_resize ? (edge) => api.start_resize!(edge) : undefined,
        onMaximizedChange: (cb) => {
          maxListeners.add(cb);
          return () => maxListeners.delete(cb);
        },
      },
    };
    window.dispatchEvent(new CustomEvent("arkos-bridge-ready"));
  };

  wirePyWebview();
  window.addEventListener("pywebviewready", wirePyWebview);
}
