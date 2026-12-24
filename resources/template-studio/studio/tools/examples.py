"""The finished films this style was built from, scene by scene: what a scene looks like, and the source that makes it.
Learn how a thing is done here, then make your own: the subject, the words and the pictures stay theirs."""
import os
import re
from pathlib import Path

import sheets
from common import KITS, PROD, Stop, nice, read_json, recipe, say, still

OPEN = Path(__file__).resolve().parents[1] / "examples"          # the films made with the studio's own kit (kit/open.css): source, times, video
SECTION = re.compile(r"(?:<!--((?:(?!-->).)*)-->\s*)?(<section\b[^>]*\b(?:sz-)?scene\b[^>]*>.*?</section>)", re.S)


def has(name):
    return (OPEN / name / "film.html").exists() or (KITS / name / "example" / "src" / "film.html").exists()


def video(name):
    for p in (OPEN / name / "film.mp4", Path(os.environ.get("ARKOS_SHOWCASE") or "nowhere") / name / "full.mp4"):
        if p.exists():
            return p
    return None


def film(name):
    own, base = OPEN / name, KITS / name / "example"
    text = (own / "film.html" if own.exists() else base / "src" / "film.html").read_text(encoding="utf-8")
    cues = read_json(own / "cues.json" if own.exists() else base / "hf" / "cues.json")
    rows = [{"about": " ".join((m.group(1) or "").split()), "code": m.group(2)} for m in SECTION.finditer(text)]
    for row, s in zip(rows, cues["scenes"]):
        row.update(a=s["from"], b=s["to"])
    return {"name": name, "fps": cues["fps"], "scenes": rows, "css": "\n".join(re.findall(r"<style[^>]*>(.*?)</style>", text, flags=re.S)),
            "script": "\n".join(re.findall(r"<script[^>]*>(.*?)</script>", text, flags=re.S))}


def rules_for(css, code):
    """The film's own looks that this scene uses."""
    used = set(re.findall(r"[\w-]+", " ".join(re.findall(r'class="([^"]*)"', code))))
    out = []
    for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", re.sub(r"/\*.*?\*/", "", css, flags=re.S)):
        names = set(re.findall(r"\.([\w-]+)", m.group(1)))
        if names and names <= used | {"sz-dark"} and not all(n.startswith("sz-") for n in names):
            out.append(" ".join(m.group(1).split()) + " { " + " ".join(m.group(2).split()) + " }")
    return out


def motion_for(script, code):
    """The film's own motion code for this scene, when attributes were not enough."""
    sid = re.search(r'\bid="([\w-]+)"', code)
    if not script or not sid:
        return []
    blocks = re.findall(r"(?:^[ \t]*//[^\n]*\n)?^[ \t]*\(function \(\) \{\n.*?^[ \t]*\}\)\(\);", script, flags=re.S | re.M)
    return [b.strip("\n") for b in blocks if f'"{sid.group(1)}"' in b or f'"{sid.group(1)}-' in b]


def whole(name, f):
    """One film from its brief to its sound: what every file of it holds, and the whole film as pictures."""
    for part, title in (("about.md", "What it is"), ("script.json", "film/script.json"), ("art.json", "film/art/art.json"), ("edit.json", "film/edit.json"), ("sound.json", "film/sound/sound.json")):
        p = OPEN / name / part
        if p.exists():
            say(f"---- {title}\n" + p.read_text(encoding="utf-8").strip() + "\n")
    head = re.search(r"<film\b[^>]*>", (OPEN / name / "film.html").read_text(encoding="utf-8"))
    say("---- film/src/film.html starts with\n" + (head.group(0) if head else "") + "\n<style>" + f["css"].rstrip() + "\n</style>\n\n---- its scenes")
    for i, s in enumerate(f["scenes"], 1):
        say(f"  {i:2} {(s['b'] - s['a']) / f['fps']:.1f}s  {re.sub(r'^[0-9]+[.:]? *', '', s['about'])[:230]}")
    clip = video(name)
    if clip:
        end = f["scenes"][-1]["b"] / f["fps"]
        n = 24
        cells = [(still(clip, min(end - 0.05, end * (k + 0.35) / n), 240), f"{end * (k + 0.35) / n:.1f} s") for k in range(n)]
        say("\nHow it looks: " + nice(sheets.page(cells, 8, PROD / "review" / f"example-{name}.jpg", title=name)))
    say(f"One scene with its source: ./studio.cmd example {name} 2")


def example(name="", number=None):
    names = [n for n in recipe().get("examples", []) if has(n)]
    if not names:
        raise Stop("This style has no scene library. Its working files are in this folder (see STUDIO.md).")
    if not name:
        for n in names:
            f = film(n)
            about = OPEN / n / "about.md"
            say(f"{n}: {len(f['scenes'])} scenes" + (". " + about.read_text(encoding="utf-8").strip().splitlines()[0] if about.exists() else ""))
            for i, s in enumerate(f["scenes"], 1):
                about = re.sub(r"^\d+\.?\s*", "", s["about"]).replace("UNIQUE MECHANIC: ", "").replace("UNIQUE MECHANIC ", "")
                say(f"  {i:2} {(s['b'] - s['a']) / f['fps']:.1f}s  {about[:175]}")
        return say("\nSee one with its source: ./studio.cmd example " + names[0] + " 4" + (". A whole film, how it was made: ./studio.cmd example " + names[0] if (OPEN / names[0]).exists() else ""))
    if name not in names:
        raise Stop(f'"{name}" is not one of the examples: ' + ", ".join(names))
    f = film(name)
    if not number and (OPEN / name).exists():
        return whole(name, f)
    if not number or not 1 <= number <= len(f["scenes"]):
        raise Stop(f"{name} has {len(f['scenes'])} scenes: ./studio.cmd example {name} 4")
    s = f["scenes"][number - 1]
    say(f"{name}, scene {number}, {s['b'] - s['a']} frames. {s['about']}\n")
    rules = rules_for(f["css"], s["code"])
    if rules:
        say("The film's own looks it uses (they go into your film's <style>):\n" + "\n".join(rules) + "\n")
    say(s["code"])
    motion = motion_for(f["script"], s["code"])
    if motion:
        say("\nIts own motion, in the film's <script> (STUDIO.md shows how such a script starts):\n" + "\n".join(motion))
    clip = video(name)
    if clip:
        fps, n = f["fps"], s["b"] - s["a"]
        cells = [(still(clip, (s["a"] + n * x) / fps, 300), f"frame {round(n * x)} of {n}") for x in (0.0, 0.1, 0.22, 0.36, 0.52, 0.68, 0.84, 0.97)]
        out = PROD / "review" / f"example-{name}-{number:02d}.jpg"
        say("\nHow it looks: " + nice(sheets.page(cells, 4, out, title=f"{name}, scene {number}")))
    say("Take the way it is built. Your film needs its own subject, words and pictures.")
