"""Run HyperFrames' own check on a film's built project and print it short: every finding once (its code, how often,
its first message), errors first. The full JSON goes to <film>/hf/check.json.

usage: py -3.13 -I tools/hf_check.py <film folder> [--at "1.5,3.2"]      e.g.  tests/style-test-1
It ends with exit code 1 when the check found an error.
The warnings this project accepts, and why:
  composition_file_too_large, timeline_track_too_dense, nested_structure_needs_subcomposition:
      the kit builds ONE page from src/film.html on purpose (tools/hf_build.py); the source is the file to read.
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # -I leaves the script's folder off the path
import sz

ACCEPTED = {"composition_file_too_large", "timeline_track_too_dense", "nested_structure_needs_subcomposition"}
film = sys.argv[1] if os.path.isabs(sys.argv[1]) else os.path.join(sz.ROOT, sys.argv[1])
hf = os.path.join(film, "hf")
cmd = "npx --no-install hyperframes@0.10.63 check --json"
if "--at" in sys.argv:
    cmd += f' --at "{sys.argv[sys.argv.index("--at") + 1]}"'
r = subprocess.run(cmd, cwd=hf, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")
out = r.stdout
a = out.find("{")
try:
    data = json.loads(out[a:])
except Exception:
    print(out[-3000:], r.stderr[-2000:])
    sys.exit(2)
with open(os.path.join(hf, "check.json"), "w", encoding="utf-8", newline="\n") as fh:
    json.dump(data, fh, indent=1)

found = {}


def walk(node, where):
    if isinstance(node, dict):
        if "code" in node and "severity" in node:
            k = (node["severity"], node["code"])
            e = found.setdefault(k, {"n": 0, "first": node.get("message", ""), "where": where, "sel": set(), "times": set()})
            e["n"] += 1
            if node.get("selector"):
                e["sel"].add(node["selector"])
            if node.get("time") is not None:
                e["times"].add(node["time"])
        for k, v in node.items():
            walk(v, where if k in ("findings", "issues") else k)
    elif isinstance(node, list):
        for v in node:
            walk(v, where)


walk(data, "")
order = {"error": 0, "warning": 1, "info": 2}
errors = 0
print(f"check of {hf}: ok = {data.get('ok')}")
for (sev, code), e in sorted(found.items(), key=lambda kv: (order.get(kv[0][0], 3), kv[0][1])):
    errors += sev == "error"
    mark = " (accepted: see tools/hf_check.py)" if code in ACCEPTED else ""
    sel = ", ".join(sorted(e["sel"]))[:120]
    times = ", ".join(f"{t:g}" for t in sorted(e["times"])[:8])
    print(f"  {sev:7} {code} x{e['n']}{mark}\n          {e['first'][:300]}\n          on: {sel}  at: {times}")
if not found:
    print("  no findings")
sys.exit(1 if errors or data.get("ok") is False else 0)
