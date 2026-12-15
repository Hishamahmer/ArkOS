"""Review a short vertical ASMR take with the original frame and handoff checks.

Run python -I -B clip_audit.py take.mp4 --out review --json
Needs FFmpeg, FFprobe, NumPy, OpenCV and Pillow. Review the three JPEG sheets
and the full take by eye before choosing the frame for the game.
"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import cv2
cv2.setNumThreads(2)

# Ported with the same thresholds, SIFT matching, block tests and settle logic.
SETTLE_PX = 0.1        # camera motion per frame (px at 720) under which the camera has settled
MOVING_PX = 1.0        # camera motion per frame (px at 720) at or over which it is still making its move
CHANGE = 6.0           # mean change (levels) of a 48 px block (at 1080) that counts as a change
POPUP = 0.03           # a one-frame change over more than this share of the frame is a pop-up, not a counter ticking


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, stdin=subprocess.DEVNULL, **kw)


def decode(path, vf, w, h, fmt="rgb24", ch=3):
    raw = run(["ffmpeg", "-v", "error", "-nostdin", "-protocol_whitelist", "file", "-f", "mov", "-noautorotate", "-i", path, "-vf", vf, "-vsync", "0", "-frames:v", "434", "-f", "rawvideo", "-pix_fmt", fmt, "-"],
              capture_output=True).stdout
    shape = (-1, h, w, ch) if ch > 1 else (-1, h, w)
    return np.frombuffer(raw, np.uint8).reshape(shape)


def camera_tail(path, start, end, w, h):
    """Camera motion between consecutive frames start..end: SIFT matches + a similarity fit, the largest move of the
    frame's four corners in px. Frame differences alone cannot tell a slow camera creep from stillness."""
    import cv2
    g = decode(path, "select='between(n\\,%d\\,%d)',format=gray" % (start, end), w, h, "gray", 1)
    sift = cv2.SIFT_create(3000)
    feats = [sift.detectAndCompute(f, None) for f in g]
    bf = cv2.BFMatcher()
    corners = np.array([[0, 0, 1], [w, 0, 1], [0, h, 1], [w, h, 1]], np.float64)
    out = []
    for i in range(len(g) - 1):
        (k1, d1), (k2, d2) = feats[i], feats[i + 1]
        move = None
        if d1 is not None and d2 is not None and len(k1) > 8 and len(k2) > 8:
            good = [m for m, n in bf.knnMatch(d1, d2, k=2) if m.distance < 0.75 * n.distance]
            if len(good) >= 8:
                a = np.float32([k1[m.queryIdx].pt for m in good])
                b = np.float32([k2[m.trainIdx].pt for m in good])
                M, _ = cv2.estimateAffinePartial2D(a, b, method=cv2.RANSAC, ransacReprojThreshold=1.0)
                if M is not None:
                    move = float(np.abs(corners @ M.T - corners[:, :2]).max())
        out.append((start + i + 1, move))
    return out


def changes_after(src, start, last):
    """What changes in the picture by itself after the camera has settled, frame by frame, in 16x16 blocks of the
    360x640 frames (48 px at 1080), lightly blurred so the camera's leftover sub-pixel jitter does not count:
    'keeps changing' (2+ blocks that change again in each of the next two frames: a piece sliding, morphing or fading,
    Gemini's own game starting, an ambient loop like water), 'pops up' (a big one-frame change: a banner, a new screen)
    or 'one-frame swap' (a few blocks change once: a timer or counter ticking, which the engine carries on)."""
    import cv2
    fr = decode(src, "select='between(n\\,%d\\,%d)',scale=360:640" % (start, last), 360, 640)
    on, lv = {}, {}
    prev = cv2.GaussianBlur(fr[0].astype(np.float32), (0, 0), 1.0)
    for i in range(1, len(fr)):
        cur = cv2.GaussianBlur(fr[i].astype(np.float32), (0, 0), 1.0)
        b = np.abs(cur - prev).mean(axis=2)[:640, :352].reshape(40, 16, 22, 16).mean(axis=(1, 3))
        lv[start + i], on[start + i] = b, b > CHANGE
        prev = cur
    k3 = np.ones((3, 3), np.uint8)
    none = np.zeros((40, 22), bool)
    grow = lambda m: cv2.dilate(m.astype(np.uint8), k3) > 0
    events = []
    for f in sorted(on):
        m = on[f]
        if not m.any():
            continue
        keeps = m & grow(on.get(f + 1, none)) & grow(on.get(f + 2, none))
        kind = "keeps changing" if keeps.sum() >= 2 else "pops up" if m.mean() > POPUP else "one-frame swap"
        ys, xs = np.nonzero(m)
        events.append({"frame": f, "kind": kind, "blocks": int(m.sum()), "levels": round(float(lv[f].max()), 1),
                       "x": int(xs.mean() * 48 + 24), "y": int(ys.mean() * 48 + 24)})
    return events


def scene_zoom(src, settle, last, w, h):
    """The scene's own zoom from the settle on, read on rows 15-80 % only (Gemini's HUD and buttons hold still while
    the scene under them may still zoom). Returns the scale per frame from the settle to the next frame, and the first
    frame of three in a row within 0.5 % of no zoom (None if the zoom does not end in the next 45 frames)."""
    import cv2
    g = decode(src, "select='between(n\\,%d\\,%d)',format=gray" % (settle, min(last, settle + 45)), w, h, "gray", 1)
    sift = cv2.SIFT_create(3000)
    bf = cv2.BFMatcher()
    mask = np.zeros((h, w), np.uint8)
    mask[int(h * 0.15):int(h * 0.80)] = 255
    feats = [sift.detectAndCompute(f, mask) for f in g]
    scales = []
    for i in range(len(g) - 1):
        (k1, d1), (k2, d2) = feats[i], feats[i + 1]
        s = None
        if d1 is not None and d2 is not None and len(k1) > 8 and len(k2) > 8:
            good = [m for m, n in bf.knnMatch(d1, d2, k=2) if m.distance < 0.75 * n.distance]
            if len(good) >= 8:
                a = np.float32([k1[m.queryIdx].pt for m in good])
                b = np.float32([k2[m.trainIdx].pt for m in good])
                M, _ = cv2.estimateAffinePartial2D(a, b, method=cv2.RANSAC, ransacReprojThreshold=1.0)
                if M is not None:
                    s = float(np.hypot(M[0, 0], M[1, 0]))
        scales.append((settle + i + 1, s))
    run, ends = 0, None
    for f, s in scales:
        run = run + 1 if (s is not None and abs(1 - s) < 0.005) else 0
        if run == 3:
            ends = f - 2
            break
    return {"at_settle": scales[0][1] if scales else None, "ends": ends}


def scroll_read(src, last, w, h, n=12, bands=16):
    """A world that scrolls to the clip's end: each of 16 row bands phase-correlated over the last n frames; a band
    scrolls when 80 %+ of its shifts are 5+ px a frame (at 1080) the same way. The bands moving the same way are one
    group and the strongest group is the world (a falling sprite moves a band or two the other way). Returns None, or
    {"way": "sideways" | "up/down", "px": the median speed a frame at 1080, "rows": [(row0, row1) at 1080]}."""
    import cv2
    g = decode(src, "select='between(n\\,%d\\,%d)',format=gray" % (max(0, last - n), last), w, h, "gray",
               1).astype(np.float32)
    bh = h // bands
    win = cv2.createHanningWindow((w, bh), cv2.CV_32F)
    groups = {}
    for b in range(bands):
        y0 = b * bh
        sh = np.array([cv2.phaseCorrelate(g[i, y0:y0 + bh], g[i + 1, y0:y0 + bh], win)[0]
                       for i in range(len(g) - 1)]) * (1080.0 / w)
        for ax, way in ((0, "sideways"), (1, "up/down")):
            for sgn in (1, -1):
                if float(np.mean(sgn * sh[:, ax] >= 5.0)) >= 0.8:
                    groups.setdefault((way, sgn), []).append((int(y0 * 1920 / h), int((y0 + bh) * 1920 / h),
                                                              float(np.median(sh[:, ax]))))
    if not groups:
        return None
    (way, _), rows = max(groups.items(), key=lambda kv: sum(abs(r[2]) for r in kv[1]))
    return {"way": way, "px": round(float(np.median([r[2] for r in rows])), 1), "rows": [r[:2] for r in rows]}


def handoff(src, W, H, last):
    """Step 4: where can our game take over? The frame-to-frame change over the whole clip (cuts, where the picture goes
    quiet), the camera's motion over the tail, the settle frame, what changes by itself after it, and the last clean
    frame (see the notes at the top)."""
    tiny = decode(src, "scale=180:320", 180, 320)
    steps = [float(np.abs(tiny[i + 1].astype(np.float32) - tiny[i].astype(np.float32)).mean())
             for i in range(len(tiny) - 1)]
    med = [float(np.median(steps[max(0, i - 6):i + 7])) for i in range(len(steps))]
    cuts = [i + 1 for i in range(len(steps)) if steps[i] > max(12, 4 * med[i])]
    quiet_from = 0
    for i in range(len(steps) - 1, -1, -1):
        if steps[i] > 1.2:
            quiet_from = i + 1
            break
    t0 = max(0, min(quiet_from - 6, last - 60))
    cam = camera_tail(src, t0, last, W, H)
    if t0 > 0 and not any(m is not None and m >= MOVING_PX for _, m in cam):
        t0 = max(0, t0 - 120)          # the camera's move ended before the window: look further back once
        cam = camera_tail(src, t0, last, W, H)
    moves = [f for f, m in cam if m is not None and m >= MOVING_PX]
    if moves:
        settle = next((f for f, m in cam if f > moves[-1] and m is not None and m < SETTLE_PX), None)
    else:
        settle = quiet_from            # no camera move: H starts where the picture goes quiet
    rest_before, still = None, 0       # a rest of 6+ frames between two moves: the camera stopped, then moved again
    for f, m in cam:
        if moves and f >= moves[-1]:
            break
        still = still + 1 if (m is not None and m < SETTLE_PX) else 0
        if still == 6 and rest_before is None and any(mv < f - 5 for mv in moves):
            rest_before = f - 5
    events = changes_after(src, settle, last) if settle is not None and settle < last else []
    stop = next((e["frame"] for e in events if e["kind"] != "one-frame swap"), None)
    clean = None if settle is None else (last if stop is None else stop - 1)
    # the rest again: what moved by itself after the settle is over and nothing changes to the end (8+ frames)
    rest_again = [events[-1]["frame"] + 1, last] if stop is not None and last - events[-1]["frame"] >= 8 else None
    tail = [m for _, m in cam[-12:] if m is not None]
    zoom = scene_zoom(src, settle, last, W, H) if settle is not None and settle < last - 3 else None
    return {"steps": steps, "cuts": cuts, "quiet_from": quiet_from, "window": t0, "cam": cam,
            "last_move": moves[-1] if moves else None, "rest_before": rest_before, "settle": settle,
            "events": events, "first_motion": stop, "last_clean": clean, "rest_again": rest_again,
            "zoom": zoom, "scroll": scroll_read(src, last, W, H),
            "drift": float(np.median(tail)) if tail else 0.0}


AW, AH = 180, 320          # analysis size (9:16)
SW, SH = 216, 384          # sheet tile size


def probe(clip):
    r = subprocess.run(["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-f", "mov", "-show_entries", "stream=codec_type,width,height,r_frame_rate",
                        "-show_entries", "format=duration", "-of", "json", clip], capture_output=True, text=True)
    d = json.loads(r.stdout or "{}")
    v = next((s for s in d.get("streams", []) if s.get("codec_type") == "video"), {})
    num, den = (v.get("r_frame_rate") or "0/1").split("/")
    return {"width": v.get("width"), "height": v.get("height"), "fps": round(float(num) / float(den or 1), 3),
            "seconds": round(float(d.get("format", {}).get("duration", 0)), 3),
            "audio": any(s.get("codec_type") == "audio" for s in d.get("streams", []))}


def frames(clip, w, h, gray=True):
    fmt = "gray" if gray else "rgb24"
    r = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-protocol_whitelist", "file", "-f", "mov", "-noautorotate", "-i", clip, "-vf", "scale=%d:%d:flags=area,format=%s" % (w, h, fmt),
                        "-frames:v", "434", "-f", "rawvideo", "-"], capture_output=True, check=True)
    c = 1 if gray else 3
    a = np.frombuffer(r.stdout, np.uint8)
    return a.reshape(-1, h, w) if gray else a.reshape(-1, h, w, c)


def runs(mask, min_len):
    out, start = [], None
    for i, m in enumerate(list(mask) + [False]):
        if m and start is None:
            start = i
        elif not m and start is not None:
            if i - start >= min_len:
                out.append((start, i - 1))
            start = None
    return out


def lap_energy(img):
    """high-frequency energy (texture/sharpness) of a grey patch"""
    f = img.astype(np.float32)
    lap = np.abs(4 * f[1:-1, 1:-1] - f[:-2, 1:-1] - f[2:, 1:-1] - f[1:-1, :-2] - f[1:-1, 2:])
    return float(lap.mean())


def shift(a, b):
    """camera motion between two grey frames, px at analysis size (phase correlation)"""
    import cv2
    (dx, dy), _ = cv2.phaseCorrelate(a.astype(np.float32), b.astype(np.float32))
    return float(np.hypot(dx, dy))


def audit(clip, out_dir):
    info = probe(clip)
    if not (1 <= info["seconds"] <= 12 and 10 <= info["fps"] <= 36
            and 64 <= (info["width"] or 0) <= 1920 and 64 <= (info["height"] or 0) <= 1920
            and info["width"] * info["height"] <= 1080 * 1920):
        raise ValueError("Supply a 1 to 12 second MP4 take up to 1080p at 10 to 36 fps.")
    g = frames(clip, AW, AH).astype(np.float32)
    if len(g) < 12:
        raise ValueError("Too few decoded frames.")
    n = len(g)
    fps = info["fps"] or 24.0
    t = lambda i: round(i / fps, 2)
    d1 = np.array([0.0] + [float(np.abs(g[i] - g[i - 1]).mean()) for i in range(1, n)])
    flags, res = [], {}

    # format
    w, h = info["width"] or 0, info["height"] or 0
    ok_ratio = h and abs(w / h - 9 / 16) < 0.01
    fmt_bad = [x for x, bad in (("not 9:16 (%sx%s)" % (w, h), not ok_ratio),
                                ("%.2f s long (want about 10 s)" % info["seconds"], not 7.5 <= info["seconds"] <= 10.6),
                                ("%s fps" % info["fps"], not 23.5 <= info["fps"] <= 30.5),
                                ("no sound track", not info["audio"])) if bad]
    res["format"] = {"state": "FAIL" if fmt_bad else "PASS", "detail": "; ".join(fmt_bad) or
                     "%dx%d, %.2f s, %s fps, sound" % (w, h, info["seconds"], info["fps"])}

    # hard cuts: a change far above the local motion, and the frame unlike the one before
    cuts = []
    for i in range(2, n):
        local = np.median(d1[max(1, i - 12):i]) if i > 2 else d1[i]
        if d1[i] > max(22.0, 5.0 * local + 6.0):
            cuts.append(i)
    res["cuts"] = {"state": "FAIL" if cuts else "PASS",
                   "detail": ", ".join("%.2f s" % t(i) for i in cuts) or "none"}
    flags += [("cut", i) for i in cuts]

    # crossfades and style changes: not measurable reliably (a dissolve during a pull-back looks like the pull-back in
    # numbers), so the biggest change of the clip gets its own strip for the eye (change.jpg)
    lo = int(n * 0.3)
    win = int(fps * 1.5)
    sums = [float(d1[i:i + win].sum()) for i in range(lo, max(lo + 1, n - win))]
    c0 = lo + int(np.argmax(sums)) if sums else lo
    res["crossfades"] = {"state": "CHECK", "detail": "look at change.jpg (%.2f-%.2f s, the clip's biggest change): two "
                         "pictures at once, a change of style, something appearing from nowhere" % (t(c0), t(c0 + win))}

    # bands: the top AND bottom 7% gone flat or blurred (against the middle's texture) from mid-shot to the end, absent
    # at the start (a layout given as screen percentages grows them; a short flat moment mid-move that recovers is only
    # worth a look)
    bh = max(4, int(AH * 0.07))
    mid_e = np.array([lap_energy(g[i, int(AH * 0.3):int(AH * 0.7)]) + 1e-6 for i in range(n)])
    top_r = np.array([lap_energy(g[i, :bh]) for i in range(n)]) / mid_e
    bot_r = np.array([lap_energy(g[i, -bh:]) for i in range(n)]) / mid_e
    both = (top_r < 0.13) & (bot_r < 0.13)
    third = max(3, n // 3)
    tail_n = 0
    for i in range(n - 1, 0, -1):
        if both[i]:
            tail_n += 1
        else:
            break
    s = n - tail_n                                             # bands that GREW: textured top and bottom just before
    grew = bool((((top_r > 0.25) & (bot_r > 0.25))[max(0, s - int(fps * 3)):s]).any())
    early = not grew
    mid_runs = [(a, b) for a, b in runs(both, int(fps * 0.5)) if a >= third and b < n - tail_n - 1]
    if tail_n >= int(fps * 0.75) and grew:
        res["bands"] = {"state": "FAIL", "detail": "flat bands at the top and bottom from %.2f s to the end" % t(n - tail_n)}
        flags.append(("band", n - tail_n))
    elif mid_runs:
        res["bands"] = {"state": "CHECK", "detail": "top and bottom flat for a moment: " +
                        ", ".join("%.2f-%.2f s" % (t(a), t(b)) for a, b in mid_runs)}
        flags += [("band", (a + b) // 2) for a, b in mid_runs]
    else:
        res["bands"] = {"state": "PASS", "detail": "none" + (" (plain top and bottom from the start: the design)"
                                                             if early else "")}

    # stutter: the picture held (no change) for 3+ frames between moving frames
    still = d1 < 0.25
    stut = [(a, b) for a, b in runs(still, 3) if a > 2 and b < n - 2 and d1[a - 1] > 2.0 and d1[min(n - 1, b + 1)] > 2.0]
    res["stutter"] = {"state": "CHECK" if stut else "PASS",
                      "detail": ", ".join("%.2f-%.2f s" % (t(a), t(b)) for a, b in stut) or "none"}
    flags += [("stutter", a) for a, _ in stut]

    # steady end: read exactly as tools/intake.py reads H (one implementation: the camera by SIFT, then what changes
    # by itself in 48 px blocks). A whole-frame mean cannot see one piece moving: the 21 Oct pool test passed "still
    # from 7.12 s" (the mean change 0.1-0.6) while a ball and the cue moved from 7.46 s (their blocks 20-60 levels).
    last = float(d1[-max(2, int(fps * 0.3)):].mean())
    hd = handoff(clip, w, h, n - 1)
    settle, mv, rest = hd["settle"], hd["first_motion"], hd["rest_again"]
    ev = next((e for e in hd["events"] if e["frame"] == mv), None)
    if settle is None:
        st, msg = (("CHECK", "the camera never settles (%.2f px/frame at the end): H in its slow end, the engine carries "
                    "the motion on and eases it out" % hd["drift"]) if last < 3.5 else
                   ("FAIL", "still moving at the end (change %.1f per frame): no steady frame to start the game from"
                    % last))
        settle = n - 1
    elif mv is None:
        st, msg = "PASS", "still for the last %.2f s (from %.2f s): nothing moves by itself after the camera settles" % (
            (n - settle) / fps, t(settle))
    else:
        span = ("at %.2f s" % t(settle)) if mv - 1 <= settle else ("from %.2f s to %.2f s" % (t(settle), t(mv - 1)))
        st, msg = "CHECK", ("still %s, then something moves by itself from %.2f s (around x %d y %d at 1080): "
                            "Gemini's reveal, its own play, a piece sliding or a loop; look at it (check the last clean frame, which "
                            "marks the handoff)%s"
                            % (span, t(mv), ev["x"] if ev else -1, ev["y"] if ev else -1,
                               ("; it rests again %.2f-%.2f s (if it was a reveal, H goes there)" % (t(rest[0]), t(rest[1])))
                               if rest else ""))
    res["steady end"] = {"state": st, "detail": msg}

    # sheets
    out_dir.mkdir(parents=True, exist_ok=True)
    rgb = frames(clip, SW, SH, gray=False)
    try:
        font = ImageFont.truetype("arialbd.ttf", 16)
    except OSError:
        font = ImageFont.load_default()
    marks = {}
    for kind, i in flags:
        marks.setdefault(int(round(i / fps / 0.5)), []).append(kind)
    picks = list(range(0, n, max(1, int(round(fps * 0.5)))))
    cols = 10
    rows_ = (len(picks) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * SW, rows_ * (SH + 24)), (16, 16, 16))
    d = ImageDraw.Draw(sheet)
    for j, i in enumerate(picks):
        x, y = (j % cols) * SW, (j // cols) * (SH + 24)
        sheet.paste(Image.fromarray(rgb[i]), (x, y + 24))
        k_ = marks.get(int(round(i / fps / 0.5)))
        d.text((x + 4, y + 3), "%.1fs%s" % (t(i), ("  " + "/".join(sorted(set(k_)))) if k_ else ""),
               fill=(255, 80, 80) if k_ else (255, 220, 0), font=font)
        if k_:
            d.rectangle([x + 1, y + 24, x + SW - 2, y + 24 + SH - 2], outline=(255, 60, 60), width=3)
    sheet.save(out_dir / "sheet.jpg", quality=88)
    cs = list(range(c0, min(n, c0 + win), 2))                 # the biggest change, every 2nd frame, for the eye
    cols_c = 9
    ch = Image.new("RGB", (cols_c * SW, ((len(cs) + cols_c - 1) // cols_c) * (SH + 24)), (16, 16, 16))
    d = ImageDraw.Draw(ch)
    for j, i in enumerate(cs):
        x, y = (j % cols_c) * SW, (j // cols_c) * (SH + 24)
        ch.paste(Image.fromarray(rgb[i]), (x, y + 24))
        d.text((x + 4, y + 3), "%.2fs" % t(i), fill=(255, 220, 0), font=font)
    ch.save(out_dir / "change.jpg", quality=88)
    tl = list(range(max(0, n - int(fps * 2)), n, 4))
    big = frames(clip, 360, 640, gray=False)
    ts = Image.new("RGB", (len(tl) * 360, 664), (16, 16, 16))
    d = ImageDraw.Draw(ts)
    for j, i in enumerate(tl):
        ts.paste(Image.fromarray(big[i]), (j * 360, 24))
        d.text((j * 360 + 4, 3), "%.2fs (frame %d)" % (t(i), i), fill=(255, 220, 0), font=font)
    ts.save(out_dir / "tail.jpg", quality=88)

    worst = "FAIL" if any(v["state"] == "FAIL" for v in res.values()) else (
        "CHECK" if any(v["state"] == "CHECK" for v in res.values()) else "PASS")
    report = {"clip": Path(clip).name, "info": info, "checks": res, "machine_verdict": worst, "settle_frame": settle,
              "sheet": "sheet.jpg", "change": "change.jpg", "tail": "tail.jpg"}
    (out_dir / "audit.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    return report


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip")
    ap.add_argument("--out", default="")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    clip = os.path.abspath(a.clip)
    out = Path(a.out) if a.out else Path("qa") / "clips" / Path(clip).stem[:60]
    rep = audit(clip, out)
    if a.json:
        print(json.dumps(rep, indent=1))
        return
    for k, v in rep["checks"].items():
        print("%-5s %-11s %s" % (v["state"], k, v["detail"]))
    print("\nmachine checks: %s. Now look at %s, %s and %s (see the review checklist): famous looks, "
          "logos, text, the board, hands, style changes, nothing from nowhere." % (
              rep["machine_verdict"], rep["sheet"], rep["change"], rep["tail"]))
    sys.exit(0)


if __name__ == "__main__":
    main()
