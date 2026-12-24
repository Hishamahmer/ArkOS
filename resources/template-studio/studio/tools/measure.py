"""Measure a film the way a viewer meets it: how often it cuts, how much of it moves, how full, detailed and
colourful its pictures are, what stands still or empty, and how it sounds. The same code reads the reference and
our film, so the two can be compared number by number."""
import cv2
import numpy as np

from common import PROD, audio, frames, loudness, nice, probe, read_json, sha, write_json

VERSION = 4


def measure(path, keep=None):
    """All numbers of one film. Kept beside the production by the file's own fingerprint, so nothing is measured twice."""
    mark = sha(path)
    store = (keep or PROD / "review" / "measured") / f"{mark[:16]}.json"
    old = read_json(store, {})
    if old.get("version") == VERSION:
        return old
    p = probe(path)
    tall = p["h"] >= p["w"]
    fps = min(p["fps"] or 30, 30.0)
    prev, prev_small, rows = None, None, []
    for im in frames(path, 216 if tall else 384, fps=None if (p["fps"] or 30) <= 30.5 else 30):
        g = cv2.cvtColor(im, cv2.COLOR_RGB2GRAY).astype(np.float32)
        h, w = g.shape
        bh, bw = h // 16, w // 9 if tall else w // 16
        if not tall:
            bh = h // 9
        cut_h, cut_w = h // bh * bh, w // bw * bw
        blocks = g[:cut_h, :cut_w].reshape(h // bh, bh, w // bw, bw)
        flat = float((blocks.std(axis=(1, 3)) < 2.2).mean())
        gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)
        detail = float(np.minimum(np.hypot(gx, gy), 160).mean())
        i3 = im.astype(np.int16)
        chroma = i3.max(2) - i3.min(2)
        hist = np.bincount(im.reshape(-1, 3)[::7] // 32 @ np.array([64, 8, 1]), minlength=512).astype(np.float32)
        if prev is None:
            d, moving, jump = 0.0, 0.0, 0.0
        else:
            ad = np.abs(g - prev)
            d = float(ad.mean())
            moving = float((ad[:cut_h, :cut_w].reshape(h // bh, bh, w // bw, bw).mean(axis=(1, 3)) > 1.2).mean())
            jump = float(np.abs(hist - prev_small).sum() / (hist.sum() * 2))
        rows.append((d, moving, jump, flat, detail, float((chroma > 40).mean()), float(chroma.mean()), float(g.mean()), float(g.std()),
                     float(np.bincount(g[g >= 150].astype(np.int32), minlength=256).argmax()) if (g >= 150).mean() > 0.25 else 0.0))
        prev, prev_small = g, hist
    r = np.array(rows, np.float64)
    n = len(r)
    d, moving, jump, flat, detail, colour, chroma, mean, spread, ground = r.T
    # a cut: the picture changes at once, far more than on the frames around it
    cuts = []
    for i in range(1, n):
        around = np.concatenate([d[max(1, i - 6):i], d[i + 1:i + 7]])
        base = float(np.median(around)) if len(around) else 0.0
        if d[i] > max(7.0, 3.2 * base) and d[i] >= d[max(1, i - 3):i + 4].max() and (jump[i] > 0.10 or d[i] > 26):
            if not cuts or i - cuts[-1] >= 5:
                cuts.append(i)
    edges = [0, *cuts, n]
    shots = np.diff(edges) / fps
    # what stands still: inside the film, where it is a fault, and at its very end, where a finished card may rest
    still, runs = d < 0.10, []
    for i in range(1, n):
        if still[i]:
            if runs and runs[-1][0] + runs[-1][1] == i:
                runs[-1][1] += 1
            else:
                runs.append([i, 1])
    rest = runs.pop() if runs and n - sum(runs[-1]) < 0.4 * fps else [n, 0]
    worst = max(runs, key=lambda x: x[1], default=[0, 0])
    blank = spread < 4.0
    flash = [int(i) for i in range(1, n - 1) if abs(mean[i] - mean[i - 1]) > 45 and abs(mean[i] - mean[i + 1]) > 45]
    body = slice(0, max(2, min(rest[0], int(n - min(1.2, n / fps * 0.12) * fps))))     # without the end card
    q = lambda x, k: round(float(np.percentile(x, k)), 3)
    out = {"version": VERSION, "file": nice(path), "sha256": mark, "width": p["w"], "height": p["h"], "fps": round(p["fps"], 3),
           "seconds": round(p["seconds"], 3), "frames": n, "cuts": cuts, "cuts_a_second": round(len(cuts) / max(0.1, n / fps), 3),
           "longest_shot_s": round(float(shots.max()), 2), "median_shot_s": round(float(np.median(shots)), 2),
           "motion": q(d[body][1:], 50), "motion_high": q(d[body][1:], 90), "moving_area": q(moving[body][1:], 50), "moving_area_low": q(moving[body][1:], 20),
           "still_share": round(float(still[body][1:].mean()), 4), "longest_still_s": round(worst[1] / fps, 2), "longest_still_at_s": round(worst[0] / fps, 2), "end_rest_s": round(rest[1] / fps, 2),
           "empty_area": q(flat[body], 50), "empty_area_high": q(flat[body], 90), "detail": q(detail[body], 50), "detail_low": q(detail[body], 20),
           "colour_area": q(colour[body], 50), "colour": q(chroma[body], 50), "brightness": q(mean[body], 50), "contrast": q(spread[body], 50),
           "ground": int(np.median(ground[body][ground[body] > 0])) if (ground[body] > 0).mean() > 0.3 else 0,
           "blank_frames": [int(i) for i in np.where(blank)[0]][:40], "blank_seconds": round(float(blank.sum()) / fps, 2), "flash_frames": flash[:20],
           "sound": sound(path) if p["audio"] else None}
    write_json(store, out)
    return out


def blinks(path):
    """Frames in which a part of the picture is different from the frame before AND the frame after while those two agree: something
    dropped out for one frame. "every" is their even distance when they come in a row, as they do when a renderer loses a picture: then
    the gap is in the same place each time. In a fast pan over a row of houses it is somewhere else every time."""
    p = probe(path)
    two, one, found, where = None, None, [], {}

    def gone(y, x):
        """Is what this block shows now nowhere near its place one frame earlier? A shake only moves it by a few pixels."""
        y0, x0 = np.clip(y * 12 - 6, 0, one.shape[0] - 24), np.clip(x * 12 - 6, 0, one.shape[1] - 24)
        v0, u0 = max(0, y0 - 14), max(0, x0 - 14)
        near = cv2.matchTemplate(two[v0:y0 + 38, u0:x0 + 38], one[y0:y0 + 24, x0:x0 + 24], cv2.TM_SQDIFF)
        return float(near.min()) / 576 > 170
    for i, im in enumerate(frames(path, 216 if p["h"] >= p["w"] else 384)):
        g = cv2.cvtColor(im, cv2.COLOR_RGB2GRAY).astype(np.float32)
        if two is not None:
            h, w = g.shape[0] // 12, g.shape[1] // 12
            part = lambda x: x[:h * 12, :w * 12].reshape(h, 12, w, 12).mean(axis=(1, 3))
            a, b, c = part(two), part(one), part(g)
            odd = np.argwhere((np.minimum(np.abs(b - a), np.abs(b - c)) > 11) & (np.abs(a - c) < 5))
            if len(odd) > 0.02 * a.size:
                some = odd[np.linspace(0, len(odd) - 1, min(len(odd), 60)).astype(int)]
                if np.mean([gone(*yx) for yx in some]) * len(odd) > 0.02 * a.size:
                    found.append(i - 1)
                    where[i - 1] = np.pad(np.minimum(np.abs(b - a), np.abs(b - c)) > 11, 1) & np.pad(np.abs(a - c) < 5, 1)
        two, one = one, g

    def same(f, g):
        near = lambda m: cv2.dilate(m.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        a, b = where[f], where[g]
        return min((a & near(b)).sum() / a.sum(), (b & near(a)).sum() / b.sum())

    def row(f, d):
        fs = [f + d * k for k in range(7 if d == 2 else 5)]
        return all(x in where for x in fs) and float(np.median([same(x, y) for x, y in zip(fs, fs[1:])])) > 0.6
    every = next((d for f in found for d in range(2, 17) if row(f, d)), 0)
    return {"frames": found, "every": every}


def sound(path):
    x = audio(path, 2)
    lv = loudness(path)
    k = 2400                                                                    # 50 ms
    m = np.sqrt((x[:len(x) // k * k].reshape(-1, k, 2) ** 2).mean(axis=(1, 2)) + 1e-12)
    q = m < 10 ** (-52 / 20)
    run, worst, at = 0, 0, 0
    last = len(q) - 6                                                           # the tail may fade out
    for i, s in enumerate(q[:last]):
        run = run + 1 if s else 0
        if run > worst:
            worst, at = run, i - run + 1
    lvl = 20 * np.log10(m)
    rise = np.diff(lvl)
    hits = int(((rise[1:] > 5) & (lvl[2:] > lv["lufs"] - 12)).sum())
    return {"lufs": round(lv["lufs"], 2), "peak_dbtp": round(lv["peak"], 2), "range_lu": round(lv["range"], 1), "seconds": round(len(x) / 48000, 3),
            "longest_silence_s": round(worst * 0.05, 2), "silence_at_s": round(at * 0.05, 2), "hits": hits,
            "stereo": round(float(np.sqrt(((x[:, 0] - x[:, 1]) ** 2).mean()) / (np.sqrt((x ** 2).mean()) + 1e-9)), 3)}
