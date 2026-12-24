"""A film's own pictures: made one by one, cut out of their flat ground, and given a soft shadow of their own.

Reads   film/art/art.json
  {"styles": {"object": "words added to every picture of that kind"},
   "pictures": [{"name": "stopwatch", "kind": "object", "prompt": "...", "shape": "1:1", "key": "green"}],
   "tilt": {"stopwatch": "down-right"}}
  key    "green" (made on flat green, cut out), "glass" (the same for see-through things), "white" or "border" (made on a plain ground,
         cut out), "photo" (a whole photograph that fills the frame), "none" (kept whole)
  gaps   true for a net, a lattice, spokes, a fence, loose hair: every trace of the ground between the parts goes. Things that are green themselves stay
         green by default; say false when a small bright green detail (a lamp, a gem) disappears
  shape  "1:1", "2:3", "3:2", "9:16", "16:9" · grey true takes the colour out · refs ["film/art/x_c1.png"] the look or the person to keep
  poses  ["...", "..."]: the same subject in several moments, made as one sheet and split: <name>-1, <name>-2 ... all on one canvas
         ("align": "bottom" (feet on one line), "top", "left", "right" or "centre")
  finish "shadow" (a long soft shadow: things on light paper) or "sticker" (a thin cream edge cut with scissors, a short shadow);
         "outline": 0 leaves the edge away. It can stand once at the top of the file, for every picture
  tilt   which end of a thing falls out of focus ("down-right", "up-left", ...): s/<name>_t.png
A picture that EXISTS (the owner's, or one found with studio photo) has "src" in place of "prompt", and nothing is generated for it:
   {"name": "bottle", "src": "inputs/product.png"}      {"name": "harbour", "src": "film/photos/harbour.jpg", "key": "photo", "focus": [0.7, 0.4]}
  key    left out: a see-through picture stays as it is, a plain ground is cut away, anything else is kept whole. "person" cuts out people,
         "object" the thing in the middle ("box": [0.2, 0.1, 0.8, 0.95] says where it is, in shares of the picture), "photo" fills the frame
  focus  what a "photo" must keep when it is cropped to the frame: "face" or [x, y] in shares (left out: a face, else the middle)
  pan    true: a wide (or tall) photo keeps its whole length, for a slow move along it: <img class="o-photo pan" ...>
  front  true: a "photo" also as p/<name>-front.png, everything in it that is not sky, so that a thing or a word can stand between the sky and the roofs
Writes  film/src/assets/art/<name>.png          the cut-out
        film/src/assets/art/s/<name>.png        finished, with its shadow; s/art.css sizes it (class "o-<name>")
        film/src/assets/art/b/<name>.png        out of focus, for a large copy near the lens
        film/src/assets/art/p/<name>.jpg        a "photo", fitted to the frame with a tenth to spare for camera moves
"""
import re
import shutil
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

import footage
import images
import matte
from common import Stop, ffmpeg, film_dir, hyperframes, inside, nice, read_json, recipe, say, size, write_json

GREEN = ("The object is alone on a perfectly flat, evenly lit, pure chroma-key green background (#00FF00) that fills the whole picture: no floor, no cast shadow, "
         "no reflection, no green light on the object. The whole object is inside the picture with a clear margin. No words, letters, numbers or logos.")
SHEET = ("ONE picture that shows the SAME subject {n} times side by side in one row, from left to right: identical in every way, at exactly the same size, seen from the same side, "
         "in the same light, with wide empty gaps between them. They are {n} moments of one movement: {what}")
WHITE = "The object is alone on a perfectly flat, plain white background with no cast shadow and a clear margin on every side. No words, letters, numbers or logos."
LAYERS = [(8, 14, 9, 0.30), (34, 58, 38, 0.22), (84, 138, 86, 0.13)]            # right, down, softness, strength for a thing 1000 px wide
PAD = (70, 50, 330, 380)


def load(path, flags=cv2.IMREAD_UNCHANGED):
    return cv2.imdecode(np.fromfile(str(path), np.uint8), flags)


def store(path, im):
    path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imencode(".png", im)[1].tofile(str(path))


def newest(folder, name):
    got = [p for p in folder.glob(name + "_c*.png") if re.fullmatch(re.escape(name) + r"_c\d+\.png", p.name)]
    return max(got, key=lambda p: int(p.stem.rsplit("_c", 1)[1])) if got else None


# Words that say a thing has green of its own. Then only the ground's exact green is taken away.
GREENS = re.compile(r"\b(green|lime|emerald|mint|olive|teal|jade|moss|lea(f|ves)|plant|grass|tree|vine|fern|flower|bouquet|stem|rose|herb|basil|parsley|lettuce|salad|sandwich|burger|taco|cucumber|"
                    r"pickle|broccoli|avocado|kiwi|peas?|pepper|apple|pear|grape|melon|lemon|matcha|cactus|succulent|frog|turtle|lizard|snake|parrot|garden|forest|jungle|field|landscape|holly|wreath)\w*", re.I)


def off_green(im, over, corner, gaps=None):
    """The ground is what is as green as the corners and joined to the edge, or closed in and purely green (between two legs, inside a handle).
    Greens inside the thing, a leaf or a green bottle, stay. In a band 3 px wide round it, the ground's share is taken out of each colour.
    Fine gaps (a lattice, a net) are too small to be purely green: small patches that lean to the ground's own green count as part of it.
    gaps: True takes every such patch, False none, None only the small ones."""
    f = np.clip(over / corner, 0, 1)
    n, lab, stats, _ = cv2.connectedComponentsWithStats((f > 0.6).astype(np.uint8), connectivity=4)
    rim = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    mean = np.bincount(lab.ravel(), f.ravel(), n) / np.maximum(np.bincount(lab.ravel(), minlength=n), 1)
    is_ground = np.zeros(n, bool)
    is_ground[rim] = True
    is_ground |= (stats[:, cv2.CC_STAT_AREA] >= 6) & (mean > 0.86)
    is_ground[0] = False
    ground = is_ground[lab]
    near = cv2.dilate(ground.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    band = near & ~ground
    lattice = bool(gaps)
    if gaps is not False:
        lean = (f > 0.2) & ~near
        m, lab2, st2, _ = cv2.connectedComponentsWithStats(lean.astype(np.uint8), connectivity=8)
        size = np.maximum(st2[:, cv2.CC_STAT_AREA], 1)
        pure = np.bincount(lab2.ravel(), (over > 0.6 * np.maximum(im[..., 1], 1)).ravel().astype(np.float64), m) / size
        mixed = pure > (0.1 if gaps else 0.25)
        if not gaps:
            small = size < 0.006 * max(1, int((~ground).sum()))
            seen = small & (size >= 4)
            seen[0] = False
            some = int((seen & mixed).sum())
            lattice = some >= 12 and some >= 0.2 * seen.sum()                    # dozens of them: a lattice, and its pale gaps are gaps too
            mixed = small if lattice else small & mixed
        mixed[0] = False
        band |= (cv2.dilate(mixed[lab2].astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) & ~ground
        near |= band
    fb = np.clip(f * 1.08, 0, 1)
    alpha = np.where(ground, 0.0, np.where(band, 1 - fb, 1.0)).astype(np.float32)
    key = np.median(im[ground][::97], axis=0) if ground.any() else np.float32([0, 255, 0])
    rgb = im.copy()
    rgb[band] = np.clip((im[band] - fb[band][:, None] * key) / np.maximum(1 - fb[band], 0.08)[:, None], 0, 255)
    rgb[ground] = 0
    rim2 = (~ground if lattice else band) & (f > 0.04)
    hi, lo = np.maximum(rgb[..., 0][rim2], rgb[..., 2][rim2]), np.minimum(rgb[..., 0][rim2], rgb[..., 2][rim2])
    rgb[..., 1][rim2] = np.minimum(rgb[..., 1][rim2], 0.85 * hi + 0.15 * lo)
    glow = (cv2.dilate(ground.astype(np.uint8), np.ones((15, 15), np.uint8)) > 0) & ~ground & (f < 0.35)      # green light that fell on the rim
    rgb[..., 1][glow] = np.minimum(rgb[..., 1][glow], np.maximum(rgb[..., 0][glow], rgb[..., 2][glow]) + 6)
    inside = ~near
    return alpha, rgb, float((f[inside] > 0.25).mean()) if inside.any() else 0.0


def brought(pic, folder):
    """A picture that exists already, turned upright and kept as film/art/<name>_c1.png."""
    src, dst = inside(pic["src"]), folder / f"{pic['name']}_c1.png"
    if not src.is_file():
        raise Stop(f'{pic["name"]}: "src" is {pic["src"]}, which does not exist.')
    if src.suffix.lower() not in footage.STILLS:
        raise Stop(f'{pic["name"]}: "src" must be a picture (png, jpg, webp). For a moment of a film: studio frames, or film/edit.json.')
    seen, now = read_json(folder / "from.json", {}), footage.mark(src)
    now += "-photo" if pic.get("key") == "photo" else ""
    if seen.get(pic["name"]) != now or not dst.exists():
        im = ImageOps.exif_transpose(Image.open(src))
        im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "PA") or "transparency" in im.info else "RGB")
        most = 3600 if pic.get("key") == "photo" else 2200
        im.thumbnail((most, most), Image.LANCZOS)
        folder.mkdir(parents=True, exist_ok=True)
        im.save(dst)
        write_json(folder / "from.json", {**seen, pic["name"]: now})
    return dst


def subject(pic, src, im):
    """A person or a thing out of a photograph, by a local model. Returns (alpha, colours without the old ground)."""
    h, w = im.shape[:2]
    if pic["key"] == "person":
        out = footage.scratch() / f"{pic['name']}-person.png"
        hyperframes(["remove-background", src, "-o", out], timeout=600)
        a = load(out)[..., 3].astype(np.float32) / 255
        a = cv2.resize(a, (w, h)) if a.shape != (h, w) else a
        a = np.clip((a - 0.06) / 0.88, 0, 1)
    else:
        a = matte.alpha(np.clip(im[..., ::-1], 0, 255).astype(np.uint8), pic.get("box"))
        a = np.clip((a - 0.04) / 0.92, 0, 1)
    r = max(2, round(max(w, h) / 420))
    fine = matte.guided(im, a, r)
    near = cv2.dilate(((a > 0.03) & (a < 0.97)).astype(np.uint8), np.ones((2 * r + 1, 2 * r + 1), np.uint8)) > 0
    a = np.where(near, np.clip((fine - 0.12) / 0.76, 0, 1), np.where(a >= 0.5, 1.0, 0.0)).astype(np.float32)
    sure = (a > 0.96).astype(np.float32)                                         # in the soft edge, the colour comes from the subject beside it, not from the old ground
    s = 1.6 * r
    inner = np.dstack([cv2.GaussianBlur(im[..., c] * sure, (0, 0), s) for c in range(3)]) / np.maximum(cv2.GaussianBlur(sure, (0, 0), s), 1e-3)[..., None]
    have = cv2.GaussianBlur(sure, (0, 0), s) > 0.02
    edge = (a < 0.96) & have
    rgb = im.copy()
    rgb[edge] = im[edge] * a[edge][:, None] + inner[edge] * (1 - a[edge][:, None])
    return a, rgb


def cutout(pic, src, dst=None):
    raw = load(src)
    if raw.ndim == 2:
        raw = cv2.cvtColor(raw, cv2.COLOR_GRAY2BGR)
    own = raw[..., 3].astype(np.float32) / 255 if raw.shape[2] == 4 and (raw[..., 3] < 10).mean() > 0.02 else None
    im = raw[..., 2::-1].astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    key = pic.get("key") or ("auto" if pic.get("src") else "green")
    rgb, tinted, hint = im, 0.0, ""
    screen = im.shape[0] >= 1000 and 0.40 <= im.shape[1] / im.shape[0] <= 0.56
    if key == "auto" and screen and own is None:
        key = "none"                                                             # a phone's screen is shown whole
    if key == "auto":
        rim = np.concatenate([im[:3].reshape(-1, 3), im[-3:].reshape(-1, 3), im[:, :3].reshape(-1, 3), im[:, -3:].reshape(-1, 3)])
        flat = float((np.abs(rim - np.median(rim, axis=0)).max(1) < 14).mean())
        key = "border" if flat > 0.93 else "none"
        if key == "none" and own is None:
            hint = 'kept whole; to cut it out say "key": "object" or "person"'
    if own is not None and key != "none":
        key, alpha = "own", own                                                  # it came cut out already
    elif key in ("person", "object"):
        alpha, rgb = subject(pic, src, im)
    elif key in ("green", "glass"):
        over = g - np.maximum(r, b)
        corner = float(np.median(np.concatenate([over[:8, :8].ravel(), over[:8, -8:].ravel(), over[-8:, :8].ravel(), over[-8:, -8:].ravel()])))
        if corner < 60:
            key = "border"                                                       # it was not made on green after all
        elif key == "green":
            alpha, rgb, tinted = off_green(im, over, corner, pic.get("gaps", False if GREENS.search(str(pic.get("prompt", ""))) else None))
        else:
            alpha = np.clip((90.0 - over) / 60.0, 0, 1)
            rgb = np.stack([r, np.minimum(g, np.maximum(r, b) + 4), b], -1)
    if key == "white":
        alpha = np.clip((250.0 - np.minimum(np.minimum(r, g), b)) / 22.0, 0, 1)
    elif key == "border":
        k = 6
        ref = np.median(np.concatenate([im[:k, :k].reshape(-1, 3), im[:k, -k:].reshape(-1, 3), im[-k:, :k].reshape(-1, 3), im[-k:, -k:].reshape(-1, 3)]), axis=0)
        close = (np.abs(im - ref).max(axis=-1) < float(pic.get("tolerance", 24))).astype(np.uint8)
        _, lab = cv2.connectedComponents(close, connectivity=4)
        rim = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
        ground = np.isin(lab, rim[rim > 0])
        if pic.get("holes"):
            ids, counts = np.unique(lab[lab > 0], return_counts=True)
            ground |= np.isin(lab, ids[counts > 400])
        a8 = cv2.erode(np.where(ground, 0, 255).astype(np.uint8), np.ones((3, 3), np.uint8))
        alpha = cv2.GaussianBlur(a8, (0, 0), 0.8).astype(np.float32) / 255
    elif key == "none":
        alpha = np.ones_like(r)
    elif key not in ("green", "glass", "own", "person", "object"):
        raise Stop(f'{pic["name"]}: "key" is "{key}"; use green, glass, white, border, person, object, photo or none.')
    if pic.get("grey"):
        rgb = np.repeat((rgb @ np.array([0.299, 0.587, 0.114], np.float32))[..., None], 3, -1)
    kept = float((alpha > 0.5).mean())
    out = np.dstack([np.clip(rgb, 0, 255)[..., ::-1], alpha * 255]).astype(np.uint8)
    ys, xs = np.nonzero(alpha > 0.5)
    trouble = hint
    if pic.get("src") and key != "none":
        if kept < 0.02 or kept > 0.97:
            trouble = "the cut-out didn't work on this ground: say \"key\": \"object\" with a \"box\" round the thing, or \"person\", or make a clean picture of it with \"prompt\" and this file under \"refs\""
    elif key != "none":
        if kept < 0.03:
            trouble = "almost nothing is left after the cut-out: make it again"
        elif kept > 0.93:
            trouble = "the ground was not cut away: make it again on flat green, or use \"key\": \"border\""
        elif ys.min() < 3 or xs.min() < 3 or ys.max() > alpha.shape[0] - 4 or xs.max() > alpha.shape[1] - 4:
            trouble = "" if pic.get("cut_by_edge") else "the object touches the picture's edge: make it again, smaller in the frame (or say \"cut_by_edge\": true if an arm or a pole is meant to run out)"
        elif tinted > 0.12:
            trouble = f"{tinted:.0%} of it is green. A net or a lattice? Then say \"gaps\": true. Glass? Then use \"key\": \"glass\""
    if len(ys) and key != "none":
        out = out[max(0, ys.min() - 6):ys.max() + 7, max(0, xs.min() - 6):xs.max() + 7]
    if dst:
        store(dst, out)
    return out, kept, trouble


def split(im, n, align):
    """A sheet's moments apart, and all of them on one canvas, so that one replaces another in its place."""
    solid = im[..., 3] > 128
    cols = solid.sum(axis=0)
    W, cuts = im.shape[1], [0]
    for k in range(1, n):
        a, z = int((k - 0.42) * W / n), int((k + 0.42) * W / n)
        a = max(a, cuts[-1] + 8)
        low = cols[a:z].min()
        run = np.nonzero(cols[a:z] <= low)[0]                                   # the middle of the emptiest stretch near where the gap should be
        parts = np.split(run, np.nonzero(np.diff(run) > 1)[0] + 1)
        best = max(parts, key=len)
        if low > 4:
            raise Stop("two of its moments touch each other: make the sheet again with wider gaps, or fewer moments")
        cuts.append(a + int(best[len(best) // 2]))
    out = []
    for a, z in zip(cuts, [*cuts[1:], W]):
        ys, xs = np.nonzero(solid[:, a:z])
        if len(ys) < 400:
            raise Stop(f"only {len(out)} of {n} moments are on the sheet: make it again")
        out.append(im[ys.min():ys.max() + 1, a + xs.min():a + xs.max() + 1])
    H, W = max(p.shape[0] for p in out), max(p.shape[1] for p in out)
    done = []
    for p in out:
        page = np.zeros((H + 8, W + 8, 4), np.uint8)
        y = 4 if align == "top" else 4 + (H - p.shape[0]) // 2 if align in ("centre", "center", "left", "right") else 4 + H - p.shape[0]
        x = 4 if align == "left" else 4 + W - p.shape[1] if align == "right" else 4 + (W - p.shape[1]) // 2
        page[y:y + p.shape[0], x:x + p.shape[1]] = p
        done.append(page)
    return done


def face_in(src):
    """The middle of the largest face in a picture, in shares, or None."""
    clip = footage.scratch() / f"{footage.mark(src)}.mp4"
    if not clip.exists():
        ffmpeg(["-loop", "1", "-i", src, "-t", "0.3", "-r", "10", "-vf", "scale=1280:1280:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "16", clip])
    got = footage.faces(clip, 0, 0.3)
    if not got:
        return None
    x, y, w, h = got[0]["box"]
    return [x + w / 2, y + h / 2]


def fill_frame(p, src, dst):
    """A photograph for the whole frame, a tenth larger than it, so that a push or a drift never shows an edge. Returns it and what to say about it."""
    w0, h0 = size()
    w, h = round(w0 * 1.1), round(h0 * 1.1)
    im, focus, zoom = load(src, cv2.IMREAD_COLOR), p.get("focus"), float(p.get("zoom", 1))
    H, W = im.shape[:2]
    k = max(w / W, h / H) * zoom
    note = ""
    if k > 1.7:
        note = f"  << enlarged {k:.1f} times: it will look soft. Show it smaller, in an .o-frame, or find a larger one"
    if p.get("pan"):
        W2, H2 = round(W * k), round(H * k)
        im = cv2.resize(im, (W2, H2), interpolation=cv2.INTER_LANCZOS4 if k > 1 else cv2.INTER_AREA)
        way = "across" if W2 - w > H2 - h else "down"
        im = im[:, :round(w0 * 3.2)] if way == "across" else im[:round(h0 * 3.2)]
        free = (im.shape[1] - w) if way == "across" else (im.shape[0] - h)
        note = f"  it can travel {free} px {way}: class=\"o-photo pan{' tall' if way == 'down' else ''}\"" + note
    else:
        if focus in (None, "face") and p.get("src") and (W * k > w * 1.2 or H * k > h * 1.2):
            focus = face_in(src)
            note = ("  the crop follows the face" if focus else "  no face in it: cropped to the middle" if p.get("focus") == "face" else "") + note
        fx, fy = focus if isinstance(focus, (list, tuple)) else (0.5, 0.5)
        im = cv2.resize(im, (max(w, round(W * k)), max(h, round(H * k))), interpolation=cv2.INTER_LANCZOS4 if k > 1 else cv2.INTER_AREA)
        share = w * h / (im.shape[0] * im.shape[1])
        x = int(np.clip(round(fx * im.shape[1] - w / 2), 0, im.shape[1] - w))
        y = int(np.clip(round(fy * im.shape[0] - h * 0.45), 0, im.shape[0] - h)) if im.shape[0] > h else 0
        im = im[y:y + h, x:x + w]
        if share < 0.7:
            note = f"  {share:.0%} of the picture is in the frame (\"focus\": [x, y] moves it, \"pan\": true keeps it all)" + note
        margin = matte.plain_edge(im)
        if margin:
            note += f"  << a plain strip {margin[1]} px wide runs along its {margin[0]}: if that is the print's own margin, move \"focus\" or raise \"zoom\" until it is outside"
    dst.parent.mkdir(parents=True, exist_ok=True)
    cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, 94])[1].tofile(str(dst))
    return im, note


def in_front(im, path):
    """Everything in a photograph that is not sky, on its own, and where the roofs begin, in px of the frame."""
    got = matte.skyline(im)
    if not got:
        return "  << no sky was found at its top, so there is no front part"
    store(path, got[0])
    w0, h0 = size()
    solid = got[0][..., 3] > 128
    H, W = solid.shape
    ends = []
    for share in (0.12, 0.31, 0.5, 0.69, 0.88):
        x = int((share * w0 + 0.06 * w0) / (1.12 * w0) * W)
        col = solid[:, max(0, x - 6):x + 7].mean(1) > 0.5
        run = np.convolve(col, np.ones(12), "valid") >= 12                       # a wire or a twig is not the roof
        y = int(run.argmax()) if run.any() else H
        ends.append(f"{round(y / H * 1.12 * h0 - 0.06 * h0)}")
    return f"  its sky is {got[1]:.0%}; {path.name} has the rest, which begins at y " + ", ".join(ends) + f" (at x {', '.join(str(round(s * w0)) for s in (0.12, 0.31, 0.5, 0.69, 0.88))})"


def sized(name, pt, pl, W, w):
    return f".o-{name} {{ width: {100.0 * W / w:.2f}%; max-width: none; margin: {-100.0 * pt / w:.2f}% 0 0 {-100.0 * pl / w:.2f}%; }}"


def unblurred(p, q):
    return np.dstack([np.clip(np.where(q[..., None] > 0.5, p / np.maximum(q[..., None] / 255, 1e-3), 0), 0, 255), np.clip(q, 0, 255)]).astype(np.uint8)


def sticker(im, name, art, outline):
    """Cut out of a magazine: a thin cream edge, a short soft shadow."""
    h, w = im.shape[:2]
    k = max(w, h) / 1000.0
    line = 0 if outline == 0 else max(2, round(float(outline or 6) * k))
    dx, dy, soft = 11 * k, 16 * k, 13 * k
    pad = int(line + max(dx, dy) + soft * 3 + 4)
    c = cv2.copyMakeBorder(im, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0)).astype(np.float32)
    al = c[..., 3] / 255
    solid = (al > 0.5).astype(np.uint8)
    grown = cv2.dilate(solid, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * line + 1, 2 * line + 1))) if line else solid
    moved = cv2.warpAffine(grown.astype(np.float32), np.float32([[1, 0, dx], [0, 1, dy]]), (c.shape[1], c.shape[0]))
    a0 = cv2.GaussianBlur(moved, (0, 0), soft) * 0.36
    rgb = np.empty_like(c[..., :3])
    rgb[:] = (16, 18, 20)
    if line:
        g = cv2.GaussianBlur(grown.astype(np.float32), (0, 0), 0.8)
        out = g + a0 * (1 - g)
        rgb = np.where(out[..., None] > 1e-4, (np.float32([224, 238, 244]) * g[..., None] + rgb * (a0 * (1 - g))[..., None]) / np.maximum(out[..., None], 1e-4), 0)
        a0 = out
    alpha = al + a0 * (1 - al)
    rgb = np.where(alpha[..., None] > 1e-4, (c[..., :3] * al[..., None] + rgb * (a0 * (1 - al))[..., None]) / np.maximum(alpha[..., None], 1e-4), 0)
    out = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)
    store(art / "s" / f"{name}.png", out)
    pre, q = rgb * alpha[..., None], (alpha * 255).astype(np.float32)
    s = 22 * k
    H, W = out.shape[:2]
    store(art / "b" / f"{name}.png", cv2.resize(unblurred(cv2.GaussianBlur(pre.astype(np.float32), (0, 0), s), cv2.GaussianBlur(q, (0, 0), s)), (max(1, W // 2), max(1, H // 2)), interpolation=cv2.INTER_AREA))
    return sized(name, pad, pad, W, w)


def shade(im, name, art, way):
    """The thing with its shadow baked in (a moving CSS shadow is cut off by motion blur), out of focus, and focus that falls off across it."""
    h, w = im.shape[:2]
    k = max(w, h) / 1000.0
    pl, pt, pr, pb = [int(round(v * k)) for v in PAD]
    H, W = h + pt + pb, w + pl + pr
    a = np.zeros((H, W), np.float32)
    a[pt:pt + h, pl:pl + w] = im[..., 3].astype(np.float32) / 255
    dark = np.zeros((H, W), np.float32)
    for dx, dy, soft, strength in LAYERS:
        moved = cv2.warpAffine(a, np.float32([[1, 0, dx * k], [0, 1, dy * k]]), (W, H))
        dark = 1 - (1 - dark) * (1 - cv2.GaussianBlur(moved, (0, 0), soft * k) * strength)
    obj = np.zeros((H, W, 3), np.float32)
    obj[pt:pt + h, pl:pl + w] = im[..., :3]
    alpha = a + dark * (1 - a)
    rgb = np.where(alpha[..., None] > 1e-4, (obj * a[..., None] + np.float32([26, 24, 24]) * (dark * (1 - a))[..., None]) / np.maximum(alpha[..., None], 1e-4), 0)
    out = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)
    store(art / "s" / f"{name}.png", out)
    pre, al = out[..., :3].astype(np.float32) * (out[..., 3:4].astype(np.float32) / 255), out[..., 3].astype(np.float32)

    def soft(sig):
        return cv2.GaussianBlur(pre, (0, 0), sig * k), cv2.GaussianBlur(al, (0, 0), sig * k)

    store(art / "b" / f"{name}.png", cv2.resize(unblurred(*soft(26)), (max(1, W // 2), max(1, H // 2)), interpolation=cv2.INTER_AREA))
    if way:
        vx, vy = (1 if "right" in way else -1 if "left" in way else 0), (1 if "down" in way else -1 if "up" in way else 0)
        n = max(1e-6, (vx * vx + vy * vy) ** 0.5)
        ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
        p = ((xs - pl) / w - 0.5) * (vx / n) + ((ys - pt) / h - 0.5) * (vy / n) + 0.5

        def step(e0, e1):
            t = np.clip((p - e0) / (e1 - e0), 0, 1)
            return t * t * (3 - 2 * t)
        (c1, a1), (c2, a2), m1, m2 = soft(5), soft(13), step(0.30, 0.62), step(0.56, 0.98)
        cp, ca = pre * (1 - m1[..., None]) + c1 * m1[..., None], al * (1 - m1) + a1 * m1
        cp, ca = cp * (1 - m2[..., None]) + c2 * m2[..., None], ca * (1 - m2) + a2 * m2
        store(art / "s" / f"{name}_t.png", unblurred(cp, ca))
    return sized(name, pt, pl, W, w)


def make(job=1, names=(), again=(), plan=False):
    film = film_dir(job)
    spec = read_json(film / "art" / "art.json")
    pics = spec.get("pictures") or []
    if not pics:
        raise Stop('film/art/art.json needs "pictures": [{"name": "...", "prompt": "..."}].')
    known = [p.get("name", "") for p in pics]
    for n in known:
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", n):
            raise Stop(f'Picture name "{n}": use lower-case letters, digits and - only.')
    for n in [*names, *again]:
        if n not in known:
            raise Stop(f'"{n}" is not in film/art/art.json.')
    folder, art = film / "art", film / "src" / "assets" / "art"
    chosen = [p for p in pics if not names or p["name"] in names or p["name"] in again]
    todo = [p for p in chosen if not p.get("src") and (p["name"] in again or not newest(folder, p["name"]))]

    for p in pics:
        if not p.get("src") and not str(p.get("prompt", "")).strip() and not newest(folder, p["name"]):
            raise Stop(f'{p["name"]} needs a "prompt" (a picture to make) or a "src" (one that exists).')
        if p.get("poses") and (not isinstance(p["poses"], list) or not 2 <= len(p["poses"]) <= 6):
            raise Stop(f'{p["name"]}: "poses" is a list of 2 to 6 moments, each described in a few words.')

    def prompt(p):
        key, poses = p.get("key", "green"), p.get("poses")
        ground = GREEN if key in ("green", "glass") else WHITE if key == "white" else "The photograph fills the whole picture to every edge: no border, no frame, no caption." if key == "photo" else ""
        if poses:
            ground = ground.replace("The object is alone", "They stand alone").replace("on the object", "on them").replace("The whole object is", "All of them are whole and")
        if p.get("cut_by_edge"):
            ground = ground.replace("The whole object is inside the picture with a clear margin.", "").replace("All of them are whole and inside the picture with a clear margin.", "")
        return "\n\n".join(x for x in (p["prompt"].strip(), SHEET.format(n=len(poses), what="; ".join(f"({i + 1}) {t}" for i, t in enumerate(poses)) + ".") if poses else "",
                                       str(spec.get("styles", {}).get(p.get("kind", ""), "")).strip(), ground) if x)

    def shape(p):
        n = len(p.get("poses") or [])
        w, h = size()
        whole = "9:16" if w / h < 0.62 else "2:3" if w < h else "1:1" if w == h else "16:9"
        return p.get("shape") or ("16:9" if n > 2 else "3:2" if n else whole if p.get("key") == "photo" else "1:1")
    if plan:
        for p in todo:
            say(f"== {p['name']} ({shape(p)})\n{prompt(p)}\n")
        return say(f"{len(todo)} picture(s) would be made with {images.engine_name()}.")
    failed = []
    if todo:
        say(f"Making {len(todo)} picture(s) with {images.engine_name()}, up to {images.LANES} at a time ...")

        def one(p):
            old = newest(folder, p["name"])
            dst = folder / f"{p['name']}_c{int(old.stem.rsplit('_c', 1)[1]) + 1 if old else 1}.png"
            t = time.time()
            try:
                images.generate(prompt(p), dst, shape(p), [inside(r) for r in p.get("refs", [])])
                say(f"  {p['name']}: made in {time.time() - t:.0f} s")
            except Stop as err:
                failed.append(p["name"])
                say(f"  {p['name']}: NOT made. {err}")
        with ThreadPoolExecutor(images.LANES) as ex:
            list(ex.map(one, todo))
    css = art / "s" / "art.css"
    rules = {m.group(1): m.group(0) for m in re.finditer(r"^\.o-([\w-]+) \{.*\}$", css.read_text(encoding="utf-8"), re.M)} if css.exists() else {}
    tilt, shown = spec.get("tilt", {}), []

    def finish(p, name, im):
        if im[..., 3].min() < 250:
            way = p.get("finish", spec.get("finish", "sticker" if recipe().get("things") == "sticker" else "shadow"))
            rules[name] = sticker(im, name, art, p.get("outline")) if way == "sticker" else shade(im, name, art, tilt.get(name) or tilt.get(p["name"]))
        shown.append(name)
    for p in chosen:
        name = p["name"]
        try:
            src = brought(p, folder) if p.get("src") else newest(folder, name)
        except (Stop, OSError) as err:
            failed.append(name)
            say(f"  {name}: NOT made. {err}")
            continue
        if not src:
            continue
        if p.get("key") == "photo":
            im, note = fill_frame(p, src, art / "p" / f"{name}.jpg")
            shown.append("p/" + name)
            if p.get("front"):
                note += in_front(im, art / "p" / f"{name}-front.png")
                shown.append(f"p/{name}-front")
            say(f"  {name}: a photograph for the whole frame, {im.shape[1]}x{im.shape[0]}{note}")
        elif p.get("poses"):
            im, kept, trouble = cutout(p, src)
            try:
                for i, part in enumerate(split(im, len(p["poses"]), p.get("align", "bottom")), 1):
                    store(art / f"{name}-{i}.png", part)
                    finish(p, f"{name}-{i}", part)
                say(f"  {name}: {len(p['poses'])} moments, each {part.shape[1]}x{part.shape[0]}: {name}-1 to {name}-{len(p['poses'])}" + (f"  << {trouble}" if trouble else ""))
            except Stop as err:
                say(f"  {name}  << {err}")
        else:
            try:
                im, kept, trouble = cutout(p, src, art / f"{name}.png")
            except Stop as err:
                failed.append(name)
                say(f"  {name}: NOT cut out. {err}")
                continue
            finish(p, name, im)
            say(f"  {name}: {im.shape[1]}x{im.shape[0]}, fills {kept:.0%} of the picture" + (f"  << {trouble}" if trouble else ""))
    if rules:
        css.parent.mkdir(parents=True, exist_ok=True)
        css.write_text("/* a thing with its baked shadow, shown at the size of the thing itself */\n" + "\n".join(rules[k] for k in sorted(rules)) + "\n", encoding="utf-8")
    board(film, shown)
    if failed:
        raise Stop("Not made: " + ", ".join(failed) + ". Everything else is ready; run the same command again for these.")


def board(film, names):
    """All cut-outs on one page, on the page's own light ground and on dark, to look at before they are used."""
    import sheets
    art, cells = film / "src" / "assets" / "art", []
    for n in names:
        split_off = n.endswith("-front") and n.startswith("p/")
        p = art / (n + (".jpg" if n.startswith("p/") and not split_off else ".png"))
        if not p.exists():
            continue
        im = load(p)
        if im.ndim < 3 or im.shape[2] < 4:
            im = np.dstack([im[..., :3], np.full(im.shape[:2], 255, np.uint8)])
        k = 280 / max(im.shape[:2])
        im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA).astype(np.float32)
        ground = np.full((300, 300, 3), 242, np.float32)
        if split_off:
            ground[:] = (255, 120, 190)                                          # pink: a piece of sky that stayed, or a roof that went, is seen at once
        y, x = (300 - im.shape[0]) // 2, (300 - im.shape[1]) // 2
        a = im[..., 3:4] / 255
        ground[y:y + im.shape[0], x:x + im.shape[1]] = ground[y:y + im.shape[0], x:x + im.shape[1]] * (1 - a) + im[..., 2::-1] * a
        cells.append((ground.astype(np.uint8), n))
    if cells:
        for old in (film / "art").glob("board*.jpg"):
            old.unlink()
        for i in range(0, len(cells), 20):
            say("Look at " + nice(sheets.page(cells[i:i + 20], 5, film / "art" / (f"board-{i // 20 + 1}.jpg" if len(cells) > 20 else "board.jpg"), title="cut-outs on the page's ground")))
