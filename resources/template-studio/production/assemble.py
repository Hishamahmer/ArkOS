"""Edit approved source clips with FFmpeg. No generation or network calls.

Write edit-001.json with:
{"fps":30,"width":1080,"height":1920,"shots":[
 {"clip":"inputs/1-clip.mp4","from":0.4,"duration":2.1,"overlay":"art/01.png"}],
 "mix":"sound/new-mix.wav"}
overlay is an optional full-frame transparent PNG. mix is optional. With no mix,
each source clip must have audio. Run python assemble.py 1 from the run folder.
"""
import sys,subprocess,json,os,math
from pathlib import Path
base=Path(__file__).resolve().parent
def checked(rel,ext):
    p=(base/rel).resolve(strict=True)
    if not p.is_relative_to(base) or p.suffix.lower() not in ext or p.name.startswith("reference-only") or p.relative_to(base).parts[0] in ("reference","example","exports"):
        raise ValueError("Use original media from this production only")
    return str(p)
def positive(v,limit):
    if not math.isfinite(v) or v<=0 or v>limit:raise ValueError("Check shot timings")
    return v
def read(file):return json.loads((base/file).read_text(encoding="utf-8-sig"))
def main():
    j=int(sys.argv[1]) if len(sys.argv)>1 else 1
    plan=read("production.json")
    if not 1<=j<=len(plan["outputs"]):raise ValueError("Choose a job number from production.json")
    edit=read(f"edit-{j:03}.json")
    w,h,fps=map(int,[edit["width"],edit["height"],edit["fps"]])
    if min(w,h)<180 or max(w,h)>4096 or w%2 or h%2 or fps not in (24,25,30,50,60):raise ValueError("Use even dimensions and the approved frame rate")
    if not 1<=len(edit["shots"])<=200:raise ValueError("Check the edit list")
    args=["ffmpeg","-nostdin","-hide_banner","-v","error","-n"]
    layers=[];timeline=[];count=0;total=0;mix=edit.get("mix")
    for i,shot in enumerate(edit["shots"]):
        src=checked(shot["clip"],(".mp4",".mov",".m4v",".webm"))
        start=float(shot.get("from",0));n=round(positive(float(shot["duration"]),3600)*fps)
        if n<1 or not 0<=start<=86400:raise ValueError("Bad trim point")
        info=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_entries","stream=codec_type,width,height:format=duration","-of","json",src]))
        if float(info["format"]["duration"])<start+(n-1)/fps:raise ValueError("Source too short at shot "+str(i+1))
        dim=next(s for s in info["streams"] if s["codec_type"]=="video")
        if min(dim["width"],dim["height"])<min(w,h) or max(dim["width"],dim["height"])<max(w,h):
            raise ValueError("Source too small for the approved frame. Supply higher resolution footage")
        duration=n/fps;total+=duration;idx=count;count+=1
        args+=["-ss",str(start),"-t",str(duration),"-i",src]
        f=f"[{idx}:v]fps={fps},scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos,crop={w}:{h},setsar=1,trim=end_frame={n},setpts=PTS-STARTPTS"
        if shot.get("overlay"):
            image=checked(shot["overlay"],(".png",))
            args+=["-i",image]
            layers+=[f+f"[plate{i}]",f"[{count}:v]scale={w}:{h},format=rgba[ink{i}]"]
            f=f"[plate{i}][ink{i}]overlay=0:0:eof_action=repeat"
            count+=1
        layers.append(f+f",format=yuv420p[v{i}]")
        timeline.append(f"[v{i}]")
        if not mix:
            if not any(s["codec_type"]=="audio" for s in info["streams"]):raise ValueError("Provide a final mix for silent source media")
            layers.append(f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=duration={duration},asetpts=PTS-STARTPTS[a{i}]")
            timeline.append(f"[a{i}]")
    layers.append("".join(timeline)+f"concat=n={len(timeline) if mix else len(timeline)//2}:v=1:a={0 if mix else 1}[v]"+("" if mix else "[a]"))
    if mix:
        audio=checked(mix,(".wav",".flac",".m4a",".mp3",".aac"))
        args+=["-i",audio]
        layers.append(f"[{count}:a]atrim=duration={total},asetpts=PTS-STARTPTS[a]")
    out=base/"exports"/f"output-{j:03}.mp4"
    if out.exists():raise ValueError("Keep prior take in review/ before exporting the next version")
    subprocess.run(args+["-filter_complex",";".join(layers),"-map","[v]","-map","[a]","-c:v","libx264","-crf","17","-preset","medium","-pix_fmt","yuv420p","-c:a","aac","-ar","48000","-b:a","192k","-movflags","+faststart",str(out)],check=True)
    report=subprocess.run(["ffmpeg","-hide_banner","-nostdin","-i",str(out),"-af","ebur128=peak=true","-f","null","-"],stderr=subprocess.PIPE,text=True,check=True)
    (base/"review"/f"audio-{j:03}.txt").write_text(report.stderr[-1100:],encoding="utf8")
    print(out)
if __name__=="__main__":main()
