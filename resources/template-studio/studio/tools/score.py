"""An original score for one film. Nothing is looped from a library: the harmony, the parts and the tempo are written for this
film's own length, cuts and turns, and played on recorded instruments.

film/sound/sound.json › "score":
  {"mood": "investigative", "key": "D minor", "seed": 4,
   "sections": [{"from": 0, "energy": 0.3}, {"from": "@turn", "energy": 0.65}, {"from": "@close", "energy": 0.4}]}
  mood      see MOODS below (`studio sounds moods`) · key  "D minor", "F major", "A dorian" (left out: the mood's own)
  bpm       left out: the tempo is chosen so that as many of the film's cuts as possible fall on a beat
  sections  where the film turns, and how much plays from there (0 = almost nothing, 1 = everything)
  without   parts to leave out: "drums", "bass", "arp", "keys", "pad" · seed  another take of the same idea
  runs      [{"at": "f6", "notes": 5, "every": 3, "with": "marimba"}]: notes that climb with things the film shows one by one (letters that land, lamps that
            go on), one every so many frames, in the harmony of that moment: part of the music, not an effect ("down": true falls, "level": -10)
  tune      {"notes": "5 5 6 5 3 . 2 1:4", "with": "celesta", "play": [{"at": "f0", "stop": 6}, {"at": "@again"}]}: a melody of the film's own. The notes are steps of
            the key (1 = home, 8 = the home above, 0 = the step below, "." = a rest, ":4" = four times as long), an eighth each. Every "play" starts it again, on the
            nearest beat; "stop": 6 breaks it off after six of them, "land": "@finish:9" in place of "at" puts its last note there, "up": 12 plays it an octave higher,
            "level": -8"""
import re

import numpy as np

from common import SOUNDS, SR, Stop, audio, read_json

SCALES = {"major": [0, 2, 4, 5, 7, 9, 11], "minor": [0, 2, 3, 5, 7, 8, 10], "dorian": [0, 2, 3, 5, 7, 9, 10], "phrygian": [0, 1, 3, 5, 7, 8, 10], "lydian": [0, 2, 4, 6, 7, 9, 11]}
NAMES = {"C": 0, "C#": 1, "DB": 1, "D": 2, "D#": 3, "EB": 3, "E": 4, "F": 5, "F#": 6, "GB": 6, "G": 7, "G#": 8, "AB": 8, "A": 9, "A#": 10, "BB": 10, "B": 11}
# part: (instrument or drum, one bar in sixteenths [digits = how hard], enters at this energy, level in dB)
MOODS = {
    "calm": dict(bpm=(66, 80), key="F major", chords=[[0, 5, 3, 4], [0, 2, 3, 3], [3, 0, 5, 4]], bars=2, room=2.4,
                 pad=[("pad_warm", 0.0, -17)], keys=[("felt_piano", "7.....5...4.....", 0.12, -9)], arp=[("felt_piano", "..4...3...4...3.", 0.45, -15, 1)],
                 bass=[("upright_bass", "7.......4.......", 0.35, -12)], drums=[("shaker/tick", "2.1.3.1.2.1.3.1.", 0.6, -30), ("snare/brush", "....4.......4...", 0.75, -28)]),
    "investigative": dict(bpm=(84, 100), key="D minor", chords=[[0, 0, 5, 4], [0, 5, 0, 6], [0, 3, 5, 4]], bars=2, room=1.9,
                          pad=[("pad_strings", 0.0, -20)], keys=[("electric_piano", "6.........4.....", 0.2, -14)],
                          arp=[("muted_pluck", "6.4.5.4.6.4.5.3.", 0.3, -14, 0), ("glass_pluck", "...3.....4....2.", 0.65, -20, 1)],
                          bass=[("sub_bass", "8.....5...6.....", 0.3, -9)], drums=[("frame_drum/deep", "7.........5.....", 0.4, -15), ("hat/closed", "2.3.2.3.2.3.2.4.", 0.55, -31), ("rim/click", "....4.......5...", 0.75, -26)]),
    "tension": dict(bpm=(76, 92), key="C minor", chords=[[0, 0, 1, 0], [0, 5, 1, 4], [0, 0, 5, 6]], bars=2, room=2.6, mode="phrygian",
                    pad=[("pad_strings", 0.0, -16), ("pad_glass", 0.5, -24)], keys=[], arp=[("muted_pluck", "5.5.5.5.5.5.5.5.", 0.35, -17, 0)],
                    bass=[("sub_bass", "9.......7.......", 0.1, -8)], drums=[("bass_drum/orchestral", "8.......5.......", 0.45, -12), ("timpani/hit", "............4.6.", 0.7, -17), ("cabasa/hit", "2.2.2.2.2.2.2.2.", 0.6, -32)]),
    "bright": dict(bpm=(100, 116), key="G major", chords=[[0, 4, 5, 3], [0, 3, 4, 3], [5, 3, 0, 4]], bars=1, room=1.3,
                   pad=[("pad_air", 0.0, -22)], keys=[("marimba", "7..5..6...5..4..", 0.15, -10)], arp=[("soft_pluck", "4.3.5.3.4.3.5.3.", 0.45, -16, 1)],
                   bass=[("round_bass", "8..6....7..5....", 0.35, -10)], drums=[("kick/soft", "7.......7.......", 0.4, -13), ("clap/hands", "....5.......5...", 0.6, -25), ("shaker/tick", "3.2.4.2.3.2.4.2.", 0.5, -29)]),
    "editorial": dict(bpm=(88, 104), key="A dorian", chords=[[0, 3, 0, 4], [0, 6, 3, 0], [0, 2, 3, 4]], bars=2, room=1.4,
                      pad=[("pad_warm", 0.0, -23)], keys=[("electric_piano", "7..5......6..4..", 0.15, -10)], arp=[("vibraphone", "......4.......3.", 0.6, -18, 1)],
                      bass=[("round_bass", "8.....6.7..5....", 0.3, -9)], drums=[("kick/deep", "8.........6.....", 0.4, -12), ("snare/brush", "....5.......5...", 0.55, -23), ("hat/pedal", "..3...3...3...3.", 0.45, -29)]),
    "playful": dict(bpm=(104, 122), key="C major", chords=[[0, 3, 0, 4], [0, 5, 3, 4], [0, 1, 4, 0]], bars=1, room=1.1,
                    pad=[], keys=[("muted_guitar", "7..6..5...6..5..", 0.0, -9)], arp=[("marimba", "..5...4.5...4...", 0.4, -13, 1), ("kalimba", "....4.....3...4.", 0.65, -17, 1)],
                    bass=[("upright_bass", "8...6...8...6...", 0.25, -10)], drums=[("cajon/bass", "7.......6.......", 0.35, -14), ("cabasa/hit", "3.3.4.3.3.3.4.3.", 0.45, -28), ("clap/hands", "....5.......5...", 0.7, -26)]),
    "street": dict(bpm=(88, 104), key="F major", chords=[[0, 3, 0, 4], [0, 5, 3, 4], [0, 3, 1, 4]], bars=1, room=0.5, swing=0.24,
                   pad=[], keys=[("soft_pluck", "8..6..5...7..5..", 0.0, -9)], arp=[("vibraphone", "....4...5.....4.", 0.55, -17, 1)],
                   bass=[("sub_bass", "9..7......8.6...", 0.15, -3)], drums=[("kick/punch", "9..7......8.....", 0.2, 1), ("snare/tight", "....8.......8...", 0.3, -5), ("hat/closed", "5454545454545478", 0.35, -19), ("clap/hands", "....7.......7...", 0.45, -12)]),
    "noir": dict(bpm=(70, 86), key="G minor", chords=[[0, 3, 4, 0], [0, 5, 1, 4], [0, 6, 5, 4]], bars=1, room=2.2,
                 pad=[("pad_strings", 0.2, -24)], keys=[("electric_piano", "6.....4...5.....", 0.0, -10)], arp=[("vibraphone", "....4.......3..2", 0.4, -15, 1)],
                 bass=[("upright_bass", "8...6...7...5...", 0.2, -8)], drums=[("snare/brush", "3...5.3.3...5.3.", 0.35, -25), ("rim/click", "............4...", 0.6, -26)]),
    "epic": dict(bpm=(78, 92), key="D minor", chords=[[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6]], bars=2, room=3.0,
                 pad=[("pad_strings", 0.0, -13), ("pad_warm", 0.3, -20)], keys=[("felt_piano", "8.......5.......", 0.1, -12)], arp=[("harp", "5.4.5.4.6.4.5.4.", 0.4, -15, 1)],
                 bass=[("sub_bass", "9.......6.......", 0.25, -9)], drums=[("bass_drum/orchestral", "9.....5.8.......", 0.45, -9), ("tom/floor", "..........5.6.7.", 0.7, -14), ("timpani/hit", "8...............", 0.6, -13)]),
    "dreamy": dict(bpm=(68, 82), key="E major", chords=[[0, 2, 5, 3], [3, 0, 4, 5], [0, 5, 3, 3]], bars=2, room=3.2, mode="lydian",
                   pad=[("pad_air", 0.0, -15), ("pad_warm", 0.3, -21)], keys=[("harp", "6...4...5...3...", 0.1, -11)], arp=[("celesta", "..4.....3.....4.", 0.4, -18, 1)],
                   bass=[("round_bass", "7.........4.....", 0.45, -13)], drums=[("shaker/tick", "1.2.1.2.1.2.1.2.", 0.75, -33)]),
    "tech": dict(bpm=(104, 120), key="E minor", chords=[[0, 0, 5, 6], [0, 2, 6, 5], [0, 5, 6, 6]], bars=2, room=1.2,
                 pad=[("pad_glass", 0.0, -20)], keys=[("electric_piano", "5.......4.......", 0.25, -16)], arp=[("glass_pluck", "6.4.3.5.4.3.6.4.", 0.25, -14, 1), ("muted_pluck", "..5...5...5...5.", 0.6, -18, 0)],
                 bass=[("sub_bass", "8..8......8.....", 0.3, -8)], drums=[("kick/punch", "8...8...8...8...", 0.5, -14), ("hat/closed", "..4...4...4...4.", 0.45, -28), ("snare/tight", "....5.......5...", 0.75, -24)]),
}


class Bank:
    def __init__(self):
        self.list = read_json(SOUNDS / "sounds.json")
        self.kept = {}

    def names(self):
        return {**self.list["fx"], **self.list["drums"], **self.list["rooms"]}

    def get(self, name):
        if name not in self.kept:
            row = self.names().get(name)
            if not row:
                near = [k for k in self.names() if name.split("/")[0] in k or name.split("/")[-1] in k][:8]
                raise Stop(f'There is no sound "{name}" in the bank.' + (" Close: " + ", ".join(near) if near else " See: studio sounds"))
            self.kept[name] = (audio(SOUNDS / row["file"], 2), row)
        return self.kept[name]

    def note(self, instrument, midi):
        key = (instrument, midi)
        if key not in self.kept:
            rows = self.list["notes"].get(instrument)
            if not rows:
                raise Stop(f'There is no instrument "{instrument}". Known: ' + ", ".join(sorted(self.list["notes"])))
            while midi < rows[0]["midi"] - 3:
                midi += 12
            while midi > rows[-1]["midi"] + 3:
                midi -= 12
            row = min(rows, key=lambda r: abs(r["midi"] - midi))
            src = ("raw", row["file"])
            if src not in self.kept:
                self.kept[src] = audio(SOUNDS / row["file"], 2)
            x, ratio = self.kept[src], 2 ** ((midi - row["midi"]) / 12)
            if abs(ratio - 1) > 1e-6:
                at = np.arange(0, len(x) - 1, ratio)
                x = np.stack([np.interp(at, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1).astype(np.float32)
            self.kept[key] = x
        return self.kept[key]


def parse_key(text, fallback):
    m = re.fullmatch(r"\s*([A-Ga-g][#b]?)\s*(major|minor|dorian|phrygian|lydian)?\s*", text or fallback)
    if not m:
        raise Stop(f'"key": "{text}" is not understood. Write it like "D minor".')
    return NAMES[m.group(1).upper()], m.group(2) or "minor"


def fit_tempo(low, high, cuts, given=None):
    """The tempo (and where its first beat falls) that puts the most cuts on a half beat, within a frame and a half."""
    if given:
        return float(given), 0.0
    if not cuts:
        return (low + high) / 2, 0.0
    best = (-1, 0, 0)
    c = np.array([t for t in cuts if t > 0.3])
    for bpm in np.arange(low, high + 0.01, 0.25):
        half = 30.0 / bpm
        for shift in np.arange(0, half, half / 12):
            off = np.abs((c - shift + half / 2) % half - half / 2)
            good = float(np.clip(1 - off / 0.05, 0, 1).sum()) - abs(bpm - (low + high) / 2) / (high - low) * 0.4
            if good > best[0]:
                best = (good, bpm, shift)
    return float(best[1]), float(best[2])


def compose(spec, seconds, cuts, resolve_at):
    """The score as stereo sound, and what was written. cuts in seconds; resolve_at = where the last chord should land."""
    mood = spec.get("mood", "editorial")
    if mood not in MOODS:
        raise Stop(f'"mood": "{mood}". Choose one of: ' + ", ".join(MOODS))
    M = MOODS[mood]
    root, scale = parse_key(spec.get("key"), M["key"])
    steps = SCALES[scale]
    rng = np.random.default_rng(int(spec.get("seed", 1)) * 7919 + len(cuts))
    bpm, shift = fit_tempo(*M["bpm"], cuts, spec.get("bpm"))
    beat = 60.0 / bpm
    bar, six = beat * 4, beat / 4
    first = shift - bar * np.ceil(shift / bar) if shift > 0.02 else 0.0
    prog = M["chords"][int(rng.integers(len(M["chords"])))]
    sections = sorted(({"t": max(0.0, float(s["t"])), "energy": float(np.clip(s.get("energy", 0.5), 0, 1))} for s in spec.get("sections", [])), key=lambda s: s["t"])
    if not sections:
        turn = resolve_at * 0.45
        sections = [{"t": 0.0, "energy": 0.35}, {"t": turn, "energy": 0.65}, {"t": resolve_at * 0.86, "energy": 0.45}]
    if sections[0]["t"] > 0.05:
        sections.insert(0, {"t": 0.0, "energy": sections[0]["energy"] * 0.6})
    energy = lambda t: next((s["energy"] for s in reversed(sections) if t >= s["t"] - six * 0.5), sections[0]["energy"])
    without = set(spec.get("without", []))
    n = int(seconds * SR)
    dry, wet = np.zeros((n + 4 * SR, 2), np.float32), np.zeros((n + 4 * SR, 2), np.float32)
    bank = Bank()

    def put(x, t, gain_db, pan=0.0, send=0.25, length=None, attack=0.0, release=0.05):
        a = int(round(t * SR))
        if a < 0:
            x, a = x[-a:], 0
        if a >= n + SR or not len(x):
            return
        if length:
            keep = min(len(x), int((length + release) * SR))
            x = x[:keep].copy()
            r = min(keep, int(release * SR))
            x[-r:] *= np.linspace(1, 0, r)[:, None] ** 1.5
        elif attack:
            x = x.copy()
        if attack:
            r = min(len(x), int(attack * SR))
            x[:r] *= np.linspace(0, 1, r)[:, None]
        x = x[:len(dry) - a]
        g = 10 ** (gain_db / 20) * np.array([np.sqrt((1 - pan) / 2) * 1.414, np.sqrt((1 + pan) / 2) * 1.414], np.float32)
        dry[a:a + len(x)] += x * g * (1 - send * 0.4)
        wet[a:a + len(x)] += x * g * send

    def degree(d, octave=0):
        return root + steps[d % 7] + 12 * (d // 7 + octave)

    # ---- the harmony, bar by bar, with the voices moving as little as they can
    span = M["bars"]
    bars = int(np.ceil((resolve_at - first) / bar)) + 1
    chords, last = [], None
    for b in range(bars):
        d = prog[(b // span) % len(prog)]
        if b // span % (len(prog) * 2) == len(prog) * 2 - 1 and rng.random() < 0.5:
            d = 4                                                                  # now and then the phrase turns
        tones = [degree(d + k) % 12 for k in ((0, 2, 4, 6) if mood in ("noir", "editorial", "dreamy", "street") else (0, 2, 4))]
        best = None
        for low in range(48, 61):
            v = []
            for p in range(low, low + 13):
                if p % 12 in tones and p % 12 not in [q % 12 for q in v]:
                    v.append(p)
            if len(v) == len(tones):
                move = sum(min(abs(p - q) for q in last) for p in v) if last else abs(np.mean(v) - 57)
                if best is None or move < best[0]:
                    best = (move, v)
        last = best[1]
        chords.append((d, best[1]))
    end_t = first + np.ceil((resolve_at - first) / beat - 0.05) * beat             # home on a beat, if the film leaves it room to ring
    if end_t > seconds - 0.7:
        end_t = first + np.ceil((resolve_at - first) / six) * six
    for b, (d, voicing) in enumerate(chords):
        t0 = first + b * bar
        if t0 >= end_t:
            break
        if "pad" not in without and b % span == 0:
            hold = min(bar * span, end_t - t0)
            for name, enter, level in M["pad"]:
                if energy(t0 + 0.01) >= enter:
                    for i, p in enumerate(voicing):
                        x = bank.note(name, p)
                        rest, at = hold, t0
                        while rest > 0.05:                                         # a pad shorter than its chord is played again under itself
                            part = min(rest, max(1.0, len(x) / SR - 1.2))
                            put(x, at - 0.05, level - 4 + 4 * energy(t0) - (2 if i else 0), pan=(i - 1) * 0.3, send=0.35, length=part, attack=0.25, release=0.9)
                            at, rest = at + part, rest - part
        for s in range(16):
            t = t0 + s * six
            if t >= end_t - six * 0.5 or t < -0.01:
                continue
            e = energy(t)
            fill = any(0 < sec["t"] - t <= beat * 1.01 and sec["energy"] > e + 0.15 for sec in sections)     # a breath before the film turns
            late = float(rng.normal(0, 0.004)) + (M.get("swing", 0) * six if s % 2 else 0)
            lift = lambda c: (int(c) - 9) * 2.2 + float(rng.normal(0, 0.7)) - 5 * (1 - e)
            if "keys" not in without:
                for name, pat, enter, level in M["keys"]:
                    c = pat[(s + 16 * (b % 1)) % len(pat)]
                    if c != "." and e >= enter:
                        for i, p in enumerate(voicing):
                            put(bank.note(name, p), t + late + i * 0.006, level + lift(c) - 3, pan=(i - 1) * 0.22, send=0.3)
            if "arp" not in without:
                for k, (name, pat, enter, level, up) in enumerate(M["arp"]):
                    c = pat[s % len(pat)]
                    if c != "." and e >= enter:
                        pool = voicing + [voicing[0] + 12]
                        j = (s // 2 + b * (1 + k)) % (2 * len(pool) - 2)
                        put(bank.note(name, pool[j if j < len(pool) else 2 * len(pool) - 2 - j] + 12 * up), t + late, level + lift(c), pan=0.35 if k % 2 else -0.35, send=0.4)
            if "bass" not in without:
                for name, pat, enter, level in M["bass"]:
                    c = pat[s % len(pat)]
                    if c != "." and e >= enter:
                        low = 28 + (root + steps[d % 7] - 28) % 12
                        p = low + (7 if s >= 10 and rng.random() < 0.25 else 0)
                        nxt = next((q for q in range(s + 1, 17) if q == 16 or pat[q % len(pat)] != "."), 16)
                        put(bank.note(name, p), t, level + lift(c), send=0.05, length=(nxt - s) * six * 0.95, release=0.08)
            if "drums" not in without:
                for name, pat, enter, level in M["drums"]:
                    c = pat[s % len(pat)]
                    if c != "." and e >= enter and (not fill or name.split("/")[0] in ("hat", "shaker", "cabasa")):
                        x, row = bank.get(name)
                        put(x, t + late * 0.5 - row["onset"], level + lift(c) * 0.8 + 9, pan=0.15 if "hat" in name or "shaker" in name else 0.0, send=0.14)
    # ---- notes that climb with what the film shows one by one
    for r in spec.get("runs", []):
        name, count = r.get("with") or (M["arp"] or M["keys"])[0][0], max(1, int(r["n"]))
        d, voicing = chords[min(len(chords) - 1, max(0, int((r["t"] - first) // bar)))]
        if count <= 5:
            ladder = sorted({p + 12 * o for p in voicing for o in (1, 2)})
        else:                                                                      # more than a chord has: up the five-note scale from the chord's first note
            low = 60 + (root + steps[d % 7] - 60) % 12
            ladder = [p for p in range(low, low + 40) if (p - root) % 12 in [steps[k] for k in (0, 1, 2, 4, 5)]]
        ladder = ladder[:count][::-1] if r.get("down") else ladder[:count]
        for i, p in enumerate(ladder):
            put(bank.note(name, p), r["t"] + i * r["step"], float(r.get("level", -10)) + 3 * i / count, pan=-0.3 + 0.6 * i / max(1, count - 1), send=0.4)
    # ---- the film's own melody: it can stop short, come back, and be finished when the film says so
    T, tunes = spec.get("tune"), []
    if T:
        marks = str(T.get("notes", "")).split()
        name, eighth, played = T.get("with") or (M["arp"] or M["keys"])[0][0], beat / 2, []
        base = 60 + (root - 60) % 12
        for m in marks:
            step, _, long = m.partition(":")
            if not re.fullmatch(r"\.|-?\d+", step) or not re.fullmatch(r"\d*(\.\d+)?", long):
                raise Stop(f'"tune": "{m}" is not a note. Write steps of the key, 1 to 8 (0 and less go lower), "." for a rest and ":2" for twice as long, for example "5 5 6 5 3 . 2 1:4".')
            played.append((None if step == "." else int(step) - 1, float(long or 1)))
        for p in T.get("play", []):
            part = played[:int(p.get("stop") or len(played))]
            sounding = [k for k, (d, _) in enumerate(part) if d is not None]
            if not sounding:
                raise Stop('"tune" has no notes to play. Write steps of the key, for example "5 5 6 5 3 . 2 1:4".')
            lead_in = sum(long for _, long in part[:sounding[-1]]) * eighth
            t = p["t"] - lead_in if p.get("land") is not None else p["t"]          # "land": its last note falls there
            t = first + round((t - first) / six) * six                             # on the beat, so that it belongs to the score
            tunes.append({"first_note_at_frame": round((t + sum(long for _, long in part[:sounding[0]]) * eighth) * 30), "last_note_at_frame": round((t + lead_in) * 30)})
            for k, (d, long) in enumerate(part):
                if d is not None and t > -0.03:
                    pitch = base + steps[d % 7] + 12 * (d // 7) + int(p.get("up", T.get("up", 0)))
                    put(bank.note(name, pitch), max(0.0, t), float(p.get("level", T.get("level", -8))) + (1.5 if k == 0 else 0) + float(rng.normal(0, 0.5)), pan=0.12, send=0.32)
                t += eighth * long
    # ---- the film's turns: a swell that arrives exactly on them
    for s in sections[1:]:
        t = first + round((s["t"] - first) / (beat / 2)) * beat / 2
        if abs(t - s["t"]) > 0.12:
            t = s["t"]
        x, row = bank.get("reverse_swell/dark")
        put(x, t - row["peak"], -25 + 6 * s["energy"], send=0.3)
        x, row = bank.get("bass_drum/orchestral")
        put(x, t - row["onset"], -22 + 9 * s["energy"], send=0.35)
    # ---- home
    _, v = chords[min(len(chords) - 1, 0)]
    home = [degree(k) for k in (0, 2, 4)]
    home = [57 + (p - 57) % 12 for p in home]
    lead = (M["keys"] or M["arp"] or M["pad"])[0][0]
    for i, p in enumerate(sorted(home)):
        put(bank.note(lead, p), end_t + i * 0.02, -13, pan=(i - 1) * 0.25, send=0.55)
        if M["pad"]:
            put(bank.note(M["pad"][0][0], p), end_t - 0.05, M["pad"][0][1] - 1, pan=(1 - i) * 0.25, send=0.5, attack=0.3)
    if M["bass"]:
        put(bank.note(M["bass"][0][0], 28 + (root - 28) % 12), end_t, -12, send=0.1)
    # ---- one room for all of it
    size = float(M["room"])
    m = int(size * SR)
    ir = rng.normal(0, 1, (m, 2)).astype(np.float64) * np.exp(-np.arange(m) / SR * 6.9 / size)[:, None]
    k = np.exp(-2 * np.pi * 3800 / SR)
    spec_ir = np.fft.rfft(ir, axis=0)
    f = np.fft.rfftfreq(m, 1 / SR)[:, None]
    ir = np.fft.irfft(spec_ir / (1 + (f / 3600) ** 2) * (f / (f + 160)), m, axis=0)
    ir[:int(0.018 * SR)] *= 0.2
    ir /= np.sqrt((ir ** 2).sum(0))
    N = 1 << int(np.ceil(np.log2(len(wet) + m)))
    rev = np.fft.irfft(np.fft.rfft(wet, N, axis=0) * np.fft.rfft(ir, N, axis=0), N, axis=0)[:len(wet)].astype(np.float32)
    out = (dry + rev * 0.8)[:n]
    fade = min(n, int(0.35 * SR))
    out[-fade:] *= np.linspace(1, 0, fade)[:, None]
    on = sum(1 for c in cuts if min(abs((c - shift) % (beat / 2)), beat / 2 - abs((c - shift) % (beat / 2))) < 0.05)
    keyname = [k for k, v2 in NAMES.items() if v2 == root and len(k) < 3][0].capitalize()
    return out, {"mood": mood, "key": f"{keyname} {scale}", "bpm": round(bpm, 2), "chords": prog, "sections": sections, "cuts_on_the_beat": f"{on} of {len(cuts)}", **({"tune": tunes} if tunes else {})}
