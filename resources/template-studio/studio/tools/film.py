"""Build a film's page, look at it, render it, finish it. One film a job: film/ is job 1, film-002/ is job 2.

Four kinds of film, told apart by what is in the folder:
  film/src/film.html      scenes timed by the voice (the kit's builder writes film/hf/)
  film/src/index.html     a HyperFrames page with the kit's fonts and scripts (the kit's builder writes film/hf/)
  film/index.html         a HyperFrames composition (data-composition-id), or a page with window.renderAt(x) and window.__READY__
  exports/output-NNN.mp4  a film edited another way (assemble.py, ffmpeg): only checked"""
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
from concurrent import futures
from pathlib import Path

import sheets
from common import HIDE, KITS, PROD, STUDIO, TOOLS, Stop, ffmpeg, film_dir, frames, hyperframes, inside, json_in, nice, output_path, probe, production, read_json, recipe, run, say, silent, size, write_json


def kind(film):
    if (film / "src" / "film.html").exists():
        return "kit"
    if (film / "src" / "index.html").exists() and recipe().get("builder", "open") != "open":
        return "kit-page"
    page = film / "index.html"
    if page.exists():
        text = page.read_text(encoding="utf-8", errors="replace")
        if "data-composition-id" in text:
            return "hyperframes"
        near = text + "".join(p.read_text(encoding="utf-8", errors="replace") for p in film.glob("*.js"))
        if "renderAt" in near or "/kit/stage/stage.js" in near:
            return "page"
        raise Stop(f"{nice(page)} is neither a HyperFrames composition (data-composition-id on its root) nor a page with window.renderAt(x).")
    return ""


def project(film, k):
    return film / "hf" if k in ("kit", "kit-page") else film


def build(job=1, quiet=False):
    """Make the page from its source and run every automatic check on it. Returns the findings."""
    film = film_dir(job)
    k = kind(film)
    if not k:
        raise Stop(f"There is no film yet in {nice(film)}/. Write its source first (see STUDIO.md).")
    if k in ("kit", "kit-page"):
        own = recipe().get("builder", "open")
        tool = TOOLS / "open_build.py" if own == "open" else KITS / own
        r = run([sys.executable, "-I", tool, film], cwd=PROD, env={"ARKOS_PRODUCTION": str(PROD), "ARKOS_SIZE": "x".join(map(str, size())), "ARKOS_LOOK": str(recipe().get("look", "")), "PYTHONIOENCODING": "utf-8"}, timeout=300)
        text = (r.stdout + r.stderr).decode(errors="replace").strip()
        if r.returncode:
            raise Stop("The film's source doesn't build:\n" + text[-1500:])
        if not quiet:
            say(text)
    if k == "page":
        w, h = size()
        folder = film / "review-stills"
        one = production().get("outputs", [".mp4"])[0].endswith(".png")
        seen = page_render(film, [folder], ["--at", "0" if one else "every:9"], w, h, timeout=900)
        shutil.rmtree(folder, ignore_errors=True)
        rows = [] if one and quiet else free_words(film, seen.get("words", []))
        if not quiet:
            say("The page opens and draws." if one else f"The page opens and draws, looked at in {seen.get('pictures')} places of its {seen.get('frames', 0) / recipe().get('fps', 30):.1f} seconds." + slow(seen))
            for r in rows:
                say(f"  {'MUST' if r['severity'] == 'error' else 'SHOULD'} {r['code']} at {', '.join(f'{t:g}' for t in r['at'][:4])} s: {r['message']}")
        return rows
    return check_page(project(film, k), quiet)


def free_words(film, seen):
    """The words of a page that draws itself, as the browser found them, in the same rows as the other checks."""
    code = {"cut": ("clipped_text", "warning", "\"{text}\" runs out of the frame. Smaller, or on two lines."),
            "small": ("text_below_floor", "warning", "\"{text}\" is {px} px high in the frame. On a phone nobody reads less than {least}."),
            "over": ("content_overlap", "warning", "\"{text}\" and \"{other}\" lie on each other. Move one, or let the first leave before the second comes.")}
    rows = {}
    for x in seen:
        if x.get("what") in code:
            name, severity, message = code[x["what"]]
            row = rows.setdefault((name, x.get("text"), x.get("other")), {"code": name, "severity": severity, "count": 0, "at": [], "message": message.format(**{"px": "", "least": "", "other": "", **x})})
            row["count"] += 1
            row["at"].append(x["at"])
    rows = list(rows.values())
    write_json(PROD / "review" / f"page-check{'' if film.name == 'film' else '-' + film.name}.json", rows)
    return rows


def slow(seen):
    each, frames_ = seen.get("each") or 0, seen.get("frames") or 0
    return f" One picture takes up to {each:.1f} s to draw, so all {frames_} take about {max(1, round(each * frames_ / 150))} minutes. Make it lighter: fewer samples, fewer or simpler things." if each > 2.5 else ""


def prints(hf, scenes, page):
    """What every scene is made of, as a short print, so that one that is as it was last time isn't measured again."""
    at = {}
    for s in scenes:
        m = re.search(rf'\bid="{re.escape(str(s.get("id")))}"', page)
        if m:
            at[s["id"]] = page.rfind("<", 0, m.start())
    order, out, end = sorted(at, key=at.get), {}, max(0, page.rfind("</section>"))
    timeless = lambda text: re.sub(r'\sdata-(?:start|duration|t0|dur)="[^"]*"', "", text)
    head = timeless(page[:at[order[0]]] + re.sub(r'<div id="o-caps".*?</div>', "", page[end:], flags=re.S)) if order else ""      # the styles, and the kit's own script
    for k, after in zip(order, [*order[1:], None]):
        part = page[at[k]:at[after] if after else end]
        files = "".join(f"{n}{f.stat().st_size}.{f.stat().st_mtime_ns}" for n in sorted(set(re.findall(r"assets/[\w./@-]+", part))) for f in [hf / n] if f.is_file())
        out[k] = hashlib.sha1((head + timeless(part) + files).encode()).hexdigest()[:20]
    return out


def visible(hf, times):
    """The texts that stand on the screen at these moments: {seconds: [the first letters of each]}."""
    with tempfile.TemporaryDirectory(prefix="arkos-seen-") as d:
        hyperframes(["snapshot", hf, "--at", ",".join(f"{t:g}" for t in times), "--no-end", "--elements", os.path.join(d, "seen.json"), "--output", os.path.join(d, "stills"), "--json"], hf, 300, False)
        rows = read_json(Path(d) / "seen.json", {}).get("frames") or []
    return {round(float(r.get("time", -1)), 2): [w for e in r.get("elements") or [] if e.get("kind") == "text" and "#o-caps" not in str(e.get("selector")) for w in [re.sub(r"\W+", "", str(e.get("label") or "")).lower()[:18]] if w] for r in rows}


def legible(hf, scenes, fps, page, pool, kept):
    """Words too close in colour to what is behind them, in every scene. HyperFrames' own check measures five moments of a film, however long it is.
    What looks unreadable is measured again a little later: a word that is just fading, or waits dimly for its turn, is no fault. Nor is one that could be
    read earlier in its scene and was then covered or dimmed: a line that is blacked over, a task that is done."""
    now = prints(hf, scenes, page)
    old = read_json(kept, {}).get("scenes", {})
    rows = [s for s in scenes if now.get(s.get("id")) not in old or now.get(s.get("id")) is None]

    def measured(times):
        out = []
        jobs = [pool.submit(hyperframes, ["check", hf, "--json", "--no-craft", "--budget", "4m", "--at", ",".join(f"{t:g}" for t in times[i:i + 5])], hf, 420, False) for i in range(0, len(times), 5)]
        for j in jobs:
            r = json_in(j.result().stdout.decode(errors="replace")) or {}
            out += [f for f in (r.get("contrast") or {}).get("findings", []) if f.get("ratio") and "layout-ignore" not in json.dumps(f.get("dataAttributes") or {}) and "#o-caps" not in str(f.get("selector"))]
        return out
    times = [round((s["from"] + (s["to"] - s["from"]) * x) / fps, 3) for s in rows for x in ((0.25, 0.55, 0.88) if s["to"] - s["from"] > 9 * fps else (0.4, 0.85) if s["to"] - s["from"] > 4 * fps else (0.72,))]
    first = measured(times)
    weak = lambda f: f["ratio"] < (2.2 if f.get("large") else 3.0)
    home = lambda t: next((s for s in scenes if s["from"] <= t * fps + 0.01 < s["to"]), None)
    again = sorted({round(f["time"] + (0.4 if f["time"] * fps + 0.4 * fps < home(f["time"])["to"] - 3 else -0.4), 3) for f in first if weak(f) and home(f["time"])})
    same = lambda f: (f.get("selector"), f.get("text"))
    held = {same(f) for f in measured(again) if weak(f)} if again else set()
    was_read = set()
    late = {same(f): f for f in first if weak(f) and same(f) in held and home(f["time"])}
    if late:                                                                      # could it be read earlier in its scene?
        start = {k: home(f["time"])["from"] / fps for k, f in late.items()}
        early = {k: [round(start[k] + (f["time"] - start[k]) * x, 2) for x in (0.2, 0.45, 0.7)] for k, f in late.items()}
        times_ = sorted({t for ts in early.values() for t in ts})[:20]
        seen, failing = pool.submit(visible, hf, times_), {(same(f), round(t, 2)) for f in measured(times_) for t in f.get("times") or [f["time"]]}
        seen, plain = seen.result(), lambda s: re.sub(r"\W+", "", str(s or "")).lower()[:18]
        was_read = {k for k, ts in early.items() if plain(k[1]) and any((k, t) not in failing and any(w.startswith(plain(k[1])) or plain(k[1]).startswith(w) for w in seen.get(t, [])) for t in ts)}
    fresh = {}
    for f in first:
        s = home(f["time"])
        if not s or same(f) in was_read:
            continue
        sure = weak(f) and same(f) in held
        gone = sure and f["ratio"] < 1.5 and len(str(f.get("text") or "").strip()) > 1
        fresh.setdefault(s["id"], []).append({
            "code": "unreadable" if gone else "hard_to_read" if sure else "contrast_aa_failure", "severity": "error" if gone else "warning", "text": f.get("text"), "selector": f.get("selector"),
            "message": f"{'Nobody can read this: it has almost the colour of what is behind it' if gone else 'Hard to read against what is behind it' if sure else 'Contrast is low'} ({f['ratio']:g} to 1, {f.get('requiredRatio', 3):g} to 1 is needed)."
                       + (" Give it another colour, or a plate or a shade behind it." if sure else ""), "after": round(f["time"] - s["from"] / fps, 3)})
    known = {now[s["id"]]: (fresh.get(s["id"], []) if s in rows else old[now[s["id"]]]) for s in scenes if now.get(s.get("id"))}
    write_json(kept, {"scenes": known})
    return [{**{k: v for k, v in f.items() if k != "after"}, "time": s["from"] / fps + f["after"]} for s in scenes for f in (known[now[s["id"]]] if now.get(s.get("id")) else fresh.get(s.get("id"), []))]


def filled(still, elements):
    """What share of a still is anything but words, and what share is words. The picture is laid out in small squares; the ones under words are left out,
    and one counts when there is something in it, or when it has another colour than the ground."""
    import cv2
    import numpy as np
    im = cv2.imread(str(still))
    k = (216 * 384 / (im.shape[0] * im.shape[1])) ** 0.5
    w, h, c = round(im.shape[1] * k), round(im.shape[0] * k), 12
    im = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32)
    words = np.zeros((h, w), np.float32)
    for e in elements:
        if e.get("kind") == "text":
            x0, y0, x1, y1 = e["box"]
            words[max(0, int(y0 * h) - 3):int(y1 * h) + 4, max(0, int(x0 * w) - 3):int(x1 * w) + 4] = 1
    rows, cols = h // c, w // c
    free = words[:rows * c, :cols * c].reshape(rows, c, cols, c).mean(axis=(1, 3)) <= 0.34
    squares = im[:rows * c, :cols * c].reshape(rows, c, cols, c, 3)
    colour = squares.mean(axis=(1, 3))
    ground = np.median(colour[free], axis=0) if free.any() else np.zeros(3)
    there = free & ((squares.std(axis=(1, 3)).max(-1) > 6) | (np.abs(colour - ground).max(-1) > 26))
    return round(float(there.mean()), 3), round(float(words.mean()), 3)


def standing(hf, scenes, fps, page, pool, kept):
    """Two faults nobody needs taste for: a scene that has nothing but words in it, and words that run over the frame's edge while they stand.
    Measured on the scenes that changed: in every film of the studio's own at least a seventh of the picture is something else than words."""
    now, old = prints(hf, scenes, page), read_json(kept, {}).get("scenes", {})
    long = lambda s: s["to"] - s["from"] >= 2.6 * fps
    fresh = [s for s in scenes if s["to"] - s["from"] >= 1.2 * fps and (now.get(s["id"]) is None or now[s["id"]] not in old)]
    at = {round((s["from"] + (s["to"] - s["from"]) * x) / fps, 3): s for s in fresh for x in ((0.35, 0.6, 0.85) if long(s) else (0.7,))}
    new = {s["id"]: {"other": [], "words": [], "edge": []} for s in fresh}

    def moments(times):
        with tempfile.TemporaryDirectory(prefix="arkos-seen-") as d:
            hyperframes(["snapshot", hf, "--at", ",".join(f"{t:g}" for t in times), "--no-end", "--elements", os.path.join(d, "seen.json"), "--output", os.path.join(d, "stills"), "--json"], hf, 420, False)
            for f in read_json(Path(d) / "seen.json", {}).get("frames") or []:
                s = at[min(times, key=lambda t: abs(t - float(f.get("time", 0))))]
                it, els = new[s["id"]], [e for e in f.get("elements") or [] if e.get("kind") == "text" and e.get("box")]
                it["edge"] += [str(e.get("label") or "")[:30] for e in els if (e["box"][0] <= 0.0005 or e["box"][2] >= 0.9995) and "#o-caps" not in str(e.get("selector"))]
                if long(s) and Path(str(f.get("path"))).is_file():
                    other, words = filled(f["path"], els)
                    it["other"].append(other), it["words"].append(words)
    times = sorted(at)
    for job in [pool.submit(moments, times[i:i + 30]) for i in range(0, len(times), 30)]:
        job.result()
    known = {s["id"]: new.get(s["id"]) or old.get(now.get(s["id"]), {}) for s in scenes}
    write_json(kept, {"scenes": {now[k]: v for k, v in known.items() if now.get(k) and v}})
    out, order = [], {s["id"]: n for n, s in enumerate(scenes, 1)}
    named = lambda rows: ", ".join(f"scene {order[s['id']]} ({(s['to'] - s['from']) / fps:.1f} s)" for s in rows)
    bare = [s for s in scenes if long(s) and len(known[s["id"]].get("other", [])) > 1 and max(known[s["id"]]["other"]) < 0.08 and sorted(known[s["id"]]["words"])[-2] < 0.5
            and not (s is scenes[-1] and s["to"] - s["from"] < 3.4 * fps)]                   # an end card may be a name and a line
    if bare and not recipe().get("words_alone"):
        out.append({"code": "only_words", "severity": "warning", "time": (bare[0]["from"] + bare[0]["to"]) / 2 / fps,
                    "message": f"Nothing but words on a plain ground: {named(bare)}. Put what the words speak of into the picture, large: a photograph, an object, a drawing, a map. Or join it to a scene that has one."})
    for s in scenes:
        cut = [w for w in dict.fromkeys(known[s["id"]].get("edge", [])) if w.strip()]
        if cut and not re.search(rf'id="{re.escape(s["id"])}"(?:(?!<section).)*?data-bleed', page, re.S):
            out.append({"code": "words_over_edge", "severity": "warning", "time": (s["from"] + (s["to"] - s["from"]) * 0.6) / fps, "selector": f"#{s['id']}", "text": " / ".join(cut[:3]),
                        "message": "Words touch or cross the edge of the frame while they stand. Set them smaller, or further in: at least 84 px from the sides, also when the camera is closest."})
    return out


def check_page(hf, quiet=False):
    cues, name = read_json(hf / "cues.json", {}), "" if hf.parent.name == "film" else "-" + hf.parent.name
    scenes = [s for s in cues.get("scenes", []) if s.get("id") and s["to"] - s["from"] > 3]
    page = (hf / "index.html").read_text(encoding="utf8", errors="replace")
    with futures.ThreadPoolExecutor(4 if (os.cpu_count() or 4) >= 8 else 2) as pool, futures.ThreadPoolExecutor(2) as aside:
        main = pool.submit(hyperframes, ["check", hf, "--json", "--budget", "4m", *(["--no-contrast"] if scenes else [])], hf, 420, False)
        if "<video" in page:
            main.result()                                                         # it may first make copies of clips the browser can't play
        words = aside.submit(legible, hf, scenes, recipe().get("fps", 30), page, pool, PROD / "review" / f"legible{name}.json") if scenes else None
        stands = aside.submit(standing, hf, scenes, recipe().get("fps", 30), page, pool, PROD / "review" / f"standing{name}.json") if scenes else None
        r = main.result()
        data = json_in(r.stdout.decode(errors="replace"))
        if data is None:
            raise Stop("HyperFrames could not check the page:\n" + (r.stdout + r.stderr).decode(errors="replace")[-1200:])
        if words:
            data["words"], data["standing"] = words.result(), stands.result()
    ignore = {"composition_file_too_large", "timeline_track_too_dense", "nested_structure_needs_subcomposition", "nested_media_start_basis_ambiguous", "film_silent",
              *recipe().get("accept", [])}
    found = {}
    fps = recipe().get("fps", 30)
    spans = {s["id"]: (s["from"], s["to"]) for s in cues.get("scenes", []) if s.get("id")}

    order_of = {k: n for n, k in enumerate(spans, 1)}

    def scene_of(node):
        """The scene an element belongs to: its selector says so, or the moment it first exists does."""
        m = re.match(r"#([\w-]+)", str(node.get("selector") or ""))
        if m and m.group(1) in spans:
            return m.group(1)
        born = (node.get("lifetime") or {}).get("start")
        return next((k for k, (a, b) in spans.items() if abs(a - float(born) * fps) <= 1.5), None) if born is not None else None

    def covered(node):
        """A scene stays under the next one while that one arrives over it: what is hidden then is meant to be."""
        k = scene_of(node)
        if k is None or node.get("time") is None:
            return False
        a, b = spans[k]
        return not a - 1 <= float(node["time"]) * fps < b - 0.5

    def print_only(node):
        """A page from a document is looked at; only its marked line is read."""
        return node["code"] == "line_unread" and ".doc" in str(node.get("selector") or "")

    def one_word(node):
        """The letters of one word that land one by one: in a script they overlap by nature."""
        if node["code"] != "content_overlap" or len(str(node.get("text") or "").strip()) != 1:
            return False
        a, b = (re.search(r"> (span:nth-of-type\(\d+\)) > span:nth-of-type\((\d+)\)$", str(node.get(k) or "")) for k in ("selector", "containerSelector"))
        return bool(a and b and a.group(1) == b.group(1) and abs(int(a.group(2)) - int(b.group(2))) == 1)

    def glancing(node):
        """A sliver of a word under something for one frame, while the word is still landing: nobody sees it."""
        return node["code"] == "text_occluded" and float(node.get("coveredFraction") or 1) < 0.12 and float(node.get("heldMs") or 0) < 120

    def caption(node):
        """The spoken words over the film. They are looked at for two things: do they lie on other words, and are they cut off?"""
        if "#o-caps" not in f"{node.get('selector')} {node.get('containerSelector')}":
            return False
        if node["code"] in ("content_overlap", "text_occluded"):
            node.update(code="caption_over_words", message="A caption lies on top of these words, and neither can be read. Move the scene's own words out of the captions' line, or give the scene data-nocaps.")
            return False
        return node["code"] not in ("canvas_overflow", "clipped_text", "text_over_face")

    def marker(node):
        """The kit's own marker line under words: its box is a stacking context of its own, so nothing hides it."""
        return node["code"] == "negative_z_index" and str(node.get("selector") or "").strip() == ".hi > s"

    def named(node):
        """The words it is about and their scene: a path of nth-of-type tells nobody anything."""
        words = " ".join(str(node.get("text") or "").split())
        k = scene_of(node)
        where = f" in scene {order_of[k]}" if k else ""
        return (f'"{words[:46]}{"…" if len(words) > 46 else ""}"' if words else str(node["selector"])[-60:].split(" > ")[-1]) + where

    def walk(node):
        if isinstance(node, dict):
            if "code" in node and "severity" in node and node["code"] not in ignore and not covered(node) and not print_only(node) and not one_word(node) and not glancing(node) and not marker(node) and not caption(node):
                e = found.setdefault((node["severity"], node["code"]), {"count": 0, "message": re.sub(r"; see references/[\w-]+\.md", "", str(node.get("message", "")))[:260], "on": set(), "at": set()})
                e["count"] += 1
                if node.get("selector"):
                    e["on"].add(named(node))
                if node.get("time") is not None:
                    e["at"].add(round(float(node["time"]), 2))
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)
    walk(data)
    order = {"error": 0, "warning": 1}
    rows = [{"severity": s, "code": c, "count": e["count"], "message": e["message"], "on": sorted(e["on"])[:6], "at": sorted(e["at"])[:6]}
            for (s, c), e in sorted(found.items(), key=lambda kv: (order.get(kv[0][0], 2), kv[0][1])) if s in order]
    write_json(PROD / "review" / f"page-check{name}.json", rows)
    if not quiet:
        for f in rows[:24]:
            say(f"  {f['severity']:7} {f['code']} x{f['count']}: {f['message']}" + (f"  on {', '.join(f['on'])}" if f["on"] else "") + (f"  at {', '.join(map(str, f['at']))} s" if f["at"] else ""))
        say("The page has no errors." if not any(f["severity"] == "error" for f in rows) else "Fix the errors above, then build again.")
    return rows


def page_render(folder, out, extra, w, h, timeout=5400):
    node = os.environ.get("ARKOS_NODE") or "node"
    r = run([node, TOOLS / "page_render.mjs", folder, "index.html", *out, "--size", f"{w}x{h}", "--fps", recipe().get("fps", 30), "--clock", recipe().get("clock", "frame"), *extra],
            cwd=folder, timeout=timeout, env={} if os.path.basename(node).lower().startswith("node") else {"ELECTRON_RUN_AS_NODE": "1"})
    said = r.stderr.decode(errors="replace").strip()
    if r.returncode:
        raise Stop("The page could not be drawn:\n" + said[-1200:])
    if said:
        say(said[-600:])
    try:
        return json.loads(r.stdout.decode(errors="replace").strip().splitlines()[-1])
    except (ValueError, IndexError):
        return {}


def cut_frames(film):
    c = read_json(film / "hf" / "cues.json", {})
    return [s["from"] for s in c.get("scenes", [])][1:], c.get("frames")


def look(job=1, at=None, scene=None, every=None):
    """Stills of chosen moments on one sheet, in seconds, without rendering the film."""
    film = film_dir(job)
    k = kind(film)
    cues, fps = read_json(film / "hf" / "cues.json", {}), recipe().get("fps", 30)
    if not at and scene:
        rows = cues.get("scenes", [])
        if not 1 <= scene <= len(rows):
            raise Stop(f"The film has {len(rows)} scenes.")
        a, b = rows[scene - 1]["from"], rows[scene - 1]["to"]
        at = [round((a + (b - a) * x) / fps, 3) for x in (0.02, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 0.985)]
    if not at:
        rows = cues.get("scenes", [])
        if rows:
            at = [round((s["from"] + (s["to"] - s["from"]) * 0.72) / fps, 3) for s in rows][:24]
        elif k != "page":
            raise Stop('Say which moments: studio look 0.5 3.2 7')
    at = sorted({round(float(t), 3) for t in at or []})
    rest, at = at[48:], at[:48]
    folder = PROD / "review" / "stills"
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    if k == "page":
        w, h = size()
        seen = page_render(film, [folder], ["--at", ",".join(f"{t:g}" for t in at) or "every:12"], w, h, timeout=900)
        for r in free_words(film, seen.get("words", [])):
            say(f"  SHOULD {r['code']} at {', '.join(f'{t:g}' for t in r['at'][:4])} s: {r['message']}")
        if slow(seen):
            say(slow(seen).strip())
    elif k:
        hyperframes(["snapshot", project(film, k), "--at", ",".join(f"{t:g}" for t in at), "--no-end", "--keep", "--output", folder], cwd=project(film, k), timeout=900)
    else:
        raise Stop("There is no film to look at yet.")
    from PIL import Image
    import numpy as np
    pics = {}
    for p in folder.rglob("*.png"):
        m = re.search(r"at-(\d+(?:\.\d+)?)s", p.name)
        if m:
            pics[float(m.group(1))] = p
    if not pics:
        raise Stop("No still was made.")
    first = Image.open(next(iter(pics.values())))
    cols = 4 if first.width > first.height else 6
    cell = 380 if first.width > first.height else 252 if len(pics) > 6 else 300
    cells = []
    for t in sorted(pics):
        im = Image.open(pics[t]).convert("RGB")
        cells.append((np.asarray(im.resize((cell, round(cell * im.height / im.width)), Image.LANCZOS)), f"{t:g} s  f{round(t * fps)}"))
    out = sheets.page(cells, min(cols, len(cells)), PROD / "review" / "look.jpg", title=f"{nice(film)}: stills" + (f" of scene {scene}" if scene else ""))
    say(f"Look at {nice(out)} ({len(cells)} moments). Full-size stills are in {nice(folder)}/.")
    if rest:
        say(f"That is as many as one sheet holds. Still to look at: studio look {' '.join(f'{t:g}' for t in rest)}")


def fingerprint(folder):
    h = hashlib.sha256()
    for p in sorted(folder.rglob("*")):
        if p.is_file() and ".hyperframes" not in p.parts and "renders" not in p.parts and p.suffix not in (".log",) and p.name not in ("cues.json", "frames.txt", "check.json"):
            s = p.stat()
            h.update(f"{p.relative_to(folder).as_posix()}|{s.st_size}|".encode())
            h.update(p.read_bytes() if s.st_size < 4_000_000 else str(int(s.st_mtime)).encode())
    return h.hexdigest()


def picture(job, quality):
    """The film's picture without sound. Kept, and rendered again only when something in it changed."""
    film = film_dir(job)
    k = kind(film)
    folder = project(film, k)
    out = film / "renders" / f"picture-{quality}.mp4"
    note = out.with_suffix(".json")
    mark = fingerprint(folder)
    if out.exists() and read_json(note, {}).get("source") == mark:
        say(f"The picture is unchanged since its last {quality} render.")
        return out
    out.parent.mkdir(parents=True, exist_ok=True)
    say(f"Rendering the {'draft' if quality == 'draft' else 'final picture'} ...")
    if k == "page":
        w, h = size()
        page_render(film, [out], ["--quality", quality], w, h)
    else:
        whole(folder, out, quality)
    if not out.exists() or probe(out)["seconds"] < 0.2:
        raise Stop("The render finished without a readable film.")
    write_json(note, {"source": mark, "quality": quality})
    return out


def whole(folder, out, quality):
    """Render until every picture is really in the film. HyperFrames draws with several browsers at once; when one of them has not
    loaded a picture in time it goes on without it, and then that picture is missing in every fourth or sixth frame."""
    from measure import blinks
    rate = ["--fps", str(recipe()["fps"])] if recipe().get("fps") else []
    before = None
    for patience in (["--player-ready-timeout", "90000"], ["--player-ready-timeout", "240000"], ["--player-ready-timeout", "240000", "--workers", "2"]):
        r = hyperframes(["render", folder, "--quality", quality, "--output", out, *rate, *patience], cwd=folder, check=False)
        text = (r.stdout + b"\n" + r.stderr).decode(errors="replace")
        if r.returncode or not out.exists():
            raise Stop("HyperFrames render failed:\n" + text.strip()[-1800:])
        lost = re.search(r"(?:image|video) elements? did not load|may appear blank|will appear as blank|They may show blank", text)
        b = blinks(out)
        if not lost and (not b["every"] or b["frames"] == before):                # the same blinks twice: they are drawn that way
            return
        before = b["frames"]
        say("A picture was missing in part of the frames; rendering again.")


def mixed(job, pic):
    """The film's sound, made again whenever there is something to make it from. A film nobody wrote a sound for still gets a score."""
    film = film_dir(job)
    import sound
    voiced, asked, own = (film / "voice" / "voice.wav").exists(), (film / "sound" / "sound.json").exists(), film / "sound" / "mix.wav"
    if silent(job) and not voiced:
        return None
    if not voiced and not asked:
        if own.exists():
            return own
        if probe(pic)["audio"]:
            return None                                                          # the composition carries its own sound
        say("Nothing says how this film sounds. Write film/sound/sound.json: a score, rooms, and a real sound for what visibly happens.")
    sound.make(job, seconds=probe(pic)["seconds"])
    return own


def sheets_of(film_file, job, name):
    """What a person would look at: the whole film, and beside the reference."""
    p = probe(film_file)
    every = max(0.5, p["seconds"] / 47.9)
    for old in (PROD / "review").glob(f"{name}-*.jpg"):
        old.unlink()
    pages = sheets.overview(film_file, PROD / "review" / f"{name}-film.jpg", every=every, title=f"{name}: the whole film")
    ref = reference_film()
    if ref and production().get("recipe") == "reference":
        from measure import measure
        m = measure(ref)
        pages += sheets.same_moments(film_file, ref, PROD / "review" / f"{name}-beside-reference.jpg", [c / min(m["fps"], 30.0) for c in m["cuts"]])
    elif ref:
        pages.append(sheets.pairs(film_file, ref, PROD / "review" / f"{name}-beside-reference.jpg"))
    else:                                                                        # nothing to stand beside: one of the studio's finished films shows the level
        level = STUDIO / "examples" / str(recipe().get("level", "")) / "film.mp4"
        if level.exists():
            pages.append(sheets.pairs(film_file, level, PROD / "review" / f"{name}-beside-example.jpg", title="ours (upper row of each pair) and a finished film of the studio about something else (lower row): the level", labels=("ours", "level")))
    cuts, _ = cut_frames(film_dir(job))
    if cuts:
        pages.append(joins(film_file, cuts, PROD / "review" / f"{name}-cuts.jpg"))
    return pages


def joins(path, cuts, out, limit=14):
    """Four frames around every cut: the last two before it and the first two after it, and one six frames later."""
    import numpy as np
    p = probe(path)
    fps = p["fps"] or 30
    chosen = cuts if len(cuts) <= limit else [cuts[round(i * (len(cuts) - 1) / (limit - 1))] for i in range(limit)]
    want = sorted({f + d for f in chosen for d in (-6, -1, 0, 6)})
    w = 148 if p["h"] >= p["w"] else 260
    got = {}
    for i, im in enumerate(frames(path, w)):
        if i in want:
            got[i] = im.copy()
        if i > want[-1]:
            break
    cells = []
    for f in chosen:
        for d in (-6, -1, 0, 6):
            if f + d in got:
                cells.append((got[f + d], f"cut {f / fps:.2f}s" if d == -6 else f"{d:+d}"))
            else:
                cells.append((np.zeros_like(next(iter(got.values()))), ""))
    return sheets.page(cells, 8 if p["h"] >= p["w"] else 4, out, title="every cut: 6 frames before, the last frame, the first frame, 6 frames after")


def reference_film():
    """The film this production is measured against: the style's own, or the one the creator supplied."""
    own = PROD / "reference" / "style.mp4"
    return own if own.exists() else next(iter(sorted((PROD / "inputs").glob("reference-only.*"))), None)


def compare(job=1):
    """The export beside the reference as one video, both from their first frame, with the export's sound."""
    from PIL import Image, ImageDraw
    ours, ref = output_path(job), reference_film()
    if not ours.exists():
        raise Stop(f"{nice(ours)} doesn't exist yet: run `studio final` first.")
    if not ref:
        return say("This production has no reference film to stand beside.")
    a, b = probe(ours), probe(ref)
    tall = a["h"] >= a["w"]
    side = (lambda p: (round(1080 * p["w"] / p["h"] / 2) * 2, 1080)) if tall else (lambda p: (960, round(960 * p["h"] / p["w"] / 2) * 2))
    (aw, ah), (bw, bh) = side(a), side(b)
    gap, top = 24, 56
    W, H = (aw + bw + gap * 3) // 2 * 2, (max(ah, bh) + top + gap) // 2 * 2
    board = Image.new("RGB", (W, H), (22, 22, 24))
    d = ImageDraw.Draw(board)
    for x, w, text in ((gap, aw, "THIS FILM"), (gap * 2 + aw, bw, "REFERENCE")):
        d.text((x + w / 2, top / 2), text, fill=(236, 236, 236), font=sheets.font(26), anchor="mm")
    back = PROD / "review" / "side-by-side.png"
    board.save(back)
    out = PROD / "review" / f"side-by-side-{int(job):03d}.mp4"
    fps = min(60, max(24, round(max(a["fps"], b["fps"]))))
    ffmpeg(["-loop", "1", "-framerate", fps, "-i", back, "-i", ours, "-stream_loop", "-1", "-i", ref, "-filter_complex",
            f"[1:v]fps={fps},scale={aw}:{ah}:flags=lanczos[a];[2:v]fps={fps},scale={bw}:{bh}:flags=lanczos[b];[0:v][a]overlay={gap}:{top}:shortest=1[x];[x][b]overlay={gap * 2 + aw}:{top}[v]",
            "-map", "[v]", "-map", "1:a?", "-t", f"{a['seconds']:.3f}", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], timeout=1800)
    back.unlink()
    say(f"Side by side: {nice(out)}. Left this film with its sound, right the reference" + (", which starts again when it ends" if b["seconds"] < a["seconds"] - 0.2 else "") + ".")


def draft(job=1):
    import gate
    film = film_dir(job)
    k = kind(film)
    if not k:
        raise Stop("There is no film source yet. Write it first (see STUDIO.md).")
    rows = build(job, quiet=True)
    bad = [r for r in rows if r["severity"] == "error"]
    if bad:
        raise Stop("The page has errors, so nothing was rendered:\n" + "\n".join(f"  {r['code']}: {r['message']}" for r in bad[:8]))
    pic = picture(job, "draft")
    mix = mixed(job, pic)
    out = PROD / "review" / f"draft{'' if int(job) == 1 else '-' + str(job)}.mp4"
    out.parent.mkdir(exist_ok=True)
    ffmpeg(["-i", pic, *(["-i", mix, "-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "192k", "-shortest"] if mix else ["-map", "0"]), "-c:v", "copy", "-movflags", "+faststart", out])
    pages = sheets_of(out, job, "draft" if int(job) == 1 else f"draft-{job}")
    say("The draft is " + nice(out) + f" ({probe(out)['seconds']:.2f} s). Look at every one of these pages before you go on:")
    for p in pages:
        say("  " + nice(p))
    gate.report(gate.check(job, out, stage="draft"))


def final(job=1):
    import gate
    film = film_dir(job)
    out = output_path(job)
    if out.suffix == ".png":
        return picture_out(job, out)
    k = kind(film)
    if k:
        rows = build(job, quiet=True)
        bad = [r for r in rows if r["severity"] == "error"]
        if bad:
            raise Stop("The page has errors, so nothing was rendered:\n" + "\n".join(f"  {r['code']}: {r['message']}" for r in bad[:8]))
        pic = picture(job, "delivery")
        mix = mixed(job, pic)
        out.parent.mkdir(exist_ok=True)
        fin = recipe().get("finish")
        if fin:
            args = [sys.executable, "-I", KITS / recipe()["finisher"], pic, out]
            for key, v in fin.items():
                args += ["--" + key, v]
            if mix:
                args += ["--audio", mix]
            r = run(args, cwd=PROD, env={"PYTHONIOENCODING": "utf-8"}, timeout=3600)
            if r.returncode:
                raise Stop("The finish failed: " + (r.stdout + r.stderr).decode(errors="replace")[-700:])
        elif mix:
            ffmpeg(["-i", pic, "-i", mix, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", out])
        else:
            shutil.copy2(pic, out)
    elif not out.exists():
        raise Stop(f"There is no film source in {nice(film)}/ and no {nice(out)}.")
    pages = sheets_of(out, job, "final" if int(job) == 1 else f"final-{job}")
    say("Delivered: " + nice(out) + f" ({probe(out)['seconds']:.2f} s). Look at:")
    for p in pages:
        say("  " + nice(p))
    gate.report(gate.check(job, out, stage="final"))


def picture_out(job, out):
    """A still design: the first frame of a page with one scene (film/src/film.html), at its own size."""
    film = film_dir(job)
    k = kind(film)
    if k and k != "page":
        bad = [r for r in build(job, quiet=True) if r["severity"] == "error"]
        if bad:
            raise Stop("The page has errors, so nothing was made:\n" + "\n".join(f"  {r['code']}: {r['message']}" for r in bad[:8]))
    folder = PROD / "review" / "stills"
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    if k == "page":
        w, h = size()
        page_render(film, [folder], ["--at", "0"], w, h, timeout=300)
    elif k:
        hyperframes(["snapshot", project(film, k), "--at", "0", "--no-end", "--keep", "--output", folder], cwd=project(film, k), timeout=300)
    elif out.exists():
        return say(f"{nice(out)} is ready.")
    else:
        raise Stop("There is no design yet: write film/src/film.html with one scene (see STUDIO.md).")
    made = next(iter(sorted(folder.rglob("at-*.png"))), None)
    if not made:
        raise Stop("No picture was made.")
    out.parent.mkdir(exist_ok=True)
    shutil.copy2(made, out)
    p = probe(out)
    say(f"Delivered: {nice(out)}, {p['w']} x {p['h']}. Open it at full size and check every word and edge.")


def start(job=1):
    """Put the style's working base into film/, for the styles that have one."""
    film = film_dir(job)
    base = recipe().get("base")
    if not base:
        for d in ("src", "art", "sound"):
            (film / d).mkdir(parents=True, exist_ok=True)
        say(f"{nice(film)}/ is ready: write script.json, art/art.json, src/film.html and sound/sound.json. Finished films, scene by scene: ./studio.cmd example")
        return
    if (film / "index.html").exists():
        return say(f"{nice(film)}/index.html is already there; nothing was changed.")
    src = PROD / base["from"]
    film.mkdir(exist_ok=True)
    for name in base["files"]:
        a, b = src / name, film / name
        if a.is_dir():
            shutil.copytree(a, b, dirs_exist_ok=True)
        elif a.exists():
            b.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(a, b)
    say(f"The style's own working files are in {nice(film)}/: rebuild them for this film.")


def world(job=1):
    """The 3D set: its manual, and a small working film to begin from where there is none yet."""
    film, page = film_dir(job), film_dir(job) / "index.html"
    say((STUDIO / "guides" / "world.md").read_text(encoding="utf-8").strip() + "\n")
    if kind(film):
        return say(f"{nice(film)}/ has a film already, so nothing was put there. The small film this page speaks of: " + str(STUDIO / "kit" / "stage" / "start.html"))
    page.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(STUDIO / "kit" / "stage" / "start.html", page)
    say(f"{nice(page)} is there now: the small film from this page, ready to look at. Rebuild it for yours.")


def vary(job, base=1):
    """One film in several versions: this output begins as a copy of a finished one, and only what differs is made again. The voice keeps
    every line whose words stay the same, so the shared part sounds and looks the same in all of them."""
    a, b = film_dir(base), film_dir(job)
    output_path(job)
    if a == b:
        raise Stop("Name the output that gets the copy: ./studio.cmd vary --job 2")
    if not kind(a):
        raise Stop(f"{nice(a)} has no film yet. Finish that one first: every version takes over what is in it.")
    if kind(b):
        raise Stop(f"{nice(b)} already has its own film.")
    shutil.copytree(a, b, dirs_exist_ok=True, ignore=lambda folder, names: [n for n in names if n in ("renders", "hf")] if os.path.abspath(folder) == str(a) else [])
    say(f"{nice(b)}/ is now a copy of {nice(a)}/. Change in it only what the brief for output {job} changes, then: voice, build, look, draft, each with --job {job}. "
        f"A version whose opening line fills the same place (\"at\" and \"until\" in script.json) keeps every cut after it on the same frame.")
