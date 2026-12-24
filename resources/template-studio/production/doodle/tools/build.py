"""Put a film's page and pictures together as a HyperFrames project.

usage: py -3.13 -I tools/build.py <film folder>
Copies  <film>/src/index.html            -> <film>/hf/index.html
        <film>/src/assets/** (plates, fig, art) -> <film>/hf/assets/**      (only files that are new or changed)
        kit/vendor, kit/fonts            -> <film>/hf/assets/kit/**
and writes hf/package.json, hf/hyperframes.json and hf/meta.json when they are missing. Nothing is deleted.
The project pins the HyperFrames CLI 0.10.63 (already in the npx cache): in <film>/hf run
    npx --no-install hyperframes@0.10.63 check | snapshot --at "1.2,4.8" | render --output <file>
"""
import json
import os
import shutil
import sys

ROOT = os.environ.get("ARKOS_PRODUCTION") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
film = sys.argv[1] if os.path.isabs(sys.argv[1]) else os.path.join(ROOT, sys.argv[1])
hf = os.path.join(film, "hf")
os.makedirs(os.path.join(hf, "assets"), exist_ok=True)
copied = 0


def sync(src, dst):
    global copied
    for base, _dirs, files in os.walk(src):
        rel = os.path.relpath(base, src)
        os.makedirs(os.path.join(dst, rel), exist_ok=True)
        for f in files:
            a, b = os.path.join(base, f), os.path.join(dst, rel, f)
            if not os.path.exists(b) or os.path.getmtime(a) > os.path.getmtime(b) or os.path.getsize(a) != os.path.getsize(b):
                shutil.copy2(a, b)
                copied += 1


sync(os.path.join(film, "src", "assets"), os.path.join(hf, "assets"))
sync(os.path.join(ROOT, "kit", "vendor"), os.path.join(hf, "assets", "kit", "vendor"))
sync(os.path.join(ROOT, "kit", "fonts"), os.path.join(hf, "assets", "kit", "fonts"))
shutil.copy2(os.path.join(film, "src", "index.html"), os.path.join(hf, "index.html"))
name = os.path.basename(os.path.normpath(film))
files = {
    "package.json": {"name": name, "private": True, "type": "module",
                     "scripts": {"dev": "npx --no-install hyperframes@0.10.63 preview",
                                 "check": "npx --no-install hyperframes@0.10.63 check",
                                 "render": "npx --no-install hyperframes@0.10.63 render"}},
    "hyperframes.json": {"$schema": "https://hyperframes.heygen.com/schema/hyperframes.json",
                         "registry": "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
                         "paths": {"blocks": "compositions", "components": "compositions/components", "assets": "assets"},
                         "media": {"autoProxy": True}},
    "meta.json": {"id": name, "name": name},
}
for fn, data in files.items():
    p = os.path.join(hf, fn)
    if not os.path.exists(p):
        with open(p, "w", encoding="utf-8", newline="\n") as fh:
            json.dump(data, fh, indent=2)
            fh.write("\n")
print(f"built {hf}: the page, and {copied} picture or kit files copied")
