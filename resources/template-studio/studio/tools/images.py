"""Where pictures come from: the person's own ChatGPT login through the Codex CLI, or their Google login through Antigravity.
Neither needs an API key. A picture service with a key is paid, and is used only when the production allows it."""
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
import uuid
from contextlib import contextmanager
from pathlib import Path

from common import HIDE, Stop, ffmpeg, probe, run

LANES = 3
# Antigravity asks before it runs any command, and nobody is there to answer. For this one run it may copy its picture here, nothing else.
AGY_RULES = json.dumps({"permissions": {"allow": ["command(regex:(Copy-Item|copy|cp) .*)"]}})
SIZES = {"1:1": "square 1:1", "2:3": "portrait 2:3", "3:2": "landscape 3:2", "9:16": "tall portrait 9:16", "16:9": "wide landscape 16:9"}


def engines():
    """ArkOS passes the CLIs it found: ARKOS_CODEX=<exe>, ARKOS_AGY=<exe>, and the options every run of Codex needs on this PC: ARKOS_CODEX_FLAGS."""
    order = [x for x in (os.environ.get("ARKOS_IMAGE_ENGINE") or "codex,agy").split(",") if x]
    return [(x, os.environ.get("ARKOS_" + x.upper())) for x in order if os.environ.get("ARKOS_" + x.upper())]


def engine_name():
    got = engines()
    if not got:
        raise Stop("No picture maker is connected. Sign in to Codex (ChatGPT) or Antigravity in ArkOS settings, or put the pictures into film/art/ as <name>_c1.png.")
    return {"codex": "ChatGPT images (Codex)", "agy": "Google images (Antigravity)"}[got[0][0]]


def antigravity(exe, ask, folder, timeout=300):
    """Its picture is made by a helper that finishes after the first answer, so the run is kept open until the picture is there."""
    cmd = [exe, "--input-format", "stream-json", "--output-format", "stream-json", "--mode", "accept-edits", "--settings", AGY_RULES]
    log = open(folder / "run.log", "wb")
    try:
        p = subprocess.Popen([str(c) for c in cmd], cwd=folder, stdin=subprocess.PIPE, stdout=log, stderr=log, **HIDE)
    except FileNotFoundError:
        raise Stop("Antigravity is not installed on this computer.")
    try:
        p.stdin.write((json.dumps({"event": "user", "message": {"content": ask}}) + "\n").encode())
        p.stdin.flush()
        end = time.monotonic() + timeout
        while time.monotonic() < end and p.poll() is None and not (folder / "picture.png").exists():
            time.sleep(0.5)
            if b'"denied_actions":[{' in (folder / "run.log").read_bytes():
                break
        time.sleep(1.5)                                                          # the copy may still be writing
        p.stdin.close()
        p.wait(timeout=15)
    except (OSError, subprocess.TimeoutExpired):
        pass
    finally:
        p.kill()
        p.wait()
        log.close()
    text = (folder / "run.log").read_bytes()[-4000:]
    return subprocess.CompletedProcess(cmd, p.returncode, text, b"")


@contextmanager
def scratch():
    """An ordinary folder. tempfile's own are owner-only on Windows, and the picture is written there by the CLI's sandbox user."""
    folder = Path(tempfile.gettempdir()) / f"arkos-image-{uuid.uuid4().hex[:12]}"
    folder.mkdir()
    try:
        yield folder
    finally:
        shutil.rmtree(folder, ignore_errors=True)


def generate(prompt, dst, shape="1:1", refs=()):
    if shape not in SIZES:
        raise Stop(f'shape "{shape}": use ' + ", ".join(SIZES))
    for r in refs:
        if not Path(r).is_file():
            raise Stop(f"The reference picture {r} is missing.")
    got, last = engines(), "No picture maker is connected."
    for name, exe in got:
        with scratch() as folder:
            copies = []
            for i, r in enumerate(refs):
                copies.append(folder / f"reference-{i + 1}{Path(r).suffix.lower()}")
                shutil.copy2(r, copies[-1])
            ask = ("Make ONE picture with your built-in image generation tool, then save it in this folder as picture.png (copy the generated file here with one single copy command). "
                   "Do not draw it with code, do not search the web, do not read other files. Aspect: " + SIZES[shape] + "."
                   + (" Use the attached reference picture(s) for the look and identity they show: " + ", ".join(c.name for c in copies) + "." if copies else "")
                   + "\n\nThe picture:\n" + prompt + "\n\nReply with only: picture.png")
            if name == "codex":
                cmd = [exe, "exec", "--ephemeral", "-C", folder, "-s", "workspace-write", *json.loads(os.environ.get("ARKOS_CODEX_FLAGS") or "[]")]
                for c in copies:
                    cmd += ["-i", c]
                # -i takes every plain value after it, so flags must stand between the pictures and the "-"
                r = run([*cmd, "-c", 'model_reasoning_effort="low"', "--skip-git-repo-check", "-"], cwd=folder, data=ask.encode(), timeout=600)
            else:
                r = antigravity(exe, ask, folder)
            made = folder / "picture.png"
            if not made.exists():
                other = [p for p in folder.glob("*") if p.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp") and p not in copies]
                made = other[0] if other else made
            if made.exists() and made.stat().st_size > 5000 and probe(made)["w"] >= 256:
                dst.parent.mkdir(parents=True, exist_ok=True)
                if made.suffix.lower() == ".png":
                    shutil.copy2(made, dst)
                else:
                    ffmpeg(["-i", made, dst])
                return name
            text = (r.stdout + b"\n" + r.stderr).decode(errors="replace")
            hint = re.findall(r"[^\n]*(?:limit|quota|credit|not logged in|log ?in|unauthorized|policy|refus|denied)[^\n]*", text, re.I)
            last = (hint[-1].strip()[:240] if hint else "the tool answered without a picture: " + " ".join(text.split())[-200:])
    raise Stop(last)
