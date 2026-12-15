# The archive-collage story style

What the user's reference reel does (`reference/ref-01`: Lamborghini and Ferrari, 27 s), measured, and how each point
full size (`full_*.png`), its words (`transcript.json`) and its sound (earshot). One reel is a thin base for a style:
where a second reference disagrees, measure again.

## 1. The style in eight lines

1. **A true story of a rivalry, told in under half a minute**: one small thing (an insult) starts something huge. The
   first sentence says so, the last sentence says it again.
2. **Archive photographs and paper.** Scenes are either a full-frame old photograph (sepia or black and white, with a
   slow push), or a sheet of pale paper with a faint grid.
3. **Things are cut-outs stuck on**: a man, a car, a key, a hand in a suit sleeve. Each has a thin cream outline, like
   a sticker cut with scissors, and a soft shadow. They are simply THERE from one frame to the next, a little too
   large, and settle in a few frames.
4. **One saturated colour in a grey world**: the red car, the red and yellow badge. Yellow is the marker's colour.
5. **A few words on screen at a time, on the frame they are spoken**: one to three words, plain Helvetica-like type,
   typed on. Each new phrase replaces the last. The words are the narration's own.
6. **A hand has been at work on it**: a yellow marker's ring round the key word, a yellow line under a name, a black
   marker's ring round a detail, a highlighter's label written by hand, a comic's speech bubble for the one line
   someone says.
7. **Devices that come once each**: a hand that reaches in and takes the thing; a sheet of lined paper that comes up
   over the scene; a photograph as a rounded card on black with its caption in yellow; a man walking past a wall; big
   typewriter words for the closing line; a red box with yellow type for the last two words.
8. **It looks printed and it moves in steps**: a dot screen over the whole frame, a dark rounded edge, grain, and 15
   pictures a second.

## 2. What was measured

| What | The reference |
|---|---|
| File | 720 x 1280, 15 pictures a second, 406 frames, 27.07 s. Only 10 of its 406 frames repeat the one before: it is a 15-a-second film, camera moves included (`tools/holds.py`) |
| Scenes | 11 changes of scene in 27 s (frames 20-22 a slide, then cuts at 73, 94, 120, 155, 195, 242, 259, 289, 327, 351): 2.2 s a scene, the shortest 1.2 s |
| How a scene changes | mostly a hard cut onto a picture that is already moving; once a slide (the old scene leaves upward, the new comes from below, 3 frames); once a sheet of paper coming up over the scene (5 frames) |
| A beat inside a scene | on frame 134 the whole picture is out of focus for one frame, sharp again two frames later |
| Words | 62 words in 26.8 s: 139 a minute. Pauses between sentences are short (0.16 to 0.32 s) |
| The script | hook ("One insult created one of the greatest supercar brands"), the set-up (who owned what, what went wrong), the meeting, the slight as a quotation, the turn ("did exactly the opposite"), the answer, and the hook again as the last line ("And that's how one insult started one of the biggest rivalries in automotive history") |
| Captions | 1 to 3 words, typed on letter by letter (one letter a frame), dark grey on paper, white on a photograph. At 720 wide: a caption about 80 px, the stressed word about 120 px, a tag 34 px, a name 28 px with a yellow line under it, the red box's two lines 52 and 69 px, the typewriter words 95 to 183 px |
| The voice | a narrator that a listening model takes for a woman ("a woman speaking", z 3.8, against "a man speaking", z 2.6) and for synthetic speech (AudioSet "speech synthesizer" 0.57 in the first 19 s). Median pitch 163 Hz, moving between 142 and 241 Hz (9.2 semitones), brightness 1665 Hz (`tools/pitch.py`) |
| The sound | -14.4 LUFS, true peak -1.5 dBTP. NO music (AudioSet "music" 0.00): the voice, and about five small sounds a second (pops, clicks, paper, whooshes, risers). Between sentences the track falls to silence (eight gaps of 0.3 to 0.7 s at -56 to -66 LUFS). A sound within a tenth of a second of half of the cuts |
| The print | a dot screen about 4.2 px from dot to dot at 720 wide, turned 45 degrees, over everything; a thin dark line round the frame with rounded corners; the corners darker |
| How its pictures were made | made pictures, not archive ones: the badge in it reads "Fararri", and the men walk and talk as only generated video does |

## 3. How each point is built here (the film "marvel-vs-dc" is the example)

| The style | How it is made | Where |
|---|---|---|
| The story's shape | `script.json`: the same seven steps, 147 words for a minute, spoken at 148 words a minute | `films/<film>/script.json`, `tools/voice.py` |
| The voice | the free local engine's voice that measures closest to the reference's (all 27 spoke the same passage; pitch, range and brightness with `tools/pitch.py`, likeness with earshot's `compare`). Never a copy of the reel's voice | `study/voices/`, `tools/voice_try.py`, `tools/pitch.py` |
| Archive photographs | ChatGPT's picture model, asked for "an archive photograph as printed in an old magazine", fitted to the frame 7% too large so that the worn paper edge it draws falls outside | `tools/art.py`, `tools/plate.py --no-matte --zoom 1.07` |
| Cut-outs with a sticker's outline | asked for on pure green, cut out, then given a 3 to 5 px cream outline and a soft shadow baked into the picture | `tools/cut.py`, `tools/sticker.py`, `art/sticker.json` |
| A cut-out is stuck on | `data-stick="f [turn]"`: there on frame f, 1.22 times its size and turned a little, settled in 8 frames | `kit/sz.js` |
| Marker rings and lines | an SVG path with `pathLength="1"` and `data-draw="f frames"`; yellow 13 px, black 8 px | the film's `<style>`: `.c-mk`, `.c-yel`, `.c-blk` |
| A walk | four moments of one walking cycle asked for as ONE sheet, put on one canvas with the feet on one line; `data-cycle="0 6"` shows them in turn while the figure moves 20 px a frame | `tools/sticker.py` (`groups`), `kit/sz.js` |
| Label boxes, tags, bubbles, cards, sheets | CSS in the film's own `<style>` block: `.c-box.c-red`, `.c-tag`, `.c-hl`, `.c-bub`, `.c-card`, `.c-note`, `.c-sheet`, `.c-type` | `films/<film>/src/film.html` |
| The print | two pictures over the whole film: `over="edge halftone"` | `tools/overlays.py`, `kit/textures/` |
| 15 pictures a second | the film is rendered at 15 (`render --fps 15`: half the time) and written at 30 by the finish, each picture held for two frames: `finish.py --pictures 15` | `tools/finish.py` |
| A photograph that moves (since version 4) | a made picture filmed for five seconds on the PC's video model, cut to its scene: `data-live="name.mp4"` on the scene (part 7) | `tools/takes.py`, `tools/live_cut.py`, `tools/hf_build.py`, `kit/sz.js` |
| Sound | the voice; a small sound on every picture event (`data-sfx`); a quiet bed under it | `tools/mix.py`, `sound/sound.json` |

## 4. What ours does differently, on purpose

- **No face, anywhere.** The reference shows made-up photographs of two real men. Ours shows people from behind, far
  off or cut by the frame, and says who they are in type. A real person's face is not made up here.
- **No company's logo, cover, costume or emblem.** The reference shows real badges (one misspelt). Ours writes the two
  names in the film's own label boxes and tells the heroes by things that are nobody's property: a plain red cape, a
  bat's shadow on the moon, four plain paper shapes.
- **The voice is not the reel's.** It is the closest library voice by measure (section 3). The reel's own voice is
  somebody's, a person's or a library's.
- **A quiet bed under the voice.** The reference falls silent between sentences; the user's rule of 9 Nov 2026 is
  that a pause of the voice is never a hole.
- **Nobody talks.** The reference moves its people with generated video and shows them speaking. Ours moves them
  too since version 4 (living shots, part 7), but only from behind, and nobody's mouth is seen. (Versions 1 to 3 had
  no moving photograph at all: a walk was four still moments shown in turn. The user called that "too basic".)
- **Pace as he likes it:** 148 words a minute (the reference 139; his own range 130 to 150).

## 5. Before a film goes out

- Every scene looked at on a still near its end, and the frames round every change of scene on the finished file.
- No word cut by the frame's edge; every caption readable at phone size (a caption at least 84 px at 1080 wide).
- A ring sits ON its word (measure the face: the typewriter face here is 0.57 em a letter with its tracking).
- Nothing light on light: a white name on a pale sheet, a cream year on a bright sky (both were wrong in the first build).
- Every fact looked up, the pages written down, a legend told as a legend (`FACTCHECK.md`).
- The mix about -14.4 LUFS, peak under -1 dBTP, no hole in the voice's pauses, a sound within a tenth of a second of
  the picture's events (earshot's `timeline` with `hf/cues.json`).
- One frame beside a frame of the reference at full size: the dot screen, the outlines, the size of the type.
- No green left inside a cut-out: `tools/green_left.py <film>/src/assets/st` prints nothing but its count.
- On a sheet of the frames round every change of scene of the FINISHED file: the scene's first thing is in the picture
  on its first frame.
- A sheet of the film's frames beside a sheet of the reference's: is the main thing of each scene as large as
  theirs, does something change as often, does what moves in theirs move in ours (part 7; added after version 3).
- Every living shot looked at on a sheet of its frames before it is cut: no face, no word, five fingers, nobody
  walking in; the stretch chosen and the reason written in `live/cut.json`.
- No word in the top 230 px or the lowest 320 px of the frame (the apps' own buttons and captions lie there; the
  HyperFrames check wants more room still and is not followed in that: the reference's captions sit as low as ours).
- The first frame of the film is a picture that can stand alone (it is what a feed shows before the film plays).

## 6. What the first film taught (2 Dec 2026, "marvel-vs-dc": `films/marvel-vs-dc/README.md`)

Three versions were rendered before the user saw one; each fault was found on the finished file, not on stills.

| What happened | What to do |
|---|---|
| A walker entered from outside the frame, so his scene began as an empty wall. | He is partly in the picture at the cut and still in it at the end; his speed is 17 px a frame for a figure 620 px high with a new moment every 6 frames. |
| Slow pushes eased to a stop and two thirds of the frames repeated the one before; the reference's picture never rests. | `data-push` is steady in this kit. Every scene has one, the paper scenes too (to 1.045). |
| Specks of green flickered on the walker: the ground left in closed gaps of four cut-outs. | `"holes": 6` in `art/cut.json` for black-and-white things; `tools/green_left.py` after every cut. |
| The first render made one frame a second. | Render at the film's own 15 pictures a second with 6 workers (section 3; `NOTES.md` › Lessons). |
| The first read of the narration was 157 words a minute. | Speed 0.83 and pauses of 0.38 s gave 148; measure the read before any scene is timed. |
| A cream year on a bright sky and a white name on a pale sheet could not be read. | Dark type on anything light; look at each still for light on light. |

## 7. What the user said of version 3, and what a film in this style needs (2 Dec 2026, 22:38 to 22:44)

His words, on version 3 (stills with a slow push, small things on paper, 25 scenes): **"i think it can be better bro
all animation whatveer you ahve done overall 1 min looks too basic. i need it like a proper profiessional opne
dude"** and **"the refrence look premium vidoe and your basic, and you are no where near it"**.

Version 3 had every DEVICE of the reference (labels, rings, the sheet, the bubble, the red box) and still read as
basic. Laid frame beside frame, the difference was not in the devices:

| What makes the reference "premium" | Measured or seen on it | How it is built here now |
|---|---|---|
| **The photographs move.** | A man walks for 40 frames with the street passing behind him; a hand comes in, spreads and closes; a man at a desk turns his head. It is generated video. | A LIVING SHOT: a made "archive photograph" filmed for five seconds on the PC's own video model, cut to its scene, given its start picture's tone. `tools/takes.py`, `tools/live_cut.py`, `films/<film>/live/`; on a scene: `data-live="name.mp4"`. |
| **Scale.** | The walking man is three quarters of the frame's height; the hand with its sleeve fills the lower half; a caption's stressed word is a sixth of the frame's width a letter. | The main thing of a scene is at least half the frame wide; things lie over each other and are cut by the frame's edge. Ours had a walker a tenth of the frame high. |
| **A hand at work.** | The hand reaches in over three frames, lies on the key, becomes a fist. Two photographs of one hand. | Hands as cut-outs in two states on one sheet (open and fist; a stamp up and down): pushed in from the frame's edge, swapped in place (`data-show`, `data-until`), drawn along a marker's line (`data-follow`). The arm must run out of the frame: place the thing it touches low enough. |
| **Something new every few frames.** | In frames 94 to 141: a word typed, a badge wiped on, the hand in, the fist, the sheet up, a label typed, the picture out of focus, a ring drawn: eight events in 3.2 s. | Things slam down (`data-slam`), are thrown (`data-toss`), bounce (`data-move ... bounce.out`), jolt the whole picture (`data-jolt`); a year counts; every one has its sound (`tools/mix.py`). |
| **The paper has depth.** | Grey towards its edges, light in the middle; faint drawings under it; one frame out of focus now and then. | `.c-vig` on every paper scene; pencil sheets under the paper (`.c-sk`); torn newspaper near the lens, out of focus (`.c-fg`); a lamp that flickers and dust that jumps over the whole film (`<film flicker dust />`). |
| **A scene hands over to the next.** | A slide, a sheet coming up; cuts onto pictures already moving. | Whips that go the same way out of one scene and into the next (`data-out` and `data-in` with the same direction; a sixth number on `data-out` makes the picture soft as it leaves). |

Rules that follow:
- **Judge a film in a copied style by a sheet of its frames beside a sheet of the reference's, not by a list of the
  reference's devices.** Version 3 passed every check in part 5 and was still "nowhere near".
- **What the reference films, film; what it draws, draw.** A still photograph with a push stands in for footage only
  when the reference's own photographs are still.
- **Nothing made-up shows a real man's face:** the living shots start from pictures of people seen from behind or of
  hands only, each prompt says "nobody turns to face the camera", and each take is looked at for a face before it is
  cut (one take showed a profile for a few frames; the scene starts after them).

His view of version 4 goes here, in his words, when it comes.

## 8. Adapting the style to present-day topics & cinema-grade sound design (4 Dec 2026, Film 2 `ai-money-chain`)

Film 2 (`films/ai-money-chain/`, "Who Really Makes the Money in AI?", `64.10 s`, 27 scenes, 12 living shots) kept the
tactile craft of part 7 (15 pictures/s, moving MiniMax H3 photographs, monumental overlapping cutouts, real hands
stamping/highlighting live via `data-follow`, lined ledgers, bouncing coins) and added **two mandatory rules** from

### A. Visual era & palette — think like an artist, never copy sepia blindly
bro? Marvel was black and white and DC was black and white because we were talking about the past. But this one is the
current situation and a recent one so it should also make sense… Don't just blindly copy. Think like an artist."*

- **Historical topics (1930s–1980s):** Archive sepia / B&W plates + aged cream paper + heavier print grain (`flicker="0.045"`, `dust="0.30"`), one saturated accent colour.
- **Contemporary / near-future topics (2020s–2030s):** Full **contemporary 35mm cinema colour** on every living shot (`"look": "keep"` in `live/cut.json`) and every collage cutout, set on crisp modern drafting paper with blueprint blue grid lines and light editorial print texture (`flicker="0.016"`, `dust="0.12"`). Colour-code each story act purposefully (e.g. cold cyan server racks → warm silicon gold → molten copper & safety-yellow blue-collar trades → electric-blue arc flash & cobalt power grid).

### B. Sound design — original score + strictly physically motivated real foley (ZERO recycled lo-fi, ZERO tap spam)
bad. Every now and then a tap, tap, tap sound is coming. Or rather I'll say 'bullsh' or 'irrelevant sound at an
irrelevant situation' and the background music sucks everywhere. Everywhere you are using the same exact one."*

Rules for every film from here on (implemented in `films/ai-money-chain/sound/cinema_mix.py`):
1. **Never reuse the default `bed/warm` lo-fi loop across films.** Compose a **100% original instrumental score**
   tailored to the film's exact genre, tempo, key, and narrative climax using local ComfyUI **ACE-Step 1.5 XL**
   (`acestep_v1.5_xl_sft_bf16.safetensors` + `qwen_0.6b/4b_ace15` + `ace_1.5_vae`, Apache-2.0, ~30 s on RTX A6000, zero
   paid APIs). Always generate ≥3 candidates and audit them with `earshot describe` + `timeline` before picking: verify
   `0` clips, zero vocals (`AST Speech <= 0.02`), zero distorted saw/buzz/music-box artifacts, real dynamic progression
   (`LRA >= 4 LU`), and continuous musical energy past the film's exact end frame.
2. **Never put `data-sfx="tap|pop|knock|ding|type"` on text reveals, badges, or static props.** Every single sound
   effect must correspond to a **visible physical action happening on that exact frame** (e.g. wooden rubber stamp
   landing on `stamp_down.png`, felt-tip marker circling or crossing out text, real paper/blueprint flipping, steel pipe
   wrench ratcheting while hands actually turn a wrench, industrial breaker lever slamming + high-voltage electric arc
   crack on the exact visible arc-flash frame, coins only when coins physically bounce).
3. **Never sound-design an off-screen action that contradicts the picture.** Inspect every living shot's contact sheet
   before placing foley (e.g. removed a hammer hit from `S14` because the carpenter stands framing steel rather than
   swinging a hammer; shifted the `S22` rubber stamp from `f1466` to exact `stamp_down` frame `f1452`).
4. **Audition bespoke foley recipes with `earshot describe` / `make(..., listen=True)`.** If a synthesized recipe reads
   as `"cheap synthesized beep"` or `"8-bit blip"`, replace it with layered real recorded sounds (e.g. replacing synthetic
   `arc_zap.wav` with `arc_flash_real.wav` built from pitched `thunder/crack` + `shine/match` + `fridge/hum`, heard as
   `z +4.2 strong`).
5. **Pair motivated foley with whisper-subtle real scene ambience beds (`-30` to `-35 dBFS`)** matched to each living
   shot (fire crackle, server hum, factory hall, substation hum, open wind, nuclear steam gale, distant thunder),
   mastered to `-14.4 LUFS`, true peak `<= -1.2 dBTP`, `0` clipped samples, `0` silent gaps, with narration sitting
   `+10` to `+11 LU` cleanly above score + foley.
