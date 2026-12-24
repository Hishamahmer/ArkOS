"""Speak a film's script and time every word. The picture is then built ON these times.

Reads   film/script.json
  {"voice": "am_michael", "speed": 0.85, "pause": 0.42,
   "pronounce": {"Fresnel": "Fray-nell"},
   "lines": [{"id": "hook", "text": "You don't need more hours."}, {"id": "turn", "text": "...", "pause": 0.3}]}
  pronounce  names and foreign words the voice reads wrongly, spelled as they sound; the screen keeps the real spelling
  voice      a voice of the free local engine (`studio voices` lists them), or a voice id when "engine" is "elevenlabs".
             A line may have its own "voice": two people then talk to each other
  recording  "inputs/3-my-voice.wav": a finished recording to use as it is; it is timed against the lines, not spoken again
A line may have a fixed place in the film: "at": "f96" (or seconds) is where its first word starts, "until": "f140" where its last
word ends. The line is then read faster or slower until it fits, and the lines around it keep their own places.
Writes  film/voice/lines/<id>.wav, film/voice/voice.wav and film/voice/lines.json (every word: "t" seconds, "f" frame at 30 a second)."""
import base64
import difflib
import json
import os
import re
import threading
import urllib.error
import urllib.request
import wave
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from common import SR, Stop, audio, film_dir, hyperframes, inside, json_in, nice, read_json, say, write_audio, write_json

FPS = 30


def trim(x):
    """Cut the silence off both ends: 15 ms stay before the first sound, 60 ms after the last."""
    k = int(0.02 * SR)
    c = np.cumsum(np.concatenate([[0.0], x.astype(np.float64) ** 2]))
    if len(c) <= k:
        return x
    loud = np.where(np.sqrt((c[k:] - c[:-k]) / k) > 10 ** (-45 / 20))[0]
    if not len(loud):
        return x
    y = x[max(0, loud[0] - int(0.015 * SR)):min(len(x), loud[-1] + k + int(0.06 * SR))].copy()
    f = min(len(y) // 2, int(0.005 * SR))
    y[:f] *= np.linspace(0, 1, f)
    y[len(y) - f:] *= np.linspace(1, 0, f)
    return y


def plain(w):
    return re.sub(r"[^a-z0-9']", "", w.lower().replace("’", "'"))


FETCHING, fetched = threading.Lock(), []


def heard_words(wav, folder, language=None, timeout=900, first=True):
    r = hyperframes(["transcribe", wav, "--json", "--dir", folder, *(["--language", language] if language else [])], cwd=folder, timeout=timeout, check=False)
    text = (r.stdout + b"\n" + r.stderr).decode(errors="replace")
    if first and "models install parakeet" in text:                  # a PC that has never listened to speech
        with FETCHING:                                               # several lines are listened to at once: one of them gets it
            if not fetched:
                say("Getting the model that listens to speech (about 640 MB, only once on this PC) ...")
                fetched.append(hyperframes(["models", "install", "parakeet"], timeout=3600, check=False).returncode)
        if not fetched[0]:
            return heard_words(wav, folder, language, timeout, first=False)
    for line in text.splitlines():                                   # the words come on the progress stream
        if '"words"' in line and line.strip().startswith("{"):
            try:
                d = json.loads(line)
            except ValueError:
                continue
            if isinstance(d.get("words"), list):
                return d["words"]
    d = json_in(r.stdout.decode(errors="replace")) or {}
    if isinstance(d.get("words"), list):
        return d["words"]
    p = folder / "transcript.json"
    got = read_json(p, []) if p.exists() else []
    return got if isinstance(got, list) else got.get("words", [])


def spread(words, a, b):
    """The script's words over a span of time, by their letters."""
    weights = np.array([max(1, len(plain(w))) for w in words], float)
    edges = np.concatenate([[0.0], np.cumsum(weights)]) / weights.sum()
    return [a + (b - a) * e for e in edges[:-1]]


def match(said, heard, end):
    """A start time for every word of the script, from the words that were heard (their numbers and hyphens may differ)."""
    hw = [plain(str(h.get("text", h.get("word", h.get("w", ""))))) for h in heard]
    ht = [float(h["start"]) for h in heard]
    times = [None] * len(said)
    for tag, i0, i1, j0, j1 in difflib.SequenceMatcher(a=[plain(w) for w in said], b=hw, autojunk=False).get_opcodes():
        if tag == "equal":
            times[i0:i1] = ht[j0:j1]
        elif i1 > i0 and j1 > j0:
            times[i0:i1] = spread(said[i0:i1], ht[j0], ht[j1] if j1 < len(ht) else float(heard[-1].get("end", end)))
    known = [i for i, t in enumerate(times) if t is not None]
    if not known:
        return spread(said, 0.0, end * 0.97), 0.0
    share = len(known) / len(said)
    for i, t in enumerate(times):                                    # a word nobody heard sits between its neighbours
        if t is None:
            lo = max((k for k in known if k < i), default=None)
            hi = min((k for k in known if k > i), default=None)
            a = times[lo] if lo is not None else 0.0
            b = times[hi] if hi is not None else end * 0.98
            n = (hi if hi is not None else len(said)) - (lo if lo is not None else -1)
            times[i] = a + (b - a) * (i - (lo if lo is not None else -1)) / n
    return times, share


COUNTED = re.compile(r"\d|^(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|percent|dollars?|first|second|third)")


def misread(said, heard, sc):
    """The words that came out as something else: mostly names, brands and foreign words the voice does not know."""
    hw, out = [plain(str(h.get("text", h.get("word", h.get("w", ""))))) for h in heard], []
    known = {plain(str(w)) for w in (sc.get("pronounce") or {})}
    for tag, i0, i1, j0, j1 in difflib.SequenceMatcher(a=[plain(w) for w in said], b=hw, autojunk=False).get_opcodes():
        if tag not in ("replace", "delete"):
            continue
        near = "".join(hw[j0:j1])
        for i in range(i0, i1):
            w = plain(said[i])
            if not w or w in known or COUNTED.search(w) or any(p in known for p in re.split(r"[-']", said[i].lower().strip(".,!?;:"))):
                continue
            like = max((difflib.SequenceMatcher(a=w, b=h).ratio() for h in [near, *hw[j0:j1]]), default=0.0)
            if like < (0.92 if said[i][:1].isupper() and i else 0.55):
                out.append({"word": said[i].strip(".,!?;:"), "heard": " ".join(hw[j0:j1])})
    return out


def aloud(text, sc):
    """The line as the voice should say it: "pronounce" swaps whole words for the way they sound."""
    for word, sound in (sc.get("pronounce") or {}).items():
        text = re.sub(rf"(?<!\w){re.escape(str(word))}(?!\w)", lambda _: str(sound), text)
    return text


def moment(v):
    """A place in the film: "f96" is a frame, a number is seconds."""
    v = str(v).strip().lower()
    try:
        return float(v[1:]) / FPS if v.startswith("f") else float(v.rstrip("s"))
    except ValueError:
        raise Stop(f'"{v}" is not a moment: write "f96" for a frame or 3.2 for seconds.')


def elevenlabs(text, sc, before, after):
    """One line from ElevenLabs, only with the owner's own key and only when the production allows paid services."""
    key = os.environ.get("ELEVENLABS_API_KEY", "")
    if os.environ.get("ARKOS_PAID") != "1" or not key:
        raise Stop('"engine": "elevenlabs" needs an ElevenLabs key in ArkOS settings and "Paid voice" switched on for this production. '
                   "Without them use a free local voice (studio voices).")
    body = {"text": text, "model_id": sc.get("model", "eleven_v4")}
    if sc.get("settings"):
        body["voice_settings"] = sc["settings"]
    if before:
        body["previous_text"] = before[-400:]
    if after:
        body["next_text"] = after[:400]
    rq = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{sc['voice']}/with-timestamps?output_format=mp3_44100_192",
                                data=json.dumps(body).encode(), headers={"xi-api-key": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=180) as r:
            return base64.b64decode(json.loads(r.read())["audio_base64"])
    except urllib.error.HTTPError as err:
        raise Stop(f"ElevenLabs refused the line ({err.code}): " + err.read().decode(errors="replace")[:300])


def voices():
    r = hyperframes(["tts", "--list", "--json"], timeout=300, check=False)
    text = r.stdout.decode(errors="replace")
    try:
        d = json.loads(text[text.index("["):] if text.lstrip().startswith("[") else text[text.index("{"):])
        rows = d if isinstance(d, list) else d.get("voices", [])
        for v in rows:
            say(" ", v.get("id"), "·", v.get("label", v.get("name", "")), "·", v.get("gender", ""), "·", v.get("defaultLang", v.get("lang", "")))
    except ValueError:
        say(text.strip())
    say('Put the id in film/script.json as "voice". A calm read is speed 0.85 with pauses of about 0.42 s (130 to 150 words a minute).')


def make(job=1, again=False):
    film = film_dir(job)
    sc = read_json(film / "script.json")
    lines = sc.get("lines") or []
    if not lines or any(not str(x.get("id", "")).strip() or not str(x.get("text", "")).strip() for x in lines):
        raise Stop('film/script.json needs "lines": [{"id": "hook", "text": "..."}, ...], every line with its own id and its words.')
    ids = [x["id"] for x in lines]
    if len(set(ids)) != len(ids) or any(not re.fullmatch(r"[\w-]+", i) for i in ids):
        raise Stop("Every line's id must be different, made of letters, digits, - and _ only.")
    if sc.get("recording"):
        return from_recording(film, sc, lines)
    voice, speed, pause = str(sc.get("voice", "am_michael")), float(sc.get("speed", 0.85)), float(sc.get("pause", 0.42))
    engine = sc.get("engine", "local")
    ldir, tdir = film / "voice" / "lines", film / "voice" / "_tmp"
    ldir.mkdir(parents=True, exist_ok=True)
    tdir.mkdir(parents=True, exist_ok=True)
    timed = [ln for ln in lines if ln.get("at") is not None]
    for ln in timed:
        if ln.get("until") is not None and moment(ln["until"]) - moment(ln["at"]) < 0.15:
            raise Stop(f'The line "{ln["id"]}" ends before it starts: look at its "at" and "until".')

    def read(i, spoken, rate, work):
        """One reading of a line, without the silence around it."""
        who = str(lines[i].get("voice", voice))
        if engine == "elevenlabs":
            raw = work / "raw.mp3"
            raw.write_bytes(elevenlabs(spoken, {**sc, "voice": who}, lines[i - 1]["text"] if i else "", lines[i + 1]["text"] if i + 1 < len(lines) else ""))
        else:
            raw = work / "raw.wav"
            (work / "say.txt").write_text(spoken + "\n", encoding="utf-8")
            hyperframes(["tts", "--text-file", work / "say.txt", "-o", raw, "--voice", who, "--speed", round(rate, 3), "--json"], cwd=work, timeout=900)
        if not raw.exists():
            raise Stop(f'The voice engine made no sound for the line "{lines[i]["id"]}".')
        return trim(audio(raw, 1)[:, 0])

    def one(i):
        ln = lines[i]
        text = " ".join(ln["text"].split())
        spoken = aloud(text, sc)
        wav, note, times = ldir / f"{ln['id']}.wav", ldir / f"{ln['id']}.txt", ldir / f"{ln['id']}.json"
        rate = float(ln.get("speed", speed))
        span = moment(ln["until"]) - moment(ln["at"]) if ln.get("at") is not None and ln.get("until") is not None else None
        mark = f"{engine}|{ln.get('voice', voice)}|{rate}|{spoken}" + (f"|{span:.3f}" if span else "")
        if again or not wav.exists() or not note.exists() or note.read_text(encoding="utf-8") != mark:
            work = tdir / ln["id"]
            work.mkdir(exist_ok=True)
            x = read(i, spoken, rate, work)
            for _ in range(3 if span and engine == "local" else 0):              # read it again until it fills its place
                need = float(np.clip(rate * (len(x) / SR) / span, 0.7, 1.45))
                if abs(len(x) / SR - span) <= max(0.035, 0.03 * span) or abs(need - rate) < 0.008:
                    break
                rate = need
                x = read(i, spoken, rate, work)
            write_audio(wav, x, bits=16)
            times.unlink(missing_ok=True)
            note.write_text(mark, encoding="utf-8")
        x = audio(wav, 1)[:, 0]
        said = text.split()
        if times.exists():
            got = read_json(times)
        else:
            work = tdir / ln["id"]
            work.mkdir(exist_ok=True)
            heard = heard_words(wav, work)
            starts, share = match(said, heard, len(x) / SR)
            got = {"starts": [round(float(t), 3) for t in starts], "heard": round(share, 2), "misread": misread(said, heard, sc)}
            write_json(times, got)
        return ln, text, said, x, got

    say(f"Speaking and timing {len(lines)} lines with {voice} ...")
    with ThreadPoolExecutor(3) as ex:
        done = list(ex.map(one, range(len(lines))))
    out, pieces, t, spoken, count, tight = [], [], 0.0, 0.0, 0, []
    for ln, text, said, x, got in done:
        dur = len(x) / SR
        if ln.get("at") is not None:
            want = moment(ln["at"])
            t = max(want, out[-1]["end"] + 0.02 if out else 0.0)
            if t > want + 0.07:
                tight.append(f'{ln["id"]} starts {t - want:.2f} s late, because {out[-1]["id"]} is still talking')
            if ln.get("until") is not None and dur > 1.05 * (moment(ln["until"]) - moment(ln["at"])):
                room = moment(ln["until"]) - moment(ln["at"])
                tight.append(f'{ln["id"]} is {dur - room:.2f} s too long for its place even read fast: say it with about {max(1, round(len(said) * (1 - room / dur)))} fewer words')
        starts = list(got["starts"])
        starts[0] = min(starts[0], 0.02)
        out.append({"id": ln["id"], "text": text, "start": round(t, 3), "end": round(t + dur, 3), "f0": round(t * FPS), "f1": round((t + dur) * FPS),
                    "heard": got["heard"], "words": [{"w": w, "t": round(t + s, 3), "f": round((t + s) * FPS)} for w, s in zip(said, starts)]})
        pieces.append((t, x))
        spoken += dur
        count += len(said)
        t += dur + float(ln.get("pause", pause))
    end = out[-1]["end"]
    mix = np.zeros(int((end + 0.25) * SR), np.float32)
    for t0, x in pieces:
        a = int(t0 * SR)
        mix[a:a + len(x)] += x[:len(mix) - a]
    r = finish(film, mix, out, end, count, {"voice": voice, "engine": engine, "speed": speed, **({"timed": True} if timed else {})})
    if tight:
        say("Lines that do not fit their place:\n  " + "\n  ".join(tight))
    odd = [m for *_, got in done for m in got.get("misread", [])]
    if odd:
        say("The voice may say these wrongly: " + ", ".join(f'"{m["word"]}" (heard as "{m["heard"] or "nothing"}")' for m in odd[:12])
            + '. For a name, a brand or a foreign word add the way it sounds to film/script.json, for example "pronounce": {"Fresnel": "Fray-nell"}, and run studio voice again.')
    return r


def from_recording(film, sc, lines):
    src = inside(sc["recording"])
    x = audio(src, 1)[:, 0]
    tdir = film / "voice" / "_tmp"
    tdir.mkdir(parents=True, exist_ok=True)
    write_audio(film / "voice" / "voice.wav", x, bits=16)
    said, owner = [], []
    for ln in lines:
        for w in " ".join(ln["text"].split()).split():
            said.append(w)
            owner.append(ln["id"])
    starts, share = match(said, heard_words(film / "voice" / "voice.wav", tdir), len(x) / SR)
    if share < 0.6:
        say(f"Only {share:.0%} of the script's words were heard in the recording: check that the lines are what is actually said.")
    out, k = [], 0
    for ln in lines:
        ws = " ".join(ln["text"].split()).split()
        ts = starts[k:k + len(ws)]
        k += len(ws)
        stop = starts[k] - 0.05 if k < len(starts) else len(x) / SR
        out.append({"id": ln["id"], "text": " ".join(ws), "start": round(ts[0], 3), "end": round(max(ts[-1] + 0.15, min(stop, ts[-1] + 0.9)), 3), "f0": round(ts[0] * FPS),
                    "f1": round(max(ts[-1] + 0.15, min(stop, ts[-1] + 0.9)) * FPS), "heard": round(share, 2),
                    "words": [{"w": w, "t": round(t, 3), "f": round(t * FPS)} for w, t in zip(ws, ts)]})
    return finish(film, x, out, out[-1]["end"], len(said), {"voice": "recording", "engine": "recording", "speed": 1})


def finish(film, mix, out, end, count, about):
    write_audio(film / "voice" / "voice.wav", mix, bits=16)
    pace = round(count / end * 60)
    write_json(film / "voice" / "lines.json", {"fps": FPS, **about, "seconds": round(end, 3), "voice_end_frame": round(end * FPS), "words": count,
                                               "words_per_minute_overall": pace, "lines": out})
    for o in out:
        say(f'{o["id"]:10} f{o["f0"]:4}-{o["f1"]:4}  ' + " ".join(f'{w["w"]}@{w["f"]}' for w in o["words"]))
    say(f"{count} words in {end:.2f} s, {pace} words a minute. Voice ends on frame {round(end * FPS)}. Times are in {nice(film / 'voice' / 'lines.json')}.")
    if about["engine"] != "recording" and pace > 160 and not about.get("timed"):
        say('This is a rushed read. Lower "speed", lengthen "pause" or cut words: 130 to 150 a minute sounds calm.')
    weak = [o["id"] for o in out if o["heard"] < 0.6]
    if weak:
        say("Timed by length, not by ear (check these against the sound): " + ", ".join(weak))
