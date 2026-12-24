"""Contact sheets: a film's pictures on one page, with their times, alone or beside the reference."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from common import PROD, Stop, frames, nice, probe, say, still


def font(size):
    for name in ("arialbd.ttf", "DejaVuSans-Bold.ttf", "Arial Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def page(cells, cols, out, title="", gap=8, edges=None):
    """cells: [(picture, label)]; edges: indexes whose cell gets a red frame."""
    if not cells:
        raise Stop("There is nothing to put on the sheet.")
    h, w = cells[0][0].shape[:2]
    bar, head = 26, 34 if title else 0
    rows = -(-len(cells) // cols)
    im = Image.new("RGB", (cols * (w + gap) + gap, head + rows * (h + bar + gap) + gap), (24, 24, 26))
    d = ImageDraw.Draw(im)
    if title:
        d.text((gap, 7), title, fill=(255, 255, 255), font=font(19))
    f = font(16)
    for i, (pic, label) in enumerate(cells):
        x, y = gap + (i % cols) * (w + gap), head + gap + (i // cols) * (h + bar + gap)
        im.paste(Image.fromarray(np.asarray(pic, np.uint8)), (x, y + bar))
        d.text((x + 2, y + 4), label, fill=(255, 214, 90), font=f)
        if edges and i in edges:
            d.rectangle((x - 2, y + bar - 2, x + w + 1, y + bar + h + 1), outline=(235, 60, 60), width=3)
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, quality=88)
    return out


def cell_width(p, cols, limit=1560):
    return max(120, min(460 if p["w"] > p["h"] else 300, (limit - 8) // cols - 8)) // 2 * 2


def overview(path, out, every=0.5, start=0.0, seconds=None, cols=None, per_page=24, title=""):
    """Every `every` seconds of a film, on as many pages as it takes. Returns the pages."""
    p = probe(path)
    cols = cols or (4 if p["w"] > p["h"] else 6)
    w = cell_width(p, cols)
    pics = [(f, f"{start + i * every:.1f} s") for i, f in enumerate(frames(path, w, fps=1 / every, start=start, seconds=seconds))]
    pages = []
    for k in range(0, len(pics), per_page):
        name = out if len(pics) <= per_page else out.with_name(f"{out.stem}-{k // per_page + 1}{out.suffix}")
        pages.append(page(pics[k:k + per_page], cols, name, title=f"{title or nice(path)}   {pics[k][1]} to {pics[min(len(pics), k + per_page) - 1][1]}"))
    return pages


def burst(path, frame, out, before=5, after=6, title=""):
    """The film's own frames around one frame (a cut, a hit), one after another."""
    p = probe(path)
    fps = p["fps"] or 30
    first = max(0, frame - before)
    w = cell_width(p, 6)
    pics = [(f, f"f{first + i}" + ("  <-" if first + i == frame else "")) for i, f in
            enumerate(frames(path, w, start=first / fps + 0.0001 if first else None, seconds=(before + after + 1) / fps))]
    return page(pics[:before + after + 1], 6, out, title=title or f"{nice(path)}   frames {first} to {first + len(pics) - 1}", edges={min(frame, before)})


def pairs(ours, theirs, out, points=12, title="", labels=("ours", "reference")):
    """Our film above, the reference below, at the same share of each film's length: how full, how large, how rich."""
    a, b = probe(ours), probe(theirs)
    marks = [(i + 0.5) / points for i in range(points)]
    return paired(ours, theirs, a, [(m * a["seconds"], m * b["seconds"]) for m in marks], out, title or "ours (upper row of each pair) and the reference (lower row)", labels)


def keep_frame(path, at, out):
    """One picture of a video in its full size, to build on: the last frame of a take, a freeze, a thumbnail."""
    if out.suffix.lower() not in (".png", ".jpg"):
        raise Stop("Save it as .png or .jpg")
    if out.exists():
        raise Stop(f"{nice(out)} already exists. Choose another name.")
    p = probe(path)
    t = max(0.0, p["seconds"] - 0.6 / (p["fps"] or 30)) if at == "end" else float(at or 0)
    out.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(still(path, t, p["w"])).save(out, quality=95)
    say(f"{nice(out)}, {p['w']} x {p['h']}: {nice(path)} at {t:.2f} s. In art.json it is a picture like any other: \"src\": \"{nice(out)}\".")


def paired(ours, theirs, a, moments, out, title, labels=("ours", "reference")):
    cols = 6 if a["h"] >= a["w"] else 4
    wide = cell_width(a, cols)
    high = max(2, int(round(wide * a["h"] / a["w"] / 2)) * 2)
    cells = []
    for k in range(0, len(moments), cols):
        row = moments[k:k + cols]
        line = [(still(ours, t, wide), f"{labels[0]}  {t:.2f} s" if title.startswith("the same") else f"{labels[0]}  {t:.1f} s") for t, _ in row]
        cells += line + [(np.full((high, wide, 3), 24, np.uint8), "")] * (cols - len(row) if k else 0)
        for _, t in row:
            pic = still(theirs, t, wide)
            fit = np.full((high, wide, 3), 24, np.uint8)
            h = min(high, pic.shape[0])
            fit[(high - h) // 2:(high - h) // 2 + h] = pic[(pic.shape[0] - h) // 2:(pic.shape[0] - h) // 2 + h]
            cells.append((fit, f"{labels[1]}  {t:.2f} s" if title.startswith("the same") else f"{labels[1]}  {t:.1f} s"))
    return page(cells, cols, out, title=title)


def same_moments(ours, theirs, out, cuts):
    """A film made after another one, moment against moment: every second or less, and just after each of the original's cuts."""
    a, b = probe(ours), probe(theirs)
    end = min(a["seconds"], b["seconds"]) - 0.05
    every = max(0.5, end / 36)
    marks = sorted({round(k * every + 0.02, 2) for k in range(int(end / every) + 1)} | {round(c + 0.08, 2) for c in cuts if c + 0.08 < end})
    marks = [t for i, t in enumerate(marks) if not i or t - marks[i - 1] > 0.12 or any(abs(t - c - 0.08) < 0.011 for c in cuts)]
    per, pages = 12, []
    for k in range(0, len(marks), per):
        name = out.with_name(f"{out.stem}-{k // per + 1}{out.suffix}")
        part = marks[k:k + per]
        pages.append(paired(ours, theirs, a, [(t, t) for t in part], name, f"the same moments: ours above, the original below   {part[0]:.1f} s to {part[-1]:.1f} s"))
    return pages
