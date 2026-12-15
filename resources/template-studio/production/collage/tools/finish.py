"""Finish a rendered film: the colour fringe of the reference reels (the red picture a little smaller than the
green, the blue a little larger, about the frame's centre), then one clean encode. With --audio, lay a finished mix
under it.

usage: py -3.13 -I tools/finish.py <render.mp4> <out.mp4> [--fringe 0.10] [--audio mix.wav] [--no-fringe]
                                   [--grain 2.5] [--soften 0.45] [--ground 242] [--crf 17]
  --fringe P   how much smaller red and larger blue are than green, in % (0.10 as in R9; R6 0.1-0.2; R5 up to 0.5).
               It is done by enlarging green by P% and blue by 2P% and cutting them back to the frame, so no edge of
               the frame is left empty; the whole picture ends up P% larger, which nobody sees.
  --ground G   bring the picture's ground to this grey level (242 = #f2f2f2, the ground of all nine reference reels,
               each measured at exactly 242). The kit's overlays (the light's fall-off, the dot screen) darken a
               render's ground by about 5 levels; this measures the ground of the render (the commonest bright grey
               of a dozen of its frames) and lifts the whole picture by the one gain that puts it at G.
  --crf N      the size of the file (14 = the largest and cleanest; 17 to 18 for a film with grain, which no
               encoder can pack; grain 4 at CRF 14 gave 27 Mbit/s, 188 MB a minute).
The picture is encoded once (H.264 High, yuv420p, BT.709); sound, if given, as AAC 256 kb/s.
A long film: run it through the workspace's heavy queue.
"""
import argparse
import subprocess
import sys


def ground_level(path):
    """The commonest bright grey (150 to 255) over a dozen frames spread through the film; dark frames are left out."""
    import cv2
    import numpy as np
    cap = cv2.VideoCapture(path)
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    hist = np.zeros(256, np.float64)
    for k in range(12):
        cap.set(cv2.CAP_PROP_POS_FRAMES, int((k + 0.5) * n / 12))
        ok, im = cap.read()
        if not ok:
            continue
        g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
        if (g >= 150).mean() < 0.3:          # a dark scene: its ground is not the paper
            continue
        hist += np.bincount(g.ravel(), minlength=256)
    cap.release()
    return int(hist[150:].argmax() + 150) if hist[150:].sum() else 0


ap = argparse.ArgumentParser()
ap.add_argument("src")
ap.add_argument("out")
ap.add_argument("--fringe", type=float, default=0.10)
ap.add_argument("--no-fringe", action="store_true")
ap.add_argument("--audio", default="")
ap.add_argument("--grain", type=float, default=0.0,
                help="a fine grain that changes every frame, in grey levels (4 to 6 is a film's; 0 = none). The references' "
                     "flat areas are never dead flat: a render straight from a browser is, and looks it")
ap.add_argument("--soften", type=float, default=0.0,
                help="take the hard digital edge off: a blur of this many px (0.4 to 0.6) before the fringe; 0 = none")
ap.add_argument("--ground", type=float, default=0.0,
                help="lift the picture so that its ground lands on this grey level (242 = the references'); 0 = leave it")
ap.add_argument("--crf", type=int, default=14)
ap.add_argument("--pictures", type=int, default=0,
                help="show only this many NEW pictures a second (15: the archive-collage reference is a 15-a-second film; "
                     "every second frame of the render is dropped and the one before it held). The file stays at 30 a "
                     "second. 0 = every frame as rendered")
a = ap.parse_args()

probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                        "-of", "csv=p=0", a.src], capture_output=True, text=True).stdout.strip().split(",")
W, H = int(probe[0]), int(probe[1])
cmd = ["ffmpeg", "-v", "error", "-y", "-i", a.src]
if a.audio:
    cmd += ["-i", a.audio]
soft = f"gblur=sigma={a.soften:g}," if a.soften > 0 else ""
if a.pictures > 0:                                                      # first of all: which frames are shown at all
    soft = f"fps={a.pictures},fps=30," + soft
grain = f",noise=c0s={a.grain:g}:c0f=t+u" if a.grain > 0 else ""        # on the brightness only, new every frame
lift = ""
if a.ground > 0:
    was = ground_level(a.src)
    gain = a.ground / was if was else 1.0
    if was and 0.94 <= gain <= 1.10 and abs(gain - 1) > 0.002:
        top = 1 / gain                                                   # this input level becomes white
        lift = f"format=rgb24,colorlevels=rimax={top:.5f}:gimax={top:.5f}:bimax={top:.5f},"
        print(f"ground: {was} in the render, lifted to {a.ground:g} (gain {gain:.4f})")
    else:
        print(f"ground: {was} in the render; left as it is (asked for {a.ground:g})")
if a.no_fringe or a.fringe <= 0:
    vf = f"[0:v]{soft}{lift}format=yuv420p{grain}[v]"
else:
    gw, gh = round(W * (1 + a.fringe / 100)), round(H * (1 + a.fringe / 100))
    bw, bh = round(W * (1 + 2 * a.fringe / 100)), round(H * (1 + 2 * a.fringe / 100))
    gw, gh, bw, bh = max(gw, W + 1), max(gh, H + 1), max(bw, W + 2), max(bh, H + 2)
    vf = (f"[0:v]{soft}{lift}format=gbrp,split=3[p0][p1][p2];"
          f"[p0]extractplanes=g,scale={gw}:{gh}:flags=bicubic,crop={W}:{H},setsar=1[g];"
          f"[p1]extractplanes=b,scale={bw}:{bh}:flags=bicubic,crop={W}:{H},setsar=1[b];"
          f"[p2]extractplanes=r,setsar=1[r];"
          f"[g][b][r]mergeplanes=0x001020:gbrp,format=yuv420p{grain}[v]")
    print(f"fringe: green {gw}x{gh} (+{(gw / W - 1) * 100:.2f}%), blue {bw}x{bh} (+{(bw / W - 1) * 100:.2f}%), red as it is")
if a.grain > 0 or a.soften > 0:
    print(f"grain {a.grain:g} levels, soften {a.soften:g} px")
cmd += ["-filter_complex", vf, "-map", "[v]"]
if a.audio:
    cmd += ["-map", "1:a", "-c:a", "aac", "-b:a", "256k", "-shortest"]
cmd += ["-c:v", "libx264", "-preset", "slow", "-crf", str(a.crf), "-profile:v", "high", "-pix_fmt", "yuv420p",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", a.out]
r = subprocess.run(cmd, capture_output=True, text=True)
if r.returncode:
    sys.exit(r.stderr[-800:])
print("written:", a.out)
