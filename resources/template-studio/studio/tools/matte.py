"""Cutting a thing or a person out of a photograph with a local model (IS-Net for general use, Apache-2.0), run by OpenCV.
The model is fetched once (179 MB) into ArkOS's own folder; after that nothing leaves this computer.
Also: a photograph split along its skyline (no model), so that a drawing or a word can stand behind the roofs."""
import hashlib
import os
import urllib.request
from pathlib import Path

import cv2
import numpy as np

from common import Stop, say

URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx"
SHA, SIZE = "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a", 178648008
NET = []


def model():
    p = Path(os.environ.get("ARKOS_MODELS") or Path.home() / ".cache" / "arkos") / "isnet-general-use.onnx"
    if p.exists() and p.stat().st_size == SIZE:
        return p
    say("Fetching the cut-out model, once (179 MB) ...")
    p.parent.mkdir(parents=True, exist_ok=True)
    part, h = p.with_name(f"{p.name}.{os.getpid()}.part"), hashlib.sha256()
    try:
        with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": "ArkOS-desktop/1.1 (desktop video app)"}), timeout=60) as r, open(part, "wb") as fh:
            for block in iter(lambda: r.read(1 << 20), b""):
                h.update(block)
                fh.write(block)
        if h.hexdigest() != SHA:
            raise Stop("The cut-out model arrived damaged: run the command again.")
        os.replace(part, p)
    except OSError as err:
        raise Stop(f"The cut-out model can't be fetched ({str(getattr(err, 'reason', err))[:100]}). Is this computer online?")
    finally:
        part.unlink(missing_ok=True)
    return p


def alpha(bgr, box=None):
    """How much of every pixel belongs to the main thing, 0 to 1. box: where to look, [left, top, right, bottom] in shares."""
    if not NET:
        NET.append(cv2.dnn.readNetFromONNX(str(model())))
    H, W = bgr.shape[:2]
    x0, y0, x1, y1 = box or (0, 0, 1, 1)
    mx, my = (0.05 * (x1 - x0), 0.05 * (y1 - y0)) if box else (0, 0)
    x0, x1, y0, y1 = (int(np.clip(v, 0, 1) * n) for v, n in ((x0 - mx, W), (x1 + mx, W), (y0 - my, H), (y1 + my, H)))
    if x1 - x0 < 16 or y1 - y0 < 16:
        raise Stop(f'"box": {box} is too small: it is [left, top, right, bottom] in shares of the picture, for example [0.2, 0.1, 0.8, 0.95].')
    part = bgr[y0:y1, x0:x1]
    x = cv2.resize(part, (1024, 1024), interpolation=cv2.INTER_AREA)[..., ::-1].astype(np.float32) / 255 - 0.5
    NET[0].setInput(x.transpose(2, 0, 1)[None])
    a = NET[0].forward(NET[0].getUnconnectedOutLayersNames()[0]).reshape(1024, 1024)
    a = (a - a.min()) / max(float(a.max() - a.min()), 1e-6)
    out = np.zeros((H, W), np.float32)
    out[y0:y1, x0:x1] = cv2.resize(a, (x1 - x0, y1 - y0), interpolation=cv2.INTER_LINEAR)
    return np.clip(out, 0, 1)


def guided(rgb, a, r, eps=1e-4):
    """The edge of a rough cut-out laid onto the edges in the picture itself (a guided filter)."""
    g = rgb @ np.float32([0.299, 0.587, 0.114]) / 255

    def box(x):
        return cv2.blur(x, (2 * r + 1, 2 * r + 1), borderType=cv2.BORDER_REFLECT)
    mg, ma = box(g), box(a)
    k = (box(g * a) - mg * ma) / (box(g * g) - mg * mg + eps)
    return np.clip(box(k) * g + box(ma - k * mg), 0, 1)


def from_the_top(mask):
    """The part of a mask that reaches the picture's upper edge."""
    _, lab = cv2.connectedComponents(mask.astype(np.uint8), connectivity=4)
    ids = np.unique(lab[:3])
    return np.isin(lab, ids[ids > 0])


def clear_sky(im):
    """A cloudless sky is one smooth surface of colour: fitted, and everything that lies on it and reaches the top is sky.
    Returns (how far each pixel is from it, its colours, the sky) or None when the sky is not that smooth."""
    H, W = im.shape[:2]
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    x, y = x / W - 0.5, y / H - 0.5
    A = np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], -1)
    calm = cv2.GaussianBlur(im, (0, 0), 1.5)
    quiet = np.abs(im - cv2.blur(calm, (9, 9))).max(-1) < 7                      # where nothing happens: between leaves too
    still = quiet.copy()
    still[H // 2:] = False
    rows = still[:max(8, H // 12)]
    sky = np.zeros((H, W), bool)
    if rows.mean() > 0.6:
        sky[:len(rows)] = True
    else:                                                                        # leaves or a wall at the top: start from the most common calm colour of the upper half, if it is a sky's
        cube = (im[still] // 24).astype(np.int32)
        if len(cube) < 0.01 * H * W:
            return None
        code = cube[:, 0] * 121 + cube[:, 1] * 11 + cube[:, 2]
        most = np.bincount(code).argmax()
        b, g, r = most // 121 * 24 + 12, most // 11 % 11 * 24 + 12, most % 11 * 24 + 12
        if not (b > r + 20 and b >= g) and min(b, g, r) < 190:
            return None
        sky = still & (np.abs(im - np.float32([b, g, r])).max(-1) < 34)
    for tol in (40, 34, 34):
        at = np.flatnonzero(sky)[::max(1, int(sky.sum()) // 60000)]
        c, *_ = np.linalg.lstsq(A.reshape(-1, 6)[at], im.reshape(-1, 3)[at], rcond=None)
        far = np.abs(im - A @ c).max(-1)
        sky = from_the_top(far < tol)
        if sky.mean() < 0.03:
            return None
    around = cv2.morphologyEx(cv2.resize(sky.astype(np.uint8), (W // 4, H // 4), interpolation=cv2.INTER_NEAREST), cv2.MORPH_CLOSE, np.ones((61, 61), np.uint8))
    cloud = (cv2.resize(around, (W, H), interpolation=cv2.INTER_NEAREST) > 0) & ~sky & quiet & (im.min(-1) > np.median(im[sky].min(-1)))
    if np.median(far[sky]) > 8 or np.percentile(far[sky], 90) > 21 or cloud.sum() > 0.12 * sky.sum():
        return None
    return far, A @ c, sky


def cloudy_sky(im):
    """Clouds, a sunset, haze: the bright, smooth or bluish part that reaches the top, found small (GrabCut) and laid onto the picture's own edges."""
    H, W = im.shape[:2]
    k = 640 / max(H, W)
    s = cv2.resize(np.clip(im, 0, 255).astype(np.uint8), (max(8, round(W * k)), max(8, round(H * k))), interpolation=cv2.INTER_AREA)
    h, w = s.shape[:2]
    lab = cv2.cvtColor(s, cv2.COLOR_BGR2LAB).astype(np.float32)
    calm = cv2.GaussianBlur(lab[..., 0], (0, 0), 1.6)                            # film grain and paper are not detail
    busy = cv2.GaussianBlur(cv2.magnitude(cv2.Sobel(calm, cv2.CV_32F, 1, 0), cv2.Sobel(calm, cv2.CV_32F, 0, 1)), (0, 0), 2.4)
    rows = max(6, h // 16)
    limit = float(np.clip(1.9 * np.percentile(busy[:rows], 35), 9, 26))
    top = np.median(lab[:rows][busy[:rows] < limit].reshape(-1, 3), axis=0)
    like = (np.abs(lab - top).max(-1) < 46) | (lab[..., 0] > 178) | (lab[..., 2] < 118)
    first = from_the_top((busy < limit) & like)
    if first.mean() < 0.02:
        return None
    m = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    m[first] = cv2.GC_PR_FGD
    m[:2][first[:2]] = cv2.GC_FGD
    m[int(h * 0.88):] = cv2.GC_BGD
    m[(busy > 3 * limit) & ~first] = cv2.GC_BGD
    cv2.setRNGSeed(7)
    cv2.grabCut(s, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    sky = from_the_top((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD))
    n, lab2, st, _ = cv2.connectedComponentsWithStats((~sky).astype(np.uint8), connectivity=8)      # a cloud's dark belly is no building: what stands free in the sky and is not large goes
    for i in range(1, n):
        x, y, bw, bh, area = st[i]
        if y + bh < h - 1 and x > 0 and x + bw < w and area < 0.05 * h * w:
            sky[lab2 == i] = True
    if not 0.03 < sky.mean() < 0.97:
        return None
    border = (cv2.dilate(sky.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) & (cv2.erode(sky.astype(np.uint8), np.ones((5, 5), np.uint8)) == 0)
    border[:4] = border[:, :4] = border[:, -4:] = False
    if (busy[border] > 2 * limit).mean() < 0.7:                                  # its edge runs through clouds, not along roofs
        return None
    a = cv2.resize(sky.astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)
    r = max(3, round(max(H, W) / 300))
    fine = guided(im, a, r)
    near = cv2.dilate(((a > 0.02) & (a < 0.98)).astype(np.uint8), np.ones((2 * r + 1, 2 * r + 1), np.uint8)) > 0
    return np.where(near, np.clip((fine - 0.15) / 0.7, 0, 1), np.where(a > 0.5, 1, 0)).astype(np.float32)


def skyline(bgr):
    """What stands in front of a photograph's sky, as a see-through picture of the same size, and how much of the frame is sky. None when there is no sky."""
    im = bgr.astype(np.float32)
    H, W = im.shape[:2]
    got = clear_sky(im)
    if got:
        far, light, sky = got
        near = cv2.dilate(sky.astype(np.uint8), np.ones((121, 121), np.uint8)) > 0
        n, lab, st, _ = cv2.connectedComponentsWithStats(((far < 15) & ~sky & near).astype(np.uint8), connectivity=4)      # the sky between branches, through a railing
        inner = st[:, cv2.CC_STAT_AREA] >= 10
        inner[0] = False
        sky = sky | inner[lab]
        edge = cv2.dilate(sky.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        a = np.where(edge, np.clip((far - 14) / 34, 0, 1), 1.0).astype(np.float32)
    else:
        s = cloudy_sky(im)
        if s is None:
            return None
        a = 1 - s
        know = (s > 0.98).astype(np.float32)
        soft = cv2.GaussianBlur(know, (0, 0), 14)
        light = np.dstack([cv2.GaussianBlur(im[..., c] * know, (0, 0), 14) for c in range(3)]) / np.maximum(soft, 1e-3)[..., None]
        light = np.where(soft[..., None] > 0.01, light, im)
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 0.3).astype(np.uint8), connectivity=8)       # birds, dust, a hair on the lens
    small = st[:, cv2.CC_STAT_AREA] < 0.00012 * H * W
    small[0] = False
    a = np.where(small[lab], 0, a)
    a = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 0.6)
    mixed = (a > 0.02) & (a < 0.98)
    rgb = im.copy()
    rgb[mixed] = np.clip((im[mixed] - (1 - a[mixed])[:, None] * light[mixed]) / np.maximum(a[mixed], 0.2)[:, None], 0, 255)
    return np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8), float((a < 0.5).mean())


def plain_edge(im):
    """The side of a picture along which a plain strip runs that ends in one straight line: a print's own margin, a scan's border. ("top", its width) or None."""
    f = im.astype(np.float32)
    H, W = f.shape[:2]
    for side, p in (("top", f), ("bottom", f[::-1]), ("left", f.transpose(1, 0, 2)), ("right", f[:, ::-1].transpose(1, 0, 2))):
        p = p[:max(12, round(0.07 * p.shape[0])) + 1]
        tone = np.median(p[:4].reshape(-1, 3), axis=0)
        paper = tone.min() > 165 and tone.max() - tone.min() < 50                # a road or a wall is no margin: paper is pale, a scan's border is black
        if not (paper or tone.max() < 26):
            continue
        other = np.abs(p - tone).max(-1) > 40
        other = other[:-1] & other[1:]                                           # two rows running: a speck of dust ends nothing
        ends = other.any(0)
        if ends.mean() < 0.75:
            continue
        x = np.flatnonzero(ends)
        y = other.argmax(0)[x].astype(np.float32)
        half = len(x) // 2
        slope = float(np.median((y[half:2 * half] - y[:half]) / np.maximum(1, x[half:2 * half] - x[:half])))      # scans lie a little crooked
        foot = float(np.median(y - slope * x))
        line = (foot, foot + slope * other.shape[1])
        if abs(slope) < 0.045 and min(line) > 3 and (np.abs(y - foot - slope * x) < 3.5).sum() > 0.62 * other.shape[1]:
            return side, int(max(line)) + 2
    return None
