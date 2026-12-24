"""Take a reference film apart, so that it can be made again with something else in it.

  studio apart                    the reference of this production (inputs/reference-only.*, or reference/style.mp4)
  studio apart inputs/2-ad.mp4    another film of this production

For every shot: its frames at the rate of your own film (the numbers data-f takes), what the camera does, where the face is and how
large, the words said in it, what appears, changes or leaves and where, when it stands still, and the loudest hits of the sound.
Writes  review/reference.md           the timing sheet, to read
        review/reference.json         the same for the studio's other tools
        review/reference-shots*.jpg   pictures of every shot, numbered like the sheet
        review/reference-script.json  the reference's lines with their own start and end: a skeleton for film/script.json"""
import json
import re

import cv2
import numpy as np

import footage
import sheets
from common import PROD, Stop, audio, frames, hyperframes, json_in, loudness, nice, probe, read_json, recipe, say, still, write_json
from measure import measure

RATE = 10                                                                        # small pictures a second the camera is read from


def reference(path=None):
    if path:
        return path
    for p in (*sorted((PROD / "inputs").glob("reference-only.*")), PROD / "reference" / "style.mp4"):
        if p.is_file() and p.suffix.lower() in footage.MOVIES:
            return p
    raise Stop("This production has no reference film. Name a video: studio apart inputs/1-name.mp4")


def events(path):
    """What appears, changes, leaves and holds, on a grid of 4 x 4, and the onsets of the sound."""
    def make():
        r = hyperframes(["measure", "events", path, "--map", "--json"], cwd=footage.scratch(), timeout=1800, check=False)
        d = json_in(r.stdout.decode(errors="replace")) or {}
        full = read_json(footage.Path(d["file"]), {}) if d.get("file") else {}
        return {"fps": full.get("fps") or d.get("fps") or 30, "events": full.get("events", []), "holds": d.get("holds", []), "sound": full.get("sound") or {}}
    return footage.kept(path, "events", make)


def camera(pics):
    """How the whole picture moves over these small grey pictures: scale, slide right, slide down (shares of the picture), how much of
    it moves together, and how much it trembles. None when there is nothing to hold on to."""
    total, together, steps = np.eye(3), [], []
    for a, b in zip(pics, pics[1:]):
        p0 = cv2.goodFeaturesToTrack(a, 260, 0.01, 6)
        p1, ok, _ = cv2.calcOpticalFlowPyrLK(a, b, p0, None, winSize=(21, 21), maxLevel=3) if p0 is not None and len(p0) >= 14 else (None, np.zeros((1, 1)), None)
        good = ok[:, 0] == 1
        m, inside = cv2.estimateAffinePartial2D(p0[good], p1[good], method=cv2.RANSAC, ransacReprojThreshold=1.0) if good.sum() >= 14 else (None, None)
        if m is None or inside.mean() * good.mean() < 0.3:                       # something large comes in here: what was read so far still holds
            break
        together.append(float(inside.mean()) * float(good.mean()))
        total = np.vstack([m, [0, 0, 1]]) @ total
        steps.append(m[:, :2] @ np.array([a.shape[1] / 2, a.shape[0] / 2]) + m[:, 2] - np.array([a.shape[1] / 2, a.shape[0] / 2]))
    if not together:
        return None
    h, w = pics[0].shape
    middle = total @ np.array([w / 2, h / 2, 1])
    s = np.array(steps)
    shake = float(np.abs(np.diff(s, axis=0)).mean() / w) if len(s) > 2 else 0.0
    return {"read": len(together), "of": len(pics) - 1, "scale": round(float(np.hypot(total[0, 0], total[1, 0])), 3), "right": round(float(middle[0] / w - 0.5), 3), "down": round(float(middle[1] / h - 0.5), 3),
            "together": round(float(np.median(together)), 2), "shake": round(shake, 4)}


def camera_said(c):
    if not c:
        return "too plain to read: look at the pictures"
    said = []
    if c["scale"] >= 1.02 or c["scale"] <= 0.98:
        said.append(f"moves {'closer' if c['scale'] > 1 else 'back'}, the picture {'grows' if c['scale'] > 1 else 'shrinks'} to {c['scale'] * 100:.0f} %")
    for v, plus, minus, of in ((c["right"], "right", "left", "width"), (c["down"], "down", "up", "height")):
        if abs(v) >= 0.02:
            said.append(f"the picture slides {plus if v > 0 else minus} by {abs(v) * 100:.0f} % of its {of}")
    if not said:
        said.append("stands still")
    if c["together"] < 0.6:
        said.append("but much of the picture moves on its own (people, layers), so check it by eye")
    elif c["shake"] > 0.0025:
        said.append("held by hand, it trembles a little")
    if c["read"] < c["of"] * 0.8:
        said.append(f"read only for its first {c['read'] / RATE:.1f} s, until something large comes in")
    return ", ".join(said)


def where(roi, w, h):
    """A box in words and in shares of the picture."""
    x0, y0, x1, y1 = roi[0] / w, roi[1] / h, (roi[0] + roi[2]) / w, (roi[1] + roi[3]) / h
    if x1 - x0 > 0.8 and y1 - y0 > 0.8:
        return "the whole picture"
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    name = ("top" if cy < 0.3 else "bottom" if cy > 0.7 else "middle") + (" left" if cx < 0.36 else " right" if cx > 0.64 else "")
    return f"{name} (x {x0 * 100:.0f}-{x1 * 100:.0f} %, y {y0 * 100:.0f}-{y1 * 100:.0f} %)"


def happenings(ev, a, b, size, rate):
    """The events between two moments, neighbours in time and place put together."""
    rows = []
    for e in sorted(ev, key=lambda e: e["t"]):
        if e["type"] not in ("appear", "disappear", "change", "flash") or not a + 0.05 <= e["t"] < b - 0.02:
            continue
        place = where(e["roi"], *size) if e.get("roi") else ""
        f = round(e["t"] * rate)
        last = rows[-1] if rows else None
        if last and last["type"] == e["type"] and last["where"] == place and f - last["to"] <= 4:
            last["to"] = f
            continue
        rows.append({"type": e["type"], "from": f, "to": f + max(0, int(e.get("frames", 1)) - 1), "where": place})
    return rows


def captions(ev, size, seconds):
    """A band in which something keeps changing is where the captions are."""
    count = {}
    for e in ev:
        if e["type"] in ("appear", "disappear", "change") and e.get("roi") and e["roi"][3] <= size[1] * 0.55:
            for c in e.get("cells", []):
                count[c[:2]] = count.get(c[:2], 0) + 1
    if not count:
        return None
    row, n = max(count.items(), key=lambda kv: kv[1])
    if n < max(6, seconds * 0.5):
        return None
    r = int(row[1])
    return {"y": [r * 25, r * 25 + 25], "changes": n}


def music(path, ws, seconds):
    """How loud it is between the words, against the words themselves: what lies under the voice."""
    if not probe(path)["audio"]:
        return None
    x = audio(path, 1)[:, 0]
    k = 2400
    rms = np.sqrt((x[:len(x) // k * k].reshape(-1, k) ** 2).mean(1) + 1e-12)
    talk = np.zeros(len(rms), bool)
    for w in ws:
        talk[max(0, int(w["a"] * 20) - 2):int(w["b"] * 20) + 3] = True
    db = lambda v: float(20 * np.log10(np.sqrt((v ** 2).mean()))) if len(v) else None
    voice, rest = db(rms[talk]), db(rms[~talk])
    return {"voice_db": round(voice, 1) if voice is not None else None, "between_db": round(rest, 1) if rest is not None and (~talk).sum() > 8 else None,
            "between_seconds": round(float((~talk).sum()) / 20, 1)}


def take(path=None):
    path = reference(path)
    p, rate = probe(path), int(round(recipe().get("fps", 30)))
    say(f"Taking {nice(path)} apart: {p['seconds']:.1f} s, about a minute ...")
    m = measure(path)
    own = min(p["fps"] or 30, 30.0) if (p["fps"] or 30) > 30.5 else (p["fps"] or 30)
    ev = events(path)
    found = sorted({round(f / own, 3) for f in m["cuts"]} | set(footage.cuts(path)))
    cuts = []
    for t in found:                                                              # two readers of the same film: one entry for each cut
        if t > 0.1 and t < p["seconds"] - 0.1 and (not cuts or t - cuts[-1] > 0.12):
            cuts.append(t)
    edges = [0.0, *cuts, p["seconds"]]
    ws = footage.words(path)
    faces = footage.faces(path, 0.0, p["seconds"], most=170, rate=4)
    small = [cv2.cvtColor(f, cv2.COLOR_RGB2GRAY) for f in frames(path, 320 if p["w"] >= p["h"] else 216, fps=RATE)]
    size = (p["w"], p["h"])
    onsets = sorted(ev["sound"].get("onsets", []), key=lambda o: -o.get("strength", 0))
    strong = sorted(o["t"] for o in onsets[:max(6, int(p["seconds"] * 0.8))])
    shots, cells = [], []
    wide = sheets.cell_width(p, 6 if p["h"] >= p["w"] else 4)
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        inner = small[int(np.ceil((a + 0.04) * RATE)):max(int((b - 0.04) * RATE) + 1, 0)]
        seen = [f for f in faces if a - 0.02 <= f["t"] < b]
        look = None
        if seen:
            mid = np.median(np.array([f["box"] for f in seen]), axis=0)
            seen = [f for f in seen if 0.6 < f["box"][2] / mid[2] < 1.7 and abs(f["box"][0] - mid[0]) < 0.2] or seen     # a face on a poster is not the speaker's
            first, last = seen[0]["box"], seen[-1]["box"]
            look = {"across": round(float(mid[0] + mid[2] / 2), 3), "down": round(float(mid[1] + mid[3] / 2), 3), "width": round(float(mid[2]), 3),
                    "first_width": round(first[2], 3), "last_width": round(last[2], 3), "path": path_of(seen, rate)}
        said = [w for w in ws if a - 0.05 <= (w["a"] + min(w["b"], w["a"] + 0.12)) / 2 < b - 0.05 + (0.05 if i == len(edges) - 2 else 0)]
        shots.append({"shot": i + 1, "from": round(a * rate), "to": round(b * rate), "start": round(a, 3), "end": round(b, 3), "camera": camera(inner) if len(inner) > 1 else None, "face": look,
                      "words": [{"w": w["w"], "f": round(w["a"] * rate)} for w in said], "happens": happenings(ev["events"], a, b, size, rate),
                      "still": [[round(h["t"] * rate), round((h["t"] + h["seconds"]) * rate)] for h in ev["holds"] if a <= h["t"] < b and h["seconds"] >= 0.3],
                      "hits": [round(t * rate) for t in strong if a - 0.03 <= t < b - 0.03]})
        n = int(np.clip(np.ceil((b - a) / 1.2) + 1, 2, 9))
        for t in np.linspace(a + min(0.05, (b - a) / 4), b - min(0.07, (b - a) / 4), n):
            cells.append((still(path, float(t), wide), f"shot {i + 1}   f{round(float(t) * rate)}"))
    for old in (PROD / "review").glob("reference-shots*.jpg"):
        old.unlink()
    cols, per = (6, 24) if p["h"] >= p["w"] else (4, 20)
    pages = []
    for k in range(0, len(cells), per):
        out = PROD / "review" / ("reference-shots.jpg" if len(cells) <= per else f"reference-shots-{k // per + 1}.jpg")
        pages.append(sheets.page(cells[k:k + per], cols, out, title=f"{nice(path)}: its shots, with the frames of your own film"))
    lv = loudness(path) if p["audio"] else None
    out = {"file": nice(path), "width": p["w"], "height": p["h"], "fps": round(p["fps"], 3), "seconds": round(p["seconds"], 3), "frames": round(p["seconds"] * rate), "rate": rate,
           "cuts": [round(c * rate) for c in cuts], "words": len(ws), "words_a_minute": round(len(ws) / max(0.5, (ws[-1]["b"] - ws[0]["a"])) * 60) if len(ws) > 3 else 0,
           "face_share": round(len(faces) / max(1, int(np.clip(round(p["seconds"] * 4), 4, 170))), 2), "captions": captions(ev["events"], size, p["seconds"]),
           "sound": {**(lv or {}), **(music(path, ws, p["seconds"]) or {}), "beats_a_minute": ev["sound"].get("bpm")} if lv else None, "shots": shots}
    write_json(PROD / "review" / "reference.json", out)
    lines = skeleton(ws, cuts, rate)
    if lines:
        write_json(PROD / "review" / "reference-script.json", {"lines": lines})
    (PROD / "review" / "reference.md").write_text(sheet(out, lines), encoding="utf-8")
    say(f"{len(shots)} shots, {len(ws)} words" + (f" at {out['words_a_minute']} a minute" if out["words_a_minute"] else "") + f", a face in {out['face_share']:.0%} of the looks.")
    say("Read review/reference.md, then look at " + ", ".join(nice(x) for x in pages) + ".")
    if lines:
        say("Its lines with their own times are in review/reference-script.json: write the new words into \"text\" and save it as film/script.json.")


def path_of(seen, rate):
    """Where the face goes and how large it gets, only the looks at which that changed: the zooms and moves inside a shot."""
    out = []
    for f in seen:
        x, y, w = f["box"][0] + f["box"][2] / 2, f["box"][1] + f["box"][3] / 2, f["box"][2]
        now = [round(f["t"] * rate), round(x * 100), round(y * 100), round(w * 100)]
        if not out or abs(w * 100 / max(out[-1][3], 1) - 1) > 0.09 or abs(now[1] - out[-1][1]) > 5 or abs(now[2] - out[-1][2]) > 5:
            out.append(now)
    return out[:14]


def skeleton(ws, cuts, rate):
    """The reference's sentences as lines with a fixed start and end, split again where the picture cuts inside a long one."""
    parts, now = [], []
    for i, w in enumerate(ws):
        if now:
            left = 0
            while i + left < len(ws) and not (left and re.search(r"[.!?…]$", ws[i + left - 1]["w"])):
                left += 1                                                        # the words that still belong to this sentence
            ends = re.search(r"[.!?…]$", now[-1]["w"]) or w["a"] - now[-1]["b"] > 0.6 or (len(now) >= 16 and left > 3)
            at_cut = len(now) >= 4 and left >= 3 and any(abs(w["a"] - c) < 0.14 for c in cuts)
            if (ends and not (len(now) == 1 and w["a"] - now[-1]["b"] < 0.35)) or at_cut:
                parts.append(now)
                now = []
        now.append(w)
    if now:
        parts.append(now)
    out = []
    for i, part in enumerate(parts):
        stop = part[-1]["b"] if i + 1 == len(parts) else min(part[-1]["b"], parts[i + 1][0]["a"] - 0.02)
        out.append({"id": f"r{i + 1}", "at": f"f{round(part[0]['a'] * rate)}", "until": f"f{round(stop * rate)}",
                    "theirs": " ".join(w["w"] for w in part), "syllables": sum(syllables(w["w"]) for w in part), "text": ""})
    return out


def syllables(w):
    """About how long a word is to say. Digits are read out."""
    w = re.sub(r"[^a-z0-9]", "", w.lower())
    if re.search(r"\d", w):
        return max(1, round(len(w) * 1.6))
    n = len(re.findall(r"[aeiouy]+", re.sub(r"(?<=[^aeiouyl])e$", "", w)))
    return max(1, n)


def sheet(o, lines):
    """The timing sheet as a person would write it."""
    s = o["sound"]
    t = ["# The reference, taken apart", "",
         f"`{o['file']}`: {o['width']} x {o['height']}, {o['seconds']:.2f} s, that is {o['frames']} frames of your film at {o['rate']} a second. {len(o['shots'])} shots, {len(o['cuts'])} cuts.",
         f"A face was found in {o['face_share']:.0%} of the looks." + (f" {o['words']} words, {o['words_a_minute']} a minute while it talks." if o["words"] else " Nobody speaks.")]
    if o["captions"]:
        t.append(f"Something changes {o['captions']['changes']} times between y {o['captions']['y'][0]} and {o['captions']['y'][1]} %: most likely the captions. Look how many words stand at once and which one is marked.")
    if s:
        t.append(f"Sound: {s['lufs']:.1f} LUFS, peak {s['peak']:.1f} dBTP." + (f" Between the words it is {s['voice_db'] - s['between_db']:.0f} dB quieter than the voice"
                 + (": there is music or a room under it all the time." if s["voice_db"] - s["between_db"] < 26 else ": nothing much lies under the voice.") if s.get("between_db") is not None and s.get("voice_db") is not None else "")
                 + (f" A steady beat of {s['beats_a_minute']} a minute." if s.get("beats_a_minute") else " No steady beat was found."))
    if o["words"]:
        t.append("The words were heard by a machine: names and odd words can be wrong, the captions in the pictures are right.")
    t += ["", "The numbers after f are frames of YOUR film. A shot from f0 to f33 is `data-f=\"0-33\"` in film/src/film.html. A cut found here can also be a caption clearing or a fast hand: the pictures decide.", ""]
    for x in o["shots"]:
        t.append(f"## Shot {x['shot']}: f{x['from']} to f{x['to']} ({x['start']:.2f} to {x['end']:.2f} s, {x['end'] - x['start']:.2f} s)")
        t.append(f"- Camera: {camera_said(x['camera'])}.")
        if x["face"]:
            f = x["face"]
            t.append(f"- Face: its middle {f['across'] * 100:.0f} % across and {f['down'] * 100:.0f} % down, {f['width'] * 100:.0f} % of the picture's width.")
            if len(f["path"]) > 2:
                t.append("- The face moves or grows: " + ", ".join(f"f{n} {w} % wide at {ax}/{dn}" for n, ax, dn, w in f["path"]) + ". Follow this with the camera of your own scene.")
        if x["words"]:
            t.append("- Said: " + " ".join(f"{w['w']}@{w['f']}" for w in x["words"]))
        for h in x["happens"][:10]:
            verb = {"appear": "something appears", "disappear": "something leaves", "change": "something changes", "flash": "a flash"}[h["type"]]
            t.append(f"- f{h['from']}{'-' + str(h['to']) if h['to'] > h['from'] + 1 else ''}: {verb}, {h['where']}")
        if len(x["happens"]) > 10:
            t.append(f"- and {len(x['happens']) - 10} smaller changes")
        if x["still"]:
            t.append("- Stands still: " + ", ".join(f"f{a}-{b}" for a, b in x["still"][:6]))
        if x["hits"]:
            t.append("- Loudest starts of a sound: " + ", ".join(f"f{h}" for h in x["hits"][:10]))
        t.append("")
    if lines:
        t += ["## Its lines and their length", "", "| Line | From | To | Syllables | What it says |", "|---|---|---|---|---|"]
        t += [f"| {x['id']} | {x['at']} | {x['until']} | {x['syllables']} | {x['theirs']} |" for x in lines]
        t += ["", "A new line fits its place when it has about as many syllables: a third more or less is the limit."]
    return "\n".join(t) + "\n"
