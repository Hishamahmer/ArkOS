"""The studio's gate: is this film finished, and does it hold up beside the reference? Every number is measured on the
finished file by the same code that measured the reference. "must" stops a delivery; "should" is what to improve."""

import numpy as np

from common import PROD, STUDIO, Stop, film_dir, frames, nice, probe, production, quiet, read_json, recipe, say, sha, silent, size, write_json
from measure import VERSION, blinks, measure

# measure: (direction, how far it may be from the style's own films, what it means, what to do about it)
STYLE = [
    ("moving_area", "min", 0.62, "how much of the picture is moving", "Give every layer its own slow drift, push, turn or arrival, so that the picture is never one still board with a zoom."),
    ("motion", "min", 0.55, "how much the picture moves", "Make the moves larger and keep a camera push running through every scene."),
    ("still_share", "max", 1.6, "frames in which nothing moves", "Nothing may stop: keep a slow push and drifting depth layers running under every hold."),
    ("empty_area", "max", 1.22, "empty ground", "Fill the frame: larger things, a second plane behind and one near the lens, texture on the ground."),
    ("detail", "min", 0.72, "detail in the picture", "Use photographed or generated objects with real material and light instead of flat shapes, and larger."),
    ("colour", "min", 0.45, "colour", "Show things in their own natural colours; only the ground stays neutral."),
    ("cuts_a_second", "min", 0.55, "how often the picture changes", "Split the longest scenes at a turn in the voice."),
    ("longest_shot_s", "max", 1.45, "the longest time without a cut", "Give the longest scene a cut, a punch-in or a change of ground at its turn."),
]


def reference():
    """What the style's own films measure. Shipped styles were measured once; a person's own reference is measured here."""
    own = PROD / "reference" / "style.mp4"
    if not own.exists():
        own = next(iter(sorted((PROD / "inputs").glob("reference-only.*"))), None)
    rows = []
    if own:
        ready = STUDIO / "targets" / f"{sha(own)[:16]}.json"
        rows.append(read_json(ready) if ready.exists() and read_json(ready).get("version") == VERSION else measure(own))
    for mark in recipe().get("like", []):
        p = STUDIO / "targets" / f"{mark}.json"
        if p.exists() and not any(r["sha256"].startswith(mark) for r in rows):
            rows.append(read_json(p))
    return own, rows


def reused(path, own):
    """The share of our pictures that are the reference's own pictures."""
    def prints(p):
        out = []
        for im in frames(p, 32, fps=2):
            g = im.mean(2)
            g = g[: g.shape[0] // 8 * 8]
            g = g.reshape(8, g.shape[0] // 8, 8, g.shape[1] // 8).mean((1, 3))
            if g.std() > 6:
                out.append((g - g.mean()) / g.std())
        return np.array(out)
    a, b = prints(path), prints(own)
    if not len(a) or not len(b):
        return 0.0
    near = (a.reshape(len(a), -1) @ b.reshape(len(b), -1).T) / 64
    return float((near.max(1) > 0.985).mean())


def check(job, path, stage="final"):
    film, pr, rc = film_dir(job), production(), recipe()
    settings = pr.get("settings") or {}
    must, should = [], []
    m = measure(path)
    fail = lambda rows, name, value, want, do: rows.append({"check": name, "value": value, "want": want, "do": do})

    # ---- the file itself
    w, h = size()
    if abs(m["width"] / m["height"] - w / h) > 0.01:
        fail(must, "frame shape", f"{m['width']}x{m['height']}", f"{w}x{h}", "Render at the requested shape (./studio.cmd format says which one it is).")
    if stage == "final" and min(m["width"], m["height"]) < 1080:
        fail(must, "size", f"{m['width']}x{m['height']}", "at least 1080 on the short side", "Render at full size.")
    if m["fps"] < 23.9:
        fail(must, "frame rate", m["fps"], "24 or more", "Render at the style's frame rate.")
    asked = settings.get("seconds") or settings.get("duration")
    if isinstance(asked, (int, float)) and asked > 0 and abs(m["seconds"] - asked) > max(2.0, asked * 0.12):
        fail(must, "length", f"{m['seconds']:.1f} s", f"about {asked} s, as asked", "Change the script so that the film comes out at the requested length.")
    elif rc.get("seconds") and not asked and not rc["seconds"][0] <= m["seconds"] <= rc["seconds"][1]:
        fail(should, "length", f"{m['seconds']:.1f} s", f"{rc['seconds'][0]} to {rc['seconds'][1]} s", "Tighten or complete the script.")

    # ---- what a viewer would call broken
    if m["blank_seconds"] > 0.12:
        fail(must, "empty frames", f"{m['blank_seconds']} s blank, from frame {m['blank_frames'][0]}", "none", "Start the next scene's things before the cut, so that no frame is bare.")
    if len(m["flash_frames"]) > 2:
        fail(should, "single-frame flashes", str(m["flash_frames"][:6]), "none", "Check these frames: one picture stands between two others.")
    lost = blinks(path)
    if lost["every"]:
        fail(must, "a picture drops out", f"every {lost['every']} frames, from frame {lost['frames'][0]}", "never", "One of the drawing processes lost a picture: render again (./studio.cmd draft or final).")
    if rc.get("still", True):
        if m["longest_still_s"] > 0.5:
            fail(must if m["longest_still_s"] > 1.8 else should, "a frozen picture", f"{m['longest_still_s']} s from {m['longest_still_at_s']} s", "under 0.5 s inside the film", "Keep a slow push and the depth layers moving there.")
        if m["end_rest_s"] > 2.7:
            fail(must if m["end_rest_s"] > 4 else should, "the end card stands too long", f"{m['end_rest_s']} s", "2 to 2.5 s", "End the film there, or let the card finish later.")
    s = m["sound"]
    if not s:
        if not silent(job):
            fail(must, "sound", "none", "a voice or a score, mixed", "Run `studio sound`, then `studio final`.")
    else:
        if not -16.2 <= s["lufs"] <= -13.0:
            fail(must, "loudness", f"{s['lufs']} LUFS", "-14.4 LUFS", "Use the studio's own mix (`studio final` lays it).")
        if s["peak_dbtp"] > -0.8:
            fail(must, "true peak", f"{s['peak_dbtp']} dBTP", "-1.2 or lower", "Use the studio's own mix.")
        if s["longest_silence_s"] > 0.7 and s["silence_at_s"] < m["seconds"] - 1.2:
            fail(must, "a hole in the sound", f"{s['longest_silence_s']} s from {s['silence_at_s']} s", "no silence inside the film", "Give the film a score, or a room under the pause.")
        if abs(s["seconds"] - m["seconds"]) > 0.25:
            fail(should, "sound length", f"{s['seconds']:.2f} s of {m['seconds']:.2f} s", "the same length", "Mix the sound for the film's whole length.")
    plan, mix = read_json(film / "sound" / "sound.json", {}), read_json(film / "sound" / "mix.json", {})
    if mix and not mix.get("score") and rc.get("music", True) and not (film / "edit.json").exists() and not quiet(job, plan.get("no_music")):
        fail(must if rc.get("music") == "carries" else should, "no music", "the film has no score", "a score written for this film",
             'Give sound.json a "score" with a mood that suits the film and sections that follow its argument (./studio.cmd sounds moods), then ./studio.cmd sound.')
    lines = read_json(film / "voice" / "lines.json", {})
    if lines and lines.get("engine") not in ("recording", "footage") and not lines.get("timed") and lines.get("words_per_minute_overall", 0) > rc.get("pace", 165):
        fail(should, "the voice's pace", f"{lines['words_per_minute_overall']} words a minute", "130 to 155", 'Lower "speed", lengthen "pause", or cut words.')
    cues = read_json(film / "hf" / "cues.json", {})
    noise = [e for e in cues.get("events", []) if e["kind"] in ("pop", "tick", "chime", "tap", "ding")]
    if len(noise) > 3:
        fail(should, "sounds with no cause", f"{len(noise)} pops, ticks or chimes", "none on words", "Remove them. Sound belongs to what visibly happens.")

    # ---- beside the style's own films
    own, rows = reference()
    if own and own.exists() and stage == "final":
        share = reused(path, own)
        if share > 0.08:
            fail(must, "the reference's own pictures", f"{share:.0%} of the film", "none", "Make this film's own pictures; the reference is only for timing and quality.")
    if pr.get("recipe") == "reference" and own and rows and not (isinstance(asked, (int, float)) and asked > 0):
        remade(m, rows[0], must, should, fail)
    score, advice = [], rc.get("advice", {})                                     # a style may need other words than the rest: its colour is one accent, not natural colour
    for key, way, room, name, do in STYLE if rows else []:
        room = rc.get("rules", {}).get(key, room)
        if room is None:
            continue
        theirs = [r[key] for r in rows]
        limit = (min(theirs) if key != "colour" else float(np.median(theirs))) * room if way == "min" else max(theirs) * room + (0.03 if key.endswith("share") else 0)
        ok = m[key] >= limit if way == "min" else m[key] <= limit
        near = 1.0 if ok else float(np.clip(m[key] / limit if way == "min" else limit / max(m[key], 1e-6), 0, 1))
        score.append(near)
        if not ok:
            fail(should, name, m[key], f"{'at least' if way == 'min' else 'at most'} {limit:.3g} (the style's films: {', '.join(f'{v:.3g}' for v in theirs)})", advice.get(key, do))
    for key, way, _, name, do in STYLE if not rows else []:                      # no film to compare with: what no good film of the studio falls below
        limit = rc.get("floor", {}).get(key)
        if limit is None or (film / "edit.json").exists() and key not in ("still_share", "empty_area"):
            continue
        if m[key] < limit if way == "min" else m[key] > limit:
            fail(should, name, m[key], f"{'at least' if way == 'min' else 'at most'} {limit:g}", advice.get(key, do))
    if rows and m["ground"] and rc.get("finish", {}).get("ground") and stage == "final" and abs(m["ground"] - rc["finish"]["ground"]) > 6:
        fail(should, "the page's ground", m["ground"], rc["finish"]["ground"], "Keep the kit's own light ground.")
    page = read_json(PROD / "review" / f"page-check{'' if int(job) == 1 else '-' + film.name}.json", [])
    for f in page:
        if f["severity"] == "error":
            fail(must, f["code"], f"x{f['count']}", "none", f["message"])
        elif f["code"] in rc.get("watch", ["clipped_text", "text_box_overflow", "container_overflow", "canvas_overflow", "content_overlap", "text_occluded", "text_over_face", "text_over_line",
                                         "text_not_painted", "text_below_floor", "hard_to_read", "only_words", "words_over_edge", "image_missing_from_frame", "dead_stretch", "blank_span", "line_unread"]):
            fail(should, f["code"], f"x{f['count']}" + (f" at {f['at'][0]} s" if f["at"] else ""), "none", f["message"])
    out = {"job": int(job), "stage": stage, "file": nice(path), "sha256": m["sha256"], "ok": not must, "must": must, "should": should,
           "style_match": round(100 * float(np.mean(score))) if score else None,
           "numbers": {k: m[k] for k in ("width", "height", "fps", "seconds", "cuts_a_second", "longest_shot_s", "moving_area", "motion", "still_share", "longest_still_s", "end_rest_s", "empty_area", "detail", "colour", "ground")},
           "sound": s}
    write_json(PROD / "review" / f"check-{int(job):03d}.json", out)
    return out


def remade(m, ref, must, should, fail):
    """A film made after another one keeps that one's length and cuts on the same moments."""
    theirs, ours = ([c / min(x["fps"], 30.0) for c in x["cuts"]] for x in (ref, m))
    off = m["seconds"] - ref["seconds"]
    if abs(off) > 0.35:
        fail(must if abs(off) > 1.5 else should, "the original's length", f"{m['seconds']:.2f} s", f"{ref['seconds']:.2f} s", "Keep every shot as long as it is in review/reference.md.")
    missed = [t for t in theirs if min((abs(t - o) for o in ours), default=9.0) > 0.085]
    if theirs and len(missed) > 0.2 * len(theirs):
        fail(should, "cuts on the original's frames", f"{len(theirs) - len(missed)} of {len(theirs)}", "at least 80 %",
             "No cut within two frames of " + ", ".join(f"f{round(t * 30)}" for t in missed[:14]) + ". Check in review/reference.md that these are cuts and not a caption or a fast hand; then set the scene's data-f there.")


def report(c):
    n = c["numbers"]
    say(f"\nCheck of {c['file']}: {n['width']}x{n['height']}, {n['fps']:g} fps, {n['seconds']:.2f} s" + (f", {c['sound']['lufs']} LUFS, peak {c['sound']['peak_dbtp']} dBTP" if c["sound"] else ", no sound"))
    for title, rows in (("MUST be fixed", c["must"]), ("SHOULD be better", c["should"])):
        if rows:
            say(title + ":")
            for r in rows:
                say(f"  - {r['check']}: {r['value']} (wanted: {r['want']}). {r['do']}")
    if not c["must"] and not c["should"]:
        say("Every measured check passes." + (f" It measures {c['style_match']}% of the style's own films." if c["style_match"] is not None else ""))
    elif not c["must"]:
        say("Nothing blocks a delivery. The points above are what separates it from the reference.")


def run_check(job=1):
    from common import output_path
    out = output_path(job)
    if not out.exists():
        d = PROD / "review" / f"draft{'' if int(job) == 1 else '-' + str(job)}.mp4"
        if not d.exists():
            raise Stop(f"Neither {nice(out)} nor a draft exists yet.")
        return report(check(job, d, stage="draft"))
    if out.suffix != ".mp4":
        return say(f"{nice(out)}: " + (f"{probe(out)['w']} x {probe(out)['h']}" if out.suffix == ".png" else f"{out.stat().st_size} bytes"))
    report(check(job, out))
