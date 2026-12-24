import { memo, useEffect, useState } from "react";
import {
  Activity,
  FolderOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Square,
  X,
} from "lucide-react";

import { askFirst } from "./requestName";

interface WindowTitlebarProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onOpenActivity: () => void;
  onOpenSettings: () => void;
  onToggleRightPanel?: () => void;
  runningJobsCount: number;
  /** Chats that are making something right now. Closing the window stops them. */
  workingChats?: number;
  pageTitle?: string;
}

export const WindowTitlebar = memo(function WindowTitlebar({
  sidebarCollapsed,
  onToggleSidebar,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onOpenActivity,
  onOpenSettings,
  onToggleRightPanel,
  runningJobsCount,
  workingChats = 0,
  pageTitle,
}: WindowTitlebarProps) {
  const close = async () => {
    if (workingChats && !(await askFirst("ArkOS is still working", "If you close it now, the work stops. Nothing that is finished gets lost: open ArkOS again and press Resume under the last message to go on.", "Close anyway", "Keep working"))) return;
    void window.desktopBridge?.windowControls.close();
  };
  const [hasNativeControls, setHasNativeControls] = useState(Boolean(window.desktopBridge?.isElectron));
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let timer = 0;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    let checkId = 0;
    const update = (value: boolean) => {
      ++checkId;
      if (!disposed) setMaximized(value);
    };
    const sync = () => {
      const controls = window.desktopBridge?.windowControls;
      if (!controls || document.hidden) return;
      const id = ++checkId;
      void controls.isMaximized().then(value => {
        if (!disposed && checkId === id) setMaximized(value);
      }).catch(() => {});
    };
    const ready = () => {
      setHasNativeControls(Boolean(window.desktopBridge?.isElectron));
      unsubscribe?.();
      unsubscribe = window.desktopBridge?.windowControls?.onMaximizedChange(update);
      sync();
    };
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(sync, 75);
    };
    ready();
    window.addEventListener("arkos-bridge-ready", ready);
    window.addEventListener("resize", schedule);
    window.addEventListener("focus", schedule);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      window.removeEventListener("arkos-bridge-ready", ready);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("focus", schedule);
      document.removeEventListener("visibilitychange", schedule);
      unsubscribe?.();
    };
  }, []);

  const handleToggleMax = () => {
    void window.desktopBridge?.windowControls.maximize().then(setMaximized).catch(() => {});
  };

  const handleDragMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.detail >= 2) return;
    const startDrag = window.desktopBridge?.windowControls.startDrag;
    if (startDrag) {
      e.preventDefault();
      void startDrag();
    }
  };

  return (
    <>
      {/* Native 8-Edge Win32 Frameless Resize Handles (invisible 5px strips when unmaximized) */}
      {hasNativeControls && !maximized && window.desktopBridge?.windowControls.startResize && (
        <>
          <div onMouseDown={() => void window.desktopBridge?.windowControls.startResize?.("n")} className="fixed left-2 right-2 top-0 z-[60] h-[4px] cursor-ns-resize" />
          <div onMouseDown={() => void window.desktopBridge?.windowControls.startResize?.("s")} className="fixed bottom-0 left-2 right-2 z-[60] h-[5px] cursor-ns-resize" />
          <div onMouseDown={() => void window.desktopBridge?.windowControls.startResize?.("w")} className="fixed bottom-2 left-0 top-2 z-[60] w-[5px] cursor-ew-resize" />
          <div onMouseDown={() => void window.desktopBridge?.windowControls.startResize?.("e")} className="fixed bottom-2 right-0 top-2 z-[60] w-[5px] cursor-ew-resize" />
          <div onMouseDown={() => void window.desktopBridge?.windowControls.startResize?.("nw")} className="fixed left-0 top-0 z-[61] size-2 cursor-nwse-resize" />
          <div onMouseDown={() => void window.desktopBridge?.windowControls.startResize?.("ne")} className="fixed right-0 top-0 z-[61] size-2 cursor-nesw-resize" />
          <div onMouseDown={() => void window.desktopBridge?.windowControls.startResize?.("sw")} className="fixed bottom-0 left-0 z-[61] size-2 cursor-nesw-resize" />
          <div onMouseDown={() => void window.desktopBridge?.windowControls.startResize?.("se")} className="fixed bottom-0 right-0 z-[61] size-2 cursor-nwse-resize" />
        </>
      )}

      <header className="desk-title app-drag flex h-11 w-full shrink-0 items-center justify-between border-b border-[var(--toolbar-border)] bg-[var(--chrome)]/95 pl-2.5 pr-0 select-none">
        {/* Left Navigation Cluster */}
        <div className="app-no-drag flex items-center gap-0.5">
          <div className="app-wordmark" data-mini={sidebarCollapsed}>
            <img src="/arkos-logo.png" alt="" width={23} height={23}/>ArkOS<small>Beta</small>
          </div>
          <button
            onClick={onToggleSidebar}
            aria-label="Toggle sidebar" title="Toggle sidebar (Ctrl+B)"
            className="flex size-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)] active:scale-95"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="size-4" strokeWidth={1.65} /> : <PanelLeftClose className="size-4" strokeWidth={1.65} />}
          </button>
          {(canGoBack||canGoForward)&&<><button
            onClick={onBack}
            disabled={!canGoBack}
            aria-label="Back" title="Back (Alt+Left)"
            className="flex size-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)] active:scale-95 disabled:pointer-events-none disabled:opacity-25"
          >
            <ChevronLeft className="size-4" strokeWidth={1.75} />
          </button>
          <button
            onClick={onForward}
            disabled={!canGoForward}
            aria-label="Forward" title="Forward (Alt+Right)"
            className="flex size-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)] active:scale-95 disabled:pointer-events-none disabled:opacity-25"
          >
            <ChevronRight className="size-4" strokeWidth={1.75} />
          </button></>}
        </div>

        {/* Native window drag region */}
        <div
          onMouseDown={handleDragMouseDown}
          onDoubleClick={handleToggleMax}
          className="desk-caption app-drag flex h-full min-w-0 flex-1 cursor-default items-center justify-center px-4"
        >
          {pageTitle && (
            <span className="pointer-events-none truncate text-[12px] font-medium text-[var(--text-muted)]/85">
              {pageTitle}
            </span>
          )}
        </div>

        {/* Right Utility & Authentic Windows 11 Caption Controls */}
        <div className="app-no-drag desk-utilities flex h-full items-center">
          {runningJobsCount > 0 && <button onClick={onOpenActivity} className="desk-action-label" title="View running jobs">
            <Activity size={15}/>{runningJobsCount} running
          </button>}
          {onToggleRightPanel && <button onClick={onToggleRightPanel} className="desk-action-label" title="Show or hide project files"><FolderOpen size={18}/>Files</button>}
          {sidebarCollapsed&&<button
            onClick={onOpenSettings}
            aria-label="Settings" title="Settings"
            className="flex size-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)] active:scale-95"
          >
            <Settings className="size-3.5" strokeWidth={1.65} />
          </button>}

          {hasNativeControls ? (
            <div className="window-actions ml-2 flex h-full items-center border-l border-[var(--toolbar-border)]">
              <button
                onClick={() => void window.desktopBridge?.windowControls.minimize()}
                title="Minimize"
                className="flex h-full w-11 items-center justify-center text-[var(--text-muted)] transition-colors duration-100 hover:bg-black/[0.05] hover:text-[var(--text)]"
              >
                <Minus className="size-3.5" strokeWidth={1.6} />
              </button>
              <button
                onClick={handleToggleMax}
                title={maximized ? "Restore" : "Maximize"}
                className="flex h-full w-11 items-center justify-center text-[var(--text-muted)] transition-colors duration-100 hover:bg-black/[0.05] hover:text-[var(--text)]"
              >
                {maximized ? <Copy className="size-3" strokeWidth={1.6} /> : <Square className="size-3" strokeWidth={1.6} />}
              </button>
              <button
                onClick={() => void close()}
                title="Close"
                className="flex h-full w-11 items-center justify-center text-[var(--text-muted)] transition-colors duration-100 hover:bg-[#e81123] hover:text-white"
              >
                <X className="size-4" strokeWidth={1.6} />
              </button>
            </div>
          ) : (
            <div className="w-1.5" />
          )}
        </div>
      </header>
    </>
  );
});
