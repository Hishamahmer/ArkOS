# The "giant in a real street" style

What the user's nine references have in common, what was measured in them, and how each point is built here.
The references are in `reference/` (`reference/README.md` lists them). Nothing of them goes into a film of ours:

## 1. The style in six lines

1. **A real photograph of a street, untouched**, usually shot from low down, with a big clear sky or road left
   empty (four of the six pictures are worm's-eye views).
2. **One giant drawn person lives in it** (two in ref-07): young, streetwear, relaxed. They stride down the road,
   sit on a building's edge, lean on a roof, nap on a playground, ride a train.
3. **The drawing is flat and bold:** black outlines of uneven weight (five of six; ref-01 has almost none),
   saturated candy colours, an airbrushed gradient with a speckled grain inside the big shapes, a flat pattern that
   does not bend with the folds.
4. **The giant is drawn in the photograph's own perspective:** what is nearest the lens is huge (a shoe with a
   smiling sole, a hand), the head is small and far away.
5. **The drawing touches the real things:** a body tucked behind a real building with a hand on its roof, a vine up
   a real crane, bushes on real roofs, a shadow on the real road, glints drawn on real windows.
6. **Doodles fill the air round the giant** (sparkles, flowers with faces, birds, hearts in speech bubbles,
   squiggles, a smiling sun), and two of the six are posters: huge condensed capitals behind the buildings, a
   place line with a pin, a number, a badge.

## 2. The six pictures, measured

| | What it is | Camera | Giant's height in the frame | Outline | Doodles | Lettering |
|---|---|---|---|---|---|---|
| ref-01 | a girl with a coffee leans on a block of flats (signed Pheeb) | from below | 40% (the building hides her legs) | almost none: gouache shapes, pencil lines for details | 13 | signature only |
| ref-05 | a girl strides down a boulevard at dusk | from below | 70% | bold black | 9 | none |
| ref-06 | a girl naps on a playground under two towers ("CITY GIRL 01", Arong) | eye level | 33% (lying) | none: flat shapes with a dot screen | about 20 | title behind the towers, place line, badge, number |
| ref-07 | one sits on a car park's edge, one walks (signed Pheeb) | from below | 45% and 59% | bold black | about 20 | signature only |
| ref-08 | a woman walks through a city crossing (signed Pheeb) | from below | 63% | bold black | 14 | signature only |
| ref-09 | a woman rides a metro train (a Namma Metro advertisement) | eye level | 54% | black, with a white sticker border | 2 (flames) | three-line headline, one word in orange |

- **How the drawing is made to belong** (looked at enlarged, `study/crops/`):
  - ref-01: her body is BEHIND the building, her hand in front of its roof; bushes grow from behind the roofline;
    white scribbles are drawn on the real windows.
  - ref-05, ref-08: a soft dark shadow under the shoes on the real road.
  - ref-06: her hands are in front of the play frame, her body behind its bars; the title's letters are behind the
    towers.
  - ref-08: a vine climbs the real crane, a bush sits in front of a real building.
- **Colour:** two to four candy colours repeat across giant and doodles (purple, orange, pink, lime, blue, yellow);
  ref-01 is the quiet one (brick beige, lime, yellow, navy).
- **The nearest shoe** is 15 to 31% of the frame's width (ref-07, ref-08, ref-05).

## 3. The three videos, measured (how such drawings move)

| | ref-02 and ref-03 (two 6 s coffee advertisements) | ref-04 (a 22.7 s cartoon loop) |
|---|---|---|
| Frames that repeat the one before | 50% and 46%: every second frame, camera moves included (`tools/holds.py`) | 27%: a smooth rig, with holds |
| New drawings a second | 15 | 22 |
| Pace | one flowing camera move through three or four set-ups, 24 fast moves in 6 s | one set-up, three times round, 7.5 s each |
| Changes of scene | whip moves, and flat shapes of colour that wipe the frame | smoke that grows until it fills the frame, then lets go |
| The end | the product and bouncing lettering for the last 0.8 to 1.8 s | none: it loops |
| Sound | a hip-hop beat with a heavy bass and chopped voices, about 113 beats a minute, -6.3 LUFS and clipping | a trap beat, about 127 beats a minute, -13.2 LUFS |
| A sound within a tenth of a second of a fast move | 96% and 88% | 76% |

(Sound by earshot's `timeline` and `measure`; nobody has listened but the user.)

## 4. How each point is built here (the film "sunday" is the example)

| The style | How it is made | Tool |
|---|---|---|
| A real photograph | The user's own photo or clip is best. Without one: a picture made to look like a phone photo (say so to the user). A clear sky makes the next step easy. | `tools/art.py` |
| The giant BEHIND real buildings | The photo is split into its sky and everything that is not sky (soft edge, wires and leaves kept); the giant is laid between the two. | `tools/plate.py` |
| The giant IN FRONT (sitting on a wall) | No split needed: her soft shadow is laid on the building only (masked by the same split). | `tools/prep.py` (`shadows`) |
| One original character, the same in every shot | Described once in words; each shot is a sheet with the SAME character drawn twice (two moments), so that the two agree. The style references are shown to the picture model as style only. | `art.json` |
| Worm's-eye drawing | Said in every prompt: "seen from the street, from far below: what is nearest is very large, the head small". | `art.json` |
| Flat ground to cut from | The model is asked for pure green; it answers with true transparency (used as it is) or with green (keyed). | `tools/cut.py` |
| Two moments in place | The two drawings are put on one canvas, so that one replaces the other without a jump. | `tools/prep.py` (`pairs`) |
| Parts that move | A leg is cut out along a polygon and turns about its knee; the body keeps its own copy near the joint, so no hole opens. | `tools/prep.py` (`puppets`) |
| Doodles | Sheets of nine, cut apart by their grid. | `tools/cut.py` (`grid`) |
| Drawn 15 times a second | All drawn things live on one timeline that the film steps through 15 times a second; the camera on the photograph runs at 30. | `films/sunday/src/index.html` (foot of the script) |
| A fast camera move | The renderer does not blur a camera move: its streak is made beforehand and laid over the move's middle frames. | `tools/smear.py` |
| Change of scene by clouds | Twelve dust clouds grow until they fill the frame, the scene changes under them, they let go. | the page (`#wipe`) |
| The poster | A masthead in a condensed heavy face (Anton, stretched a fifth taller) between sky and giant; a place line with a pin; a badge; a number with a black edge. | the page |
| Sound that the picture plays | Her footsteps are the kick drum; each letter of the title lands on a note of a rising scale; each leaf of the vine is a note. | `films/sunday/sound/score.py` |

## 5. Checks before the user sees a film

- One frame of ours beside a reference at full size: outline weight, grain, how full the air is of doodles, whether
  the giant touches a real thing, whether a shadow holds her to the ground.
- Every sheet of cut-outs looked at (`art/cut_sheet.jpg`): no ground left inside hair or between arm and body.
- The split of each photograph looked at (`art/<name>_matte.jpg`).
- The sound against the picture's moments (earshot `timeline` with `sound/cues.json`): a sound within a tenth of a
  second of nine moments in ten.
- No real brand, no real person, no map; a made photograph is called a made photograph.
- The music's kind, as a listening tool hears it, beside the references' (below).

## 6. What the first film taught (2 Dec 2026, "Sunday": `films/sunday/README.md`)

| What happened | What to do |
|---|---|
| The first sound (steel drum, kalimba, glockenspiel) was heard by earshot as "upbeat corporate pop, playful". The references are hip-hop and trap with a heavy bass. | Choose the instruments from the references' kind before writing a note: drum-machine drums, a sub under the bass, electric piano, vinyl crackle. Ask earshot what kind the finished mix is and hold it beside the references' before anyone hears it. |
| The picture can PLAY the beat: each footstep was the kick drum, each letter of the title a note, each leaf a note. 45 of 46 picture moments had a sound within a tenth of a second without a single sound effect being "laid on". | Write the beat grid first (100 a minute: a beat is 18 frames), put every drawn event on a beat or a half-beat, and write the score from the same list of moments (`sound/cues.json`). |
| A camera tilt between two photographs showed their seam, sharp, for three frames. | A streak made beforehand and laid over the middle frames (`tools/smear.py`). |
| Stepping the CAMERA 15 times a second, like the drawing, made the tilt stutter over photographs. | Step only what is drawn; a camera on a photograph runs on every frame. (The two coffee references step everything: they have no photographs.) |
| The street looked like an untouched photograph for its first second: the style was not there until the foot landed. | Put one or two doodles in the very first frame (a sun, a butterfly), and let the first drawn event answer the sound within the first half second. |
| The giant in FRONT of a building looked pasted on. | A soft shadow of her own outline on the building only (masked by the building), thrown the way the photograph's shadows fall. |
| The model drew two moments of the walker with a different braid; swapped each step, the braid jumps. | Accept it as a swing, or ask for the two moments with "everything identical except ..." and list the parts that may differ. |
| The leg carried on upward out of the frame showed streaks. | Smooth the row that is carried on, then add grain (`tools/prep.py`, `extend_up`). |

What the user has said about this style so far: only the brief, and one question while the film was being made
("It's probably code, right? Not a video generation, right?"). His view of the film itself is still to come: when
it does, it goes here, in his words.

## 7. A second way to make a film in this style: the drawings ANIMATED (3 Dec 2026, "crazy for you")

For a story on a song the user asked for more than "Sunday" gives. His words (3 Dec 2026, 00:21): **"Yeah, I want a
proper animation, proper. It should feel that feeling when someone looks at. They should feel the song, that amazing
... I want this to stand out literally amazingly, like nothing should compare without this. That is my quality bar
expectation from this video."** The film's own page has the whole brief: `films/crazy-for-you/README.md`.

| | "Sunday" (part 4) | "crazy for you" |
|---|---|---|
| A character | two drawn moments a shot, cut out, moved and swapped in code | drawn INTO a start picture of the whole shot, then animated by the PC's video model |
| The photograph | a made photograph, split into sky and buildings so that the drawing can stand between them | part of the same start picture: the picture model puts the giant behind the roofs itself |
| Movement | a breath, swinging legs, a walk of two moments; 15 steps a second | full movement (a sip, a sigh, hair in the wind, a stride, a wave); 24 frames a second |
| Sound | a score written on the picture's own beat grid | the user's song; the shots change on its bar lines |
| What code does | everything | the cut on the bars, the camera's creep, the doodles that pop on the bar lines, the title, the finish |

**The method, step by step** (the tools say more at their tops):
1. **Find the song's grid** before anything is drawn: its beats, where the bass and drums come in, the bar lines of
   the stretch the user names (`films/<film>/sound/grid.json`). He names the stretch; offer one only until he does.
2. **Write the story as shots on that grid**: quiet shots of about four seconds on the quiet part, a shot every two
   bars on the chorus, the turn of the story ON the place where the band comes in.
3. **Cast and light it for the song, and show him at once.** A model sheet of each character (one figure four times
   on white); then send it. He changed the heroine ("i wan cute girl not this girl love song d0oes not give vibe with
   her") and the light ("avoid yelloiwsh vibe ... lean towards whitish if possible bright") within ten minutes of
   seeing them, before any filming was spent.
4. **One start picture a shot**, the whole frame at once: the photograph AND the drawn characters, with the model
   sheets as references ("exactly as on the model sheet in image 1") and the character's look written out in the
   same words in every prompt (`{girl}`, `{boy}` in `art/art.json`). The picture after a shot it must match (the last
   shot on the first shot's roof) is made after it, with it as a reference.
5. **Animate each start picture** (`live/plan.json`, `tools/takes.py`): say that the drawn parts "stay flat drawings
   ... animated like traditional hand-drawn animation" and that the photograph "stays exactly as it is"; ONE camera
   sentence; "From the first frame:" ONE action. A test on a frame of "Sunday" came first, to see that the model
   keeps a flat drawing flat and in its design: it does.
6. **Cut, build, render, finish** (`live/cut.json`, `tools/live_cut.py`, `src/index.html`, `tools/finish_song.py`).

**Checks added for such a film:**
- Every take on a sheet of its frames before it is cut: the characters keep their design (hair, clothes, glasses);
  nothing realistic replaces a drawing; no letters appear; hands have their fingers; a giant in a dress seen from
  below stays decent in every frame.
- The cuts fall on the song's bar lines (the page's own list against `sound/grid.json`).
- Bright and white: no yellow or golden cast in the photographs, no mustard or orange in clothes and doodles (his
  word for this film).
- A commercial song: say that the app's own copy of the song is the safe choice when he posts it.
- Every hand at FULL SIZE, in the start picture and in the take: the thumb on the right side for that arm, four
  fingers; every shoe and shirt for a mark that reads as a brand's; every cup and prop counted from the first frame
  to the last (added 3 Dec 02:05, after he found a twisted hand on a still).
- Every word on screen against `sound/lyrics.json`: it pops at the frame it is sung, and it covers no face.

**What the film taught (3 Dec 2026, 01:00 to 02:30; each seen on a take or said by him):**
- **A view of a body part alone does not hold.** A start picture of her legs only: by the take's frame 16 they were a
  real woman's legs. Keep the face or the whole figure in the picture.
- **A camera that follows must be told where it stops.** "The camera pans to the right with her" passed the end of
  the row of buildings and she walked out at ordinary size. What held: "travels sideways at exactly her walking
  speed, so that she stays in the middle ... the row runs on without an end, her legs are never seen".
- **A negation names the thing.** "Far, heavy footsteps ... the giant herself never comes into the picture" brought a
  stranger's legs in, with a sports brand's tick on the shoe. Say what IS there ("the path and the lawn stay empty
  for the whole clip") and let the page shake the picture on the beats.
- **One action a take.** "Clink their drinks, each takes a sip, she leans her head, they swing their legs" in seven
  seconds gave a second cup that came and went, and sneakers that turned and grew a brand-like tick. (It also gave a
  kiss on his cheek that nobody had asked for: the best moment of the film.)
- **Hands are read at full size, in the START PICTURE.** His words on a still: "hand feels twisted here bro wrong
  this is": a left arm with a right hand on it, from a prompt that said "her open right hand" for an arm that came
  from the other side. Mended by a pose that reads the same from either side (both hands cupped together), and, as
  a second way, by redrawing the picture with the first as a reference and the thumb's side said in words.
- **No brand marks.** Every shoe and shirt of every take is looked at for a mark that reads as a brand's. One that
  must go is painted over by hue (`tools/unmark.py`: a drawn skin tone is hue 9, the red tick 174), which leaves a
  smear at full size: a retake with the shoes held still is the clean way. The tick sat in the film's FIRST shot
  from 00:44 to 02:21, through two looks sent to him, and was found only on a full-size crop of the finished file:
  white sneakers that turn sideways are where this model draws it.
- **The song's words on screen: a few, at the frame they are sung** (his idea: "you can also add captions/lyrics
  text here and there ... you decide what's best"). In the title's brush script, white with a dark outline, the
  hook's last word in pink beside the person it means; the bridge and the quiet story shots stay without words.
  How the times are found: `films/crazy-for-you/sound/lyrics.json`.
- **The title is the hook, timed to the voice.** On the beat grid alone its first word came up where the hook's
  last word is sung.