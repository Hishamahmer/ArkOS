"""What is in a video or a sound file: its words with their times, its cuts, its black stretches, where the face is.
Every answer is worked out once and kept in review/measured/ until the file changes."""
import difflib
import hashlib
import os
import re
import tempfile
from pathlib import Path

import numpy as np

from common import PROD, Stop, audio, ffmpeg, hyperframes, json_in, nice, probe, read_json, run, say, write_audio, write_json

FILLERS = {"um", "umm", "uh", "uhh", "uhm", "erm", "er", "hmm", "hm", "mm", "mhm"}
MOVIES = (".mp4", ".mov", ".webm", ".m4v", ".mkv", ".avi")
SONGS = (".wav", ".mp3", ".flac", ".m4a", ".aac", ".ogg")
STILLS = (".png", ".jpg", ".jpeg", ".webp")


def mark(path):
    """A quick fingerprint: phone footage can be gigabytes."""
    size = os.path.getsize(path)
    h = hashlib.sha256(str(size).encode())
    with open(path, "rb") as fh:
        h.update(fh.read(1 << 20))
        if size > 2 << 20:
            fh.seek(-(1 << 20), 2)
            h.update(fh.read())
    return h.hexdigest()[:16]


def kept(path, name, make):
    p = PROD / "review" / "measured" / f"{mark(path)}-{name}.json"
    if p.exists():
        return read_json(p)
    got = make()
    write_json(p, got)
    return got


def plain(w):
    return re.sub(r"[^\w']", "", w.lower().replace("’", "'"))


def words(path, language=None):
    """Every spoken word: [{"w": "Hello,", "a": 1.2, "b": 1.56}]. Empty when nothing is said."""
    p = probe(path)
    if not p["audio"]:
        return []

    def make():
        from voice import heard_words
        with tempfile.TemporaryDirectory(dir=scratch()) as t:
            wav = Path(t) / "speech.wav"
            write_audio(wav, audio(path, 1, 16000), 16000, bits=16)
            got = heard_words(wav, Path(t), language=language, timeout=max(900, int(p["seconds"] * 3)))
        out = []
        for w in got:
            text = str(w.get("text", w.get("word", ""))).strip()
            if text and w.get("start") is not None:
                out.append({"w": text, "a": round(float(w["start"]), 3), "b": round(float(w.get("end", w["start"])), 3)})
        return out
    return kept(path, "words" + (f"-{language}" if language else ""), make)


def scratch():
    d = PROD / "review" / "measured" / "_tmp"
    d.mkdir(parents=True, exist_ok=True)
    return d


def sentences(ws, most=26):
    """The words in sentences, as somebody would quote them."""
    out, now = [], []
    for i, w in enumerate(ws):
        if now and (w["a"] - now[-1]["b"] > 0.7 or re.search(r"[.!?…]$", now[-1]["w"]) or len(now) >= most):
            out.append(now)
            now = []
        now.append(w)
    if now:
        out.append(now)
    return [{"from": s[0]["a"], "to": s[-1]["b"], "text": " ".join(w["w"] for w in s)} for s in out]


def cuts(path):
    """Seconds at which one shot ends and the next begins."""
    def make():
        r = hyperframes(["measure", "cuts", path, "--json"], timeout=1800, check=False)
        d = json_in(r.stdout.decode(errors="replace")) or {}
        return [round(float(c["t"]), 3) for c in d.get("cuts", [])]
    return kept(path, "cuts", make)


def black(path):
    """Stretches without a picture: [[from, to]]."""
    def make():
        r = run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-an", "-vf", "scale=160:-2,blackdetect=d=0.06:pix_th=0.05:pic_th=0.995", "-f", "null", "-"], timeout=1800)
        return [[round(float(a), 3), round(float(b), 3)] for a, b in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", r.stderr.decode(errors="replace"))]
    return kept(path, "black", make)


def faces(path, a, b, most=60, rate=2):
    """Where the largest face is between two moments: [{"t": 3.2, "box": [x, y, w, h]}], in shares of the picture."""
    n = int(np.clip(round((b - a) * rate), 4, most))

    def make():
        r = hyperframes(["measure", "face", path, "--start", f"{a:.3f}", "--end", f"{b:.3f}", "--samples", n, "--json"], timeout=900, check=False)
        d = json_in(r.stdout.decode(errors="replace")) or {}
        return [{"t": float(x["t"]), "box": [round(float(v), 4) for v in x["box"]]} for x in d.get("boxes", []) if x.get("box")]
    return kept(path, f"faces-{a:.2f}-{b:.2f}-{n}", make)


def find(quote, ws, where):
    """The words of the footage that say this quote: (first, last) index."""
    said, hay = [plain(w) for w in quote.split()], [plain(w["w"]) for w in ws]
    said = [w for w in said if w]
    if not said or not hay:
        raise Stop(f"Nothing is said in {where}, so no passage can be found by its words. Use \"from\" and \"to\" in seconds.")
    best = (0.0, 0, 0)
    for i in range(len(hay)):
        if hay[i] not in said[:3] and len(said) > 2:
            continue
        for extra in (0, 2, 5):
            part = hay[i:i + len(said) + extra]
            m = difflib.SequenceMatcher(a=said, b=part, autojunk=False)
            same = [x for x in m.get_matching_blocks() if x.size]
            if not same:
                continue
            share = 2 * sum(x.size for x in same) / (len(said) + len(part))
            last = same[-1].b + same[-1].size - 1
            share = max(share, 2 * sum(x.size for x in same) / (len(said) + last + 1))
            if share > best[0] + 1e-6:
                best = (share, i + same[0].b, i + last)
    if best[0] < 0.62:
        near = sorted(sentences(ws), key=lambda s: -difflib.SequenceMatcher(a=said, b=[plain(w) for w in s["text"].split()], autojunk=False).ratio())[:3]
        raise Stop(f'"{quote[:80]}" is not said in {where}. Closest: ' + " / ".join(f'{s["from"]:.2f}-{s["to"]:.2f} "{s["text"][:90]}"' for s in near))
    return best[1], best[2]


def tell_words(path, a=0.0, b=None):
    ws = [w for w in words(path) if w["b"] > a and (b is None or w["a"] < b)]
    if not ws:
        return say(f"Nothing is said in {nice(path)}" + (f" between {a:g} and {b:g} s" if b else "") + ".")
    say(f"{nice(path)}: {len(ws)} words. Seconds, then what is said. Quote any of it in film/edit.json.")
    for s in sentences(ws):
        say(f'  {s["from"]:7.2f} - {s["to"]:7.2f}   {s["text"]}')


def tell_cuts(path):
    c, p = cuts(path), probe(path)
    edges = [0.0, *c, p["seconds"]]
    say(f"{nice(path)}: {len(c)} cuts in {p['seconds']:.2f} s, {len(c) / max(p['seconds'], 0.1):.2f} a second. The shots:")
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        say(f"  {i + 1:3d}  {a:7.3f} - {b:7.3f}   {b - a:5.2f} s   frames {round(a * (p['fps'] or 30))} to {round(b * (p['fps'] or 30))}")
