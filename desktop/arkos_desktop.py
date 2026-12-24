"""
ArkOS Native Windows Desktop Application
-------------------------------------------
Launches a real frameless Win32 + Microsoft Edge WebView2 desktop window
with the custom ArkOS isometric cube icon, native OS dialogs, and an embedded
silent Node.js backend — 100% OS-signed (PSF pythonw + Microsoft WebView2 +
OpenJS node.exe) with zero browser chrome and zero Smart App Control blocks.
"""

from __future__ import annotations

import atexit
import ctypes
import json
import os
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent.parent
SERVER_ENTRY = APP_DIR / "server" / "dist" / "index.js"
WEB_DIST_DIR = APP_DIR / "web" / "dist"
DATA_DIR = APP_DIR / ".arkos-data"
ENV_PATH = APP_DIR / ".env"
WEBVIEW_STORAGE_DIR = APP_DIR / ".arkos-webview-data"
ICON_PATH = APP_DIR / "build" / "icon.ico"

# CRITICAL on Windows pythonw.exe: sys.stdout and sys.stderr are None!
# Redirect them to a log file BEFORE importing pywebview/pythonnet so no print/logging call ever crashes!
DATA_DIR.mkdir(parents=True, exist_ok=True)
_GUI_LOG_STREAM = open(DATA_DIR / "desktop-gui.log", "a", encoding="utf-8", buffering=1)
if sys.stdout is None:
    sys.stdout = _GUI_LOG_STREAM  # type: ignore[assignment]
if sys.stderr is None:
    sys.stderr = _GUI_LOG_STREAM  # type: ignore[assignment]

# CRITICAL on Windows 11 (125%/150%/200% scaling): enable Per-Monitor DPI v2 BEFORE importing
# WinForms / pywebview so WebView2 renders razor-sharp 1:1 native pixels with zero bitmap blur!
if sys.platform == "win32":
    try:
        ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    except Exception:
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(2)
        except Exception:
            try:
                ctypes.windll.user32.SetProcessDPIAware()
            except Exception:
                pass

import webview

APP_USER_MODEL_ID = "studio.arkos.desktop"


def set_windows_app_id() -> None:
    if sys.platform == "win32":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_USER_MODEL_ID)
        except Exception:
            pass


def find_free_port(preferred: int = 4780) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex(("127.0.0.1", preferred)) != 0:
            return preferred
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def find_node_executable() -> str:
    node = shutil.which("node")
    if node:
        return node
    default_node = Path(r"C:\Program Files\nodejs\node.exe")
    if default_node.exists():
        return str(default_node)
    raise RuntimeError("Node.js executable not found on PATH.")


def start_backend(port: int) -> subprocess.Popen[bytes]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    WEBVIEW_STORAGE_DIR.mkdir(parents=True, exist_ok=True)

    env = os.environ.copy()
    env.update(
        {
            "ARKOS_PORT": str(port),
            "ARKOS_HOST": "127.0.0.1",
            "ARKOS_APP_ROOT": str(APP_DIR),
            "ARKOS_DATA_DIR": str(DATA_DIR),
            "ARKOS_ENV_PATH": str(ENV_PATH),
            "ARKOS_WEB_DIST": str(WEB_DIST_DIR),
            "ARKOS_WINDOW": "1",
        }
    )

    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    log_path = DATA_DIR / "desktop-backend.log"
    log_file = open(log_path, "ab")

    proc = subprocess.Popen(
        [find_node_executable(), str(SERVER_ENTRY)],
        cwd=str(APP_DIR),
        env=env,
        stdin=subprocess.PIPE,
        stdout=log_file,
        stderr=log_file,
        creationflags=creationflags,
    )

    health_url = f"http://127.0.0.1:{port}/api/health"
    deadline = time.time() + 20.0
    while time.time() < deadline:
        if proc.poll() is not None:
            break
        try:
            with urllib.request.urlopen(health_url, timeout=1.0) as resp:
                if resp.status == 200:
                    return proc
        except Exception:
            time.sleep(0.15)
    return proc


def _set_restore_monitor(hwnd, bounds, work, width, height) -> None:
    """Keep the restore rectangle on the same screen after a maximized move."""
    from ctypes import wintypes

    class Placement(ctypes.Structure):
        _fields_ = [("length", wintypes.UINT), ("flags", wintypes.UINT),
                    ("showCmd", wintypes.UINT), ("ptMinPosition", wintypes.POINT),
                    ("ptMaxPosition", wintypes.POINT), ("rcNormalPosition", wintypes.RECT)]

    user = ctypes.windll.user32
    placement = Placement()
    placement.length = ctypes.sizeof(Placement)
    if not user.GetWindowPlacement(hwnd, ctypes.byref(placement)) or placement.showCmd != 3:
        return
    # WINDOWPLACEMENT uses workspace coordinates for a normal top-level window.
    # The work area starts at the monitor origin in this coordinate system.
    rect = placement.rcNormalPosition
    if (bounds.Left <= rect.left < rect.right <= bounds.Left + work.Width
            and bounds.Top <= rect.top < rect.bottom <= bounds.Top + work.Height):
        return
    x = bounds.Left + (work.Width - width) // 2
    y = bounds.Top + (work.Height - height) // 2
    placement.rcNormalPosition = wintypes.RECT(x, y, x + width, y + height)
    if not user.SetWindowPlacement(hwnd, ctypes.byref(placement)):
        raise ctypes.WinError()


class DesktopBridgeApi:
    def __init__(self) -> None:
        self._window: webview.Window | None = None
        self._maximized = False
        self._desktop_ready = False
        self._hwnd = 0
        self._monitor = None
        self._normal_dip = None
        self._adjusting = False
        self._pending_bounds = False

    def _attach(self, window: webview.Window) -> None:
        self._window = window

    def minimize(self) -> None:
        if self._window:
            self._window.minimize()

    def _configure_window(self) -> None:
        """Install once on the WinForms thread, after the native handle exists."""
        if self._desktop_ready:
            return
        from System import Action

        form = self._window.native
        self._hwnd = int(form.Handle.ToInt64())
        user = ctypes.windll.user32
        handle = ctypes.c_void_p(self._hwnd)
        # FormBorderStyle.None omits the system menu and minimize box. Keep
        # the custom chrome while supporting Restore from the taskbar.
        style = user.GetWindowLongW(handle, -16)
        user.SetWindowLongW(handle, -16, style | 0x80000 | 0x20000 | 0x10000)
        user.SetWindowPos(handle, None, 0, 0, 0, 0, 0x0037)  # refresh non-client styles, no activation
        self._desktop_ready = True

        def sync():
            self._pending_bounds = False
            if not form.IsDisposed and form.IsHandleCreated:
                self._sync_display()

        def changed(*_):
            # Wait until the move and its associated DPI message have finished.
            if not self._pending_bounds and not self._adjusting and not form.IsDisposed:
                self._pending_bounds = True
                form.BeginInvoke(Action(sync))

        def end_move(*_):
            self._sync_display(fit=True)

        form.LocationChanged += changed
        form.Resize += changed
        form.ResizeEnd += end_move
        if hasattr(form, "DpiChanged"):
            form.DpiChanged += changed
        self._sync_display(fit=True)

    def _sync_display(self, *, fit: bool = False) -> None:
        from System.Drawing import Rectangle, Size
        from System.Windows.Forms import Screen

        form = self._window.native
        hwnd = ctypes.c_void_p(self._hwnd)
        user = ctypes.windll.user32
        if self._adjusting or form.IsDisposed or user.IsIconic(hwnd):
            return
        self._adjusting = True
        try:
            screen = Screen.FromHandle(form.Handle)
            bounds, work = screen.Bounds, screen.WorkingArea
            dpi = user.GetDpiForWindow(hwnd) or 96
            key = (bounds.X, bounds.Y, work.X, work.Y, work.Width, work.Height, dpi)
            changed = key != self._monitor
            previous = self._monitor
            maximized = bool(user.IsZoomed(hwnd))
            restored = self._maximized and not maximized
            self._maximized = maximized
            if changed:
                self._monitor = key
                # MaximizedBounds is relative to the chosen monitor. Supplying
                # desktop coordinates here puts the origin into the result twice.
                form.MaximizedBounds = Rectangle(work.X - bounds.X, work.Y - bounds.Y,
                                                  work.Width, work.Height)
                form.MinimumSize = Size(min(work.Width, round(960 * dpi / 96)),
                                        min(work.Height, round(620 * dpi / 96)))

            if maximized:
                if changed and previous and self._normal_dip:
                    w, h = (round(value * dpi / 96) for value in self._normal_dip)
                    w = min(work.Width, max(form.MinimumSize.Width, w))
                    h = min(work.Height, max(form.MinimumSize.Height, h))
                    # WinForms keeps its own restore location in addition to USER32.
                    # Move both before a minimize or Restore Down can use the old one.
                    if not work.Contains(form.RestoreBounds):
                        form.Bounds = Rectangle(work.Left + (work.Width - w) // 2,
                                                work.Top + (work.Height - h) // 2, w, h)
                    _set_restore_monitor(hwnd, bounds, work, w, h)
                if changed and not form.Bounds.Equals(work):
                    user.SetWindowPos(hwnd, None, work.X, work.Y, work.Width, work.Height, 0x0014)
                return

            if changed or fit or restored:
                w, h = form.Width, form.Height
                if (changed or restored) and previous and self._normal_dip:
                    w, h = (round(value * dpi / 96) for value in self._normal_dip)
                w = min(work.Width, max(form.MinimumSize.Width, w))
                h = min(work.Height, max(form.MinimumSize.Height, h))
                x = min(max(form.Left, work.Left), work.Right - w)
                y = min(max(form.Top, work.Top), work.Bottom - h)
                rect = Rectangle(x, y, w, h)
                if not form.Bounds.Equals(rect):
                    form.Bounds = rect
            self._normal_dip = (form.Width * 96 / dpi, form.Height * 96 / dpi)
        except Exception as exc:
            _log_gui(f"Display change failed: {exc!r}")
        finally:
            self._adjusting = False

    def toggle_maximize(self) -> bool:
        if not self._window:
            return False
        if self._desktop_ready:
            from System import Action
            from System.Windows.Forms import FormWindowState

            form = self._window.native

            def toggle():
                self._sync_display()
                form.WindowState = (FormWindowState.Normal if self.is_maximized()
                                    else FormWindowState.Maximized)
                self._sync_display()
            form.Invoke(Action(toggle))
            return self.is_maximized()
        if self._maximized:
            self._window.restore()
        else:
            self._window.maximize()
        self._maximized = not self._maximized
        return self._maximized

    def is_maximized(self) -> bool:
        if self._desktop_ready:
            hwnd = ctypes.c_void_p(self._hwnd)
            if not ctypes.windll.user32.IsIconic(hwnd):
                return bool(ctypes.windll.user32.IsZoomed(hwnd))
        return self._maximized

    def _win32_nc_hit(self, ht_code: int) -> None:
        if sys.platform != "win32" or not self._window or not self._window.native:
            return
        form = self._window.native

        def _dispatch() -> None:
            try:
                hwnd = int(form.Handle.ToInt64())
                ctypes.windll.user32.ReleaseCapture()
                ctypes.windll.user32.SendMessageW(ctypes.c_void_p(hwnd), 0x00A1, ht_code, 0)  # WM_NCLBUTTONDOWN
            except Exception:
                pass

        try:
            from System import Action
            form.BeginInvoke(Action(_dispatch))
        except Exception:
            _dispatch()

    def start_drag(self) -> None:
        self._win32_nc_hit(2)  # HTCAPTION

    def start_resize(self, edge: str) -> None:
        ht_map = {
            "w": 10,
            "e": 11,
            "n": 12,
            "nw": 13,
            "ne": 14,
            "s": 15,
            "sw": 16,
            "se": 17,
        }
        code = ht_map.get(edge)
        if code and not self.is_maximized():
            self._win32_nc_hit(code)

    def close(self) -> None:
        if self._window:
            self._window.destroy()

    def pick_folder(self, title: str = "Choose Project Folder") -> str | None:
        if not self._window:
            return None
        res = self._window.create_file_dialog(webview.FileDialog.FOLDER)
        if res and len(res) > 0:
            return str(res[0])
        return None

    def pick_executable(self, title: str = "Locate Application Executable") -> str | None:
        if not self._window:
            return None
        res = self._window.create_file_dialog(
            webview.FileDialog.OPEN,
            allow_multiple=False,
            file_types=("Applications (*.exe;*.bat;*.cmd;*.lnk)", "All files (*.*)"),
        )
        if res and len(res) > 0:
            return str(res[0])
        return None

    def open_external(self, url: str) -> bool:
        if isinstance(url, str) and (url.startswith("http://") or url.startswith("https://")):
            webbrowser.open(url)
            return True
        return False

    def open_path(self, target_path: str) -> bool:
        if target_path and os.path.exists(target_path):
            os.startfile(target_path)  # type: ignore[attr-defined]
            return True
        return False

    def reveal_path(self, target_path: str) -> bool:
        if target_path and os.path.exists(target_path):
            subprocess.Popen(["explorer", f"/select,{target_path}"])
            return True
        return False

    def get_app_branding(self) -> dict[str, object]:
        version = "1.0.0"
        try:
            pkg = json.loads((APP_DIR / "package.json").read_text(encoding="utf-8"))
            if isinstance(pkg.get("version"), str):
                version = pkg["version"]
        except Exception:
            pass
        return {
            "appName": "ArkOS",
            "version": version,
            "isElectron": True,
            "isPackaged": True,
            "dataDir": str(DATA_DIR),
            "envPath": str(ENV_PATH),
            "platform": sys.platform,
        }

    def restart_app(self) -> bool:
        try:
            flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) | getattr(subprocess, "DETACHED_PROCESS", 0)
            subprocess.Popen(
                [sys.executable, str(Path(__file__).resolve())],
                cwd=str(APP_DIR),
                creationflags=flags,
            )
            if self._window:
                self._window.destroy()
            return True
        except Exception:
            return False


def pick_webview_storage_dir() -> Path:
    """Return a writable WebView2 user-data folder that never hits 0x800700AA resource-in-use."""
    WEBVIEW_STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    lock_marker = WEBVIEW_STORAGE_DIR / "EBWebView" / "Lockfile"
    if lock_marker.exists():
        try:
            # Test whether another WebView2 process currently holds the lockfile
            with open(lock_marker, "r+b"):
                pass
        except OSError:
            alt = APP_DIR / f".arkos-webview-data-{os.getpid()}"
            alt.mkdir(parents=True, exist_ok=True)
            return alt
    return WEBVIEW_STORAGE_DIR


def focus_existing_arkos_window() -> bool:
    if sys.platform != "win32":
        return False
    try:
        user32 = ctypes.windll.user32
        hwnd = user32.FindWindowW(None, "ArkOS (Beta)")
        if not hwnd:
            hwnd = user32.FindWindowW(None, "ArkOS")
        if hwnd and user32.IsWindow(hwnd):
            # Keep an already maximized window maximized on shortcut launch.
            if user32.IsIconic(hwnd) or not user32.IsWindowVisible(hwnd):
                user32.ShowWindow(hwnd, 9)  # SW_RESTORE
            # Recover a saved position from an unplugged monitor or older build.
            from ctypes import wintypes
            rect = wintypes.RECT()
            if user32.GetWindowRect(hwnd, ctypes.byref(rect)) and not user32.MonitorFromRect(ctypes.byref(rect), 0):
                user32.ShowWindow(hwnd, 9)
                wa = wintypes.RECT()
                if user32.SystemParametersInfoW(0x0030, 0, ctypes.byref(wa), 0):
                    w, h = wa.right - wa.left, wa.bottom - wa.top
                    user32.SetWindowPos(hwnd, None, wa.left + w // 10, wa.top + h // 10, w * 4 // 5, h * 4 // 5, 0x0014)
            user32.SetForegroundWindow(hwnd)
            return True
    except Exception:
        pass
    return False


def _log_gui(msg: str) -> None:
    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        with open(DATA_DIR / "desktop-gui.log", "a", encoding="utf-8") as f:
            f.write(f"[{time.strftime('%H:%M:%S')}] pid={os.getpid()} {msg}\n")
    except Exception:
        pass


def main() -> None:
    _log_gui("main() started")
    set_windows_app_id()
    if focus_existing_arkos_window():
        _log_gui("focused existing ArkOS window; exiting")
        return

    port = find_free_port(int(os.environ.get("ARKOS_PORT", "4780")))
    _log_gui(f"starting backend on port {port}")
    server_proc = start_backend(port)
    _log_gui(f"backend started pid={server_proc.pid}")
    storage_dir = pick_webview_storage_dir()
    _log_gui(f"storage_dir={storage_dir}")

    def cleanup() -> None:
        if server_proc and server_proc.poll() is None:
            try:
                # Closing the pipe tells the server to stop what it started: assistants, renders, terminals. Killing it would leave those running.
                server_proc.stdin.close()
                server_proc.wait(timeout=4)
            except Exception:
                try:
                    server_proc.kill()
                except Exception:
                    pass

    atexit.register(cleanup)

    bridge = DesktopBridgeApi()
    # Keep pywebview's JS mousemove drag disabled when using native Win32 HTCAPTION drag
    webview.settings["DRAG_REGION_SELECTOR"] = ".pywebview-fallback-drag"
    webview.settings["ALLOW_DOWNLOADS"] = True

    # Compute crisp logical dimensions tailored to the monitor's native work area
    init_w, init_h = 1360, 860
    if sys.platform == "win32":
        try:
            rect = (ctypes.c_long * 4)()
            if ctypes.windll.user32.SystemParametersInfoW(0x0030, 0, ctypes.byref(rect), 0):
                dpi = ctypes.windll.user32.GetDpiForSystem() or 96
                scale = max(1.0, dpi / 96.0)
                wa_w = int((rect[2] - rect[0]) / scale)
                wa_h = int((rect[3] - rect[1]) / scale)
                init_w = min(1380, max(1060, int(wa_w * 0.80)))
                init_h = min(880, max(680, int(wa_h * 0.84)))
        except Exception:
            pass

    win = webview.create_window(
        title="ArkOS (Beta)",
        url=f"http://127.0.0.1:{port}",
        js_api=bridge,
        width=init_w,
        height=init_h,
        min_size=(960, 620),
        resizable=True,
        frameless=True,
        easy_drag=False,
        shadow=True,
        text_select=True,
        background_color="#FFFFFF",
    )
    assert win is not None
    bridge._attach(win)

    def _apply_win11_dwm(hwnd: int) -> None:
        try:
            dwm = ctypes.windll.dwmapi
            # Light mode window chrome (DWMWA_USE_IMMERSIVE_DARK_MODE = 20 -> 0)
            val_light = ctypes.c_int(0)
            dwm.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(val_light), 4)
            # Authentic Windows 11 rounded corners (DWMWA_WINDOW_CORNER_PREFERENCE = 33 -> DWMWCP_ROUND = 2)
            val_round = ctypes.c_int(2)
            dwm.DwmSetWindowAttribute(hwnd, 33, ctypes.byref(val_round), 4)
            # Crisp hairline subtle border color (#e4e4e7 -> BGR 0x00E7E4E4)
            val_border = ctypes.c_int(0x00E7E4E4)
            dwm.DwmSetWindowAttribute(hwnd, 34, ctypes.byref(val_border), 4)
        except Exception:
            pass

    def on_shown() -> None:
        _log_gui(f"window shown! native={repr(win.native)}")
        if sys.platform == "win32":
            try:
                hwnd = int(win.native.Handle.ToInt64()) if win.native else ctypes.windll.user32.FindWindowW(None, "ArkOS (Beta)")
                _log_gui(f"on_shown hwnd={hwnd}")
                if hwnd:
                    _apply_win11_dwm(hwnd)
                    from System import Action
                    win.native.Invoke(Action(bridge._configure_window))
                    ctypes.windll.user32.SetForegroundWindow(ctypes.c_void_p(hwnd))
            except Exception as ex:
                _log_gui(f"on_shown err: {ex!r}")

    def on_loaded() -> None:
        _log_gui("page loaded cleanly inside WebView2!")

    def on_closed() -> None:
        _log_gui("window closed event fired")
        cleanup()

    win.events.shown += on_shown
    win.events.loaded += on_loaded
    win.events.closed += on_closed

    try:
        _log_gui("calling webview.start()")
        webview.start(
            gui="edgechromium",
            icon=str(ICON_PATH) if ICON_PATH.exists() else None,
            private_mode=False,
            storage_path=str(storage_dir),
        )
        _log_gui("webview.start() exited cleanly")
    except Exception as ex:
        import traceback
        _log_gui(f"webview.start() EXCEPTION: {ex!r}\n{traceback.format_exc()}")
    cleanup()


if __name__ == "__main__":
    main()
