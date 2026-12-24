"""Lay and master a film's sound: the voice, a score written for this film, real sounds on what visibly happens, and the room.

Reads   film/voice/voice.wav + lines.json   the voice, if there is one
        film/hf/cues.json                   the film's cuts and data-sfx sounds (written by `studio build`)
        film/sound/sound.json               what this film asks for, all of it optional:
  {"score": {"mood": "investigative", "key": "D minor", "sections": [{"from": 0, "energy": 0.3}, {"from": "@turn", "energy": 0.6}]},
                                            "score": false only when the creator wrote that they want no music ("no_music": "<their words>", if they didn't write English)
   "music": "inputs/2-song.mp3",            a song or bed the owner supplied, instead of a score ("music_from": seconds into it)
   "rooms": [{"sound": "city/distant", "from": 0, "to": "@turn", "level": -34}],
   "foley": [{"at": "@money:2", "sound": "coins/handful", "level": -14}, {"at": "f120", "sound": "scissors/cut"}],
   "cuts": [61, 118],                       cut frames, only for a film without cues.json
   "voice_lufs": -15, "bed_under_voice": 12, "end_lift_db": 6}
  a time is: 3.2 (seconds), "f96" (frame at 30 a second), "@line", "@line:3" (its word 3, the first is 0), "end"; each may be followed by +n or -n frames
        film/sound/own.wav and own/<id>.wav  the footage's natural sound (written by `studio edit`): own.wav is always mixed in ("own_lufs": -24 under a voice,
                                            -16 without one); "sound": "own/pour" places one cutaway's sound like any other
Writes  film/sound/mix.wav (48 kHz, -14.4 LUFS, true peak under -1.2 dBTP) and film/sound/mix.json
A sound belongs to something the viewer SEES happen: scissors that close, coins that land, a page that turns. Words appearing are silent."""
import re

import numpy as np

import score
from common import SR, Stop, audio, db, filtered, film_dir, inside, loudness, nice, quiet, read_json, recipe, say, write_audio, write_json

FPS = 30
# kind of cue: [(bank sound, peak in dBFS before the master, what lands on the frame, seconds added)]
CUES = {
    "start": [("pro_sub_drop/quick", -11.0, "onset", -0.012), ("cut_hit/air", -24.0, "onset", -0.012)],
    "cut": [("pro_sub_drop/quick", -23.0, "onset", -0.080), ("cut_hit/air", -27.0, "onset", -0.012)],
    "boom": [("sub_drop/808", -11.0, "onset", -0.012), ("cut_hit/air", -24.0, "onset", -0.012)],
    "soft": [("pro_sub_drop/quick", -26.0, "onset", -0.080)],
    "slam": [("cut_hit/punch", -12.0, "onset", -0.012), ("impact/deep", -20.0, "onset", -0.012)],
    "stamp": [("stamp/press", -12.0, "onset", -0.012)], "wipe": [("swish/soft", -26.0, "peak", 0.10)], "swish": [("swish/flick", -27.0, "peak", 0.0)],
    "whoosh": [("whoosh_fast/tight", -24.0, "peak", 0.0)], "bigwhoosh": [("whoosh_big/thump", -20.0, "peak", 0.0)],
    "riser": [("riser/dark", -22.0, "peak", 0.0)], "shutter": [("shutter/dslr", -18.0, "onset", 0.0)], "type": [("typing_key/laptop", -24.0, "onset", 0.0)],
    "knock": [("knock/wood", -16.0, "onset", 0.0)], "coin": [("coin/drop", -17.0, "onset", 0.0)],
    "pop": [("pro_pop_in/deep", -20.0, "onset", 0.0)], "tick": [("click/soft", -28.0, "onset", 0.0)], "chime": [("mallet/celesta", -22.0, "onset", 0.0)], "tap": [("pro_tap/soft", -24.0, "onset", 0.0)],
}
ARRIVES = ("riser", "swell", "whoosh", "swish", "pass/", "swipe")                 # these are heard as landing at their loudest point
UI_NOISE = ("pop", "tick", "chime", "tap", "ding")


def line_ids(lines):
    """The pattern for a line's name after "@". A known name wins, so that "@turn-6" is six frames before the line "turn", and not a line "turn-6"."""
    return "(" + "|".join([re.escape(k) + r"(?!\w|-[A-Za-z_])" for k in sorted(lines, key=len, reverse=True)] + [r"[\w-]+"]) + ")"


def clock(film, seconds):
    """Turn a written time into seconds."""
    lines = {x["id"]: x for x in read_json(film / "voice" / "lines.json", {}).get("lines", [])}
    voice_end, ids = read_json(film / "voice" / "lines.json", {}).get("seconds"), line_ids(lines)

    def at(v):
        if isinstance(v, (int, float)):
            return float(v)
        m = re.fullmatch(r"\s*(?:@" + ids + r"(?::(\d+))?|(end)|(voice_end)|f(\d+)|(\d+(?:\.\d+)?))\s*([+-]\s*\d+)?\s*", str(v))
        if not m:
            raise Stop(f'The time "{v}" in sound.json is not understood. Use 3.2, "f96", "@line:2+3", "end" or "voice_end".')
        off = int(m.group(7).replace(" ", "")) / FPS if m.group(7) else 0.0
        if m.group(1):
            ln = lines.get(m.group(1))
            if not ln:
                raise Stop(f'sound.json names the line "{m.group(1)}", which the voice does not have. Lines: ' + ", ".join(lines))
            k = int(m.group(2) or 0)
            if k >= len(ln["words"]):
                raise Stop(f'The line "{m.group(1)}" has {len(ln["words"])} words; word {k} was asked for.')
            return ln["words"][k]["t"] + off
        base = seconds if m.group(3) else (voice_end or seconds) if m.group(4) else int(m.group(5)) / FPS if m.group(5) else float(m.group(6))
        return base + off
    return at


OFF = ("", "none", "no", "off", "false", "silence", "silent", "mute", "muted", "null")


def music(S, job=1):
    """The score this film gets, or None. Whether a film goes without music is the creator's decision, never the maker's."""
    spec, usual = S.get("score"), recipe().get("mood", "editorial")
    if isinstance(spec, str):
        spec = {"mood": spec}
    off = spec is False or isinstance(spec, dict) and (spec.get("enabled", spec.get("on", True)) is False or str(spec.get("mood", usual)).strip().lower() in OFF)
    if off and (recipe().get("music") is False or (film_dir(job) / "edit.json").exists() or quiet(job, S.get("no_music"))):
        return None
    spec = {k: v for k, v in spec.items() if v not in (None, [], {})} if isinstance(spec, dict) else {}
    mood = str(spec.get("mood") or usual).strip().lower()
    if off:
        mood = usual
        say(f'The creator didn\'t ask for a film without music, so it gets a score: "{usual}". Choose the mood and the sections yourself ("score" in sound.json, ./studio.cmd sounds moods).')
    elif mood not in score.MOODS:
        say(f'There is no mood "{mood}", so the score is written as "{usual}". The moods are ' + ", ".join(score.MOODS) + ".")
        mood = usual
    return {**spec, "mood": mood}


def lay(dst, x, t, gain=1.0):
    a = int(round(t * SR))
    if a < 0:
        x, a = x[-a:], 0
    n = min(len(x), len(dst) - a)
    if n > 0:
        dst[a:a + n] += x[:n] * gain


def level_to(x, target):
    now = loudness(x)["lufs"]
    return x * 10 ** ((target - now) / 20) if now > -70 else x


def make(job=1, seconds=None):
    film = film_dir(job)
    S = read_json(film / "sound" / "sound.json", {})
    cues = read_json(film / "hf" / "cues.json", {})
    if cues.get("frames"):
        seconds = cues["frames"] / FPS
    if not seconds:
        raise Stop("The film's length is not known yet: run `studio build` or `studio draft` first.")
    n = int(round(seconds * SR))
    at = clock(film, seconds)
    voiced = (film / "voice" / "voice.wav").exists()
    voice_end = min(seconds, float(read_json(film / "voice" / "lines.json", {}).get("seconds") or seconds)) if voiced else seconds
    events = [dict(e) for e in cues.get("events", [])]
    for f in S.get("cuts", []) if not events else []:
        events.append({"f": int(f), "kind": "cut", "id": "cut"})
    cuts = [e["f"] / FPS for e in events if e["kind"] in ("cut", "boom", "soft", "slam", "endcard")]
    bank = score.Bank()

    voice = np.zeros((n, 2), np.float32)
    if voiced:
        v = audio(film / "voice" / "voice.wav", 2)
        engine = read_json(film / "voice" / "lines.json", {}).get("engine", "local")
        tone = "highpass=f=70,acompressor=threshold=-22dB:ratio=3:attack=5:release=90:makeup=1"
        if engine == "local":                                                     # the local voice is brighter and thinner than a studio read
            tone += ",equalizer=f=180:t=q:w=0.9:g=1.5,highshelf=f=5200:g=-5"
        lay(voice, level_to(filtered(v, tone), float(S.get("voice_lufs", -15.0))), 0.0)

    # ---- the footage's natural sound
    own = np.zeros((n, 2), np.float32)
    natural = (film / "sound" / "own.wav").exists()
    if natural:
        lay(own, level_to(audio(film / "sound" / "own.wav", 2), float(S.get("own_lufs", -24.0 if voiced else -16.0))), 0.0)

    # ---- the bed: the owner's music, or a score written for this film
    about, spec = {}, None if S.get("music") else music(S, job)
    if S.get("music"):
        song = audio(inside(S["music"]), 2)[int(float(S.get("music_from", 0)) * SR):]
        if len(song) < n:
            raise Stop(f'{S["music"]} is {len(song) / SR:.1f} s from its start point; the film is {seconds:.1f} s. Choose an earlier "music_from" or a longer piece.')
        bed = song[:n].copy()
        about = {"music": S["music"]}
    elif spec is None:
        bed = np.zeros((n, 2), np.float32)
    else:
        spec["sections"] = [{"t": at(s.get("from", 0)), "energy": s.get("energy", 0.5)} for s in spec.get("sections", [])]
        spec["runs"] = [{**r, "t": at(r.get("at", 0)), "n": r.get("notes", 5), "step": float(r.get("every", 3)) / FPS} for r in spec.get("runs", [])]
        if spec.get("tune"):
            spec["tune"] = {**spec["tune"], "play": [{**p, "t": at(p.get("land", p.get("at", 0)))} for p in spec["tune"].get("play") or [{"at": 0}]]}
        card = next((e["f"] / FPS for e in events if e["kind"] == "endcard"), None)
        if voiced and (not card or voice_end > card + 0.6):                         # the last chord waits for the last word
            card = min(voice_end + 0.35, seconds - 0.8)
        bed, about = score.compose(spec, seconds, cuts, card or seconds - 1.6)
        bed = filtered(bed, "highpass=f=32,lowpass=f=9000")
    if voiced and np.abs(bed).max() > 0:
        bed = filtered(bed, "equalizer=f=2300:t=q:w=0.8:g=-4,equalizer=f=420:t=q:w=1.1:g=-1.5")          # room for the voice
    if np.abs(bed).max() > 0:
        under = float(S.get("bed_under_voice", 12.0))
        head = bed[:int(voice_end * SR)] if voiced else bed
        now = loudness(head)["lufs"]
        bed *= 10 ** (((float(S.get("voice_lufs", -15.0)) - under if voiced else -28.0 if natural else -16.0) - now) / 20)
        env = np.ones(n, np.float32)
        if voiced and seconds - voice_end > 0.5:
            r0, r1 = int((voice_end + 0.05) * SR), min(n, int((voice_end + 0.55) * SR))
            up = 10 ** (float(S.get("end_lift_db", 6.0)) / 20)
            env[r0:r1], env[r1:] = np.linspace(1, up, r1 - r0), up
        f = int(0.02 * SR)
        env[:f] *= np.linspace(0, 1, f)
        f = min(n, int(0.30 * SR))
        env[-f:] *= np.linspace(1, 0, f)
        bed *= env[:, None]

    # ---- rooms: quiet, continuous, joined softly
    room = np.zeros((n, 2), np.float32)
    for r in S.get("rooms", []):
        x, _ = bank.get(r["sound"])
        a, b = max(0.0, at(r.get("from", 0))), min(seconds, at(r.get("to", "end")))
        need = int((b - a) * SR)
        if need <= 0:
            continue
        cross = min(SR, len(x) // 4)                                              # a short sound (a clock's tick) is repeated, a long one flows into itself
        piece = x.copy()
        while len(piece) < need + cross:                                          # the join is a cross-fade, never a click
            ramp = np.linspace(0, 1, cross)[:, None].astype(np.float32)
            piece[-cross:] = piece[-cross:] * np.sqrt(1 - ramp) + x[:cross] * np.sqrt(ramp)
            piece = np.concatenate([piece, x[cross:]])
        piece = piece[:need].copy()
        f = min(need // 2, int(0.35 * SR))
        piece[:f] *= np.linspace(0, 1, f)[:, None]
        piece[need - f:] *= np.linspace(1, 0, f)[:, None]
        size = max(np.sqrt((piece ** 2).mean()), np.abs(piece).max() / 8) + 1e-9     # single ticks and knocks have hardly any average: their peaks count
        lay(room, piece, a, 10 ** (float(r.get("level", -36)) / 20) / size)

    # ---- what is seen, is heard
    fx, used, noise = np.zeros((n, 2), np.float32), [], 0

    def hit(sound, t, level, land=None, add=0.0, what=""):
        if sound.startswith("own/"):
            p = film / "sound" / f"{sound}.wav"
            if not p.exists():
                raise Stop(f"{nice(p)} doesn't exist. `studio edit` writes one for every cutaway that has sound.")
            x, row, land = audio(p, 2), {"onset": 0.0, "peak": 0.0}, "onset"
        else:
            x, row = bank.get(sound)
        land = land or ("peak" if any(k in sound for k in ARRIVES) else "onset")
        lay(fx, x, t - row[land] + add, 10 ** ((level - db(np.abs(x).max())) / 20))
        used.append({"t": round(t, 3), "sound": sound, "level": level, "for": what})
    unknown = set()
    for e in events:
        kind = str(e["kind"])
        noise += kind in UI_NOISE
        if kind == "endcard":
            continue
        if "/" in kind:
            hit(kind, e["f"] / FPS, -16.0, what=str(e.get("id", "")))
        elif kind in CUES:
            for sound, level, land, add in CUES[kind]:
                hit(sound, e["f"] / FPS, level, land, add, kind)
        else:
            unknown.add(kind)
    for e in S.get("foley", []):
        hit(e["sound"], at(e["at"]), float(e.get("level", -16)), what="foley")
    if unknown:
        say("No sound is known for: " + ", ".join(sorted(unknown)) + ". Name a sound of the bank instead (studio sounds).")
    if noise > 3:
        say(f"{noise} pop, tick, chime or tap sounds sit on things that only appear. Keep sound for what visibly happens and remove these.")

    # ---- the master: one gain and a limiter
    pre = voice + own + bed + room + fx
    if np.abs(pre).max() < 1e-5:
        raise Stop("There is no sound to mix: no voice, no score and no effects.")
    target, g = -14.4, 1.0
    for _ in range(4):
        # limited at four times the rate: a limiter at 48 kHz lets the wave rise by up to 1 dB between two samples
        mix = filtered(pre * g, f"aresample={4 * SR},alimiter=limit=0.80:attack=3:release=70:level=disabled,aresample={SR}")
        m = loudness(mix)
        if abs(target - m["lufs"]) < 0.15:
            break
        g *= 10 ** ((target - m["lufs"]) / 20)
    write_audio(film / "sound" / "mix.wav", mix)
    head = slice(0, int(voice_end * SR))
    rep = {"seconds": round(seconds, 3), "lufs": round(m["lufs"], 2), "true_peak_dbtp": round(m["peak"], 2), "score": about, "effects": len(used),
           "voice_over_everything_else_lu": round(loudness(voice[head])["lufs"] - loudness((own + bed + room + fx)[head])["lufs"], 1) if voiced else None,
           "placed": used}
    write_json(film / "sound" / "mix.json", rep)
    say(f"Sound: {seconds:.2f} s, {rep['lufs']} LUFS, true peak {rep['true_peak_dbtp']} dBTP" + (f", voice {rep['voice_over_everything_else_lu']} LU over the rest" if voiced else "") + ".")
    if about.get("mood"):
        say(f"Score: {about['mood']}, {about['key']}, {about['bpm']} beats a minute, {about['cuts_on_the_beat']} cuts on the beat. {len(used)} sounds placed.")
    say("Written: " + nice(film / "sound" / "mix.wav"))


def listing(what=""):
    if what == "moods":
        for k, v in score.MOODS.items():
            say(f"{k:14} {v['key']:9} {v['bpm'][0]}-{v['bpm'][1]} bpm · " + ", ".join(x[0].replace("_", " ") for part in ("pad", "keys", "arp", "bass") for x in v[part]))
        return
    b = score.Bank().list
    for group, title in (("fx", "Sounds of things"), ("drums", "Drums and low hits"), ("rooms", "Rooms (continuous)")):
        rows = [k for k in b[group] if not what or what.lower() in k]
        if rows:
            say(title + ": " + ", ".join(sorted(rows)))
    if not what:
        say("Moods for the score: " + ", ".join(score.MOODS) + ". `studio sounds moods` describes them; `studio sounds paper` searches.")
