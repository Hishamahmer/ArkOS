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

import webview

APP_DIR = Path(__file__).resolve().parent.parent
SERVER_ENTRY = APP_DIR / "server" / "dist" / "index.js"
WEB_DIST_DIR = APP_DIR / "web" / "dist"
DATA_DIR = APP_DIR / ".arkos-data"
ENV_PATH = APP_DIR / ".env"
WEBVIEW_STORAGE_DIR = APP_DIR / ".arkos-webview-data"
ICON_PATH = APP_DIR / "build" / "icon.ico"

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
        }
    )

    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    log_path = DATA_DIR / "desktop-backend.log"
    log_file = open(log_path, "ab")

    proc = subprocess.Popen(
        [find_node_executable(), str(SERVER_ENTRY)],
        cwd=str(APP_DIR),
        env=env,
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


class DesktopBridgeApi:
    def __init__(self) -> None:
        self._window: webview.Window | None = None
        self._maximized = False

    def _attach(self, window: webview.Window) -> None:
        self._window = window

    def minimize(self) -> None:
        if self._window:
            self._window.minimize()

    def toggle_maximize(self) -> bool:
        if not self._window:
            return False
        if self._maximized:
            self._window.restore()
            self._maximized = False
        else:
            self._window.maximize()
            self._maximized = True
        return self._maximized

    def is_maximized(self) -> bool:
        return self._maximized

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


def main() -> None:
    set_windows_app_id()
    port = find_free_port(int(os.environ.get("ARKOS_PORT", "4780")))
    server_proc = start_backend(port)

    def cleanup() -> None:
        if server_proc and server_proc.poll() is None:
            try:
                server_proc.terminate()
                server_proc.wait(timeout=3)
            except Exception:
                try:
                    server_proc.kill()
                except Exception:
                    pass

    atexit.register(cleanup)

    bridge = DesktopBridgeApi()
    webview.settings["DRAG_REGION_SELECTOR"] = ".pywebview-drag-region"
    webview.settings["ALLOW_DOWNLOADS"] = True

    win = webview.create_window(
        title="ArkOS (Beta)",
        url=f"http://127.0.0.1:{port}",
        js_api=bridge,
        width=1440,
        height=920,
        min_size=(1020, 660),
        resizable=True,
        frameless=True,
        easy_drag=False,
        shadow=True,
        text_select=True,
        background_color="#FFFFFF",
    )
    assert win is not None
    bridge._attach(win)
    win.events.closed += cleanup

    webview.start(
        gui="edgechromium",
        icon=str(ICON_PATH) if ICON_PATH.exists() else None,
        private_mode=False,
        storage_path=str(WEBVIEW_STORAGE_DIR),
    )
    cleanup()


if __name__ == "__main__":
    main()
