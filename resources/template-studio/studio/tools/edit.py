"""Turn footage into the film's own clips: the right passage, the right crop, no dead air, and every spoken word timed in the film.

Reads   film/edit.json
  {"base": [{"id": "hook", "src": "inputs/1-talk.mp4", "quote": "We have a very diverse, very qualified astronaut core."},
            {"id": "why",  "src": "inputs/1-talk.mp4", "from": 34.4, "to": 46.2, "zoom": 1.15},
            {"id": "demo", "src": "inputs/2-screen.mov", "from": 3, "to": 9, "window": [0, 860, 1080, 1060], "sound": "none"}],
   "tighten": 0.32, "jump_zoom": 1.12,
   "shots": [{"id": "pour", "src": "inputs/3-pour.mov", "from": 2, "to": 5, "speed": 0.5},
             {"id": "me", "of": "hook", "from": 0, "to": 2.5, "cutout": true}]}
  base      the footage that carries the film, joined in this order into one clip: film/src/assets/live/edit.mp4
            (in the page: <film base="edit.mp4"> under every scene of class "over", or <video data-clip="base"> in a frame or a phone)
  shots     cutaways, each its own silent clip film/src/assets/live/<id>.mp4 (cutout: <id>.webm, the person without the background)
  A clip:   quote (the words that are said; from and to are found) or from / to in seconds.  speed 0.5 is slow motion.
            zoom 1 is the widest crop.  focus: "face" (default), "centre", or [x, y] in shares of the source picture.
            window [x, y, w, h]: the part of the frame the footage fills (the page draws the rest).  sound: "voice", "keep" (its natural sound) or "none".
  tighten   the longest pause left inside a spoken clip, in seconds; false keeps every pause.  fillers: false keeps the "um"s.
  jump_zoom how much closer every second piece stands after a pause was cut out, so that the jump looks meant
Writes  the clips, film/voice/voice.wav + lines.json (one line per spoken clip, in the film's frames), film/sound/own.wav, review/edit.jpg"""
import json
import re
from concurrent.futures import ThreadPoolExecutor

import numpy as np

import footage
import sheets
from common import PROD, SR, Stop, audio, ffmpeg, film_dir, filtered, hyperframes, inside, loudness, nice, probe, read_json, say, size, still, write_audio, write_json

FPS = 30
SDR = "zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=mobius:param=0.4:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,"


def source(c, film):
    """The file a clip is taken from, and its place in seconds. For a quote the words themselves are remembered."""
    if c.get("of"):
        done = {x["id"]: x for x in read_json(film / "voice" / "edit-map.json", {}).get("clips", [])}
        if c["of"] not in done:
            raise Stop(f'"of": "{c["of"]}" is not a base clip. There are: {", ".join(done) or "none"}.')
        o = done[c["of"]]
        a = o["f0"] / FPS + float(c.get("from", 0))
        b = min(o["f1"] / FPS, o["f0"] / FPS + float(c["to"])) if c.get("to") is not None else o["f1"] / FPS
        return film / "src" / "assets" / "live" / "edit.mp4", a, b
    if not c.get("src"):
        raise Stop(f'The clip "{c.get("id")}" needs "src": a video of this production, such as "inputs/1-talk.mp4".')
    src = inside(c["src"])
    if not src.is_file():
        there = sorted(p.name for p in (PROD / "inputs").glob("*") if p.suffix.lower() in footage.MOVIES)
        raise Stop(f'{c["src"]} doesn\'t exist. Videos in inputs/: {", ".join(there) or "none"}.')
    p = probe(src)
    if not p["video"]:
        raise Stop(f'{c["src"]} has no picture.')
    if c.get("quote"):
        ws = footage.words(src, c.get("language"))
        i, k = footage.find(c["quote"], ws, c["src"])
        c["_words"] = [i, k]
        return src, max(0.0, ws[i]["a"] - 0.12), min(p["seconds"], ws[k]["b"] + 0.2)
    a, b = float(c.get("from", 0)), float(c["to"]) if c.get("to") is not None else p["seconds"]
    if not 0 <= a < b or a >= p["seconds"]:
        raise Stop(f'"{c["id"]}": from {a:g} to {b:g} is not inside {c["src"]} ({p["seconds"]:.2f} s).')
    return src, a, min(b, p["seconds"])


class Ear:
    """Where the voice really starts and stops around a word: recognisers are up to a quarter of a second off."""
    def __init__(self, src, a, b):
        self.a = max(0.0, a - 0.5)
        raw = np.frombuffer(ffmpeg(["-ss", f"{self.a:.4f}", "-t", f"{b - self.a + 0.8:.4f}", "-i", src, "-vn", "-ac", 1, "-ar", 16000, "-af", "highpass=f=90", "-f", "f32le", "-"]), np.float32)
        n = len(raw) // 160
        self.env = 20 * np.log10(np.sqrt((raw[:n * 160].reshape(n, 160) ** 2).mean(1) + 1e-12)) if n else np.zeros(1) - 90
        quiet, loud = np.percentile(self.env, 8), np.percentile(self.env, 92)
        self.gate = max(quiet + 7, loud - 34)
        self.noise = loud - quiet

    def at(self, t):
        return int(np.clip(round((t - self.a) * 100), 0, len(self.env) - 1))

    def hushes(self, a, b, least=0.05):
        """The silent stretches between two moments."""
        i0, i1 = self.at(a), self.at(b)
        low = np.concatenate([[False], self.env[i0:i1 + 1] <= self.gate, [False]])
        turns = np.flatnonzero(low[1:] != low[:-1])
        return [(self.a + (i0 + x) / 100, self.a + (i0 + y) / 100) for x, y in zip(turns[::2], turns[1::2]) if y - x >= least * 100]

    def end(self, w, limit):
        """Where the last sound of a word dies: recognisers often stretch a word over the pause that follows it."""
        after = self.hushes(w["a"] + 0.08, min(limit, w["b"] + 0.5), 0.16)
        return after[0][0] if after else min(limit, w["b"] + 0.05)

    def late(self, w):
        """Still silent where the word was put: it starts when the silence ends. Otherwise the recogniser's own time stands."""
        h = next((h for h in self.hushes(w["a"] - 0.3, w["b"], 0.05) if h[0] <= w["a"] + 0.05 and h[1] > w["a"] - 0.02), None)
        return min(h[1], max(w["a"], w["b"] - 0.05)) if h else None

    def start(self, w, limit):
        t, late = w["a"], self.late(w)
        if late:
            return late
        i, first = self.at(t + 0.03), self.at(max(limit, t - 0.24))
        while i > first and self.env[max(0, i - 4):i + 1].max(initial=-99) > self.gate:
            i -= 1
        return min(t + 0.03, self.a + i / 100)


def pieces(c, src, a, b, plan):
    """Split a clip at its long pauses, its fillers and the source's own cuts. Returns [(from, to, jumped)] and the words kept."""
    want = c.get("sound", "auto")
    said = [w for w in footage.words(src, c.get("language")) if w["b"] > a + 0.05 and w["a"] < b - 0.05] if want in ("auto", "voice") and probe(src)["audio"] else []
    spoken = len(said) >= 3 or (want == "voice" and bool(said))
    own_cuts = [t for t in footage.cuts(src) if a + 0.02 < t < b - 0.02] if not c.get("of") else []
    dark = [d for d in footage.black(src) if d[1] > a and d[0] < b] if not c.get("of") else []
    tight = c.get("tighten", plan.get("tighten", 0.32))
    if not spoken:
        spans = [[a, b]]
    else:
        every = [{**w, "n": i} for i, w in enumerate(footage.words(src, c.get("language")))]
        said = [every[i] for i in range(len(every)) if every[i]["b"] > a + 0.05 and every[i]["a"] < b - 0.05]
        inside_words = every[c["_words"][0]:c["_words"][1] + 1] if c.get("_words") else [w for w in said if a <= w["a"] + min(0.12, (w["b"] - w["a"]) / 2) < b]
        if c.get("fillers", plan.get("fillers", True)) and len(inside_words) > 3:
            inside_words = [w for w in inside_words if footage.plain(w["w"]) not in footage.FILLERS]
        said = [dict(w) for w in (inside_words or said)]
        ear = Ear(src, min(a, said[0]["a"]), max(b, said[-1]["b"]))
        first, last = said[0]["a"], said[-1]["a"]
        for n, w in enumerate(said[1:], 1):
            w["a"] = max(said[n - 1]["a"] + 0.02, ear.late(w) or w["a"])
        before = max((w["a"] + min(0.3, w["b"] - w["a"]) for w in every if w["a"] < first - 0.01), default=0.0)
        after = min((w["a"] for w in every if w["a"] > last + 0.01), default=1e9)
        start = ear.start(said[0], before)
        said[0]["a"] = start
        spans = [[max(before, start - 0.05), None]]
        for x, y in zip(said, said[1:]):
            skipped = every[x["n"] + 1:y["n"]]
            still_ = ear.hushes(x["a"] + 0.08, y["a"] + 0.14)
            if skipped:                                                           # an "um" was taken out: from the end of the one word to the start of the next
                off = next((h[0] for h in still_ if h[0] <= skipped[0]["a"] + 0.1), skipped[0]["a"])
                on = next((h[1] for h in reversed(still_) if h[1] >= skipped[-1]["a"] + 0.05), y["a"])
                keep = min(0.16, float(tight or 0.16))
            else:
                off, on = max(still_, key=lambda h: h[1] - h[0], default=(0.0, 0.0))
                keep = float(tight or 0)
                if tight is False or on - off <= keep + 0.08:
                    continue
            y["a"] = max(y["a"], on)
            spans[-1][1] = off + keep * 0.55
            spans.append([max(spans[-1][1], on - keep * 0.45), None])
        spans[-1][1] = min(after, ear.end(said[-1], after) + 0.14, probe(src)["seconds"])
        c["_noise"] = ear.noise
    out = []
    for n, (x, y) in enumerate(spans):
        marks = [x, *[t for t in own_cuts if x + 0.02 < t < y - 0.02], y]
        parts = [[p, q] for p, q in zip(marks, marks[1:])]
        while len(parts) > 1 and parts[0][1] - parts[0][0] < 0.16:                # a few frames of the shot before: a flash nobody meant
            parts[1][0] = parts[0][0] if spoken else parts[1][0]
            parts.pop(0)
        while len(parts) > 1 and parts[-1][1] - parts[-1][0] < 0.16:
            parts[-2][1] = parts[-1][1] if spoken else parts[-2][1]
            parts.pop()
        out += [(p, q, n > 0 and k == 0) for k, (p, q) in enumerate(parts)]
    for d in dark:
        for x, y, _ in out:
            both = min(y, d[1]) - max(x, d[0])
            if both > 0.12:
                say(f'  Note: {nice(src)} is black from {d[0]:.2f} to {d[1]:.2f} s and "{c["id"]}" uses {both:.2f} s of it. Cover it with a cutaway, or choose other seconds.')
    return out, said if spoken else []


def crop(c, src, a, b, w, h, zoom, faces):
    """The part of the source picture to show, in its own pixels, and where the face then sits in the clip."""
    p = probe(src)
    W, H = p["w"], p["h"]
    cw = min(W, H * w / h) / zoom
    ch = cw * h / w
    near = [f["box"] for f in faces if a - 0.3 <= f["t"] <= b + 0.3] or [f["box"] for f in faces]
    focus = c.get("focus", "face")
    face = None
    if near:
        x, y, fw, fh = np.median(np.array(near), 0)
        face = (x * W, y * H, fw * W, fh * H)
    if isinstance(focus, list):
        cx, cy = float(focus[0]) * W, float(focus[1]) * H
    elif focus == "face" and face:
        cx = face[0] + face[2] / 2
        cy = face[1] + face[3] / 2 + ch * (0.11 if h > w * 1.3 else 0.07)         # the eyes in the upper third
    else:
        cx, cy = W / 2, H / 2
    x0, y0 = float(np.clip(cx - cw / 2, 0, W - cw)), float(np.clip(cy - ch / 2, 0, H - ch))
    at = None
    if face:
        k = w / cw
        at = [round((face[0] - x0) * k), round((face[1] - y0) * k), round(face[2] * k), round(face[3] * k)]
    return x0, y0, cw, ch, at


def render(src, a, n, speed, box, w, h, out, frame=None, at=(0, 0)):
    """n frames of a source from second a, cropped and scaled, as a clip that starts with a key frame."""
    p = probe(src)
    x, y, cw, ch = box
    big = 2 if cw < w * 1.02 else 1                                                # whole source pixels are too coarse a step for a crop that is enlarged
    chain = (SDR if p["hdr"] else "") + f"setpts=(PTS-STARTPTS)/{speed:g},fps={FPS}:round=near,"
    chain += f"scale={p['w'] * big}:{p['h'] * big}:flags=bicubic,setsar=1," if big > 1 else f"scale={p['w']}:{p['h']}:flags=bicubic,setsar=1,"
    chain += f"crop={max(2, round(cw * big / 2) * 2)}:{max(2, round(ch * big / 2) * 2)}:{round(x * big)}:{round(y * big)},scale={w}:{h}:flags=lanczos,"
    if cw < w * 0.8:
        chain += "unsharp=5:5:0.5:3:3:0,"
    if frame:
        chain += f"pad={frame[0]}:{frame[1]}:{at[0]}:{at[1]}:black,"
    chain += "tpad=stop_mode=clone:stop_duration=2,format=yuv420p"
    ffmpeg(["-ss", f"{max(0.0, a):.4f}", "-t", f"{n / FPS * speed + 0.25:.4f}", "-i", src, "-an", "-vf", chain, "-frames:v", n, "-c:v", "libx264", "-preset", "veryfast", "-crf", 13,
            "-g", 15, "-bf", 0, "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-video_track_timescale", 15360, out], timeout=1800)


def hear(src, a, n, speed):
    """The sound under n frames of a source, exactly as long as they are."""
    want = n * SR // FPS
    if not probe(src)["audio"]:
        return np.zeros((want, 2), np.float32)
    tempo = []
    s = speed
    while abs(s - 1) > 1e-3 and not 0.5 <= s <= 2:
        step = 2.0 if s > 2 else 0.5
        tempo.append(f"atempo={step}")
        s /= step
    if abs(s - 1) > 1e-3:
        tempo.append(f"atempo={s:g}")
    raw = np.frombuffer(ffmpeg(["-ss", f"{max(0.0, a):.4f}", "-t", f"{n / FPS * speed + 0.1:.4f}", "-i", src, "-vn", *(["-af", ",".join(tempo)] if tempo else []), "-ac", 2, "-ar", SR, "-f", "f32le", "-"]),
                        np.float32).reshape(-1, 2)
    x = np.zeros((want, 2), np.float32)
    m = min(want, len(raw))
    x[:m] = raw[:m]
    f = min(m // 2, int(0.006 * SR))
    if f:
        x[:f] *= np.linspace(0, 1, f)[:, None]
        x[m - f:m] *= np.linspace(1, 0, f)[:, None]
    return x


def check_ids(rows, what):
    ids = [str(c.get("id", "")) for c in rows]
    if any(not re.fullmatch(r"[\w-]+", i) for i in ids) or len(set(ids)) != len(ids):
        raise Stop(f'Every clip in "{what}" needs its own "id" of letters, digits, - and _.')


def make(job=1):
    from film import size
    film = film_dir(job)
    plan = read_json(film / "edit.json")
    base, shots = [dict(c) for c in plan.get("base", [])], [dict(c) for c in plan.get("shots", [])]
    if not base and not shots:
        raise Stop('film/edit.json needs "base": [clips] or "shots": [clips]. See: studio edit --help')
    check_ids(base, "base"), check_ids(shots, "shots")
    live = film / "src" / "assets" / "live"
    live.mkdir(parents=True, exist_ok=True)
    if base:
        join(film, plan, base, live, size())
    for c in shots:
        shot(film, plan, c, live, size())


def join(film, plan, base, live, frame):
    W, H = frame
    jump = float(plan.get("jump_zoom", 1.12))
    work, jobs, clips, f = footage.scratch(), [], [], 0
    say(f"Reading {len(base)} clips ...")
    for c in base:
        src, a, b = source(c, film)
        cutup, said = pieces(c, src, a, b, plan)
        speed = float(c.get("speed", 1))
        x, y, w, h = [int(v) for v in c.get("window") or [0, 0, W, H]]
        w, h = w // 2 * 2, h // 2 * 2
        faces = footage.faces(src, a, b) if c.get("focus", "face") == "face" else []
        row = {"id": c["id"], "src": nice(src), "f0": f, "spoken": bool(said), "pieces": [], "words": [], "text": c.get("text"), "sound": c.get("sound", "auto"), "noise": c.get("_noise")}
        close = False
        for p, q, jumped in cutup:
            n = max(2, round((q - p) / speed * FPS))
            if jumped:
                close = not close
            zoom = float(c.get("zoom", 1)) * (jump if close and said else 1)
            x0, y0, cw, ch, at = crop(c, src, p, q, w, h, max(1.0, zoom), faces)
            out = work / f"piece-{footage.mark(src)}-{p:.3f}-{n}-{speed:g}-{x0:.0f}-{y0:.0f}-{cw:.0f}-{w}x{h}-{x}-{y}-{W}x{H}.mp4"
            jobs.append((src, p, n, speed, (x0, y0, cw, ch), w, h, out, (W, H) if (w, h) != (W, H) else None, (x, y)))
            row["pieces"].append({"f0": f, "f1": f + n, "from": round(p, 3), "to": round(p + n / FPS * speed, 3), "file": str(out), "enlarged": round(w / cw, 2),
                                  "face": [at[0] + x, at[1] + y, at[2], at[3]] if at else None})
            row["words"] += [{"w": s["w"], "t": f / FPS + max(0.0, s["a"] - p) / speed} for s in said if p <= s["a"] + 0.04 < q]
            f += n
        row["f1"] = f
        clips.append(row)
    todo = [j for j in jobs if not j[7].exists()]
    say(f"Cutting {len(jobs)} pieces, {f} frames ({f / FPS:.2f} s) ...")
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(lambda j: render(*j), todo))
    listing = work / "join.txt"
    listing.write_text("".join(f"file '{j[7].as_posix()}'\n" for j in jobs), encoding="utf-8")
    ffmpeg(["-f", "concat", "-safe", 0, "-i", listing, "-c", "copy", "-movflags", "+faststart", live / "edit.mp4"])
    for old in live.glob("edit-*.mp4"):
        old.unlink()
    for row in clips:                                                             # each clip on its own too: a scene that ends stands on its last frame while the next arrives
        listing.write_text("".join(f"file '{p['file'].replace(chr(92), '/')}'\n" for p in row["pieces"]), encoding="utf-8")
        ffmpeg(["-f", "concat", "-safe", 0, "-i", listing, "-c", "copy", live / f"edit-{row['id']}.mp4"])
    made = probe(live / "edit.mp4")
    if abs(made["seconds"] * FPS - f) > 1.5:
        raise Stop(f"The joined clip has {made['seconds'] * FPS:.0f} frames instead of {f}. Run studio edit again; if it stays, tell the owner which file it is.")

    # ---- sound: every spoken clip at one level, natural sound on its own track
    voice, own = np.zeros((f * SR // FPS, 2), np.float32), np.zeros((f * SR // FPS, 2), np.float32)
    any_voice = any_own = False
    for c, row in zip(base, clips):
        if row["sound"] == "none":
            continue
        speed = float(c.get("speed", 1))
        src = inside(row["src"])
        part = np.concatenate([hear(src, p["from"], p["f1"] - p["f0"], speed) for p in row["pieces"]])
        if np.abs(part).max(initial=0) < 1e-4:
            continue
        i = row["f0"] * SR // FPS
        if row["spoken"]:
            clean = "highpass=f=75" + (",afftdn=nr=9:nf=-38:tn=1" if (row["noise"] or 60) < 30 else "")
            part = filtered(part, clean)
            part *= 10 ** ((-18.0 - loudness(part)["lufs"]) / 20)
            voice[i:i + len(part)] += part
            any_voice = True
        else:
            now = loudness(part)["lufs"]
            own[i:i + len(part)] += part * (10 ** ((-20.0 - now) / 20) if now > -60 else 1)
            any_own = True
    (film / "voice").mkdir(exist_ok=True)
    (film / "sound").mkdir(exist_ok=True)
    if any_voice:
        write_audio(film / "voice" / "voice.wav", voice, bits=16)
    if any_own:
        write_audio(film / "sound" / "own.wav", own, bits=16)
    elif (film / "sound" / "own.wav").exists():
        (film / "sound" / "own.wav").unlink()

    lines, count = [], 0
    for row in clips:
        ws = row["words"]
        if row["text"] and ws:                                                    # the owner's spelling on the times that were heard
            from voice import match
            said = " ".join(row["text"].split()).split()
            times, _ = match(said, [{"text": w["w"], "start": w["t"], "end": w["t"] + 0.2} for w in ws], row["f1"] / FPS)
            ws = [{"w": w, "t": t} for w, t in zip(said, times)]
        count += len(ws)
        lines.append({"id": row["id"], "text": " ".join(w["w"] for w in ws), "start": round(row["f0"] / FPS, 3), "end": round(row["f1"] / FPS, 3), "cut": row["f0"], "f0": row["f0"], "f1": row["f1"],
                      "heard": 1, "jumps": [p["f0"] for p in row["pieces"][1:]], "words": [{"w": w["w"], "t": round(w["t"], 3), "f": round(w["t"] * FPS)} for w in ws]})
    last = max((ln["f1"] - 3 for ln in lines if ln["words"]), default=f)
    write_json(film / "voice" / "lines.json", {"fps": FPS, "voice": "footage", "engine": "footage", "speed": 1, "seconds": round(min(last, f) / FPS, 3), "voice_end_frame": min(last, f), "film_frames": f,
                                               "words": count, "words_per_minute_overall": round(count / max(f / FPS, 0.1) * 60), "lines": lines})
    write_json(film / "voice" / "edit-map.json", {"clips": [{k: r[k] for k in ("id", "src", "f0", "f1", "spoken", "pieces")} for r in clips]})
    tell(film, clips, lines, live / "edit.mp4", f)


def tell(film, clips, lines, path, total):
    cells = []
    for row, ln in zip(clips, lines):
        boxes = [p["face"] for p in row["pieces"] if p["face"]]
        big = max(p["enlarged"] for p in row["pieces"])
        where = ""
        if boxes:
            b = np.array(boxes)
            x0, y0, x1, y1 = b[:, 0].min(), b[:, 1].min(), (b[:, 0] + b[:, 2]).max(), (b[:, 1] + b[:, 3]).max()
            where = f"  face x {x0:.0f}-{x1:.0f}, y {y0:.0f}-{y1:.0f} px"
        say(f'  {row["id"]:12} f{row["f0"]}-{row["f1"]} ({(row["f1"] - row["f0"]) / FPS:.2f} s, {len(row["pieces"])} piece{"s" if len(row["pieces"]) > 1 else ""}){where}')
        if ln["words"]:
            say("      " + " ".join(f'{w["w"]}@{w["f"]}' for w in ln["words"]))
        if big > 1.6:
            say(f"      This picture is enlarged {big:.1f} times, so it looks soft. A \"window\" with the source's own shape (for example the lower half of the frame) keeps it sharp.")
        n = 3 if len(clips) <= 8 else 2
        for k in range(n):
            t = (row["f0"] + (row["f1"] - row["f0"]) * (k + 0.5) / n) / FPS
            cells.append((still(path, t, 252 if probe(path)["h"] >= probe(path)["w"] else 380), f'{row["id"]}  f{round(t * FPS)}'))
    out = sheets.page(cells[:24], 6 if probe(path)["h"] >= probe(path)["w"] else 4, PROD / "review" / "edit.jpg", title=f"{nice(path)}: the footage of the film, {total} frames")
    say(f"Made {nice(path)}: {total} frames, {total / FPS:.2f} s. Look at {nice(out)}. Words and frames are in {nice(film / 'voice' / 'lines.json')}.")


def shot(film, plan, c, live, frame):
    src, a, b = source(c, film)
    p = probe(src)
    speed = float(c.get("speed", 1))
    if c.get("fit") == "whole":
        k = min(1.0, max(frame) / max(p["w"], p["h"]))
        w, h = round(p["w"] * k / 2) * 2, round(p["h"] * k / 2) * 2
    else:
        w, h = [int(v) // 2 * 2 for v in (c.get("size") or (c["window"][2:] if c.get("window") else frame))]
    n = max(2, round((b - a) / speed * FPS))
    faces = footage.faces(src, a, b) if c.get("focus", "face") == "face" and c.get("fit") != "whole" else []
    x0, y0, cw, ch, _ = crop(c, src, a, b, w, h, max(1.0, float(c.get("zoom", 1))), faces)
    out = live / f"{c['id']}.mp4"
    render(src, a, n, speed, (x0, y0, cw, ch), w, h, out)
    if speed < 0.95 and p["fps"] and p["fps"] * speed < 23:
        say(f'  Note: {nice(src)} has {p["fps"]:.0f} pictures a second; at speed {speed:g} it stutters. Slow motion needs footage of 60 or more.')
    if p["audio"] and c.get("sound", "auto") != "none" and not c.get("of"):
        x = hear(src, a, n, speed)
        if np.abs(x).max(initial=0) > 1e-3:
            write_audio(film / "sound" / "own" / f"{c['id']}.wav", x, bits=16)
            say(f'  Its own sound: "own/{c["id"]}" in sound.json\'s foley.')
    if c.get("cutout"):
        say(f"  Cutting the person out of {n} frames (about {n * 0.6:.0f} s) ...")
        clear = live / f"{c['id']}.webm"
        hyperframes(["remove-background", out, "-o", clear, "--quality", "best", "--json"], timeout=3600)
        out.unlink()
        out = clear
    say(f'Made {nice(out)}: {w} x {h}, {n} frames ({n / FPS:.2f} s), from {nice(src)} {a:.2f}-{b:.2f} s' + (f", enlarged {w / cw:.1f} times" if w / cw > 1.3 else "") + ".")
