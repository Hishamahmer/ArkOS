"""Build a film's HyperFrames project from its source, which is written in FRAMES (the references' clock) and can
take its times from the film's VOICE (in this style the picture follows the voice).

usage: ./studio.cmd build     (ArkOS runs this file; <film folder> is film)          e.g.  tests/style-test-2   or   films/<name>
Reads   <film>/src/film.html     the scenes (and an optional <style> block of the film's own looks)
        <film>/src/assets/       the film's own pictures (copied as they are)
        <film>/voice/lines.json  every spoken line's and word's frame (tools/voice.py), if the film has a voice
Writes  <film>/hf/               index.html, assets/ (the kit and the film's assets), package.json, hyperframes.json,
                                 meta.json. Everything in hf/ is made by this tool: change the source, not hf/.
        <film>/hf/cues.json      every moment that gets a sound, on its exact frame (tools/mix.py lays the sounds)
        <film>/hf/frames.txt     the scenes and their frames, to read

WHEN A SCENE STARTS (on its <section class="sz-scene">), one of:
  data-f="A-B"            frames A up to, not including, B
  data-from="@turn"       when the line "turn" of the script is spoken; "@body1:3" = at its word number 3 (the first
                          is 0); "+2" or "-2" may follow. The cut is put LEAD frames after that word's start, because
                          in the references the voice leads every cut by 1 to 7 frames (lead: 3, see <film>).
                          The scene ends where the next one starts.
  data-from="end+12" data-len="60"   the end card: 12 frames after the voice's last word, for 60 frames.
  A plain number also works: data-from="120".

TIMES INSIDE A SCENE (frames from the scene's first frame) may be written as:
  @line:k        the frame the line's word k is spoken on (against this scene's start); @line = its first word
  end            the scene's length; end-9 = nine frames before its end
  both with +n / -n. They work in: data-words, data-lines, data-fade, data-pop, data-wipe, data-move, data-count,
  data-draw, data-type, data-shake, data-push, data-sfx.
  data-words="@hook:0-3 pop"   words 0, 1, 2 of the line, each shown on the frame it is spoken ("pop", "slide",
                               "rise" or "flick"); the kit gets  data-words="0,7,14 pop".

SOUND CUES (written to cues.json; no sound is made here):
  frame 0 is "start"; every later scene's first frame is "cut"; the end card (data-len) gets none.
  data-cut="boom" on a scene gives its cut another sound ("hit", "boom", "soft", "none").
  data-sfx="pop" on any element with a timed entrance: a sound when it comes in ("pop", "tick", "chime", "wipe",
  "swish", "type", "shutter"); data-sfx="pop@+4" four frames later; data-sfx="tick@30" at scene frame 30.

The film's own settings are one tag at the top of the source (left out: no motion blur, lead 3):
    <film motion-blur="180" blur-phase="-180" lead="3" />
  motion-blur   the shutter in degrees for HyperFrames' render-time motion blur (180 = a streak half as long as the
                frame's move, what R1, R4, R5, R7 and R8 measure); 0 or left out = none (R6 has none)
  blur-phase    -180 with a 180 shutter makes the streak TRAIL the move, so the last frame before a cut, the fastest,
                carries the longest streak (measured on our test: 0.50 to 0.57 of the move on every frame)
  blur-tier     auto (an SVG filter on each mover; turns and zooms are only softened), filter, or capture
Checks before it writes: scenes must follow each other from frame 0 without a gap or an overlap.
"""
import json
import math
import os
import re
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # -I leaves the script's folder off the path
import sz

FPS = 30
CLI = "0.10.63"
TIMED = ("words|lines|fade|pop|wipe|move|count|draw|typeclip|type|shake|push|turn|spring|grow|stick|until|cycle"   # stick, until, cycle: this project's (kit/sz.js)
         "|show|slam|toss|zoom|follow")                                                                         # version 4 of "marvel-vs-dc"

if len(sys.argv) < 2:
    raise SystemExit(__doc__)
film = sys.argv[1] if os.path.isabs(sys.argv[1]) else os.path.join(sz.ROOT, sys.argv[1])
src = open(os.path.join(film, "src", "film.html"), encoding="utf-8").read()
kit = os.path.join(sz.ROOT, "kit")
hf = os.path.join(film, "hf")
os.makedirs(os.path.join(hf, "assets", "kit"), exist_ok=True)

# ---- the voice's times
def line_ids(lines):
    """The pattern for a line's name after "@". A known name wins, so that "@turn-6" is six frames before the line "turn", and not a line "turn-6"."""
    return "(" + "|".join([re.escape(k) + r"(?!\w|-[A-Za-z_])" for k in sorted(lines, key=len, reverse=True)] + [r"[\w-]+"]) + ")"


LINES, VOICE_END = {}, None
lp = os.path.join(film, "voice", "lines.json")
if os.path.exists(lp):
    lj = json.load(open(lp, encoding="utf-8"))
    LINES = {ln["id"]: ln for ln in lj["lines"]}
    VOICE_END = lj["voice_end_frame"]

# ---- the film's own settings: one <film ... /> tag
root_extra, LEAD = "", 3
# the tag itself, never a mention of it inside a comment (2 Dec 2026: a header comment that quoted <film over="...">
# was read as the film's settings, and the film lost its motion blur without a word)
fm = re.search(r"<film\b([^>]*?)/?>", re.sub(r"<!--.*?-->", "", src, flags=re.S))
if fm:
    opts = dict(re.findall(r'([\w-]+)="([^"]*)"', fm.group(1)))
    src = src.replace(fm.group(0), "", 1)
    LEAD = int(opts.get("lead", 3))
    shutter = float(opts.get("motion-blur", 0) or 0)
    if shutter > 0:
        root_extra += f' data-motion-blur="on" data-motion-blur-shutter="{shutter:g}"'
        tier = opts.get("blur-tier", "auto")
        if tier != "auto":
            root_extra += f' data-motion-blur-tier="{tier}"'
        for k, attr in (("blur-samples", "data-motion-blur-samples"), ("blur-phase", "data-motion-blur-phase")):
            if k in opts:
                root_extra += f' {attr}="{opts[k]}"'

# the film's own <style> blocks go to the head
styles = "\n".join(re.findall(r"<style[^>]*>(.*?)</style>", src, flags=re.S))
# the sizes of the things with baked shadows (tools/art_finish.py), if the film has them
art_css = os.path.join(film, "src", "assets", "art", "s", "art.css")
if os.path.exists(art_css):
    styles += "\n" + open(art_css, encoding="utf-8").read()
OVER = (opts.get("over", "") if fm else "").split()        # <film over="light dots" />: pictures laid over the whole film
body = re.sub(r"<style[^>]*>.*?</style>", "", src, flags=re.S).strip()


def word_frame(line, k):
    if line not in LINES:
        raise SystemExit(f'the source names the line "{line}", which voice/lines.json does not have (run tools/voice.py)')
    ws = LINES[line]["words"]
    if not 0 <= k < len(ws):
        raise SystemExit(f'line "{line}" has {len(ws)} words; word {k} was asked for')
    return ws[k]["f"]


def attr(tag, name):
    m = re.search(rf'\s{name}="([^"]*)"', tag)
    return m.group(1) if m else None


# ---- pass 1: when every scene starts
ID = line_ids(LINES)
SCENE = re.compile(r'(<section\b[^>]*\bsz-scene\b[^>]*>)(.*?)(</section>)', re.S)
found = list(SCENE.finditer(body))
if not found:
    raise SystemExit('no <section class="sz-scene"> in the source')
starts, fixed_end, lens = [], [], []
for m in found:
    tag = m.group(1)
    f, frm = attr(tag, "data-f"), attr(tag, "data-from")
    if f:
        a, b = [int(v) for v in f.split("-")]
        starts.append(a)
        fixed_end.append(b)
        lens.append(None)
        continue
    if frm is None:
        raise SystemExit("a scene has neither data-f nor data-from: " + tag[:90])
    t = re.fullmatch(r"\s*(?:@" + ID + r"(?::(\d+))?|(end)|(\d+))\s*([+-]\s*\d+)?\s*", frm)
    if not t:
        raise SystemExit(f'data-from="{frm}" is not understood')
    off = int(t.group(5).replace(" ", "")) if t.group(5) else 0
    if t.group(1):
        wf = word_frame(t.group(1), int(t.group(2) or 0))
        a = 0 if wf + off <= 0 else wf + LEAD + off
    elif t.group(3):
        if VOICE_END is None:
            raise SystemExit('data-from="end" needs voice/lines.json')
        a = VOICE_END + off
    else:
        a = int(t.group(4)) + off
    starts.append(a)
    fixed_end.append(None)
    ln = attr(tag, "data-len")
    lens.append(int(ln) if ln else None)
scenes = []
for i, a in enumerate(starts):
    if fixed_end[i] is not None:
        b = fixed_end[i]
    elif i + 1 < len(starts):
        b = starts[i + 1]
    elif lens[i]:
        b = a + lens[i]
    else:
        raise SystemExit("the last scene needs data-len (how many frames it lasts)")
    scenes.append((a, b))
for (a0, b0), (a1, b1) in zip(scenes, scenes[1:]):
    if a1 != b0:
        raise SystemExit(f"scenes {a0}-{b0} and {a1}-{b1} do not follow each other (a gap or an overlap)")
if scenes[0][0] != 0:
    raise SystemExit("the first scene must start at frame 0")
for a, b in scenes:
    if b - a < 12:
        raise SystemExit(f"scene {a}-{b} is only {b - a} frames long")
last = scenes[-1][1]

# ---- pass 2: times inside each scene, and the sound cues
cues = [{"f": 0, "kind": "start", "id": "start"}]


TOKEN = re.compile("@" + ID + r"(?::(\d+))?([+-]\d+)?|\bend\b([+-]\d+)?")


def resolve(value, a, b, what):
    """replace @line:k, @line and end (with +n / -n) by frames counted from the scene's first frame"""
    def tok(m):
        if m.group(1):
            off = int(m.group(3)) if m.group(3) else 0
            return str(word_frame(m.group(1), int(m.group(2) or 0)) - a + off)
        return str(b - a + (int(m.group(4)) if m.group(4) else 0))
    return TOKEN.sub(tok, value)


def words_attr(value, a):
    m = re.fullmatch(r"\s*@" + ID + r"(?::(\d+)-(\d+))?\s*([+-]\d+)?\s*(\w+)?\s*", value)
    if not m:
        return None
    line = m.group(1)
    if line not in LINES:
        raise SystemExit(f'data-words names the line "{line}", which voice/lines.json does not have')
    n = len(LINES[line]["words"])
    k0, k1 = (int(m.group(2)), int(m.group(3))) if m.group(2) else (0, n)
    off = int(m.group(4)) if m.group(4) else 0
    frames = [max(0, word_frame(line, k) - a + off) for k in range(k0, min(k1, n))]
    # always with a comma, also for one word ("40,"): the kit reads a list by its comma
    return ",".join(str(f) for f in frames) + ("," if len(frames) == 1 else "") + " " + (m.group(5) or "pop")


def first_number(value):
    m = re.match(r"\s*(-?\d+(?:\.\d+)?)", value or "")
    return float(m.group(1)) if m else 0.0


def do_scene(m, idx):
    tag, inner, close = m.group(1), m.group(2), m.group(3)
    a, b = scenes[idx]
    sid = attr(tag, "id") or f"scene{idx + 1}"
    # the scene's own tag
    tag = re.sub(r'\sdata-(?:f|from|len)="[^"]*"', "", tag)
    tag = re.sub(rf'(\sdata-(?:in|push|out|punch|bump|jolt)=")([^"]*)(")', lambda x: x.group(1) + resolve(x.group(2), a, b, sid) + x.group(3), tag)
    # version 4: a jolt is a blow, and gets a blow's sound
    for one in (attr(tag, "data-jolt") or "").split(";"):
        bits = one.split()
        if bits:
            cues.append({"f": int(round(a + float(bits[0]))), "kind": "slam", "id": sid + "-jolt"})
    # a punch-in is a cut to the eye, and gets a cut's quieter sound: data-punch="@line:3 1.25 0.5 0.4"
    for one in (attr(tag, "data-punch") or "").split(";"):
        bits = one.split()
        if len(bits) >= 2:
            cues.append({"f": int(round(a + float(bits[0]))), "kind": "soft", "id": sid + "-punch"})
    cut = attr(tag, "data-cut")
    is_card = lens[idx] is not None and idx == len(scenes) - 1
    if idx > 0:
        kind = cut or ("none" if is_card else "cut")
        if kind != "none":
            cues.append({"f": a, "kind": "cut" if kind == "hit" else kind, "id": sid})
        if is_card:
            cues.append({"f": a, "kind": "endcard", "id": sid})
    # version 4: a LIVING SHOT under the scene. data-live="swing_s1.mp4 [seconds into the clip] [speed]" names a
    # film clip in src/assets/live/. The clip is written OUTSIDE the scene, in an untimed host with the camera's
    # three boxes, and timed by itself (HyperFrames: "time the <video> or its wrapper, not both"); kit/sz.js gives
    # the host every move of the scene's camera.
    lv = attr(tag, "data-live")
    if lv:
        bits = lv.split()
        extra = (f' data-media-start="{float(bits[1]):g}"' if len(bits) > 1 and float(bits[1]) else "") + \
                (f' data-playback-rate="{float(bits[2]):g}"' if len(bits) > 2 and float(bits[2]) != 1 else "")
        hosts.append(f'<div class="lv-host" id="lv-{sid}" data-layout-ignore><div class="lv-in"><div class="lv-push"><div class="lv-out">'
                     f'<video id="lvv-{sid}" class="lv-video" src="assets/live/{bits[0]}" muted playsinline{extra} data-f="{a}-{b}"></video>'
                     f'</div></div></div></div>')
        tag = re.sub(r'\sdata-live="[^"]*"', f' data-livehost="lv-{sid}"', tag)
    tag = tag[:-1] + f' data-f="{a}-{b}">'

    def element(e):
        t = e.group(0)
        w = attr(t, "data-words")
        if w and "@" in w:
            new = words_attr(w, a)
            if new is None:
                new = resolve(w, a, b, sid)
            t = t.replace(f'data-words="{w}"', f'data-words="{new}"')
        t = re.sub(rf'(\sdata-(?:{TIMED})=")([^"]*)(")',
                   lambda x: x.group(1) + (resolve(x.group(2), a, b, sid) if ("@" in x.group(2) or "end" in x.group(2)) else x.group(2)) + x.group(3), t)
        sfx = attr(t, "data-sfx")
        if sfx:
            name, _, at = sfx.partition("@")
            entrance = 0.0
            for k in ("words", "stick", "slam", "show", "toss", "fade", "pop", "spring", "grow", "wipe", "draw", "typeclip", "type", "lines",
                      "shake", "move", "count", "follow"):
                v = attr(t, f"data-{k}")
                if v:
                    entrance = float(v.split(",")[0].split()[0]) if k == "words" else first_number(v)
                    if k in ("move", "count"):
                        entrance = float(v.split()[2])
                    if k == "follow":
                        entrance = float(v.split()[1])
                    break
            if at:
                at = resolve(at, a, b, sid)
                f = entrance + float(at) if at[0] in "+-" else float(at)
            else:
                f = entrance
            cues.append({"f": int(round(a + max(0, f))), "kind": name.strip(), "id": attr(t, "id") or sid})
        return t
    inner = re.sub(r"<[a-zA-Z][^<>]*>", element, inner)
    return tag + inner + close


counter = [0]
hosts = []                # the living shots' hosts (do_scene fills it); they lie under every scene


def scene_sub(m):
    i = counter[0]
    counter[0] += 1
    return do_scene(m, i)


body = SCENE.sub(scene_sub, body)
if hosts:
    body = "\n".join(hosts) + "\n" + body

# ---- pass 3: data-f -> the renderer's own attributes
track = [0]


def start_s(frame):
    """A scene's start, as the very number the renderer has for that frame (frame / fps, every digit of it).
    Written with four decimals, frame 470 became 15.6667 s, a thousandth of a frame LATE: in film 1's first render the
    scene before it stayed on screen for one more frame, at rest and sharp, before the cut (cuts 32 and 635, as late
    on paper, came out right: at that distance the renderer's own rounding decides)."""
    return repr(frame / FPS)


def length_s(a, b):
    """A scene's length, cut off (not rounded) at the ninth decimal: it ends a hair before the next one starts,
    never after."""
    return f"{math.floor((b - a) / FPS * 1e9) / 1e9:.9f}"


def timed(m):
    tag, before, a, b, after = m.group(1), m.group(2), int(m.group(3)), int(m.group(4)), m.group(5)
    attrs = before + after
    track[0] += 1
    if 'class="' in attrs:
        attrs = attrs.replace('class="', 'class="clip ', 1)
    else:
        attrs = ' class="clip"' + attrs
    return f'<{tag}{attrs} data-start="{start_s(a)}" data-duration="{length_s(a, b)}" data-track-index="{track[0]}">'


body = re.sub(r'<(\w+)([^<>]*?)\sdata-f="(\d+)-(\d+)"([^<>]*)>', timed, body)
# what lies over every scene and never moves: the light's fall-off, the dot screen (kit/textures/<name>.png)
for layer in OVER:
    track[0] += 1
    body += (f'\n<div id="over-{layer}" class="clip sz-over" style="background-image: url(assets/kit/textures/{layer}.png);" '
             f'data-start="0" data-duration="{last / FPS:.4f}" data-track-index="{track[0]}" data-layout-ignore></div>')
# version 4: <film flicker="0.05" dust="0.5" />: a lamp that is never steady and specks that jump (kit/sz.js moves them)
if fm and float(opts.get("dust", 0) or 0) > 0:
    track[0] += 1
    body += (f'\n<div id="over-dust" class="clip sz-over" style="background-image: url(assets/kit/textures/dust.png); background-size: 1400px 1800px; '
             f'background-repeat: repeat; opacity: {float(opts["dust"]):g};" data-start="0" data-duration="{last / FPS:.4f}" '
             f'data-track-index="{track[0]}" data-layout-ignore></div>')
if fm and float(opts.get("flicker", 0) or 0) > 0:
    track[0] += 1
    body += (f'\n<div id="over-flicker" class="clip sz-over" style="background: #fff8e6; opacity: 0;" data-amp="{float(opts["flicker"]):g}" '
             f'data-start="0" data-duration="{last / FPS:.4f}" data-track-index="{track[0]}" data-layout-ignore></div>')

css = open(os.path.join(kit, "sz.css"), encoding="utf-8").read()
js = open(os.path.join(kit, "sz.js"), encoding="utf-8").read()
name = os.path.basename(os.path.normpath(film))
page = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <!-- made by tools/hf_build.py from src/film.html: change the source, then build again -->
    <script src="assets/kit/vendor/gsap.min.js"></script>
    <script src="assets/kit/vendor/CustomEase.min.js"></script>
    <style>
{css}
/* ---- this film's own looks ---- */
{styles}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{last / FPS:.4f}" data-width="1080" data-height="1920"{root_extra}>
{body}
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
with open(os.path.join(hf, "index.html"), "w", encoding="utf-8", newline="\n") as fh:
    fh.write(page)

# the kit's files and the film's own assets
for sub in ("fonts", "vendor", "textures", "shapes"):
    s = os.path.join(kit, sub)
    if not os.path.isdir(s):
        continue
    d = os.path.join(hf, "assets", "kit", sub)
    os.makedirs(d, exist_ok=True)
    for f in os.listdir(s):
        p = os.path.join(s, f)
        if os.path.isfile(p) and not f.lower().endswith(".md"):
            shutil.copy2(p, os.path.join(d, f))
own = os.path.join(film, "src", "assets")
if os.path.isdir(own):
    shutil.copytree(own, os.path.join(hf, "assets"), dirs_exist_ok=True)

with open(os.path.join(hf, "package.json"), "w", encoding="utf-8", newline="\n") as fh:
    json.dump({"name": name, "private": True, "type": "module", "scripts": {
        "dev": f"npx --no-install hyperframes@{CLI} preview", "check": f"npx --no-install hyperframes@{CLI} check",
        "render": f"npx --no-install hyperframes@{CLI} render"}}, fh, indent=2)
with open(os.path.join(hf, "hyperframes.json"), "w", encoding="utf-8", newline="\n") as fh:
    json.dump({"$schema": "https://hyperframes.heygen.com/schema/hyperframes.json",
               "registry": "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
               "paths": {"blocks": "compositions", "components": "compositions/components", "assets": "assets"},
               "media": {"autoProxy": True}}, fh, indent=2)
meta = os.path.join(hf, "meta.json")
if not os.path.exists(meta):
    with open(meta, "w", encoding="utf-8", newline="\n") as fh:
        json.dump({"id": name, "name": name}, fh, indent=2)

cues.sort(key=lambda c: (c["f"], c["kind"]))
with open(os.path.join(hf, "cues.json"), "w", encoding="utf-8", newline="\n") as fh:
    json.dump({"fps": FPS, "frames": last, "voice_end_frame": VOICE_END, "scenes": [{"from": a, "to": b} for a, b in scenes],
               "events": cues}, fh, indent=1)
with open(os.path.join(hf, "frames.txt"), "w", encoding="utf-8", newline="\n") as fh:
    for i, (a, b) in enumerate(scenes):
        said = [f'{ln["id"]}: "{ln["text"]}"' for ln in LINES.values() if a - LEAD - 2 <= ln["f0"] < b - LEAD - 2]
        fh.write(f"scene {i + 1:2d}  frames {a:4d}-{b:4d}  ({b - a:3d} frames, {(b - a) / FPS:4.2f} s)  {'; '.join(said)}\n")
    fh.write("\nsound cues:\n")
    for c in cues:
        fh.write(f'  f{c["f"]:4d}  {c["kind"]:8}  {c["id"]}\n')
kinds = {}
for c in cues:
    kinds[c["kind"]] = kinds.get(c["kind"], 0) + 1
print(f"built {hf}: {len(scenes)} scenes, {last} frames ({last / FPS:.2f} s)" + (f";{root_extra}" if root_extra else ""))
print("  scenes:", " ".join(f"{a}-{b}" for a, b in scenes))
print("  sound cues:", kinds)
