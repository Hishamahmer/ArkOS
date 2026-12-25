"""Build a film's HyperFrames project from film/src/film.html, for any subject and any frame size (the kit is ../kit/open.css and open.js).
The page is written in FRAMES at 30 a second and can take its times from the voice, from the beats of a song, or from plain numbers.

usage: ./studio.cmd build     (ArkOS runs this file; the film's folder is the first argument)

THE FILM'S SETTINGS, one tag at the top of the source:
  <film accent="#ff5a1f" ground="#0c0d10" ink="#f4f3ef" captions="bold" captions-y="1240" base="edit.mp4" lead="3" />
  look="swiss"    one of the styles in kit/looks/ on top of the kit: its grounds, lettering and parts (a style's own template sets it by itself)
A SCENE:  <section class="scene" data-from="@hook"> ... </section>     (class "over": what lies under it shows through)
  data-from   "@line"  "@line:3"  "@line:3+4"   when that word is spoken (the cut falls `lead` frames after it starts)
              "#12"  "#12-2"   beat 12 of film/sound/beats.json      "end+8"  after the voice's last word      "120"  a frame
  data-f      "0-48"  exact frames, for a timing taken from another film
  data-len    how long the LAST scene lasts, in frames (over footage it may be left out: the film ends with the footage)
FOOTAGE: `studio edit` makes edit.mp4 and times its words. <film base="edit.mp4"> runs it under every scene of class "over"; data-from="@clip"
is then the frame where that clip begins, and <video data-clip="base"> shows the same footage inside a frame, a phone or a corner.
TIMES INSIDE A SCENE count from its first frame; "@line:3+2", "#12" and "end-9" work in every timed attribute.
FILES: assets/... is film/src/assets/...; any other file of the production may be named by its own path (inputs/logo.png)."""
import difflib
import json
import math
import os
import re
import shutil
import sys
from html import unescape
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.join(os.path.dirname(HERE), "kit")
SHARED = os.path.join(os.path.dirname(os.path.dirname(HERE)), "production", "collage", "kit")
ROOT = os.environ.get("ARKOS_PRODUCTION") or os.getcwd()
FPS = 30
TIMED = ("words|lines|fade|pop|wipe|move|count|draw|typeclip|type|shake|push|turn|spring|grow|stick|until|cycle|show|slam|toss|zoom|follow"
         "|enter|leave|tilt|sheen|swap|scroll|tap|press|path|dim|focus|at|boil|said|letters|blink|drop")
ENTRANCE = ("words", "letters", "drop", "stick", "slam", "show", "toss", "fade", "pop", "spring", "enter", "grow", "wipe", "draw", "typeclip", "type", "lines", "tap", "press", "shake",
            "move", "scroll", "count", "follow", "sheen", "swap")
KINDS = ("pop", "slide", "rise", "flick", "mask", "blur", "punch", "snap")
WEAK = set("a an the of in on at to for from with by and or but nor its his her their our your my is are was were be as that than into over between about so if when".split())     # a caption does not end on these
OPENS = set("on in of and or but to for from with without by at as that than what who which where when while because if so between around across through under over into onto after before until like".split())     # and it likes to begin with one of these
LIGHT, DARK = "#f4f3ef", "#15161a"                                                # lettering for a dark ground, and for a light one


def line_ids(lines):
    """The pattern for a line's name after "@". A known name wins, so that "@turn-6" is six frames before the line "turn", and not a line "turn-6"."""
    return "(" + "|".join([re.escape(k) + r"(?!\w|-[A-Za-z_])" for k in sorted(lines, key=len, reverse=True)] + [r"[\w-]+"]) + ")"


def stop(text):
    raise SystemExit(text)


def attr(tag, name):
    m = re.search(rf'\s{name}="([^"]*)"', tag)
    return m.group(1) if m else None


def put(tag, name, value):
    if attr(tag, name) is not None:
        return re.sub(rf'(\s{name}=")[^"]*(")', lambda m: m.group(1) + value + m.group(2), tag, count=1)
    return re.sub(r"\s*/?>$", lambda m: f' {name}="{value}"' + (" />" if "/" in m.group(0) else ">"), tag, count=1)


def drop(tag, name):
    return re.sub(rf'\s{name}="[^"]*"', "", tag)


def light(colour):
    """The relative luminance of #rrggbb, 0 to 1."""
    h = colour.lstrip("#")
    h = "".join(c * 2 for c in h) if len(h) == 3 else h
    try:
        c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    except ValueError:
        return 0.5
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def painted(style):
    """How light a box's own background is (0 to 1), when its style gives it in plain colours; None when it doesn't."""
    m = re.search(r"(?<![\w-])background(?:-color|-image)?\s*:\s*([^;]+)", style or "")
    c = re.findall(r"#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F])", m.group(1)) if m and "url(" not in m.group(1) else []
    return sum(map(light, c)) / len(c) if c else None


SPAN = {"move": (2, 3), "count": (2, 3), "zoom": (2, 3), "tilt": (4, 5)}             # where a timed attribute names its first and its last frame


def begins(name, value):
    """The frame of its scene on which a timed attribute starts to do something."""
    if value.split()[:1] == ["every"]:
        return 0.0
    n = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", value)]
    k = 2 if name in ("move", "count") else 1 if name in ("follow", "scroll") else 4 if name in ("tilt", "turn") else 0
    return n[k] if len(n) > k else n[0] if n and k == 0 else 0.0



def moves(t, frames):
    """What each move of an element changes: [(size, place, turn, light or focus; from this frame; to that one; the value before; the value after; the move)]."""
    out = []

    def n(name, *usual):
        bits, v = (attr(t, "data-" + name) or "").split(), []
        for k, u in enumerate(usual):
            try:
                v.append(float(bits[k]))
            except (IndexError, ValueError):
                v.append(u)
        return v

    def has(name):
        return attr(t, "data-" + name) is not None

    def add(kind, a, b, before, after, move):
        out.append((kind, a, b, before, after, move))
    if has("enter"):
        f, k, dx, dy, s, r, blur = n("enter", 0, 20, 0, 0, 1, 0, 0)
        add("place", f, f + k, (dx, dy), (0, 0), "enter")
        add("size", f, f + k, s, 1, "enter")
        add("turn", f, f + k, r, 0, "enter")
        if f > 0:
            add("light", f, f + min(6, k), 0, 1, "enter")
        if blur:
            add("focus", f, f + k * 0.6, blur, 0, "enter")
    if has("leave"):
        f, k, dx, dy, s, r = n("leave", 0, 9, 0, 0, 1, 0)
        add("place", f, f + k, (0, 0), (dx, dy), "leave")
        add("size", f, f + k, 1, s, "leave")
        add("turn", f, f + k, 0, r, "leave")
        add("light", f + k - 4, f + k, 1, 0, "leave")
    if has("drop"):
        f, k, px = n("drop", 0, 8, 900)
        add("place", f, f + k, (0, -px), (0, 0), "drop")
        add("size", f + k, f + k + 20, 1, 1, "drop")
        if f > 0:
            add("light", f, f, 0, 1, "drop")
    if has("slam"):
        f, s, k, r = n("slam", 0, 2.2, 5, 0)
        add("size", f, f + k + 7, s, 1, "slam")
        add("turn", f, f + k, r, 0, "slam")
        add("light", f, f, 0, 1, "slam")
    if has("stick"):
        f, r = n("stick", 0, -6)
        add("size", f, f + 8, 1.22, 1, "stick")
        add("turn", f, f + 8, r, 0, "stick")
        add("light", f, f, 0, 1, "stick")
    if has("spring"):
        f, dx, dy, k = n("spring", 0, 0, 0, 16)
        add("place", f, f + k, (dx, dy), (0, 0), "spring")
        if f > 0:
            add("light", f, f + 3, 0, 1, "spring")
    if has("toss"):
        f, k, dx, dy, _, r = n("toss", 0, 14, 0, 0, 0, 0)
        add("place", f, f + k, (0, 0), (dx, dy), "toss")
        if r:
            add("turn", f, f + k, 0, r, "toss")
    if has("pop"):
        f, k = n("pop", 0, 12)
        add("size", f, f + k, 0.92, 1, "pop")
        add("light", f, f + min(k, 7), 0, 1, "pop")
    if has("fade"):
        f, k = n("fade", 0, 7)
        add("light", f, f + k, 0, 1, "fade")
    if has("show"):
        f = n("show", 0)[0]
        add("light", f, f, 0, 1, "show")
    if has("dim"):
        f, k, o = n("dim", 0, 10, 0.3)
        add("light", f, f + k, 1, o, "dim")
    if has("focus"):
        f, k, p0, p1 = n("focus", 0, 14, 0, 0)
        add("focus", f, f + k, p0, p1, "focus")
    if has("grow"):
        f, k = n("grow", 0, 14)
        add("size", f, f + k, 0, 1, "grow")
    if has("path"):
        points = [[float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", one)][:3] for one in attr(t, "data-path").split("|")]
        points = [p for p in points if len(p) == 3]
        if points:
            add("place", points[0][0], points[-1][0], tuple(points[0][1:]), tuple(points[-1][1:]), "path")
    if has("follow"):
        add("place", 0, frames, None, None, "follow")
    if has("move"):
        dx, dy, f0, f1 = n("move", 0, 0, 0, frames)
        add("place", f0, f1, (0, 0), (dx, dy), "move")
    if has("turn"):
        bits = attr(t, "data-turn").split()
        r0, r1, k = n("turn", 0, 0, 40)
        f = float(bits[4]) if len(bits) > 4 and re.fullmatch(r"-?[\d.]+", bits[4]) else 0
        add("turn", f, f + k, r0, r1, "turn")
    if has("scroll"):
        flicks = [[float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", one)] for one in attr(t, "data-scroll").split(";")]
        flicks = [x for x in flicks if len(x) >= 3]
        if flicks:
            add("place", flicks[0][1], flicks[-1][2], (0, 0), (0, -sum(x[0] for x in flicks)), "scroll")
    if has("press"):
        f = n("press", 0)[0]
        add("size", f, f + 12, 1, 1, "press")
    if has("shake"):
        f, k = n("shake", 0, 14)
        add("place", f, f + k, (0, 0), (0, 0), "shake")
    if has("zoom"):
        s0, s1, f0, f1 = n("zoom", 1, 1, 0, frames)
        add("size", f0, f1, s0, s1, "zoom")
    if has("boil"):
        add("place", 0, frames, None, None, "boil")
        add("turn", 0, frames, None, None, "boil")
    if has("breathe"):
        late = max([m[2] for m in out if m[0] == "size" and m[5] in ("enter", "pop", "stick", "drop", "slam")] or [0])      # the kit lets it land first
        add("size", late, frames, 1, 1, "breathe")
    return out


def fight(a, b):
    """Do two moves want the same thing at once, or does the second start from somewhere else than where the first one left it?"""
    if a[1] > b[1]:
        a, b = b, a
    if min(a[2], b[2]) - max(a[1], b[1]) > 0.01:
        return True
    if a[4] is None or b[3] is None:
        return True
    was, now = (a[4], b[3]) if isinstance(a[4], tuple) else ((a[4],), (b[3],))
    room = {"size": 0.012, "place": 2.5, "turn": 0.6, "light": 0.06, "focus": 0.6}[a[0]]
    return any(abs(x - y) > room for x, y in zip(was, now))


def shared_out(words, most, room):
    """One phrase as captions of about the same length: as few as fit, no short word left alone at the end, no break after "the" or "of"."""
    size, n = [len(w["w"]) for w in words], len(words)
    best = [(0, 0.0, [])]
    for j in range(1, n + 1):
        ways = []
        for i in range(max(0, j - most), j):
            wide = sum(size[i:j]) + j - i - 1
            if wide > room and j - i > 1:
                continue
            weak = (j < n and words[j - 1]["w"].lower() in WEAK) - 0.55 * (i > 0 and words[i]["w"].lower() in OPENS)
            alone = j - i == 1 and n > 1 and wide < 8
            count, cost, cuts = best[i]
            ways.append((count + 1, cost + wide * wide / room + 0.45 * room * weak + 0.3 * room * alone, cuts + [(i, j)]))
        best.append(min(ways, key=lambda w: w[:2]))
    return [words[i:j] for i, j in best[n][2]]


def plain_words(text):
    return [w for w in (re.sub(r"[^\w]+", "", x).lower() for x in text.split()) if w]


def lettered(words, shown):
    """The share of a caption's words that the scene letters itself, counted in runs: one word they happen to share is not the same line."""
    n, hit = len(words), [False] * len(words)
    for i in range(n):
        for j in range(n, i if n == 1 else i + 1, -1):
            if any(shown[k:k + j - i] == words[i:j] for k in range(len(shown) - (j - i) + 1)):
                hit[i:j] = [True] * (j - i)
                break
    return sum(hit) / max(1, n)


class Placed(HTMLParser):
    """The pictures of a scene that lie straight on its frame (in a layer, or in nothing), with their classes and their style."""
    VOID = {"img", "br", "hr", "input", "source", "path", "circle", "line", "rect"}

    def __init__(self, inner):
        super().__init__(convert_charrefs=True)
        self.above, self.moves, self.pictures = [], [], []
        self.feed(inner)

    @staticmethod
    def moved(d):
        try:
            return tuple(float(v) for v in d.get("data-move", "").split()[:2]) or (0.0, 0.0)
        except ValueError:
            return 0.0, 0.0

    def handle_starttag(self, tag, attrs):
        d = {k: v or "" for k, v in attrs}
        cls = set(d.get("class", "").split())
        if tag == "img" and cls & {"o-thing", "o-photo"} and not any(self.above):
            far = [m for m in self.moves + [self.moved(d)] if len(m) == 2]
            self.pictures.append((d.get("src", ""), cls, d.get("style", ""), (sum(m[0] for m in far), sum(m[1] for m in far))))
        if tag not in self.VOID:
            held = not cls & {"sz-layer", "layer"} or re.search(r"(?<![\w-])(?:left|top|width|scale|rotate)\s*:", d.get("style", ""))      # a frame, a phone, a card: the picture's place is counted from that
            self.above.append(bool(held and (cls or d.get("style"))))
            self.moves.append(self.moved(d))

    def handle_endtag(self, tag):
        if self.above and tag not in self.VOID:
            self.above.pop()
            self.moves.pop()


class Film:
    def __init__(self, folder):
        self.folder = folder
        self.src = open(os.path.join(folder, "src", "film.html"), encoding="utf-8-sig").read()
        self.hf = os.path.join(folder, "hf")
        self.w, self.h = [int(v) for v in (os.environ.get("ARKOS_SIZE") or "1080x1920").split("x")]
        self.lines, self.voice_end, self.footage = {}, None, None
        path = os.path.join(folder, "voice", "lines.json")
        if os.path.exists(path):
            d = json.load(open(path, encoding="utf-8"))
            self.lines, self.voice_end = {ln["id"]: ln for ln in d["lines"]}, d["voice_end_frame"]
            self.footage = d.get("film_frames")
        self.ID = line_ids(self.lines)
        self.TOKEN = re.compile("@" + self.ID + r"(?::(\d+))?([+-]\d+)?|(?<![\w&])#(\d+)([+-]\d+)?|\bend\b([+-]\d+)?")
        path = os.path.join(folder, "sound", "beats.json")
        self.beats = json.load(open(path, encoding="utf-8")).get("frames", []) if os.path.exists(path) else []
        self.opts = {}
        plain = re.sub(r"<!--.*?-->", "", self.src, flags=re.S)
        plain = re.sub(r'(\sdata-push=")([^"]*)(")', lambda x: x.group(1) + x.group(2).replace("&gt;", "~").replace(">", "~") + x.group(3), plain)      # a ">" would end the tag
        self.src = plain
        m = re.search(r"<film\b([^>]*?)/?>(?:\s*</film>)?", plain)
        if m:
            self.opts = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1)))
            self.src = plain.replace(m.group(0), "", 1)
        self.look, self.tones = self.style_sheet(self.opts.get("look", os.environ.get("ARKOS_LOOK", "")))
        self.lead = int(self.opts.get("lead", 3))
        self.cues, self.copied, self.count, self.notes, self.pale, self.sides = [{"f": 0, "kind": "start", "id": "start"}], {}, 0, [], [], {}
        self.dark = light(self.opts.get("ground", "#0c0d10")) < 0.25
        js = open(os.path.join(KIT, "open.js"), encoding="utf-8").read()
        self.known = set(re.findall(r"data-[a-z0-9-]+", js)) | {f"data-{n}" for n in (
            "f", "from", "len", "live", "live-style", "cut", "nocaps", "nocap", "clip", "at", "sfx", "behind", "layout-ignore", "wobble", "id", "name", "w", "e", "a", "b", *TIMED.split("|"))}

    def style_sheet(self, name):
        """A style's own sheet. Its first line says what the film's settings are when the page doesn't, and which of its grounds are dark."""
        if not name or name == "none":
            return "", {}
        path = os.path.join(KIT, "looks", re.sub(r"[^a-z0-9-]", "", name) + ".css")
        if not os.path.exists(path):
            stop(f'look="{name}": the kit has ' + ", ".join(sorted(f[:-4] for f in os.listdir(os.path.join(KIT, "looks")) if f.endswith(".css"))) + ".")
        text = open(path, encoding="utf-8").read()
        head = json.loads(re.match(r"/\*\s*look\s*(\{.*?\})\s*\*/", text, re.S).group(1))
        self.opts = {**head.get("film", {}), **self.opts}
        return text, head.get("grounds", {})

    # ---- times
    def word(self, line, k):
        if line not in self.lines:
            stop(f'The page names the line "{line}", but the voice has no such line. It has: {", ".join(self.lines) or "none yet (run studio voice, or studio edit for footage)"}.')
        ws = self.lines[line]["words"]
        if not ws and k == 0:                                                     # a clip in which nobody speaks: its first frame
            return self.lines[line]["f0"]
        if not 0 <= k < len(ws):
            stop(f'The line "{line}" has {len(ws)} words (0 to {len(ws) - 1}); word {k} was asked for.')
        return ws[k]["f"]

    def beat(self, k):
        if not 0 <= k < len(self.beats):
            stop(f"#{k} is not a beat: " + (f"the song has {len(self.beats)} (0 to {len(self.beats) - 1})." if self.beats else "there is no film/sound/beats.json yet (run studio beats <the song>)."))
        return self.beats[k]

    def resolve(self, value, a, b):
        def one(m):
            if m.group(1):
                return str(self.word(m.group(1), int(m.group(2) or 0)) - a + int(m.group(3) or 0))
            if m.group(4):
                return str(self.beat(int(m.group(4))) - a + int(m.group(5) or 0))
            return str(b - a + int(m.group(6) or 0))
        return self.TOKEN.sub(one, value)

    def words(self, value, a, b):
        m = re.fullmatch(r"\s*@" + self.ID + r"(?::(\d+)(?:-(\d+))?)?\s*([+-]\d+)?\s*([a-z]+)?\s*", value)
        if not m:
            return self.resolve(value, a, b)
        n = len(self.lines[m.group(1)]["words"]) if m.group(1) in self.lines else 0
        k0 = int(m.group(2) or 0)
        k1 = int(m.group(3)) + 1 if m.group(3) else n
        fs = [max(0, self.word(m.group(1), k) - a + int(m.group(4) or 0)) for k in range(k0, min(k1, max(n, k0 + 1)))]
        return ",".join(map(str, fs)) + ("," if len(fs) == 1 else "") + " " + (m.group(5) or "pop")

    # ---- files
    def file(self, name, kind="picture"):
        """Where a file named in the page lies in the built project. Files outside film/src/assets are copied in."""
        if re.match(r"(?:data:|https?:|#)", name):
            if name.startswith("http"):
                stop(f"{name} is on the web. Put the file into the production first.")
            return name
        clean = name.split("?")[0]
        if clean.startswith("assets/kit/"):
            return clean
        tries = [clean] if clean.startswith("assets/") else [f"assets/live/{clean}", f"assets/{clean}"] if kind == "clip" else [f"assets/{clean}"]
        for t in tries:
            if os.path.isfile(os.path.join(self.folder, "src", t)):
                return t
        own = os.path.realpath(os.path.join(ROOT, clean))
        if os.path.isfile(own) and own.startswith(os.path.realpath(ROOT) + os.sep):
            to = "assets/in/" + re.sub(r"[^\w.-]+", "-", clean)
            self.copied[to] = own
            return to
        near = os.path.join(self.folder, "src", os.path.dirname(tries[0]))
        there = sorted(os.listdir(near))[:14] if os.path.isdir(near) else []
        stop(f"The page uses {name}, which doesn't exist." + (f" {os.path.relpath(near, ROOT).replace(os.sep, '/')}/ has: {', '.join(there)}" if there else ""))

    def shape(self, name):
        """width / height of a picture of the page, or None: written into the page, so that its place is known before the picture has loaded."""
        path = self.copied.get(name) or os.path.join(self.folder, "src", *name.split("/"))
        try:
            from PIL import Image
            with Image.open(path) as im:
                turned = im.getexif().get(274, 1) >= 5
                return f"{im.height} / {im.width}" if turned else f"{im.width} / {im.height}"
        except Exception:
            return None

    def smaller(self, name, style):
        """A picture shown much smaller than it is gets a copy of about twice the shown size: a browser that shrinks it five times over leaves it rough and flickering."""
        shown = re.search(r"(?<![\w-])width\s*:\s*([\d.]+)px", style)
        path = self.copied.get(name) or os.path.join(self.folder, "src", *name.split("/"))
        if not shown or not name.lower().endswith((".png", ".jpg", ".jpeg", ".webp")) or not os.path.isfile(path):
            return name
        want = max(64, math.ceil(float(shown.group(1)) * 2 / 40) * 40)
        try:
            from PIL import Image
            with Image.open(path) as im:
                if im.width < want * 1.35 or im.getexif().get(274, 1) >= 5:
                    return name
                stem, end = os.path.splitext(os.path.basename(name))
                to = f"assets/small/{re.sub(r'[^A-Za-z0-9_-]+', '-', os.path.dirname(name).replace('assets/', ''))}-{stem}-{want}{end}"
                q = os.path.join(self.hf, *to.split("/"))
                if not os.path.exists(q) or os.path.getmtime(q) < os.path.getmtime(path):
                    os.makedirs(os.path.dirname(q), exist_ok=True)
                    im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
                    size = (want, max(1, round(im.height * want / im.width)))
                    if im.mode == "RGBA":                                          # shrink colour and opacity together, or the edges turn dark
                        im = im.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")
                    else:
                        im = im.resize(size, Image.LANCZOS)
                    im.save(q, **({} if end.lower() == ".png" else {"quality": 95}))
                return to
        except Exception:
            return name

    def living(self, name):
        """A drawing three times, its lines a hair elsewhere each time: shown in turn, they live as if somebody drew it again and again."""
        import numpy as np
        from PIL import Image
        import cv2
        path = os.path.join(self.hf, *name.split("/")) if name.startswith("assets/small/") else self.copied.get(name) or os.path.join(self.folder, "src", *name.split("/"))
        stem, out = re.sub(r"[^A-Za-z0-9_-]+", "-", os.path.splitext(name.replace("assets/", "", 1))[0]), []
        px = None
        for k in range(3):
            to = f"assets/small/wob-{stem}-{k + 1}.png"
            q = os.path.join(self.hf, *to.split("/"))
            out.append(to)
            if os.path.exists(q) and os.path.getmtime(q) >= os.path.getmtime(path):
                continue
            if px is None:
                with Image.open(path) as im:
                    px = np.asarray(im.convert("RGBA").convert("RGBa"))
            h, w = px.shape[:2]
            rng, field = np.random.default_rng(11 + k), []
            for _ in range(2):
                n = cv2.GaussianBlur(rng.standard_normal((h // 4 + 1, w // 4 + 1)).astype(np.float32), (0, 0), max(3.0, w / 120))
                field.append(cv2.resize(n / max(float(n.std()), 1e-6), (w, h), interpolation=cv2.INTER_CUBIC) * w * 0.0011)
            ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
            os.makedirs(os.path.dirname(q), exist_ok=True)
            Image.fromarray(cv2.remap(px, xs + field[0], ys + field[1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT), "RGBa").convert("RGBA").save(q)
        return out

    def lit(self, t):
        """data-lit="assets/art/p/wall.jpg [0.6]": the light and the shadows in that photograph go on over the thing that lies on it or hangs in it.
        Only the light is taken: the photograph's own grain and pattern are smoothed away, its brightest places leave the thing as it is."""
        import cv2
        import numpy as np
        from PIL import Image
        bits = attr(t, "data-lit").split()
        if not bits or re.match(r"<img\b", t):
            stop('data-lit="assets/art/p/wall.jpg" goes on the box of a thing (a poster, a phone, a sheet of paper), and names the photograph that fills the frame behind it.\n  ' + t[:140])
        name, deep = self.file(bits[0]), min(0.95, max(0.05, float(bits[1]) if len(bits) > 1 else 0.6))
        path = self.copied.get(name) or os.path.join(self.folder, "src", *name.split("/"))
        to = f"assets/small/lit-{re.sub(r'[^A-Za-z0-9_-]+', '-', os.path.splitext(os.path.basename(name))[0])}-{round(deep * 100)}.jpg"
        q = os.path.join(self.hf, *to.split("/"))
        if not os.path.exists(q) or os.path.getmtime(q) < os.path.getmtime(path):
            with Image.open(path) as im:
                px = np.asarray(im.convert("RGB").resize((720, max(1, round(im.height * 720 / im.width))), Image.BOX))
            soft = cv2.GaussianBlur(cv2.medianBlur(px, 15).astype(np.float32) / 255, (0, 0), 2.2)
            see = soft @ np.array([0.2126, 0.7152, 0.0722], np.float32)
            # two kinds of places, lit and shaded: what lies between them is the light's edge, what varies inside each is the photograph's own pattern (wood, plaster)
            line = cv2.threshold((np.clip(see, 0, 1) * 255).astype(np.uint8), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[0] / 255
            low, high = see[see <= line], see[see > line]
            lo, hi = (float(np.median(low)), float(np.median(high))) if len(low) and len(high) else (0.0, 0.0)
            lo, hi = lo + 0.12 * (hi - lo), hi - 0.36 * (hi - lo)
            if hi - lo < 0.08:
                self.notes.append(f"data-lit: {bits[0]} has no clear light and shadow to pass on (its bright and dark places are too alike). Take data-lit away, or lay the thing on a photograph with sunlight in it.")
                lo, hi = -1.0, 0.0
            k = np.clip((see - lo) / (hi - lo), 0, 1)[..., None]
            k = k * k * (3 - 2 * k)
            warm = (soft[..., 0] + 0.02) / (soft[..., 2] + 0.02)
            sun = 0.0 if lo < 0 else min(1.0, max(0.0, float(np.log2(warm[k[..., 0] > 0.8].mean() / max(1e-3, warm[k[..., 0] < 0.2].mean()))) / 2))
            tone = (1 - k) * (1 - sun * np.array([0.10, 0.03, 0.0])) + k * (1 - sun * np.array([0.0, 0.035, 0.13]))
            os.makedirs(os.path.dirname(q), exist_ok=True)
            Image.fromarray((np.clip((1 - deep * (1 - k)) * tone, 0, 1) * 255 + 0.5).astype(np.uint8)).save(q, quality=93)
        return f'<i class="o-lit" data-layout-ignore><img src="{to}" alt="" data-layout-ignore></i>'

    def doodle(self, m):
        """<i class="doo sun">: the drawing of that name, from kit/doodles."""
        folder = os.path.join(KIT, "doodles")
        there = sorted(f[:-4] for f in os.listdir(folder) if f.endswith(".svg"))
        name = next((c for c in attr(m.group(1), "class").split() if c in there), None)
        if not name:
            stop(f'{m.group(1)[:100]}: there is no such drawing. There are: {", ".join(there)}. For anything else make a picture with studio art.')
        return m.group(1) + open(os.path.join(folder, name + ".svg"), encoding="utf-8").read().strip() + "</i>"

    def puffs(self, i, value):
        """The clouds of data-join="puff 26 [x y]": as many as cover the frame, first where it bursts (x, y in shares)."""
        bits = value.split()
        x0, y0 = [float(v) for v in bits[2:4]] if len(bits) > 3 else (0.5, 0.55)
        step = math.sqrt(self.w * self.h / 15)
        nx, ny = max(2, round(self.w / step)), max(2, round(self.h / step))
        size, g, out = 2.3 * max(self.w / nx, self.h / ny), 97 + i, []
        svg = open(os.path.join(KIT, "doodles", "puff.svg"), encoding="utf-8").read().strip()
        for k in range(nx * ny):
            x, y = ((k % nx) + 0.5) * self.w / nx, ((k // nx) + 0.5) * self.h / ny
            g = (g * 1103515245 + 12345) % 2147483648
            turn, late = g % 47 - 23, math.hypot(x / self.w - x0, y / self.h - y0)
            dx, dy = x - x0 * self.w, y - y0 * self.h
            out.append((late, f'<i class="doo puff" data-late="{late:.2f}" data-dx="{dx * 0.5:.0f}" data-dy="{dy * 0.5:.0f}" style="left:{x - size / 2:.0f}px;top:{y - size / 2:.0f}px;width:{size:.0f}px;rotate:{turn}deg">{svg}</i>'))
        return '<div class="o-puffs drawn" data-layout-ignore><b></b>' + "".join(t for _, t in sorted(out, key=lambda o: -o[0])) + "</div>"

    def carried_on(self, tag, inner):
        """A scene that comes or goes by a whole picture uncovers what lies beside its photograph: there the photograph goes on, mirrored, as a street would."""
        sides, back = [], {"left": "right", "right": "left", "up": "down", "down": "up"}
        for name in ("data-in", "data-out"):
            bits = (attr(tag, name) or "none").split()
            far = float(bits[1]) if len(bits) > 1 and bits[0] != "none" else 0
            if abs(far) > 0.05:
                sides.append((back[bits[0]] if (name == "data-out") == (far > 0) else bits[0]))
        if not sides:
            return inner
        place = {"left": "left:calc(-118% + 1px);scale:-1 1", "right": "left:calc(106% - 1px);scale:-1 1", "up": "top:calc(-118% + 1px);scale:1 -1", "down": "top:calc(106% - 1px);scale:1 -1"}

        def more(m):
            t, style = m.group(0), attr(m.group(0), "style") or ""
            if "o-photo" not in (attr(t, "class") or "").split() or "pan" in attr(t, "class").split() or re.search(r"(?<![\w-])(?:left|top|width|height|scale|translate|rotate|transform)\s*:", style) or re.search(rf"\sdata-(?:{TIMED}|float|breathe|sway)=", t):
                return t
            return "".join(put(drop(t, "id"), "style", f"{style.rstrip('; ')};{place[s]}".lstrip("; ")) for s in dict.fromkeys(sides)) + t      # under it: a photograph that travels reaches over them
        inner = "".join(p if k % 3 == 1 else "" if k % 3 == 2 else re.sub(r"<img\b[^>]*>", more, p)                        # pictures that take turns stay as many as they are
                        for k, p in enumerate(re.split(r"(<(\w+)\b[^>]*\sdata-swap=.*?</\2>)", inner, flags=re.S)))
        return re.sub(r'(class="[^"]*(?<![\w-])g)(?![\w-])(?! far)', r"\1 far", inner)                 # and a plain ground reaches as far

    def cut_sides(self, name, dark):
        """Where a picture's subject runs into the picture's own border: a wrist, a trouser leg, a table that ends in a straight line.
        A see-through picture is judged by what is solid there, an opaque one on a dark ground by what is light."""
        key = (name, dark)
        if key not in self.sides:
            out = set()
            try:
                import numpy as np
                from PIL import Image
                with Image.open(self.copied.get(name) or os.path.join(self.folder, "src", *name.split("/"))) as im:
                    clear = im.mode in ("RGBA", "LA") and im.getchannel("A").getextrema()[0] < 250
                    if clear or dark:
                        g, least = (im.getchannel("A"), 150) if clear else (im.convert("L"), 34)
                        w, h = g.size
                        for side, box, to in (("left", (0, 0, 3, h), (1, 200)), ("right", (w - 3, 0, w, h), (1, 200)), ("top", (0, 0, w, 3), (200, 1)), ("bottom", (0, h - 3, w, h), (200, 1))):
                            if int((np.asarray(g.crop(box).resize(to, Image.BOX)) > least).sum()) >= 8:
                                out.add(side)
            except Exception:
                pass
            self.sides[key] = out
        return self.sides[key]

    def straight_edges(self, i, tag, inner, dark):
        """A picture that is cut off straight must be cut off by the frame: its own edge may never be seen, not even while the scene grows in."""
        come = (attr(tag, "data-in") or "none").split()
        s = float(come[2]) if len(come) > 2 else 1.0
        for src, cls, style, (dx, dy) in Placed(inner).pictures:
            if cls & {"plate", "melt"} or re.search(r"mask|rotate|transform|scale", style) or "data-layout" in style:
                continue
            at = {k: float(v) for k, v in re.findall(r"(?<![\w-])(left|top|width)\s*:\s*(-?[\d.]+)px", style)}
            whole = "o-photo" in cls and not at and not cls & {"pan"}
            if whole:
                at = {"left": -0.06 * self.w, "top": -0.06 * self.h, "width": 1.12 * self.w}
                tall, sides = 1.12 * self.h, {"left", "right", "top", "bottom"}
            else:
                ratio = self.shape(src)
                if len(at) < 3 or not ratio:
                    continue
                a, b = [float(v) for v in ratio.split("/")]
                tall, sides = at["width"] * b / a, self.cut_sides(src, dark)
            ends = {"left": at["left"], "right": self.w - at["left"] - at["width"], "top": at["top"], "bottom": self.h - at["top"] - tall}      # above 0: that many px inside the frame
            name = src.split("/")[-1]
            seen = [k for k in ("left", "right", "top", "bottom") if k in sides and 6 < ends[k] < (self.w if k in ("left", "right") else self.h)]
            goes = {"left": dx, "right": -dx, "top": dy, "bottom": -dy}
            comes = [] if whole or seen else [k for k in goes if k in sides and ends[k] > -0.5 * self.h and 6 < ends[k] + goes[k] < (self.w if k in ("left", "right") else self.h)]
            if comes:
                self.notes.append(f"Scene {i + 1}: {name} is cut off straight at its {' and '.join(comes)} side, and data-move brings that edge {round(ends[comes[0]] + goes[comes[0]])} px into the frame. Move it less, place it further out, or hide the edge behind something.")
            elif seen:
                self.notes.append(f"Scene {i + 1}: {name} is cut off straight at its {' and '.join(seen)} side, and that edge lies {round(ends[seen[0]])} px inside the frame. Move or enlarge it until the frame cuts it there, or hide the edge behind something.")
            elif s < 0.99:
                late = [k for k in ("left", "right", "top", "bottom") if k in sides and ends[k] * s + (1 - s) / 2 * (self.w if k in ("left", "right") else self.h) > 6]
                if late:
                    self.notes.append(f"Scene {i + 1}: {name} fills the frame, but the scene grows in from {s:g} times its size, so the picture's {' and '.join(late)} edge is seen on the first frames. "
                                      + ("Give it class plate or melt (its edges fade into the black)" if dark and "o-photo" not in cls else "Bring the scene in with a slide or a cut") + ", or let the scene start larger than 1.")

    def matched(self, i, tag, inner):
        """data-match="#from #to 16": a cut on a shape needs both things, one in the picture before and one in this one."""
        bits = attr(tag, "data-match").split()
        how = 'data-match="#thing-before #thing-here 16" (add " camera" to move the whole picture with it)'
        if i == 0 or len(bits) < 2 or not all(re.fullmatch(r"#[A-Za-z][\w-]*", x) for x in bits[:2]):
            stop(f'Scene {i + 1}: data-match="{" ".join(bits)}" is not understood. Write {how}.')
        for one, where, text in ((bits[0], f"the scene before (scene {i})", self.found[i - 1].group(2)), (bits[1], "this scene", inner)):
            if not re.search(rf'\sid="{re.escape(one[1:])}"', text):
                stop(f'Scene {i + 1}: data-match names {one}, but nothing in {where} has id="{one[1:]}".')
        if attr(tag, "data-in") or attr(tag, "data-join"):
            stop(f"Scene {i + 1}: data-match is the way this picture arrives; take data-in and data-join away.")
        there = re.search(rf'<[^>]*\sid="{re.escape(bits[1][1:])}"[^>]*>', inner).group(0)
        late = [n for n in ("stick", "slam", "show", "toss", "fade", "pop", "spring", "enter", "wipe", "grow") if attr(there, f"data-{n}") and not (n in ("show", "enter") and begins(n, attr(there, f"data-{n}")) == 0)]
        if late:
            stop(f'Scene {i + 1}: {bits[1]} has to be there on the first frame, where the cut matches it: take data-{late[0]} away from it.')
        return "camera" in bits

    def together(self, i, t, frames):
        """A thing may come in, be zoomed, breathe and boil at once. Where two of its moves want the same size, place or turn at the same time, the kit adds them up (data-adds)."""
        kept, adds = {}, False
        for m in sorted(moves(t, frames), key=lambda m: m[1]):
            others = kept.setdefault(m[0], [])
            clash = next((x for x in others if fight(x, m)), None)
            others.append(m)
            if clash is None:
                continue
            if m[0] in ("light", "focus"):
                stop(f"Scene {i + 1}: data-{clash[5]} and data-{m[5]} of one thing both change {'how strongly it shows' if m[0] == 'light' else 'how sharp it is'}, and it would jump: put one of them on an element around it.\n  {t[:160]}")
            adds = True
        return put(t, "data-adds", "1") if adds else t

    # ---- scenes
    def plan(self):
        self.found = list(re.finditer(r'(<section\b[^>]*\bclass="[^"]*(?<![\w-])scene(?![\w-])[^"]*"[^>]*>)(.*?)(</section>)', self.body, re.S))
        if not self.found:
            stop('There is no <section class="scene"> in film/src/film.html.')
        starts, ends, lens = [], [], []
        for m in self.found:
            tag = m.group(1)
            f, frm, ln = attr(tag, "data-f"), attr(tag, "data-from"), attr(tag, "data-len")
            if f:
                a, b = [int(v) for v in f.split("-")]
                starts.append(a), ends.append(b), lens.append(None)
                continue
            if frm is None:
                stop("A scene has neither data-from nor data-f: " + tag[:110])
            t = re.fullmatch(r"\s*(?:@" + self.ID + r"(?::(\d+))?|(end)|#(\d+)|(\d+))\s*([+-]\s*\d+)?\s*", frm)
            if not t:
                stop(f'data-from="{frm}" is not understood.')
            off = int(t.group(6).replace(" ", "")) if t.group(6) else 0
            if t.group(1):
                w = self.word(t.group(1), int(t.group(2) or 0))
                cut = self.lines[t.group(1)].get("cut") if t.group(2) is None else None
                a = 0 if not starts else cut + off if cut is not None else w + self.lead + off      # footage: the page cuts where the clip cuts
            elif t.group(3):
                if self.voice_end is None:
                    stop('data-from="end" needs a voice (film/voice/lines.json).')
                a = self.voice_end + off
            elif t.group(4):
                a = self.beat(int(t.group(4))) + off if starts else 0
            else:
                a = int(t.group(5)) + off
            starts.append(a), ends.append(None), lens.append(int(ln) if ln else None)
        self.scenes = []
        for i, a in enumerate(starts):
            b = ends[i] if ends[i] is not None else starts[i + 1] if i + 1 < len(starts) else a + lens[i] if lens[i] else self.footage if self.opts.get("base") else None
            if b is None:
                stop('The last scene needs data-len="60": how many frames it lasts.')
            if self.opts.get("base") and self.footage and b > self.footage + 1 and "over" in attr(self.found[i].group(1), "class").split() and not attr(self.found[i].group(1), "data-live"):
                stop(f"Scene {i + 1} ({a}-{b}) lies over the footage, but the footage ends at frame {self.footage}. Give that scene its own ground (class \"scene\"), or end the film there.")
            self.scenes.append((a, b))
        if self.scenes[0][0] != 0:
            stop("The first scene must start at frame 0.")
        for i, (a, b) in enumerate(self.scenes):
            if b - a < 5:
                stop(f"Scene {i + 1} ({a}-{b}) is only {b - a} frames long: scenes must follow each other, each later than the one before.")
            if i and a != self.scenes[i - 1][1]:
                stop(f"Scene {i + 1} starts at frame {a}, but the one before it ends at {self.scenes[i - 1][1]}.")
        self.card = lens[-1] is not None
        self.last = self.scenes[-1][1]
        self.held = [0] * len(self.scenes)
        for i, m in enumerate(self.found[1:], 1):
            j = attr(m.group(1), "data-join")
            if j:
                bits = j.split()
                if not re.fullmatch(r"dissolve|flash|iris|puff|(?:wipe|slide)-(?:left|right|up|down)", bits[0]):
                    stop(f'data-join="{j}" is not a join. There are: dissolve, flash, iris, puff, wipe-left/right/up/down, slide-left/right/up/down.')
                n = int(float(bits[1])) if len(bits) > 1 else 12
                if bits[0] != "flash":
                    self.held[i - 1] = min(n + 1, self.scenes[i][1] - self.scenes[i][0])
            come = (attr(m.group(1), "data-in") or "none").split()
            if come[0] in ("left", "right", "up", "down") and len(come) > 1 and float(come[1]) > 0 and not self.held[i - 1]:
                self.held[i - 1] = min(16, self.scenes[i][1] - self.scenes[i][0])          # what the arriving picture doesn't cover yet is the one before it

    def last_frame(self, b, tag, a):
        """A <video> that stands on the last frame of the clip that ends at frame b, for the frames in which the next scene arrives over it."""
        ln = next((x for x in self.lines.values() if x.get("cut") is not None and x["f0"] < b <= x["f1"]), None)
        i = next(k for k, s in enumerate(self.scenes) if s[0] == a)
        if not ln:
            return ""
        self.count += 1
        return (f'{tag} id="v{self.count}" src="{self.file(f"edit-{ln["id"]}.mp4", "clip")}" muted playsinline data-media-start="{(b - ln["f0"] - 1) / FPS:.6f}" data-playback-rate="0.1" '
                f'data-hf-media-start-basis="global" data-f="{b}-{b + self.held[i]}">')

    def ink(self, tag, inner, cls):
        """The colour of a scene's lettering: what reads on its own ground, not on the film's."""
        own = self.opts.get("ink")
        g = re.search(r'<[^>]*class="[^"]*(?<![\w-])g-(' + "|".join(["night", "ink", "soft", "paper", "white", "flat", "studio", *map(re.escape, self.tones)]) + r')(?![\w-])[^"]*"[^>]*>', inner)
        plain = painted(attr(g.group(0), "style") if g else attr(tag, "style"))
        if plain is not None:
            dark = plain < 0.34                                                    # the ground was given a colour of its own
        elif g and g.group(1) in self.tones:
            dark = self.tones[g.group(1)] == "dark"
        elif g:
            tone = re.search(r"--tone:\s*(#[0-9a-fA-F]{3,6})", g.group(0) + tag)
            dark = g.group(1) in ("night", "ink") or (g.group(1) in ("flat", "studio") and light(tone.group(1) if tone else self.opts.get("accent", "#ff5a1f")) < 0.34)
        elif "over" in cls or re.search(r'class="[^"]*o-photo', inner):
            dark = True                                                            # footage and photographs: light lettering, with a shade under it
        else:
            dark = self.dark
        self.pale.append(not dark)
        colour = own if own and dark == self.dark else LIGHT if dark else DARK
        return put(tag, "style", f"--ink:{colour};color:{colour};" + (attr(tag, "style") or ""))

    def push(self, value, frames, i):
        """"1.08" (to that size over the whole scene), "1.1 1" or "1.1 1 0.5 0.4" (from, to, and the point it aims at), or "size f0 f1 [ox oy ease]".
        After a ";" the same push goes on: "1~1.6 26 46 0.5 0.4 power3.inOut; 1.68 46 end" (size, from, to, ease), about the same point."""
        value, *more = [v.strip() for v in value.split(";") if v.strip()]
        for v in more:
            if not re.fullmatch(r"[\d.]+ -?[\d.]+ -?[\d.]+( [\w.()]+)?", v) or not 0.3 <= float(v.split()[0]) <= 9 or float(v.split()[2]) <= float(v.split()[1]):
                stop(f'Scene {i + 1}: data-push="…; {v}" is not understood. After the ";" come the size it goes on to, and from which frame to which: "1~1.6 26 46 0.5 0.4 power3.inOut; 1.68 46 end".')
        bits = value.split()
        try:
            n = [float(x) for x in bits[:5] if re.fullmatch(r"-?[\d.]+", x)]
            if len(n) in (2, 4) and 0.3 <= min(n[:2]) and max(n[:2]) < 4 and all(0 <= v <= 1 for v in n[2:]):      # two sizes, and where they aim
                bits = [f"{n[0]:g}~{n[1]:g}", "0", str(frames), *map(str, n[2:]), *[x for x in bits if not re.fullmatch(r"-?[\d.]+", x)]]
            elif len(n) == 1 and "~" not in value:
                bits = [bits[0], "0", str(frames)]
            elif "~" in bits[0] and len(bits) == 1:
                bits += ["0", str(frames)]
            sizes = [float(x) for x in bits[0].split("~")]
            if not all(0.3 <= s <= 9 for s in sizes) or float(bits[2]) <= float(bits[1]):
                raise ValueError
        except (ValueError, IndexError):
            stop(f'Scene {i + 1}: data-push="{value}" is not understood. Write the size it grows to, for example "1.08"; from, to and the point it aims at: "1 1.08 0.5 0.4"; or size and frames: "1.08 0 end 0.5 0.4".')
        return "; ".join([" ".join(bits), *more])

    def scene(self, i):
        m, (a, b) = self.found[i], self.scenes[i]
        tag, inner = m.group(1), m.group(2)
        for name, wide in (("data-in", 1), ("data-out", 1)):
            bits = (attr(tag, name) or "none").split()
            if bits[0] not in ("left", "right", "up", "down", "none"):
                stop(f'{name}="{" ".join(bits)}": the direction is left, right, up, down or none.')
            if len(bits) > 1 and abs(float(bits[1])) > 3:
                stop(f'{name}="{" ".join(bits)}": the second number is the distance in whole pictures (1 = one frame away), then the size it starts from, then how many frames it takes. For example {name}="{bits[0]} 1 1 14".')
        sid = attr(tag, "id") or f"s{i + 1}"
        cls = [c for c in attr(tag, "class").split() if c != "scene"]
        base = self.opts.get("base")
        joined = bool(base and "over" in cls and not attr(tag, "data-live"))
        live = attr(tag, "data-live") or (f"{base} {a / FPS:.6f}" if base and "over" in cls else None)
        for name in ("data-f", "data-from", "data-len", "data-live", "class"):
            tag = drop(tag, name)
        tag = re.sub(r'(\sdata-(?:in|push|out|punch|bump|jolt|join)=")([^"]*)(")', lambda x: x.group(1) + self.resolve(x.group(2), a, b) + x.group(3), tag)
        if attr(tag, "data-push"):
            tag = put(tag, "data-push", self.push(attr(tag, "data-push"), b - a, i))
        if attr(tag, "data-match") is not None and self.matched(i, tag, inner):
            inner = re.sub(r'(class="[^"]*(?<![\w-])g)(?![\w-])', r"\1 far", inner)      # the whole picture may start small: its ground must reach further
        for one in (attr(tag, "data-jolt") or "").split(";"):
            if one.split():
                self.cues.append({"f": round(a + float(one.split()[0])), "kind": "slam", "id": sid + "-jolt"})
        for one in (attr(tag, "data-punch") or "").split(";"):
            if len(one.split()) >= 2:
                self.cues.append({"f": round(a + float(one.split()[0])), "kind": "soft", "id": sid + "-punch"})
        if i:
            kind = attr(tag, "data-cut") or ("none" if self.card and i == len(self.scenes) - 1 else "cut")
            if kind != "none":
                self.cues.append({"f": a, "kind": "cut" if kind == "hit" else kind, "id": sid})
            if self.card and i == len(self.scenes) - 1:
                self.cues.append({"f": a, "kind": "endcard", "id": sid})
        clips = []
        inner = re.sub(r'(<i\b[^>]*\bclass="[^"]*(?<![\w-])doo(?![\w-])[^"]*"[^>]*>)\s*</i>', self.doodle, inner)

        def element(e):
            t, after = e.group(0), ""
            name = re.match(r"<([\w-]+)", t).group(1).lower()
            strange = [n for n in re.findall(r"\s(data-[a-z0-9-]+)", t) if n not in self.known and not n.startswith(("data-hf-", "data-layout-allow-"))]
            if strange:
                near = difflib.get_close_matches(strange[0], sorted(self.known), 3, 0.5)
                stop(f"{strange[0]} does nothing: the kit has no such attribute." + (f" Did you mean {' or '.join(near)}?" if near else "") + f"\n  {t[:140]}")
            w = attr(t, "data-words")
            if w:
                w = self.words(w, a, b)
                kind = w.split()[-1]
                if re.search(r"[a-z]", kind) and kind not in KINDS:
                    stop(f'data-words="{attr(t, "data-words")}": words can come as {", ".join(KINDS)}.')
                t = put(t, "data-words", w)
            t = re.sub(rf'(\sdata-(?:{TIMED})=")([^"]*)(")', lambda x: x.group(1) + (self.resolve(x.group(2), a, b) if re.search(r"[@#]|end", x.group(2)) else x.group(2)) + x.group(3), t)
            for n, (x, y) in SPAN.items():
                v = (attr(t, f"data-{n}") or "").split()
                if len(v) > y and all(re.fullmatch(r"-?[\d.]+", v[k]) for k in (x, y)) and float(v[y]) <= float(v[x]):
                    stop(f'Scene {i + 1}: data-{n}="{attr(t, f"data-{n}")}" would run from frame {v[x]} to frame {v[y]}. These two numbers are its first and its last frame, not a start and a length.')
            if name == "u" and ".lyrics" in (self.look or ""):
                t = t[:-1].rstrip("/ ") + " data-layout-ignore>"                       # a song's line, dim under its lit copy
            if "o-screen" in (attr(t, "class") or "").split() and painted(attr(t, "style")) is not None and not re.search(r"(?<![\w-])color\s*:", attr(t, "style")):
                t = put(t, "style", f"color:{LIGHT if painted(attr(t, 'style')) < 0.34 else DARK};" + attr(t, "style"))
            clip = attr(t, "data-clip")
            if name == "video":
                clip = clip or attr(t, "src")
                if not clip:
                    stop("A <video> needs data-clip=\"file.mp4 [seconds into the clip] [speed]\".")
                bits = clip.split()
                self.count += 1
                number = self.count
                if bits[0] == "base":                                             # the film's own footage, running on inside a frame, a phone, a corner
                    if not self.opts.get("base"):
                        stop('data-clip="base" needs <film base="edit.mp4">.')
                    late = float((attr(t, "data-at") or "0").split()[0])
                    bits = [self.opts["base"], f"{(a + late) / FPS + (float(bits[1]) if len(bits) > 1 else 0):.6f}"]
                f0, f1 = [float(v) for v in (attr(t, "data-at") or f"0 {b - a}").split()[:2]] if attr(t, "data-at") else (0, b - a + self.held[i])
                if attr(t, "data-at") and f1 >= b - a - 1:
                    f1 = b - a + self.held[i]                                     # to the end of the scene means: until the next picture has covered it
                for n in ("data-clip", "src", "data-at", "id", "data-start", "data-duration"):
                    t = drop(t, n)
                t = re.sub(r"\s(?:muted|playsinline|autoplay|loop|controls)(?=[\s>])", "", t)
                still = ""
                if clip.split()[0] == "base" and self.held[i] and not attr(t, "data-at"):
                    f1 = b - a                                                    # under the next picture's arrival the clip stands on its last frame: the joined footage would run on into the next clip
                    still = self.last_frame(b, t[:-1].rstrip("/ "), a)
                extra = (f' data-media-start="{float(bits[1]):.6f}"' if len(bits) > 1 and float(bits[1]) else "") + (f' data-playback-rate="{float(bits[2]):g}"' if len(bits) > 2 and float(bits[2]) != 1 else "")
                clips.append(1)
                return t[:-1].rstrip("/ ") + f' id="v{number}" src="{self.file(bits[0], "clip")}" muted playsinline{extra} data-hf-media-start-basis="global" data-f="{a + round(f0)}-{a + round(f1)}">' + (f"</video>{still}" if still else "")
            if name == "img":
                s = attr(t, "src")
                if not s:
                    stop("An <img> has no src: " + t[:90])
                s = self.file(s)
                t = put(t, "src", s)
                if "aspect-ratio" not in (attr(t, "style") or ""):
                    ratio = self.shape(s)
                    t = put(t, "style", f"aspect-ratio:{ratio};" + (attr(t, "style") or "")) if ratio else t
                t = put(t, "src", self.smaller(s, attr(t, "style") or ""))
                if re.search(r"\sdata-wobble\b", t):
                    three = self.living(attr(t, "src"))
                    t = re.sub(r'\sdata-wobble(?:="[^"]*")?', "", drop(drop(t, "src"), "alt"))
                    t = put(put("<div" + t[4:], "class", ((attr(t, "class") or "") + " o-wob").strip()), "data-cycle", "0 4") if attr(t, "class") else "<div class=\"o-wob\" data-cycle=\"0 4\"" + t[4:]
                    t = re.sub(r"\s*/>$", ">", t)
                    after = "".join(f'<img src="{x}">' for x in three) + "</div>"
            t = self.together(i, t, b - a)
            if attr(t, "data-lit") is not None:
                after = self.lit(t)
            style = attr(t, "style")
            if style and "url(" in style:
                t = put(t, "style", re.sub(r"url\(\s*(['\"]?)([^)'\"]+)\1\s*\)", lambda u: f"url({self.file(u.group(2))})", style.replace("&quot;", "'")))
            for n, v in re.findall(rf'\sdata-(words|{TIMED})="([^"]*)"', t):
                if n not in ("at", "until", "boil") and begins(n, v) >= b - a:
                    self.notes.append(f'Scene {i + 1} lasts {b - a} frames, but data-{n}="{v}" starts at frame {begins(n, v):g}: it is never seen.')
            c = attr(t, "class")
            has = set((c or "").split())
            if "t" in has and "left" not in has and style and re.search(r"(?<![\w-])left\s*:", style) and not re.search(r"(?<![\w-])width\s*:", style):
                t = put(t, "data-mid", "1")                                       # a centred line hangs from its middle: left is that middle
            if has & {"g", "o-photo", "g-lines", "g-dots", "o-near", "o-nearer", "giant", "slug", "boxed", "no", "furniture"} and "data-layout-ignore" not in t:
                t = t[:-1].rstrip("/ ") + " data-layout-ignore>"                  # these reach past the frame on purpose
            if "lock" in has and "data-layout-allow-overflow" not in t:
                t = t[:-1].rstrip("/ ") + " data-layout-allow-overflow>"           # its lines are shifted against each other on purpose
            if c and re.search(r"(?<![\w-])(?:layer|line)(?![\w-])", c):
                t = put(t, "class", re.sub(r"(?<![\w-])line(?![\w-])", "sz-l", re.sub(r"(?<![\w-])layer(?![\w-])", "sz-layer", c)))
            if re.search(r"\sdata-behind\b", t) or (c and re.search(r"(?<![\w-])back(?![\w-])", c)):
                t = t[:-1].rstrip("/ ") + " data-layout-ignore>"                       # lettering that stands behind the subject on purpose
            sfx = attr(t, "data-sfx")
            if sfx:
                kind, _, when = sfx.partition("@")
                first = next((begins(k, attr(t, f"data-{k}")) for k in ENTRANCE if attr(t, f"data-{k}")), 0.0)
                if attr(t, "data-drop"):
                    first += float((attr(t, "data-drop").split() + ["8"])[1])      # heard when it lands
                if when:
                    when = self.resolve(when, a, b)
                    first = first + float(when) if when[0] in "+-" else float(when)
                self.cues.append({"f": round(a + max(0, first)), "kind": kind.strip(), "id": attr(t, "id") or sid})
            return t + after
        inner = self.carried_on(tag, re.sub(r"<[a-zA-Z][^<>]*>", element, inner))
        host = ""
        if live:
            bits = live.split()
            extra = (f' data-media-start="{float(bits[1]):.6f}"' if len(bits) > 1 and float(bits[1]) else "") + (f' data-playback-rate="{float(bits[2]):g}"' if len(bits) > 2 and float(bits[2]) != 1 else "")
            look = f' style="{attr(m.group(1), "data-live-style")}"' if attr(m.group(1), "data-live-style") else ""
            host = (f'<div class="lv-host" id="lv-{sid}" data-layout-ignore><div class="o-join"><div class="lv-in"><div class="lv-push"><div class="lv-out">'
                    f'<video id="lvv-{sid}" class="lv-video" src="{self.file(bits[0], "clip")}" muted playsinline{extra}{look} data-f="{a}-{b + (0 if joined else self.held[i])}"></video>'
                    + (self.last_frame(b, f'<video class="lv-video"{look}', a) + "</video>" if joined and self.held[i] else "") + '</div></div></div></div></div>\n')
            tag = put(tag, "data-livehost", f"lv-{sid}")
            if "over" not in cls:
                cls.append("over")
        tag = self.ink(tag, inner, cls)
        self.straight_edges(i, tag, inner, not self.pale[-1])
        if self.held[i]:
            tag = put(tag, "data-held", str(self.held[i]))
        tag = put(put(tag, "id", sid), "class", " ".join(["sz-scene", *cls]))
        span = f"{a}-{b + self.held[i]}"
        tag = put(tag, "data-own" if clips else "data-f", span)
        flash = '<div class="o-flash"></div>' if (attr(tag, "data-join") or "").startswith("flash") else ""
        puffs = self.puffs(i, attr(tag, "data-join")) if (attr(tag, "data-join") or "").startswith("puff") else ""
        return f'{host}{tag}<div class="o-join"><div class="sz-in"><div class="sz-push"><div class="sz-out">{inner}</div></div></div>{flash}</div>{puffs}</section>'

    # ---- captions
    def captions(self):
        style = self.opts.get("captions", "")
        if not style or style == "none":
            return ""
        if style not in ("bold", "heavy", "clean", "box", "dark"):
            stop(f'captions="{style}" is not a caption style. There are: bold, heavy, clean, box, dark.')
        if not self.lines:
            stop("Captions need the spoken words: run studio voice, or studio edit for footage with speech.")
        most, room = ((3, 15) if style == "bold" else (2, 13) if style == "heavy" else (6, 30))
        if self.w > self.h:
            most, room = most + 2, room + 14
        ws = [w | {"line": ln["id"]} for ln in self.lines.values() for w in ln["words"]]
        ends = {id(ln["words"][-1]): ln["f1"] for ln in self.lines.values() if ln["words"]}
        phrases = []
        for i, w in enumerate(ws):
            before = ws[i - 1] if i else None
            if not before or w["f"] - before["f"] > 34 or w["line"] != before["line"] or re.search(r"[.!?,:;]$", before["w"]):
                phrases.append([])
            phrases[-1].append(w)
        groups = [g for p in phrases for g in shared_out(p, most, room)]
        hide = [self.scenes[i] for i, m in enumerate(self.found) if re.search(r"\sdata-nocaps?\b", m.group(1))]
        inline = r"</?(?:b|i|em|strong|span|mark|s|u|small|big|sup|sub)\b[^>]*>"             # letters of one word may stand in tags of their own
        shown = [[plain_words(unescape(re.sub(r"<[^>]+>", " ", re.sub(inline, gap, re.sub(r"<(style|script)\b.*?</\1>", " ", m.group(2), flags=re.S))))) for gap in ("", " ")] for m in self.found]
        twice = set()
        rows = []
        for g, group in enumerate(groups):
            a = max(0, group[0]["f"] - 1)
            stop_at = groups[g + 1][0]["f"] - 1 if g + 1 < len(groups) else self.voice_end + 12
            b = min(stop_at, group[-1]["f"] + 26, self.last)
            if b - a < 2 or any(x <= a < y for x, y in hide):
                continue
            b = min([b, *[x for x, y in hide if a < x < b]])
            home = next((k for k, (x, y) in enumerate(self.scenes) if x <= group[0]["f"] < y), 0)
            said = plain_words(" ".join(w["w"] for w in group))
            for k, (x, y) in enumerate(self.scenes):                                      # the voice runs ahead into a scene that letters these words itself: the caption ends at that cut
                if a < x < b and k != home and max(lettered(said, one) for one in shown[k]) >= 0.6:
                    b = x
                    twice.add(k + 1)
            if b - a < 8:
                continue
            if max(lettered(said, one) for one in shown[home]) >= 0.6:
                twice.add(home + 1)                                               # the scene says it in its own lettering: never the same words twice
                continue
            spans = []
            for k, w in enumerate(group):
                e = group[k + 1]["f"] if k + 1 < len(group) else b
                text = w["w"].replace("&", "&amp;").replace("<", "&lt;")
                if style in ("bold", "heavy"):
                    text = re.sub(r"[.,;:]+$", "", text)
                spans.append(f'<span data-w="{w["f"]}" data-e="{e}">{text}</span>')
            pale = self.pale[next((k for k, (x, y) in enumerate(self.scenes) if x <= a < y), 0)]
            rows.append(f'<p data-a="{a}" data-b="{b}"{" class=on-pale" if pale else ""}>{"".join(spans)}</p>')
        if twice:
            self.notes.append(f"No captions over the words that scene{'s' if len(twice) > 1 else ''} {', '.join(map(str, sorted(twice)))} letter{'' if len(twice) > 1 else 's'} already: the same words never stand on the screen twice.")
        return f'<div id="o-caps" class="c-{style}{" c-pop" if style in ("bold", "heavy") else ""}">' + "\n".join(rows) + "</div>"

    def build(self):
        styles = "\n".join(re.findall(r"<style[^>]*>(.*?)</style>", self.src, flags=re.S))
        self.body = re.sub(r"<style[^>]*>.*?</style>", "", self.src, flags=re.S).strip()
        styles = re.sub(r"url\(\s*(['\"]?)([^)'\"]+)\1\s*\)", lambda u: f'url("{self.file(u.group(2))}")', styles)
        art = os.path.join(self.folder, "src", "assets", "art", "s", "art.css")
        if os.path.exists(art):
            styles += "\n" + open(art, encoding="utf-8").read()
        self.plan()
        body = "\n".join(self.scene(i) for i in range(len(self.scenes)))
        track = [0]

        def timed(m):
            track[0] += 1
            tag, before, a, b, after = m.group(1), m.group(2), int(m.group(3)), int(m.group(4)), m.group(5)
            attrs = before + after
            attrs = attrs.replace('class="', 'class="clip ', 1) if 'class="' in attrs else ' class="clip"' + attrs
            return f'<{tag}{attrs} data-start="{a / FPS!r}" data-duration="{math.floor((b - a) / FPS * 1e9) / 1e9:.9f}" data-track-index="{track[0]}">'
        body = re.sub(r'<(\w+)([^<>]*?)\sdata-f="(\d+)-(\d+)"([^<>]*)>', timed, body)
        body = re.sub(r'\sdata-own="(\d+)-(\d+)"', lambda m: f' data-t0="{int(m.group(1)) / FPS!r}" data-dur="{(int(m.group(2)) - int(m.group(1))) / FPS!r}"', body)
        o = self.opts
        whole = f'data-start="0" data-duration="{self.last / FPS:.4f}" data-layout-ignore'
        for layer in o.get("over", "").split():
            track[0] += 1
            body += f'\n<div id="over-{layer}" class="clip sz-over" style="background-image:url(assets/kit/textures/{layer}.png)" {whole} data-track-index="{track[0]}"></div>'
        if float(o.get("dust", 0) or 0) > 0:
            track[0] += 1
            body += f'\n<div id="over-dust" class="clip sz-over" style="background-image:url(assets/kit/textures/dust.png);background-size:1400px 1800px;background-repeat:repeat;opacity:{float(o["dust"]):g}" {whole} data-track-index="{track[0]}"></div>'
        if float(o.get("flicker", 0) or 0) > 0:
            track[0] += 1
            body += f'\n<div id="over-flicker" class="clip sz-over" style="background:#fff8e6;opacity:0" data-amp="{float(o["flicker"]):g}" {whole} data-track-index="{track[0]}"></div>'
        caps = self.captions()
        accent, ground = o.get("accent", "#ff5a1f"), o.get("ground", "#0c0d10")
        ink = o.get("ink", LIGHT if self.dark else DARK)
        y = o.get("captions-y") or str(round(self.h * (0.655 if self.h > self.w * 1.5 else 0.80 if self.h >= self.w else 0.86)))
        css_look = self.look and "/* ---- the style ---- */\n" + self.look
        roots = (f":root {{ --w: {self.w}px; --h: {self.h}px; --accent: {accent}; --accent-2: {o.get('accent-2', accent)}; --on-accent: {'#111215' if light(accent) > 0.42 else '#ffffff'}; "
                 f"--ground: {ground}; --ink: {ink}; --caps-y: {float(y):g}px; --caps-accent: {o.get('captions-accent', accent if light(accent) > 0.16 else '#ffd83d')}; }}")
        shutter = float(o.get("motion-blur", 180) or 0)
        extra = f' data-motion-blur="on" data-motion-blur-shutter="{shutter:g}" data-motion-blur-phase="{o.get("blur-phase", "-180")}"' if shutter > 0 else ""
        css, js = (open(os.path.join(KIT, n), encoding="utf-8").read() for n in ("open.css", "open.js"))
        page = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={self.w}, height={self.h}" />
    <!-- made by the studio from src/film.html: change the source, then build again -->
    <script src="assets/kit/vendor/gsap.min.js"></script>
    <script src="assets/kit/vendor/CustomEase.min.js"></script>
    <style>
{roots}
{css}
{css_look}
/* ---- this film's own looks ---- */
{styles}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{self.last / FPS:.4f}" data-width="{self.w}" data-height="{self.h}"{extra}>
{body}
{caps}
    </div>
    <script>
{js}
    </script>
    <script>
      SZ.build("main");
    </script>
  </body>
</html>
"""
        self.write(page)

    def write(self, page):
        hf = self.hf
        os.makedirs(os.path.join(hf, "assets", "kit"), exist_ok=True)
        with open(os.path.join(hf, "index.html"), "w", encoding="utf-8", newline="\n") as fh:
            fh.write(page)
        for source, sub in ((KIT, "fonts"), (SHARED, "vendor"), (SHARED, "textures")):
            to = os.path.join(hf, "assets", "kit", sub)
            os.makedirs(to, exist_ok=True)
            for f in os.listdir(os.path.join(source, sub)):
                if not f.lower().endswith((".md", ".txt")) and (sub == "vendor" or f in page):
                    p, q = os.path.join(source, sub, f), os.path.join(to, f)
                    if not os.path.exists(q) or os.path.getsize(q) != os.path.getsize(p):
                        shutil.copy2(p, q)
        own = os.path.join(self.folder, "src", "assets")
        if os.path.isdir(own):
            shutil.copytree(own, os.path.join(hf, "assets"), dirs_exist_ok=True)
        for to, p in self.copied.items():
            q = os.path.join(hf, *to.split("/"))
            os.makedirs(os.path.dirname(q), exist_ok=True)
            shutil.copy2(p, q)
        name = os.path.basename(os.path.normpath(self.folder))
        for f, d in (("package.json", {"name": name, "private": True, "type": "module"}), ("meta.json", {"id": name, "name": name}),
                     ("hyperframes.json", {"$schema": "https://hyperframes.heygen.com/schema/hyperframes.json", "paths": {"blocks": "compositions", "components": "compositions/components", "assets": "assets"}, "media": {"autoProxy": True}})):
            with open(os.path.join(hf, f), "w", encoding="utf-8", newline="\n") as fh:
                json.dump(d, fh, indent=1)
        self.cues.sort(key=lambda c: (c["f"], c["kind"]))
        with open(os.path.join(hf, "cues.json"), "w", encoding="utf-8", newline="\n") as fh:
            json.dump({"fps": FPS, "frames": self.last, "voice_end_frame": self.voice_end, "scenes": [{"from": a, "to": b, "id": attr(m.group(1), "id") or f"s{i + 1}"} for i, ((a, b), m) in enumerate(zip(self.scenes, self.found))], "events": self.cues}, fh, indent=1)
        print(f"Built {len(self.scenes)} scenes, {self.last} frames ({self.last / FPS:.2f} s), {self.w} x {self.h}.")
        for n in dict.fromkeys(self.notes):
            print("  NOTE: " + n)
        for i, (a, b) in enumerate(self.scenes):
            said = " ".join(ln["text"] for ln in self.lines.values() if a - self.lead - 2 <= ln["f0"] < b - self.lead - 2)
            print(f"  scene {i + 1:2d}  {a:4d}-{b:4d}  {(b - a) / FPS:4.2f} s  {said[:90]}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        stop(__doc__)
    Film(sys.argv[1] if os.path.isabs(sys.argv[1]) else os.path.join(ROOT, sys.argv[1])).build()
