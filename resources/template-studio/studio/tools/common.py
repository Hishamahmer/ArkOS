"""Shared by every studio tool: where the production is, ffmpeg in and out, HyperFrames, and printing."""
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

TOOLS = Path(__file__).resolve().parent
STUDIO = TOOLS.parent
SOUNDS = STUDIO / "sounds"
KITS = STUDIO.parent / "production"
SR = 48000
HIDE = {"creationflags": 0x08000000} if os.name == "nt" else {}
PROD = Path(os.environ.get("ARKOS_PRODUCTION") or os.getcwd()).resolve()


class Stop(Exception):
    """Something the person or the agent must change. Printed as one plain message, no traceback."""


def say(*parts):
    print(*parts, flush=True)


def read_json(path, default=None):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        if default is not None:
            return default
        raise Stop(f"{nice(path)} is missing.")
    except ValueError as err:
        raise Stop(f"{nice(path)} is not valid JSON: {err}")


def write_json(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    return path


def nice(path):
    """A path as the agent types it: from the production's own folder."""
    try:
        return Path(path).resolve().relative_to(PROD).as_posix()
    except ValueError:
        return str(path)


def inside(path):
    """A file of this production. Nothing outside it can be named."""
    p = (PROD / str(path)).resolve()
    if p != PROD and PROD not in p.parents:
        raise Stop(f"{path} is outside this production.")
    return p


CONFIG = read_json(STUDIO / "studio.json", {})


def production():
    return read_json(PROD / "production.json", {})


def recipe():
    """What the studio knows about this production's recipe (studio.json), under the production's own settings."""
    base = dict(CONFIG.get("recipes", {}).get("*", {}))
    base.update(CONFIG.get("recipes", {}).get(production().get("recipe", ""), {}))
    return base


# "no music", "ohne Musik", "voice only". It only counts as leave for a maker who wants to do without, so it may be generous.
_MUSIC = r"(?:music|musik|música|musica|musique|muziek|musikk|muzyk\w*|hudb\w*|müzik|score|soundtrack|song|bgm)"
_LESS = (r"(?:no|without|zero|skip|drop|remove|delete|mute|kill|lose|take out|turn off|switch off|leave out|do(?: not|n['’]?t) (?:add|use|want|need|put)"
         r"|ohne|keine?n?|sin|sans|pas de|senza|sem|zonder|geen|utan|uten|bez)")
NO_MUSIC = re.compile(rf"\b{_LESS}\s+(?:(?:any|the|a|background|added|extra|de|la|el|le|fond|fondo)\s+){{0,3}}{_MUSIC}\b|\b{_MUSIC}[- ](?:free|off)\b"
                      r"|\b(?:voice|voice-?over|narration|speech)[- ]only\b|\b(?:only|just)\s+(?:the |a |my )?(?:voice|voice-?over|narration)\b", re.I)
NO_SOUND = re.compile(r"\b(?:no|without|zero)\s+(?:any\s+)?(?:sound|audio)\b|\b(?:silent|muted?)\s+(?:video|film|clip|ad|loop|version|reel)\b"
                      r"|\b(?:video|film|clip|ad|loop|reel)\s+(?:is|should be|has to be|must be)\s+(?:silent|muted?)\b", re.I)


def wishes(job=1):
    """Everything the creator wrote about this output, in their own words: the brief, the form, and what they said later in the chat."""
    form = production().get("settings") or {}
    said = read_json(PROD / "review" / "session.json", {})
    rows = [production().get("request"), read_json(PROD / "jobs" / f"{int(job):03d}.json", {}).get("brief"), form.get("detail"), form.get("lines"), form.get("music"),
            said.get("brief"), *(said.get("later") or []), said.get("said")]
    return "\n".join(x if isinstance(x, str) else json.dumps(x, ensure_ascii=False) for x in rows if x)


def silent(job=1):
    """The creator wants a film without any sound."""
    return recipe().get("silent") is True or bool(NO_SOUND.search(wishes(job)))


def quiet(job=1, quote=None):
    """The creator wants a film without music. In a language these patterns don't know, the maker quotes the creator's words, and they have to be there."""
    text = wishes(job)
    plain = lambda x: re.sub(r"[\W_]+", " ", str(x or "")).strip().lower()
    return silent(job) or bool(NO_MUSIC.search(text)) or len(plain(quote)) > 3 and plain(quote) in plain(text)


SHAPES = {"9:16": [1080, 1920], "4:5": [1080, 1350], "1:1": [1080, 1080], "16:9": [1920, 1080]}
JOB = 1          # the output this run works on (studio.py sets it)


def size():
    """This output's frame: the shape written down with `studio format`, else the one chosen in ArkOS, else the template's own.
    A style with only one shape (fixed_size) keeps it. ArkOS sends the ratio 9:16 when nobody chose, so that is no choice against a wide
    template; a shape is only there when the creator picked it."""
    base = recipe().get("size") or SHAPES["9:16"]
    if recipe().get("fixed_size"):
        return base
    form = production().get("settings") or {}
    own = read_json(film_dir(JOB) / "format.json", {}).get("ratio") or (form.get("shape") if form.get("shape") in SHAPES else None)
    want = own or str(form.get("ratio") or "")
    if want in ("", "9:16") and not own and production().get("recipe") == "reference":
        base = as_the_original() or base
    return SHAPES[own] if own in SHAPES else base if want in ("", "9:16") else SHAPES.get(want, base)


def as_the_original():
    """A remake has the shape of the film it follows: the nearest of the shapes the studio makes."""
    clip = next(iter(sorted((PROD / "inputs").glob("reference-only.*"))), None)
    if not clip:
        return None
    note = PROD / "review" / "reference.json"
    seen = read_json(note, {}) if note.exists() else {}
    p = {"w": seen["width"], "h": seen["height"]} if seen.get("width") else probe(clip)
    return min(SHAPES.values(), key=lambda s: abs(np.log(s[0] / s[1] / (p["w"] / p["h"]))))


def shape(want=None):
    """studio format [16:9]: say which shape this output has, or give it another one."""
    if want:
        if want not in SHAPES:
            raise Stop("The shapes are " + ", ".join(SHAPES) + ".")
        if recipe().get("fixed_size") and SHAPES[want] != (recipe().get("size") or SHAPES["9:16"]):
            raise Stop("This style is built for one shape only: " + " x ".join(map(str, recipe()["size"])) + ". Tell the creator, and make the film in that shape.")
        write_json(film_dir(JOB) / "format.json", {"ratio": want})
    w, h = size()
    say(f"This film is {w} x {h}." + (" Pictures, clips and page made for another shape have to be made again: art, edit, build." if want and (film_dir(JOB) / "hf").exists() else ""))


def film_dir(job=1):
    return PROD / ("film" if int(job) == 1 else f"film-{int(job):03d}")


def output_path(job=1):
    outs = production().get("outputs") or ["exports/output-001.mp4"]
    if not 1 <= int(job) <= len(outs):
        raise Stop(f"This production has {len(outs)} output(s); job {job} is not one of them.")
    return inside(outs[int(job) - 1])


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for part in iter(lambda: fh.read(1 << 20), b""):
            h.update(part)
    return h.hexdigest()


def run(cmd, cwd=None, data=None, timeout=3600, env=None):
    try:
        return subprocess.run([str(c) for c in cmd], cwd=str(cwd) if cwd else None, input=data, capture_output=True, timeout=timeout,
                              env={**os.environ, **(env or {})}, **HIDE)
    except FileNotFoundError:
        raise Stop(f"{cmd[0]} is not installed on this computer.")
    except subprocess.TimeoutExpired:
        raise Stop(f"{Path(str(cmd[0])).name} did not finish within {timeout} seconds.")


def ffmpeg(args, data=None, timeout=3600):
    r = run(["ffmpeg", "-hide_banner", "-v", "error", "-y", *args], data=data, timeout=timeout)
    if r.returncode:
        raise Stop("ffmpeg: " + r.stderr.decode(errors="replace")[-600:])
    return r.stdout


def probe(path):
    r = run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,avg_frame_rate,nb_frames,duration,sample_aspect_ratio,color_transfer:stream_side_data=rotation"
             ":stream_disposition=attached_pic:format=duration", "-of", "json", path], timeout=60)
    if r.returncode:
        raise Stop(f"{nice(path)} can't be read: " + r.stderr.decode(errors="replace")[-200:])
    d = json.loads(r.stdout)
    v = next((s for s in d.get("streams", []) if s["codec_type"] == "video" and not s.get("disposition", {}).get("attached_pic")), None)
    a = next((s for s in d.get("streams", []) if s["codec_type"] == "audio"), None)
    fps = 0.0
    if v:
        n, _, m = v.get("avg_frame_rate", "0/1").partition("/")
        fps = float(n) / float(m or 1) if float(m or 1) else 0.0
    w, h = (v["width"], v["height"]) if v else (0, 0)
    if v:                                                                        # as it is seen: phones store an upright film lying on its side
        n, _, m = str(v.get("sample_aspect_ratio") or "1:1").partition(":")
        if n.isdigit() and m.isdigit() and int(n) and int(m):
            w = int(round(w * int(n) / int(m) / 2)) * 2 if n != m else w
        if any(abs(round(float(x.get("rotation") or 0))) % 180 == 90 for x in v.get("side_data_list", [])):
            w, h = h, w
    return {"w": w, "h": h, "fps": fps, "codec": v["codec_name"] if v else "", "hdr": bool(v) and v.get("color_transfer") in ("arib-std-b67", "smpte2084"),
            "seconds": float(d.get("format", {}).get("duration") or 0), "audio": bool(a), "video": bool(v)}


def frames(path, width, fps=None, start=None, seconds=None):
    """The film's pictures, small, one after another: (h, w, 3) uint8 RGB."""
    p = probe(path)
    if not p["video"]:
        raise Stop(f"{nice(path)} has no picture.")
    w = int(width) // 2 * 2
    h = max(2, int(round(w * p["h"] / p["w"] / 2)) * 2)
    cmd = ["ffmpeg", "-hide_banner", "-v", "error"]
    if start:
        cmd += ["-ss", f"{start:.4f}"]
    cmd += ["-i", str(path)]
    if seconds:
        cmd += ["-t", f"{seconds:.4f}"]
    cmd += ["-vf", (f"fps={fps}:round=up," if fps else "") + f"scale={w}:{h}:flags=area", "-an", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    pr = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, bufsize=w * h * 3 * 4, **HIDE)
    try:
        while True:
            raw = pr.stdout.read(w * h * 3)
            if len(raw) < w * h * 3:
                break
            yield np.frombuffer(raw, np.uint8).reshape(h, w, 3)
    finally:
        pr.stdout.close()
        pr.kill()
        pr.wait()


def still(path, t, width):
    """One picture of a film at a time, RGB."""
    p = probe(path)
    w = int(width) // 2 * 2
    h = max(2, int(round(w * p["h"] / p["w"] / 2)) * 2)
    t = min(max(0.0, t), max(0.0, p["seconds"] - 1.5 / (p["fps"] or 30)))
    for back in (0, 2, 5, 12, 30):                                               # a film's sound can be longer than its picture
        raw = ffmpeg(["-ss", f"{max(0.0, t - back / (p['fps'] or 30)):.4f}", "-i", path, "-frames:v", "1", "-vf", f"scale={w}:{h}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"])
        if len(raw) >= w * h * 3:
            return np.frombuffer(raw[:w * h * 3], np.uint8).reshape(h, w, 3).copy()
    return np.zeros((h, w, 3), np.uint8)


def audio(path, channels=2, sr=SR):
    raw = ffmpeg(["-i", path, "-vn", "-ac", channels, "-ar", sr, "-f", "f32le", "-"])
    return np.frombuffer(raw, np.float32).reshape(-1, channels).copy()


def write_audio(path, x, sr=SR, bits=24):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    x = np.asarray(x, np.float32)
    if x.ndim == 1:
        x = x[:, None]
    ffmpeg(["-f", "f32le", "-ar", sr, "-ac", x.shape[1], "-i", "-", "-c:a", "pcm_s24le" if bits == 24 else "pcm_s16le", path], data=x.tobytes())


def filtered(x, af, sr=SR):
    """A sound through ffmpeg's filters, the same length out as in."""
    y = np.frombuffer(ffmpeg(["-f", "f32le", "-ar", sr, "-ac", x.shape[1], "-i", "-", "-af", af, "-f", "f32le", "-ar", sr, "-ac", x.shape[1], "-"],
                             data=x.astype(np.float32).tobytes()), np.float32).reshape(-1, x.shape[1])
    out = np.zeros_like(x, dtype=np.float32)
    n = min(len(x), len(y))
    out[:n] = y[:n]
    return out


def loudness(src, sr=SR):
    """Integrated loudness, true peak and range (EBU R128) of a file or an array."""
    if isinstance(src, np.ndarray):
        args, data = ["-f", "f32le", "-ar", sr, "-ac", src.shape[1], "-i", "-"], src.astype(np.float32).tobytes()
    else:
        args, data = ["-i", str(src), "-vn"], None
    r = run(["ffmpeg", "-hide_banner", "-nostats", *args, "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"], data=data, timeout=600)
    text = r.stderr.decode(errors="replace")
    got = {}
    for key, pat in (("lufs", r"I:\s+(-?[\d.]+|-inf) LUFS"), ("range", r"LRA:\s+(-?[\d.]+) LU"), ("peak", r"Peak:\s+(-?[\d.]+|-inf) dBFS")):
        m = re.findall(pat, text)
        got[key] = float(m[-1]) if m and m[-1] != "-inf" else -99.0
    return got


def hyperframes(args, cwd=None, timeout=5400, check=True):
    cli, node = os.environ.get("ARKOS_HYPERFRAMES"), os.environ.get("ARKOS_NODE") or "node"
    head = [node, cli] if cli else ["npx.cmd" if os.name == "nt" else "npx", "--yes", "hyperframes@" + CONFIG.get("hyperframes", "latest")]
    env = {"DO_NOT_TRACK": "1"}
    if Path(node).stem.lower() not in ("node",):
        env["ELECTRON_RUN_AS_NODE"] = "1"
    r = run([*head, *args], cwd=cwd, timeout=timeout, env=env)
    if check and r.returncode:
        text = (r.stdout + b"\n" + r.stderr).decode(errors="replace").strip()
        raise Stop("HyperFrames " + str(args[0]) + " failed:\n" + text[-1800:])
    return r


def json_in(text):
    """The first JSON object in a tool's output (progress lines may come before it)."""
    a = text.find("{")
    while a >= 0:
        try:
            return json.JSONDecoder().raw_decode(text[a:])[0]
        except ValueError:
            a = text.find("{", a + 1)
    return None


def db(x):
    return 20 * float(np.log10(max(float(x), 1e-9)))
