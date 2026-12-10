import { useEffect, useState } from "react";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Gauge,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  Smartphone,
  Square,
  X,
} from "lucide-react";

interface WindowTitlebarProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onOpenPhone: () => void;
  onOpenActivity: () => void;
  onOpenSettings: () => void;
  onToggleRightPanel: () => void;
  runningJobsCount: number;
}

export function WindowTitlebar({
  sidebarCollapsed,
  onToggleSidebar,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onOpenPhone,
  onOpenActivity,
  onOpenSettings,
  onToggleRightPanel,
  runningJobsCount,
}: WindowTitlebarProps) {
  const [hasNativeControls, setHasNativeControls] = useState(Boolean(window.desktopBridge?.isElectron));
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const sync = () => {
      const wc = window.desktopBridge?.windowControls;
      setHasNativeControls(Boolean(window.desktopBridge?.isElectron));
      if (!wc) return;
      void wc.isMaximized().then(setMaximized).catch(() => {});
    };
    sync();
    window.addEventListener("arkos-bridge-ready", sync);
    window.addEventListener("pywebviewready", sync);
    const unsub = window.desktopBridge?.windowControls?.onMaximizedChange(setMaximized);
    return () => {
      window.removeEventListener("arkos-bridge-ready", sync);
      window.removeEventListener("pywebviewready", sync);
      if (unsub) unsub();
    };
  }, []);

  const handleToggleMax = () => {
    void window.desktopBridge?.windowControls.maximize().then(setMaximized);
  };

  return (
    <header className="app-drag flex h-10 w-full shrink-0 items-center justify-between border-b border-[var(--toolbar-border)] bg-[var(--chrome)] px-2.5 select-none">
      {/* Left Navigation Cluster (Matches Voyager Desktop Header) */}
      <div className="app-no-drag flex items-center gap-1">
        <button
          onClick={onToggleSidebar}
          title="Toggle sidebar (Ctrl+B)"
          className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
        >
          {sidebarCollapsed ? <PanelLeftOpen className="size-4" strokeWidth={1.65} /> : <PanelLeftClose className="size-4" strokeWidth={1.65} />}
        </button>
        <button
          onClick={onBack}
          disabled={!canGoBack}
          title="Back"
          className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)] disabled:opacity-30"
        >
          <ChevronLeft className="size-4" strokeWidth={1.75} />
        </button>
        <button
          onClick={onForward}
          disabled={!canGoForward}
          title="Forward"
          className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)] disabled:opacity-30"
        >
          <ChevronRight className="size-4" strokeWidth={1.75} />
        </button>
        {sidebarCollapsed && (
          <div className="ml-1.5 flex items-center gap-1.5">
            <img src="/arkos-logo.png" alt="ArkOS" className="size-5 rounded" />
            <span className="text-xs font-semibold tracking-tight">ArkOS</span>
            <span className="rounded-md border border-[var(--border)] bg-[var(--secondary)] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Beta
            </span>
          </div>
        )}
      </div>

      {/* Dedicated Native Win32 Frameless Window Drag Region (Double-click Maximizes) */}
      <div
        onDoubleClick={handleToggleMax}
        className="pywebview-drag-region app-drag flex h-full flex-1 items-center justify-center"
      />

      {/* Right Utility & Native Windows Controls Cluster */}
      <div className="app-no-drag flex items-center gap-0.5">
        <button
          onClick={onOpenPhone}
          title="Phone Remote Pairing"
          className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
        >
          <Smartphone className="size-3.5" strokeWidth={1.65} />
        </button>
        <button
          onClick={onOpenActivity}
          title="Activity & Render Monitor"
          className="relative flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
        >
          {runningJobsCount > 0 ? <Activity className="size-3.5" strokeWidth={1.65} /> : <Gauge className="size-3.5" strokeWidth={1.65} />}
          {runningJobsCount > 0 && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-emerald-500 animate-pulse" />}
        </button>
        <button
          onClick={onOpenSettings}
          title="Settings"
          className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
        >
          <Settings2 className="size-3.5" strokeWidth={1.65} />
        </button>
        <button
          onClick={onToggleRightPanel}
          title="Toggle Studio Right Panel"
          className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
        >
          <Columns2 className="size-3.5" strokeWidth={1.65} />
        </button>

        {hasNativeControls && (
          <div className="ml-2 flex items-center border-l pl-1">
            <button
              onClick={() => void window.desktopBridge?.windowControls.minimize()}
              title="Minimize"
              className="flex h-7 w-9 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
            >
              <Minus className="size-3.5" />
            </button>
            <button
              onClick={handleToggleMax}
              title={maximized ? "Restore" : "Maximize"}
              className="flex h-7 w-9 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
            >
              {maximized ? <Copy className="size-3" /> : <Square className="size-3" />}
            </button>
            <button
              onClick={() => void window.desktopBridge?.windowControls.close()}
              title="Close"
              className="flex h-7 w-9 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-red-500 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
