"""Lock a base ad and join alternate hooks with stream copy. Requires FFmpeg and FFprobe."""
import argparse
import hashlib
import json
import os
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parent

def local(name):
    p = root / name
    if p.resolve() != p or not p.is_relative_to(root):
        raise ValueError("Use regular files inside this production.")
    return p

def digest(p):
    h = hashlib.sha256()
    with p.open("rb") as src:
        for block in iter(lambda: src.read(1048576), b""):
            h.update(block)
    return h.hexdigest()

def read(p):
    return json.loads(p.read_text(encoding="utf-8-sig"))

def save(p, obj):
    with p.open("x", encoding="utf-8") as f:
        json.dump(obj, f, indent=2)

def probe(p, what):
    fields = "packet=stream_index,data_hash" if what == "packets" else (
        "stream=codec_name,width,height,avg_frame_rate,time_base,duration,sample_rate,channels,extradata_hash")
    return json.loads(subprocess.check_output(["ffprobe","-v","error","-protocol_whitelist","file",
        "-f","mov","-show_"+what,"-show_data_hash","sha256","-show_entries",fields,"-of","json",str(p)],
        timeout=90))[what]

def inspect(p, ratio):
    streams = probe(p, "streams")
    if [s["codec_name"] for s in streams] != ["h264","aac"]:
        raise ValueError(p.name+" needs H.264 video then one AAC mix.")
    v, a = streams
    x, y = map(int,ratio.split(":"))
    length = float(v.pop("duration"))
    if v["width"]*y != v["height"]*x or a["sample_rate"] != "48000" or abs(length-float(a.pop("duration"))) > .075:
        raise ValueError(p.name+" needs the campaign ratio and a synchronized 48 kHz mix.")
    return streams, length

def packets(p):
    tracks = [[],[]]
    for item in probe(p, "packets"):
        tracks[item["stream_index"]].append(item["data_hash"])
    return tracks

def batch(group, jobs, ratio, base_only):
    folder = "edits/"+group+"/"
    body, cta = [local(folder+n+".mp4") for n in ("body","cta")]
    profile, middle = inspect(body, ratio)
    end, last = inspect(cta, ratio)
    if profile != end:
        raise ValueError("Encode the body and CTA with the same settings.")
    common = [len(a)+len(b) for a,b in zip(packets(body),packets(cta))]
    lock = local("review/lock-"+group+".json")
    sources = [digest(body),digest(cta)]
    previous = read(lock) if lock.exists() else None
    if previous and sources != previous["sources"]:
        raise ValueError("The locked body or CTA changed. Restore the originals or start a fresh production.")
    seen = set()
    for i, (idx, job) in enumerate(jobs):
        if base_only and i:
            break
        hook = local(folder+"hook-%03d.mp4"%i)
        if not hook.is_file():
            raise ValueError("Next required opening: "+folder+hook.name)
        info, opening = inspect(hook,ratio)
        checksum = digest(hook)
        if checksum in seen:
            raise ValueError(hook.name+" repeats a previous opening.")
        seen.add(checksum)
        if info != profile or abs(middle+last+opening-job["seconds"]) > .15:
            raise ValueError("Check the format, encoding and duration of "+hook.name)
        if previous and abs(opening-previous["opening"]) > .025:
            raise ValueError("Match the base hook duration before assembly.")
        name = "output-%03d.mp4"%idx
        out = local("exports/"+name)
        receipt = local("review/"+name+".json")
        if receipt.exists():
            saved = read(receipt)
            if not previous or saved["hook"] != checksum or not out.exists() or saved["file"] != digest(out) or saved["tail"] != previous["tail"]:
                raise ValueError("Existing export or source changed. Preserve "+name+" and start a new production.")
            print("Verified",name)
            continue
        if out.exists():
            raise ValueError("Earlier output has no receipt. Check "+name+" before retrying.")
        listing = local(folder+"join-%03d.txt"%i)
        listing.write_text("file '"+hook.name+"'\nfile 'body.mp4'\nfile 'cta.mp4'\n", encoding="ascii")
        temp = local("review/"+name+".partial.mp4")
        subprocess.run(["ffmpeg","-nostdin","-loglevel","error","-y","-protocol_whitelist","file",
            "-f","concat","-safe","1","-i",str(listing),"-map","0:v:0","-map","0:a:0","-c","copy",
            "-map_metadata","-1","-movflags","+faststart",str(temp)],timeout=150,check=True)
        _, duration = inspect(temp,ratio)
        tracks = packets(temp)
        if abs(duration-job["seconds"]) > .2 or any(len(t)<=n for t,n in zip(tracks,common)):
            raise ValueError("Check the join and output duration for "+name)
        tail = [hashlib.sha256("".join(t[-n:]).encode()).hexdigest() for t,n in zip(tracks,common)]
        if previous is None:
            previous = {"sources":sources,"opening":opening,"tail":tail,"packetCounts":common}
            save(lock,previous)
        if tail != previous["tail"]:
            raise ValueError("Shared audio or picture differs from the locked base.")
        os.replace(temp,out)
        save(receipt,{"hook":checksum,"file":digest(out),"tail":tail,"duration":duration})
        print("Assembled",name,"with matching shared picture and sound.")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-only",action="store_true")
    parser.add_argument("--group",help="One feature, e.g. 001")
    args = parser.parse_args()
    run = read(local("production.json"))
    if run.get("recipe")!="saas" or not 1<=len(run["plans"])<=100:
        raise ValueError("Choose a SaaS Ad Engine production.")
    for d in ("review","exports"):
        local(d).mkdir(exist_ok=True)
    groups = {}
    for i,job in enumerate(run["plans"],1):
        key = job["group"]
        if len(key)!=3 or not key.isdecimal() or job["output"]!="exports/output-%03d.mp4"%i:
            raise ValueError("Check the numbered jobs.")
        groups.setdefault(key,[]).append((i,job))
    if args.group and args.group not in groups:
        raise ValueError("Unknown group.")
    for group,jobs in groups.items():
        if not args.group or args.group == group:
            batch(group,jobs,run["settings"]["ratio"],args.base_only)

if __name__ == "__main__":
    main()

