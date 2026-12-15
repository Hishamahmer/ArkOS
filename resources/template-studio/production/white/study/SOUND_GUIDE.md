# The sound of the nine reels, and how ours is built

Nobody in this project can hear. Everything here is read off the sound by tools, and each number says which. A person's
listen comes last, on our own film.

**How it was read (1 Dec 2026).**
- `tools/stems.py` (Demucs) split each reel's sound into the voice (`measures/stems/vocals.wav`) and the **bed**
  (`bed.wav`: music and effects, the voice taken out). The split leaves a little of each in the other (levels good to
  about 1 dB; a consonant can leave a tick in the bed).
- `tools/sound_study.py` (earshot) listened through the mix, the bed and the voice of each reel, with the reel's cuts,
  moves, end card and every spoken word as cues (`measures/sound/*.json`, `*.timeline.txt`).
- `tools/sound_report.py` turned that into numbers (`measures/sound/report.json`, `cuts.png`, `levels.png`; all nine in
  `study/sound_all.json`, as tables in `study/sound_tables.txt`).
- earshot's names for sounds ("orchestral stab", "chat message pop") are guesses and are quoted as such. Times, levels
  and bands are measurements.

## 1. In one paragraph

A man's low voice, close and dry, speaks from the first frame and is by far the loudest thing. Under it runs a dark,
quiet bed. **A deep sub-bass hit lands on the first frame and on nearly every cut**, with a breath of air around it,
and a few small sounds mark words and things as they appear. The whole is pressed to one steady loudness
(-14.2 to -14.6 LUFS) and has almost nothing above 3 kHz. On the end card the voice is over and the bed carries on.

## 2. The mix as delivered

| Reel | Loudness (LUFS) | True peak (dBTP) | Loudness range (LU) | 95% of the energy is under | Stereo (side against mid) |
|---|---|---|---|---|---|
| R1 | -14.6 | +0.2 | 1.3 | 2.0 kHz | -20 dB |
| R2 | -14.6 | +0.2 | 1.4 | 2.5 kHz | -18 dB |
| R3 | -14.6 | +2.1 | 2.7 | 2.8 kHz | -22 dB |
| R4 | -14.5 | -0.1 | 4.0 | 2.3 kHz | -15 dB |
| R5 | -14.4 | +0.2 | 1.2 | 2.9 kHz | -17 dB |
| R6 | -14.2 | -0.8 | 4.5 | 2.3 kHz | -24 dB |
| R7 | -14.4 | -0.8 | 3.0 | 2.2 kHz | -30 dB |
| R8 | -14.3 | -0.9 | 1.5 | 2.3 kHz | -14 dB |
| R9 | -14.3 | -0.6 | 3.6 | 2.7 kHz | -25 dB |

- **One loudness for every reel:** -14.2 to -14.6 LUFS, with a range of only 1.2 to 4.5 LU: it never gets quiet and
  never jumps. The four newest stop just under full scale (-0.6 to -0.9 dBTP); the older ones touch it.
- **A dark, warm tone.** Band by band against the loudest band: sub -3.5 to -12 dB, low about -4, low-mid -4 to -9,
  mid -9 to -11, presence -15 to -19, air -19 to -24. Nothing hisses or rings.
- **Close to mono:** the sides are 14 to 30 dB under the middle. The voice sits dead centre; only a little of the bed
  is wide.

## 3. The three layers

### The voice

| Reel | Level alone (LUFS) | Pitch, median (Hz) | Middle 80% of its pitch | Speaks for |
|---|---|---|---|---|
| R1 | -15.7 | 113 | 82 to 157 | 83% of the reel's body |
| R2 | -15.5 | 107 | 82 to 186 | 86% |
| R3 | -16.2 | 97 | 78 to 153 | 81% |
| R4 | -17.3 | 109 | 88 to 168 | 78% |
| R5 | -16.2 | 112 | 84 to 170 | 78% |
| R6 | -14.5 | 106 | 83 to (not read) | 89% |
| R7 | -14.3 | 96 | 80 to 139 | 75% |
| R8 | -14.4 | 118 | 94 to 200 | 82% |
| R9 | -14.4 | 113 | 89 to 184 | 75% |

- A man, low (96 to 118 Hz), with a lively line: his pitch moves over about an octave.
- Dry and clean: between words the voice's own track falls to -57 to -74 dBFS. No room, no echo.
- It starts on the first frame (0 to 80 ms) and ends 0.2 to 0.9 s before the end card (the scripts and the pace:
  `SCRIPT_GUIDE.md`).
- In the four newest reels the voice alone is as loud as the whole mix (-14.3 to -14.5 LUFS): the voice IS the
  loudness, and everything else is fitted under it.

### The bed (music and effects, without the voice)

| Reel | Level (LUFS) | The voice is over it by | What it is (earshot's guess) | Beat |
|---|---|---|---|---|
| R1 | -21.1 | 5.4 LU | sparse low hits over a quiet tone | none found |
| R2 | -22.7 | 7.2 | the same, with chopped vocal sounds | none found |
| R3 | -20.6 | 4.4 | "glitch hop", typing and camera clicks | weak, about 140 BPM |
| R4 | -17.6 | 0.3 | a full beat with a moving sub bass ("trap beat") | clear, 137 BPM |
| R5 | -19.4 | 3.2 | sparse hits and risers | none found |
| R6 | -26.4 | 11.9 | a steady sub-bass hum, hits on the cuts | weak |
| R7 | -22.2 | 7.9 | a full beat ("lo-fi hip hop beat") | clear, 120 BPM |
| R8 | -23.7 | 9.3 | a soft pad, booms on the cuts | none found |
| R9 | -24.9 | 10.5 | "glitch hop", light and busy | weak |

- **Three kinds of bed over the nine reels:** a designed bed of hits with almost no music (R1, R2, R3, R5: July and
  August); a real beat that is nearly as loud as the voice (R4, R7); and, in the newest three (R6, R8, R9), **a quiet
  bed 9 to 12 LU under the voice** with the effects placed on top. The newest three are the bar.
- **The bed does not duck.** Its level under the voice and in the voice's pauses is within 2 to 3 dB of each other in
  eight of the nine (R1: 9.8 dB louder in the pauses, which there are its hits). It is simply set low enough.
- Keys read: E flat minor (R1, R3, R5), C minor (R2, R4), D minor (R6), G minor (R7, R8), A major (R9). Minor, mostly.

### The effects

Counted in the bed: sounds that stand 10 dB or more over the bed around them.

| Reel | Strong sounds | A second | On a cut or move | On a word's start | On neither |
|---|---|---|---|---|---|
| R1 | 31 | 1.9 | 12 | 10 of 40 words | 9 |
| R2 | 32 | 1.8 | 10 | 9 of 39 | 13 |
| R3 | 74 | 3.9 | 11 | 23 of 49 (clicks under the words and on eight photo swaps) | 40 |
| R4 | 58 | 2.6 | 6 | 22 of 69 | 30 (its beat) |
| R5 | 41 | 2.7 | 7 | 14 of 37 | 20 |
| R6 | 34 | 1.6 | 8 | 15 of 60 | 11 |
| R7 | 38 | 1.7 | 8 | 11 of 50 | 19 (its beat) |
| R8 | 14 | 0.7 | 2 (its booms are counted in section 5) | 5 of 46 | 7 |
| R9 | 59 | 2.9 | 6 | 21 of 58 | 32 (small and high) |

- **The cut's sound is low.** Of the 70 strong sounds that sit on a cut or move, 50 have their weight under 250 Hz.
  They last 80 to 475 ms (median about 250 ms).
- **Three kinds, each with its own job** (R3 shows them apart): a sub boom on a change of scene, a whoosh on a
  punch-in (a cut to the same picture, closer), a click on a photo swap and under words.
- **About a quarter of the words get a sound** (11% to 51%): a tick, a pop, a soft note. Never every word.
- **The newest reels are the most sparing:** R8 has 14 strong sounds in 19.5 s, R6 34 in 21.5 s. The early reels hit
  harder (their hits peak at -2 to -5 dBFS in the bed; the newer ones at -5 to -12).
- Kinds heard, by earshot's guess: sub bass drop, kick, heavy thud, impact, boom (the cut); whip-pan whoosh, reverse
  cymbal swell, riser (into a cut); chat pop, cork pop, toggle click, spacebar, camera shutter, glockenspiel or
  celesta note, bell, notification ding, water drop (words and things appearing).

## 4. The first 400 ms

Every reel makes a sound on its first frame.
- **A sub-bass boom** in seven of nine: the 20 to 80 Hz band jumps 22 to 43 dB over its own middle level and peaks
  170 to 235 ms in (R1, R2, R3, R5, R6, R8, R9). The two reels with a beat start softer (R4 +16 dB, R7 +5 dB).
- **A burst of air** with it: above 10 kHz, 19 to 38 dB over its middle level in eight of nine.
- The voice starts with it: 0 to 80 ms.

## 5. What every cut sounds like

The bed's level in six bands, averaged over the cuts of each reel (`measures/sound/cuts.png`; dB over that band's own
middle level; time against the cut):

| Band | -200 ms | -100 | -50 | the cut | +80 | +160 | +300 | +600 |
|---|---|---|---|---|---|---|---|---|
| Sub (20 to 80 Hz), mean of nine | +0.2 | +3.2 | +8.2 | **+10.4** | +10.1 | **+11.7** | +4.7 | -0.9 |
| R1 | +5 | +10 | +19 | +20 | +21 | +21 | +10 | -2 |
| R2 | +5 | +12 | +21 | +24 | +21 | +19 | +8 | -1 |
| R5 | +1 | +7 | +10 | +18 | +16 | +17 | +7 | +2 |
| R6 | -4 | -3 | 0 | +4 | +4 | +12 | +6 | -2 |
| R8 | +1 | +4 | +6 | +6 | +12 | +16 | +7 | +3 |
| R4, R7 (a beat runs through) | -3, -6 | -3, -5 | 0, -3 | +2, -3 | +2, +1 | +3, +2 | -2, 0 | +2, -7 |
| Bass (80 to 250 Hz), mean | +0.3 | +3.3 | +6.5 | +7.5 | +7.6 | +5.3 | +0.7 | -1.2 |
| High (4 to 10 kHz), mean | +1.7 | +3.3 | +7.4 | +9.6 | +7.2 | +7.7 | +4.4 | +3.3 |
| Air (10 to 20 kHz), mean | +0.2 | +2.8 | +7.8 | +8.2 | +8.3 | +9.9 | +6.8 | +4.3 |

Read as a recipe:
- **A sub hit on the cut.** It starts to rise 2 to 3 frames before the cut, is 10 dB up on the cut (20 or more in
  R1, R2, R5), stays up for about 200 ms and is gone by 400 to 600 ms. In R8 and R9 it is an 808-kind boom with a
  tail of about a second (`R8/measures/sound/levels.png`: -10 dBFS falling to -50).
- **Air around it:** the bands above 4 kHz come up 8 to 10 dB from 50 ms before the cut and take 300 to 600 ms to
  fall away (a soft whoosh, not a sharp one).
- **The middle stays almost flat** (+2 to +4 dB between 250 Hz and 4 kHz): the cut's sound keeps out of the voice's
  range. That is why it can be this strong and never cover a word.
- **Where it falls:** of the 75 cuts, moves and end cards, the bed has a sound within 100 ms at 64, within one frame
  at about half; the offsets scatter 50 ms either side with no steady lead or lag.
- In the two reels with a full beat (R4, R7) the cut gets no boom of its own: the beat is the sound. R7 puts air into
  the cut instead (above 10 kHz, 12 dB more than mid-scene, peaking 0.2 s before the cut).
- R6, cut by cut (earshot's names; the time is the sound's start against the cut): heavy thud +61 ms; heavy thud
  -36 ms; a low pop -28 ms; a water-drop kind of low sound +57 ms; a notification ding with three glockenspiel notes
  -4 ms; a wooden block hit +27 ms; a low whoosh +39 ms; end card -2 ms. And once it takes the hum away: from 13.6 to
  14.6 s the sub falls 30 dB, so that the hit at 15.0 s lands out of quiet.

## 6. The end card

| Reel | The card lasts | The voice ends before it by | The bed under the card |
|---|---|---|---|
| R1 | 1.4 s | 0.55 s | fades: -6 dB after half a second, -10 dB after 1 s |
| R2 | 1.7 s | 0.65 s | fades to silence in 0.8 s |
| R3 | 1.1 s (then 5 black frames) | 0.55 s | fades: -8 dB at once, -14 dB after 1 s |
| R4 | 2.4 s | 0.2 s | the beat plays on at full level |
| R5 | 0.4 s | 0.9 s | holds |
| R6 | 2.8 s | 0.3 s | holds exactly as before (+1 dB), cut at the file's end |
| R7 | 3.0 s | 0.7 s | plays on, with one gap of 0.3 s at 1.5 s |
| R8 | 1.9 s | 0.5 s | **comes up 6 to 9 dB** and runs to the end |
| R9 | 1.4 s | 0.6 s | **comes up 7 to 9 dB** and runs to the end |

The newest two let the music rise into the space the voice leaves, and end with the file (no long fade).

## 7. What makes it sound expensive

- **The voice is never fought.** The bed is 9 to 12 LU under it, and the strongest effects live under 250 Hz and
  above 4 kHz, either side of the voice.
- **Low, soft, short.** The signature sound is a sub hit, not a bright whoosh. Effects last a quarter of a second.
- **Few of them.** One to three strong sounds a second at most, in the newest under one. A quarter of the words get a
  sound, the rest get none.
- **Every cut is heard,** within a frame or two, so the picture's speed has weight.
- **One loudness, one tone:** every reel at the same -14.4 LUFS and the same dark balance. Nine reels sound like one
  maker.
- **It starts with a statement** (boom and air on frame one) **and ends without fuss** (the bed runs out the card).

## 8. How ours is built

The rule of the workspace's playbook holds: copy a reference's timing and KIND of sound, never its audio. Sounds made
in code are allowed here because the films are made in code, and they are measured, then heard by a person.

**The numbers we build to** (the newest three reels):

| What | Target |
|---|---|
| Whole mix | -14.4 LUFS (-14.2 to -14.6), true peak at most -1.0 dBTP, loudness range under 4.5 LU |
| Voice alone | -14.4 to -15 LUFS; dry; from frame 0 |
| Bed alone | 9 to 12 LU under the voice (-24 to -26 LUFS) while the voice speaks; no ducking, no pumping |
| Sub hit | on frame 0 and on every cut: its start within one frame of the cut (may lead by one, never lag by two); 10 to 20 dB over the bed in the 20 to 80 Hz band; 0.2 to 0.4 s (a longer tail of up to 1 s is allowed once or twice) |
| Air | with each sub hit: a soft whoosh above 4 kHz, 8 to 10 dB over the bed, from 2 frames before the cut, gone in 0.3 to 0.6 s |
| Words and things | a small sound on about a quarter of them (the stressed ones, a thing landing, a box wiping in), 6 to 12 dB over the bed |
| Strong sounds in all | 0.7 to 2 a second |
| Tone | 95% of the energy under about 2.5 kHz; nothing harsh |
| End card | the bed holds or rises 6 to 9 dB after the last word and runs to the last frame |

**The steps** (each is a tool of this project; the film's sound is written down in `<film>/sound/sound.json`):
1. The script is spoken first, and its words are timed (`tools/voice.py`), because every scene's length comes from
   the voice.
2. The cue list comes from the film's own source: frame 0, every cut, the end card, and the entrances marked for a
   sound (`tools/mix.py` reads `src/film.html`, so a cue can never be a frame off).
3. The bed is chosen for the film and laid under the whole of it.
4. The effects come from earshot's bank, the same sound for the same kind of event.
5. One mix, measured with the same tools as the references (`tools/stems.py` is not needed for ours: the layers are
   kept apart), and compared line by line with the table above.
6. A person listens, on headphones and on a phone.

## 9. What is not known

- What any of it sounds like to a person: which instrument, how good the voice is, whether the voice is a real
  recording (earshot's "speech synthesizer" reading on R7 is weak, 0.31).
- The exact sounds. earshot's names are guesses, right about one time in four on quiet events.
- How much of the small ticks in the bed are effects and how much is the voice's consonants left behind by the split.
  The counts on words (section 3) are therefore upper limits.
- Tempo where no beat was found (seven of nine): the numbers earshot gives there (82 to 154 BPM) are not to be used.
- For R1, R2 and R3 the cut lists were corrected after earshot's listen-through (`tools/fix_joins.py`: the first
  lists were a frame or two off, because those reels repeat frames). The band tables and the counts above use the
  corrected cuts. earshot's own sync lines in `measures/sound/*.timeline.txt` for those three still use the first
  lists, so their offsets there are up to two frames out.