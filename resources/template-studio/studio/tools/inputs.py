"""What the owner supplied, looked at once and properly: every picture on one sheet, every video shot by shot with what is said in it,
recordings with their words, songs with their beat, documents as text. Writes review/inputs.md and the sheets it names."""
import re

import numpy as np
from PIL import Image, ImageOps

import footage
import sheets
from common import PROD, Stop, audio, film_dir, hyperframes, json_in, loudness, nice, probe, production, recipe, run, say, still, write_json

TEXTS = (".txt", ".md", ".csv", ".json", ".srt", ".vtt")


def colours(rgb, n=4):
    """The main colours of a picture, the most common first."""
    px = rgb.reshape(-1, 3).astype(np.float32)
    if len(px) > 6000:
        px = px[np.random.default_rng(1).choice(len(px), 6000, replace=False)]
    if not len(px):
        return []
    import cv2
    k = min(n, len(np.unique(px, axis=0)))
    _, label, mid = cv2.kmeans(px, k, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 0.5), 2, cv2.KMEANS_PP_CENTERS)
    share = np.bincount(label.ravel(), minlength=k) / len(px)
    return [("#%02x%02x%02x" % tuple(int(v) for v in mid[i]), share[i]) for i in np.argsort(-share)]


def picture(p):
    im = ImageOps.exif_transpose(Image.open(p))
    w, h = im.size
    rgba = np.asarray(im.convert("RGBA").resize((max(1, round(w * 260 / max(w, h))), max(1, round(h * 260 / max(w, h)))), Image.LANCZOS))
    clear = float((rgba[..., 3] < 24).mean())
    solid = rgba[rgba[..., 3] > 200][:, :3]
    main = colours(solid)
    edge = np.concatenate([rgba[0], rgba[-1], rgba[:, 0], rgba[:, -1]])
    plain = clear < 0.01 and float(edge[:, :3].std(0).mean()) < 7
    notes = []
    r = w / h
    if clear > 0.02:
        lum = float((solid @ np.array([.299, .587, .114])).mean()) if len(solid) else 128
        notes.append(f"a cut-out on nothing ({clear:.0%} see-through)" + (", dark: needs a light ground" if lum < 60 else ", light: needs a dark ground" if lum > 205 else ""))
    elif plain and not (0.40 <= r <= 0.56 and h >= 1000):
        notes.append(f"stands on a plain ground {'#%02x%02x%02x' % tuple(int(v) for v in np.median(edge[:, :3], 0))}: cut it out before it goes on another colour (film/art/art.json, \"src\")")
    if 0.40 <= r <= 0.56 and h >= 1000 and clear < 0.01:
        notes.append("the shape of a phone screen: show it inside .o-phone")
    elif 1.3 <= r <= 2.4 and w >= 1000 and clear < 0.01 and len(np.unique(rgba[..., :3].reshape(-1, 3) // 16, axis=0)) < 900:
        notes.append("looks like a computer screen or a graphic: show it inside .o-window, or fill the frame with one part of it")
    if max(w, h) < 900:
        notes.append(f"small: at most {round(max(w, h) * 1.3)} px on screen stays sharp")
    return {"kind": "picture", "size": f"{w} x {h}", "notes": notes, "colours": main, "thumb": rgba}


def on_card(rgba, size=250):
    """A picture on a two-tone ground, so that light and dark cut-outs both show."""
    out = np.full((size, size, 3), 232, np.uint8)
    out[:, size // 2:] = 70
    h, w = rgba.shape[:2]
    k = min(size / w, size / h)
    im = np.asarray(Image.fromarray(rgba).resize((max(1, int(w * k)), max(1, int(h * k))), Image.LANCZOS)).astype(np.float32)
    y, x = (size - im.shape[0]) // 2, (size - im.shape[1]) // 2
    a = im[..., 3:] / 255
    part = out[y:y + im.shape[0], x:x + im.shape[1]]
    part[:] = (im[..., :3] * a + part * (1 - a)).astype(np.uint8)
    return out


def film(p, lines):
    q = probe(p)
    cuts = footage.cuts(p)
    shape = "upright" if q["h"] > q["w"] else "square" if q["h"] == q["w"] else "wide"
    lines.append(f"- {q['w']} x {q['h']} ({shape}), {q['fps']:.4g} pictures a second, {q['seconds']:.2f} s, {len(cuts) + 1} shot{'s' if cuts else ''}, "
                 + ("with sound" if q["audio"] else "no sound") + (", HDR (the studio converts it)" if q["hdr"] else ""))
    every = max(0.5, q["seconds"] / 47.9)
    pages = sheets.overview(p, PROD / "review" / f"in-{p.stem}.jpg", every=every, title=nice(p))
    lines.append("- Look at " + ", ".join(nice(x) for x in pages) + f" (one picture every {every:.2g} s)")
    if cuts:
        edges = [0.0, *cuts, q["seconds"]]
        shots = [f"{a:.2f}-{b:.2f}" for a, b in zip(edges, edges[1:])]
        lines.append(f"- Shots, in seconds: {', '.join(shots[:40])}" + (f" and {len(shots) - 40} more (studio cuts {nice(p)})" if len(shots) > 40 else ""))
    dark = [d for d in footage.black(p) if d[1] - d[0] > 0.1]
    if dark:
        lines.append("- Black: " + ", ".join(f"{a:.2f}-{b:.2f}" for a, b in dark[:12]))
    if q["audio"]:
        talk(p, lines, q)
    return pages


def talk(p, lines, q):
    ws = footage.words(p)
    said = sum(min(w["b"] - w["a"], 0.6) for w in ws)
    if len(ws) >= 4 and said > min(2.0, q["seconds"] * 0.06):
        lines.append(f"- Speech, {len(ws)} words. Quote these words in film/edit.json (from and to are found by themselves):")
        ss = footage.sentences(ws)
        lines += [f'    {s["from"]:7.2f}-{s["to"]:7.2f}  {s["text"]}' for s in ss[:90]]
        if len(ss) > 90:
            lines.append(f"    ... {len(ss) - 90} more sentences: studio words {nice(p)} --from {ss[90]['from']:.0f}")
        return
    m = loudness(p)
    if m["lufs"] < -62:
        lines.append("- Its sound is silent.")
        return
    b = beats(p)
    if b and b.get("count", 0) >= 8:
        lines.append(f"- Music or rhythm: {b['bpm']:.0f} beats a minute, {b['count']} beats, {m['lufs']} LUFS. studio beats {nice(p)} gives the film its frames.")
    else:
        lines.append(f"- Natural sound, {m['lufs']} LUFS, no speech.")


def beats(p):
    if p.suffix.lower() not in footage.SONGS and p.suffix.lower() not in footage.MOVIES:
        return None

    def make():
        r = hyperframes(["beats", p, "--json"], timeout=600, check=False)
        d = json_in(r.stdout.decode(errors="replace")) or {}
        return {"bpm": d.get("bpm") or 0, "count": d.get("count") or 0, "times": d.get("beatTimes") or []}
    return footage.kept(p, "beats", make)


def document(p, lines):
    text = ""
    if p.suffix.lower() == ".pdf":
        r = None
        try:
            r = run(["pdftotext", "-layout", "-enc", "UTF-8", p, "-"], timeout=120)
        except Stop:
            pass
        if r is not None and not r.returncode:
            text = r.stdout.decode(errors="replace")
        else:
            try:
                import pypdf
                text = "\n".join((x.extract_text() or "") for x in pypdf.PdfReader(str(p)).pages)
            except Exception:
                text = ""
        if not text.strip():
            lines.append("- A PDF whose text can't be read here. Open it yourself, or ask for its text.")
            return
        out = PROD / "review" / f"in-{p.stem}.txt"
        out.write_text(text, encoding="utf-8")
        lines.append(f"- {len(text.split())} words; the whole text is in {nice(out)}")
    else:
        text = p.read_text(encoding="utf-8-sig", errors="replace")
        lines.append(f"- {len(text.split())} words. Read the file itself: it may hold the brief, the script or the facts.")
    head = [x.rstrip() for x in text.splitlines() if x.strip()][:14]
    lines += ["    " + x[:180] for x in head]


def make():
    folder = PROD / "inputs"
    files = sorted(p for p in folder.rglob("*") if p.is_file()) if folder.is_dir() else []
    pr = production()
    out = ["# What was supplied", ""]
    if not files:
        out.append("Nothing. Find the film's pictures (studio photo) or make them (studio art), and say nothing that would need proof from the owner.")
    cells, problems = [], []
    for p in files:
        kind = p.suffix.lower()
        out += [f"## {nice(p)}", ""]
        try:
            if kind in footage.STILLS:
                d = picture(p)
                out.append(f"- Picture, {d['size']}. " + (". ".join(n[0].upper() + n[1:] for n in d["notes"]) + "." if d["notes"] else "A photograph or a full picture."))
                if d["colours"]:
                    out.append("- Main colours: " + ", ".join(f"{c} {s:.0%}" for c, s in d["colours"]))
                cells.append((on_card(d["thumb"]), f"{p.name[:26]}  {d['size']}"))
            elif kind in footage.MOVIES:
                film(p, out)
                q = probe(p)
                pic = still(p, q["seconds"] * 0.4, 250)
                cells.append((on_card(np.dstack([pic, np.full(pic.shape[:2], 255, np.uint8)])), f"{p.name[:26]}  {q['seconds']:.0f} s"))
            elif kind in footage.SONGS:
                q = probe(p)
                out.append(f"- Sound, {q['seconds']:.2f} s")
                talk(p, out, q)
            elif kind in TEXTS or kind == ".pdf":
                document(p, out)
            else:
                out.append("- A kind of file the studio can't use.")
        except (Stop, OSError, ValueError) as err:
            problems.append(p.name)
            out.append(f"- Can't be read: {str(err)[:200]}")
        out.append("")
    kit = (pr.get("settings") or {}).get("kit") or pr.get("kit") or {}
    if isinstance(kit, dict) and any(kit.get(k) for k in ("name", "colors", "colours", "accent", "font", "voice")):
        out += ["## The brand", "", "- " + "; ".join(f"{k}: {v}" for k, v in kit.items() if v and k not in ("id", "logo", "productImage"))[:900], ""]
    (PROD / "review").mkdir(exist_ok=True)
    note = PROD / "review" / "inputs.md"
    text = "\n".join(out).rstrip() + "\n"
    note.write_text(text, encoding="utf-8", newline="\n")
    say(text)
    if cells:
        sheet = sheets.page(cells[:42], min(6, len(cells)), PROD / "review" / "inputs.jpg", title="what was supplied (half on light, half on dark)")
        say("Look at " + nice(sheet) + " and every sheet named above: the film must use what is really in these files.")
    say(f"Written: {nice(note)}")
    if problems:
        say("Can't be read: " + ", ".join(problems) + ". Tell the owner.")


def song(path, job=1):
    """A song's beats as the film's frames: film/sound/beats.json."""
    b = beats(path)
    if not b or b["count"] < 4:
        raise Stop(f"No steady beat was found in {nice(path)}. Time the scenes by the words or by plain frames instead.")
    x = audio(path, 1, 22050)[:, 0]
    hop = 220
    env = np.sqrt((x[:len(x) // hop * hop].reshape(-1, hop) ** 2).mean(1) + 1e-12)
    strong = [float(env[int(t * 22050 / hop):int(t * 22050 / hop) + 12].max(initial=0)) for t in b["times"]]
    phase = max(range(4), key=lambda k: float(np.mean(strong[k::4])) if strong[k::4] else 0.0)       # the loudest of every four is most likely the bar's first beat
    fps = recipe().get("fps", 30)
    p = write_json(film_dir(job) / "sound" / "beats.json", {"song": nice(path), "bpm": b["bpm"], "bar_starts_at_beat": phase, "fps": fps, "frames": [round(t * fps) for t in b["times"]], "strength": [round(s / max(strong), 2) for s in strong]})
    say(f"{nice(path)}: {b['bpm']:.1f} beats a minute, {b['count']} beats. Bars most likely start on beat {phase} and every fourth after it.")
    say("  " + "  ".join(f"#{i}@{round(t * fps)}" for i, t in enumerate(b["times"][:64])) + (" ..." if b["count"] > 64 else ""))
    say(f'Written: {nice(p)}. In the page a scene can start on data-from="#{phase + 4}", and any time inside it can be "#{phase + 5}+2". Put the song into film/sound/sound.json as "music": "{nice(path)}".')
