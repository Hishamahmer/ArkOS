# The studio editorial style: what it is, why it looks expensive, and how we make it

Written 1 Dec 2026 from nine reels of the Instagram account studio editorial (R1, the oldest, July 2025, to R9, December
2025), every frame of each looked at and measured. This file is the short form. The evidence is in:
- `reels/R<n>/BREAKDOWN.md`: each of the nine reels frame by frame (every frame looked at, on contact sheets);
- `FINDINGS.md`: the lead's measures across all nine; `SOUND_GUIDE.md`: the sound; `SCRIPT_GUIDE.md`: the scripts;
- `reels/R<n>/measures/`: the numbers themselves.

Sizes and distances are given for a 720 x 1280 frame, as the references are. Our films are 1080 x 1920: times 1.5.
Times are in frames at 30 a second. "MEASURED" numbers come from a tool; anything not measured is called a guess.

## 1. The style in ten lines

1. A man's voice speaks a script of about 50 words from the first frame. The picture shows the voice's key words as
   they are said, and one THING for every sentence.
2. The PAGE is neutral: one off-white ground `#f2f2f2`, one near-black ink `#272727`, lettering and furniture never
   coloured. The THINGS on it are real and keep their own colours: photographs of people and objects, screenshots
   of real pages, footage inside phones, a gold coin, a pink brain. Eight of the nine reels have colour in what the
   eye lands on; only R7 is black and white. (Corrected 2 Dec 2026: the first version of this guide called the style
   grey, and the user had to say "if you think this style is only black and white then sorry you have not learnt
   the style properly". See part 7, *Colour, reel by reel*.)
3. Most of the frame is empty. The subject sits in the middle with wide margins.
4. Type is two voices: a very tight grotesque in two weights, and Times for the quiet words. The stressed words are
   larger and heavier, on their own line.
5. The things are real: photographs, screenshots and footage in their own colours, and photoreal 3D props, some
   grey (a brain, a capsule), some coloured (a gold coin, a pink brain, a dark green phone, golden sand in an
   hourglass). They lie on a ground that is PAPER, not a flat colour (a faint grain, faint lines, huge pale loops, a
   dot screen in some reels), with long soft shadows that fall down and to the right; a thing is often sharp at one
   end and out of focus at the other.
6. Real things sit out of focus in the corners, near the lens (a banknote, a clock, petals, a second copy of the
   subject), so the page has depth. (Points 5 and 6 corrected 2 Dec 2026, after film 2's first version: see part 2,
   *What a first version missed*.)
7. The picture never stands still until the end card: it arrives moving, pushes in while the words are read, and
   speeds up into the cut.
8. Every cut is hidden in speed: the way out accelerates, the cut falls on the fastest frame, and the next picture
   carries on the same move, out of focus for a few frames.
9. A sub-bass hit lands on the first frame and on nearly every cut. The voice is far louder than the bed.
10. It ends on a still card for one to three seconds.

## 2. What makes it feel premium

Each point is something that can be counted, and the count is here.

| What | In the references (measured) | Why it reads as expensive | What we do |
|---|---|---|---|
| **Colour only where the eye should land** | The ground and the lettering carry no colour (lettering `#272727` to `#555354`, never pure black; the ground never pure white), and the furniture is grey. The SUBJECT of a scene is often in full natural colour: a gold coin, a cream alarm clock and a photographed man (R2), colour photographs in every scene (R3), a pink brain (R1, R6, R8), colour footage and real profile pages inside phones (R5, R6, R9), a dark green and gold palette with a black scene and golden sand (R4). Measured by AREA the picture is nearly colourless: the median share of coloured pixels is 0.0 to 1.8% (R3: 14%; `tools/palette.py`), because the coloured thing is small on a large empty page. That area number is why this row first read "restraint in colour, a grey kit": wrong. | A neutral page makes a coloured thing look placed and precious, like a product on a white sweep; the colour tells the eye where to go. | Things in their own colours (`art.py` with `"grey": false`; real photographs, screenshots, footage); lettering and furniture stay neutral; a second palette only as R4 has it. Check a film by LOOKING at its overview sheet beside a reference's, not by the area number. |
| **Empty space** | The bare ground covers 67 to 81% of the frame in the light reels; ink only 3 to 11%. Half to two thirds of the ink sits in the middle third of the height. | Space is what cheap graphics never leave. It also makes one word readable in a quarter of a second. | One subject a scene; margins kept; check with `palette.py`. |
| **Type with two voices** | A tight grotesque (letter spacing -60 to -120 thousandths) in regular and bold, plus Times; the stressed line about 1.3 times the lead-in (x-height 22 px against 17 px, R6); short lines of 2 to 4 words. | Tight, large, short: the look of magazine covers and brand campaigns. Two sizes and two weights give a line a melody. | `.sz-head`, `.sz-it`, two-level lines only. |
| **One light** | Every shadow falls down and to the right, soft, and long for big things (a phone's shadow fades over 65 px, a brain's over 100 px). Cards are the ground's own colour, drawn by shadow and a light rim only. | It reads as objects photographed on a table, not shapes on a screen. | `.sz-float`, `.sz-card`; never a shadow in another direction. |
| **A lens** | A scene's first frames are out of focus (19 px blur falling to 0 in 8 frames, R6); corner shapes stay out of focus (edges 16 to 70 px wide); fast moves streak by half their distance, as a camera with a half-open shutter gives (R1, R4, R5, R7, R8); a faint colour fringe towards the frame's edge in five reels (0.1 to 0.5%). | These are a camera's faults. The eye takes them as proof that something was filmed. | `data-in` blur, `.sz-near`, motion blur at a 180 degree shutter, `finish.py --fringe`. |
| **Motion that never stops and never jerks** | In R4 to R9 no frame equals the one before it until the end card. Arrivals settle over 35 to 80 frames on `cubic-bezier(0, 0, 0.1 to 0.35, 1)`. Exits grow 1.3 to 1.6 times a frame for 8 to 13 frames. | Long tails feel heavy and smooth; speed hides the cuts, so 10 scenes feel like one take. | `sz.js`: `data-in`, `data-push`, `data-out`; measured with `measure.py`. |
| **Everything on the voice** | A word shows within 1 to 2 frames of being spoken (median, R8, R9); the voice leads each cut by 1 to 7 frames; a sound within 100 ms of 64 of 75 cuts. | Tight sync is the difference between "edited" and "designed". | Scenes and words take their frames from the voice (`voice.py`, `hf_build.py`). |
| **Small furniture** | A barcode, a hairline, bracket corners, a dotted ring, a dashed selection box, and under the subject a paragraph of 2 to 4 lines of REAL sentences in 11 px type. | Detail nobody reads but everybody notices: it says someone cared. It gives density without noise because it is tiny and pale. | `.sz-bars`, `.sz-hair`, `.sz-ring`, `.sz-micro`: one or two a scene, never a pile. |
| **A sound with weight** | One loudness for all nine (-14.2 to -14.6 LUFS), a dark tone (95% of the energy under 2 to 2.9 kHz), a sub hit on the cut, the bed 9 to 12 LU under the voice. | Low, soft and consistent sounds costly; thin and bright sounds cheap. | `mix.py`, checked against `SOUND_GUIDE.md` part 8. |
| **Sameness** | The same ground, type, light, transition and end card in every reel. | Nine reels look like one maker. That is a brand. | One kit for every film; a new look goes into the kit first. |

What it is NOT: a black-and-white style (only R7 is); coloured lettering or coloured furniture; gradients as
decoration; neon; emoji; stock icons in colour; bouncing for its own sake; text that stands still for a second; a
word in pure black; a cut on a resting frame; a dead flat ground; a plain dark blob in a corner; a shadow that is
short and even all round; lettering that fills the frame's width.

### What a first version missed (film 2, 2 Dec 2026)

Film 2's first version had the colours, the framings and the timing, and the user still wrote: "you are getting there
but it feel s a bit off", "the assect quality of blur the overlay textpures paper textures all those you have missied
and in some places cuts are not that grewat", "the attention to detail must be given, the blurr stuufs across assects
also see bro", "coz im not getting the premium feel like the refrence videos i gave you". Each point was then looked

| What he saw | In the references | In version 1 | What the kit does now |
|---|---|---|---|
| **Paper textures** | The ground is never dead flat: columns of the ground differ by 0.25 to 0.49 grey levels (R9, at 720), with a soft mottle, faint vertical lines and huge pale loops (`#e5e5e5`); R8 has grey ribbon loops. | A flat `#f2f2f2`: a column-to-column difference of 0.00. | A paper picture 1.5 times the frame in every scene, the loops baked in (`tools/textures.py`, `tools/paper_loops.py`: `kit/textures/paper_l1` to `l6.jpg`, `paper_dark.jpg`), in a layer of depth 0.6, drifting. |
| **Overlay textures** | R1 and R4: a fine dot screen and a fall-off of the light towards the corners over the whole frame, fixed to the frame. | None. | `<film over="light dots" />`: two pictures over the whole film (`kit/textures/light.png`, `dots.png`); `tools/finish.py --grain 4 --soften 0.45` (a browser render is razor sharp and noiseless; the references are neither). |
| **Blur across a thing** | A thing is in focus at one end and soft at the other (R6's nerve cells, R9's phone), as a lens close to it gives. | Every thing sharp from end to end. | `tools/art_finish.py`: `art/s/<name>_t.png`, the focus falling off towards the end named in `art/finish.json`. |
| **Blurred things near the lens** | Real things out of focus at the frame's edge: banknotes, clocks, petals, a second copy of the subject. | Dark green circles and pills. | `art/b/<name>.png` (the thing itself, out of focus), in a layer of depth 2, drifting. |
| **Shadows** | Long and soft, down and to the right, dark at the foot and fading over 65 to 100 px. | One short even drop shadow, cut off in a straight edge when the thing moved. | Baked into the picture in three layers (`art/s/<name>.png`); CSS things get the same from `.t-long`, `.t-long-m`, `.t-long-s`. |
| **Lettering** | Small and tight: a lead line about 60 px at 720 (90 at 1080), a paragraph 17 px (25). Bold lines lie a hair off the page (a soft shadow under them, R9). | Lead lines 78 to 104 px, stressed lines 122 to 160, heroes up to 310: a poster, not a page. | Lead 80 to 92 px, stressed 104 to 116 with `.sz-lift`, heroes 164 to 236, small print `.sz-para` 25 px. |
| **The cuts** | A whip: the picture streaks into the cut and the next one streaks out of it, in the same direction. | Punch-ins and pull-backs between slides, and NO streak on any camera move (see part 5: the renderer blurs only what moves on its own, and the camera's boxes do not count). | No punch-ins; every join a slide whose direction carries across the cut; the paper and every thing move on their own, so the whole picture streaks (measured 0.45 to 0.59 of the move). |

The lesson under all seven: a style guide made from MEASURES of whole frames (area of colour, flatness of a patch
at 720) misses what a viewer sees at full size. Before a film is shown, put one of its frames at full size beside a
reference's frame at full size and name what differs in the ground, the edges, the shadows and the size of the type.

**What the second version still missed** (found on sheets of every join of the finished file and by measuring its
ground; mended in version 3, the same night, before he said anything more):

| What | In the references | In version 2 | Version 3 |
|---|---|---|---|
| **Where a cut lands** | On its subject: the thing the next words are about is in the picture on the first frame after the cut. | In five scenes (7, 8, 12, 17, 22) the cut landed on bare paper and the subject came some frames later. | The subject, or a pale stand-in for it (a pile of cards, a pale line with pale dots, pale bars, the profiles a little low), is there when the cut lands; what the words bring is added to it. Scene 12 is still thin for two frames. |
| **The ground's level** | Exactly 242 (`#f2f2f2`) in all nine reels. | 236 to 238: the light's fall-off and the dot screen darken the paper by about 5 levels. | `tools/finish.py --ground 242` measures the render's ground and lifts the whole picture by one gain: 238 to 242. |
| **The file** | 0.6 to 1.5 Mbit/s as downloaded (720 x 1280, Instagram's own encode; measured 2 Dec). | Grain 4 at CRF 14: 27 Mbit/s, 188 MB for the minute (no encoder can pack grain). | Grain 2.5 at CRF 17: 7.7 Mbit/s, 54.5 MB at 1080 x 1920: a master to upload, which the platform encodes again. |

## 3. The skeleton of a reel

| | The nine reels | Ours |
|---|---|---|
| Length | 15.6 to 22.7 s | 16 to 23 s |
| Scenes | 7 to 11 (R1: 9, R2: 8, R3: 9, R4: 11, R5: 10, R6: 9, R7: 7, R8: 11, R9: 7) | one for each sentence or clause |
| A scene | 52 frames at the median; half of them 40 to 72 | 40 to 75 frames; a list scene may run 120 |
| Voice | from frame 0; ends 0.2 to 0.9 s before the end card | the same |
| End card | still, 1.1 to 3.0 s | 2 s, still after its arrival |
| Joins | 47 hard cuts hidden in speed, 28 fast moves; also page scrolls (R5, R7), liquid wipes (R4), a slit wipe (R1) | the hidden cut for every join; a page scroll once it is in the kit |

### The framings change from scene to scene

Seen on R8's overview sheet (`reels/R8/sheets/overview_1.jpg`), one after the other in its first 12 seconds; no two
neighbours are framed alike. A film of ours takes a different one for each scene and never the same twice in a row
(film 1's first draft had a headline over a thing in every scene, and looked like a slide deck beside the reference).

| Framing | In R8 | In the kit |
|---|---|---|
| A stack on the left, small furniture above and under it, a large shape running off the other edge | scene 1 (frames 0 to 60) | `.t-stack` (left or right aligned), corner marks, `.sz-micro.sz-left`, `.sz-bars` |
| The thing above, its words under it, a small paragraph last | scene 2 (the eye) | a `.t-block` under the picture |
| The words in the middle, things round the edges and cut by the frame | scene 3 (the phones) | pictures placed partly outside 0 to 1080 |
| A short headline over one thing | scene 4 (the phone) | style test 2 |
| ONE small line dead centre, things flying past out of focus | scene 5 (the banknotes) | a single `.sz-head` of 60 to 90 px, blurred copies in the near layer |
| One word alone in a dark box | scene 6 | `.t-pillbox` |
| A card that holds the words and a picture | scene 7 | `.sz-card` with a `.t-stack` inside |

The type size changes with the framing: the hook's stressed line is set about twice as large as the centred single
line (R8, scenes 1 and 5: roughly 125 px against 60 px at 1080; a guess read off the overview sheet's widths, not
measured). Things may be cut by the frame; words never are.

## 4. The camera

One camera move for the whole picture, in three parts. In our source they are three attributes on the scene.

**In (the arrival).** The new picture is already moving on its first frame and settles on a long tail.
- A pull-back from 1.35 to 1.7 times down to 1 over 35 to 80 frames: `cubic-bezier(0, 0, 0.10, 1)` (R1, R5),
  `(0, 0, 0.15, 1)` (R4: -5.16, -3.30, -2.65, -2.27, -1.98 % a frame), `(0, 0, 0.20 to 0.35, 1)` (R7, R9).
- After a slide the subject starts about a tenth of the frame away and larger, and is in place after about 13 frames
  (R6); R4 carries on at -9.6 to -22.5 px a frame and eases out; R1 at -28.4, -14.8, -10.0, -6.9, -4.9, -3.2 px.
- Ours: `data-in="none 0 1.39 40 28"` (a pull-back from 1.39 over 40 frames, 28 px out of focus) or
  `data-in="down 0.10 1.25 40 28"` (a slide from a tenth of the height). The ease is `szIn` = `0,0,0.3,1`.

**Push (while the words are read).** As soon as the arrival has run out, the next move starts, within one frame.
- R6: 1.9 times in 59 frames on `cubic-bezier(0.20, 0, 0, 1)`: fastest after 8 frames, then a long settle.
  R5: 1.29 times over 31 frames on `(0, 0, 0.10, 1)`.
- Ours: `data-push="1.2 24 end-8 0.5 0.32"` (to 1.2 times between frame 24 and 8 before the end, about the point
  the eye is on). Keep it 1.1 to 1.3 in a short scene; 1.9 only in a scene that is built for it.

**Out (into the cut).** For its last 8 to 13 frames the picture speeds up, each frame 1.3 to 1.6 times the one before,
and the cut falls on the fastest frame.
- A pull-back: -0.28, -0.54, -0.88, -1.30, -1.86, -2.62, -3.82, -6.04 % a frame (R6); to 0.854 to 0.864 of its size
  in 12 to 13 frames on `cubic-bezier(0.80 to 0.85, 0, 1, 1)` (R7); -0.36 ... -6.84, -14.36 % (R4).
- A slide: -1.1, -2.3, -3.6, -5.5, -8.9, -11.2, -15.0, -21.6 px a frame, about 7% of the height (R6); a whip to the
  left of -1.1, -2.4, -3.8, -5.8, -8.1, -11.5, -16.2, -25.0, -57.0 px (R4); -1.35 ... -18.63 px, times 1.4 a frame (R1).
- Ours: `data-out="none 0 0.84 8 1.45"` (a pull-back to 0.84 in 8 frames, 1.45 times a frame), `data-out="down 0.075 1
  9 1.35"`, `data-out="left 0.12 1 9 1.4"`. The move ends on the scene's last frame, so that frame carries the
  largest step.

**The cut.** Hard, and the kind of move carries across it: a pull-back out into a pull-back in, a slide down into a
slide down, a whip left into a whip left. Four of R8's eight cuts land on an EMPTY frame (the ground alone), and the
new things then come in. Never cut from rest, and never change direction across a cut.

**Other joins, seen and measured, not yet in the kit:**
- a page scroll: one tall page scrolled a whole screen, 1209 px in 34 frames on `cubic-bezier(0.60, 0, 0.30, 1)`,
  peak 102 px a frame (R7); 1350 px in 14 to 18 frames on `(0.70, 0, 0.20, 1)` (R5); both with motion blur;
- a liquid wipe: black and white, hard-edged, covering 4, 13, 25, 43, 61, 76, 85, 91, 95, 97, 98, 99, 100 % of the
  frame over 13 frames, placed in the voice's two pauses (R4);
- an opening that pulls back and turns at once: the turn 4.09 degrees a frame falling by 0.925 each frame (R1).

## 5. Blur: two kinds, never mixed up

| | Focus (round) | Motion (a streak) |
|---|---|---|
| Where | a scene's first frames; shapes near the lens, all scene long | fast frames only: exits, scrolls, things that fly |
| Shape | even in every direction, flat shapes too | along the move only; an edge across the move stays sharp (R7: 8.8 to 10.1 px against 9.4 at rest) |
| Size | 19, 11, 7.6, 5, 3.2, 1.9, 0.8, 0.4, 0 px over a scene's first frames (R6); 12, 7, 4, 3, 2 (R7); 2 to 4 frames in R4 | half the frame's move: 4/8.6, 8/15.3, 12/24.7, 20/37.5, 28/55.9, 40/82.2, 48/101.6 px (R7's scroll); median 0.50 (R1), 0.52 (R7), 0.39 to 0.47 (R5); nothing to see under 5 px a frame |
| Which reels | R4 to R9 (R1 to R3 have none, or under 3 px: their arrivals are soft from the streak instead) | every reel but R6 (R2 and R3: about a third of the move) |
| Ours | `data-in`'s last number (28 px at 1080, clear in 9 frames); near the lens a real thing out of focus (`art/b/<name>.png`, made by `tools/art_finish.py`), not a blob; across a thing, focus that falls off to one end (`art/s/<name>_t.png`) | `<film motion-blur="180" blur-phase="-180" />`: MEASURED on our render at 0.50 to 0.57 of the move on every frame, the last frame before the cut included (`tools/streak.py`) |

**What the renderer's motion blur does and does not blur** (read in HyperFrames' own source,
`packages/core/src/runtime/captureMotionBlur/`, and measured, 2 Dec 2026):
- It blurs an element only if the element's OWN inline style changes at some time in the film (a GSAP tween on it),
  and then by its whole move on screen, its parents' moves included.
- It leaves out any moving box larger than half the frame that the page shows through (no opaque background, or a
  picture with transparency). The kit's camera boxes (`.sz-in`, `.sz-push`, `.sz-out`) and its layers are such
  boxes: a camera move alone blurs NOTHING. Film 2's first version had sharp whips for this reason.
- Of two moving elements, one inside the other, only the outer one is blurred, by its own move.
- So, in a scene:
  - the ground is an opaque paper picture with a move of its own (`data-move="-24 -40 0 end none"`; `0 0` on a still
    end card), and the pale loops are baked into it (a loop with transparency, larger than half the frame, would
    slide sharp through a whip);
  - every thing has a move of its own from the scene's first frame, on the PICTURE, not on a box round it
    (`data-turn`, `data-spring`, a slow `data-move`; `0 0 0 end none` for a thing that must not move, a phone's body);
  - a thing whose inside moves (a phone whose feed scrolls) is built of boxes side by side, never one inside the
    other: body, screen and island are three, so that the feed is blurred by its scroll;
  - a page that scrolls is ONE opaque box (its background the paper), so that its files, things and words streak
    together (scene 23 of film 2).
- A shadow that the element paints outside its own box is cut off in a straight edge when the element is blurred,
  unless the renderer can read its reach from a CSS shadow of the element or its first children. A shadow baked
  into the picture is inside the picture's box and is never cut.
- A wipe (`clip-path`) cuts off the element's own shadow: let a holder cast the shadow (`.t-pillbox` round
  `.t-pillbg`).
- Per-letter typing (`data-type`) loses its letters under the filter when the scene moves: uncover a typed line
  with `data-typeclip` instead.

## 6. Type

| Voice | Face (ours) | Use | Size at 720 | Colour |
|---|---|---|---|---|
| Heavy grotesque | Helvetica kind, bold (TeX Gyre Heros Bold), letter spacing -0.068 em | the stressed words | x-height about 22 px; a hero word up to 150 px tall | `#272727` to `#2b272e` |
| Light grotesque | the same family, regular, -0.078 em | the lead-in, on the line above | about 0.77 of the stressed line, one tone lighter | `#48454b` |
| Serif italic | Times New Roman Italic (TeX Gyre Termes Italic) | a quiet lead-in, a line that should sound like a magazine | big line about 38 px tall | near-black |
| Serif upright | Times (fit 0.87, the next face 0.66, R9) | a definition, a paragraph | | |
| White in a dark box | heavy grotesque, `#e6e5e5` on `#29292d` | the verdict of a scene, once or twice a film | box 72 to 93 px high | |
| Condensed capitals in a dark box | Helvetica Condensed Bold kind (fit 0.73, R1) | a label (R1: six of nine scenes) | cap height 46 px in a 61 px box | `#f5f5f5` on `#404040` |
| Small paragraph | grotesque, tight | 2 to 4 centred lines of real sentences | capitals 11 to 12 px | `#757073`, later lines `#989295` |
| Numerals | serif italic | 01, 02, 03 on steps | about 45 px | grey |

- **Our sizes at 1080** (film 2's second version; the first was a third larger and read as a poster): a lead line
  80 to 92 px, the stressed line 104 to 116 px with `.sz-lift` (a soft shadow just under it), a hero word or figure
  164 to 236 px, the small paragraph `.sz-para` 25 px (serif: 33 px), numerals 34 to 60 px. A line never wider than
  about 830 px of the 1080.
- **Two-level lines are the main device.** A lighter or smaller lead-in, then the stressed words heavier and larger
  on the next line. Never three sizes in one block, never a stressed word in the middle of a long line.
- **How a word comes in** (a new word every 4 to 10 frames, on the voice):
  - *pop* (R6): in its place at about half strength, full after 3 to 4 frames. Ours: `data-words="... pop"`.
  - *slide* / *rise* (R8, R9, R4): pale, soft and out of place (from 27 to 82 px to the right, or 19 to 40 px below),
    dark after 10 to 18 frames, each step 0.85 of the one before. Ours: `slide`, `rise`.
  - *fade and sharpen* in place over 10 to 16 frames from about a third of its strength (R7).
  - *flicker* for a stressed word: half, full, full, less, off, off, twice, then it stays (R4, five times). Ours:
    `flick`.
  - *typed on*, about one letter a frame (R6, R9; R4's script 0.75 a frame). Ours: `data-type`.
- **The verdict box** starts as a 2 px line and grows to the right behind its words over about 24 frames (R6), or
  in steps of 132, 66, 38, 23, 14, 9, 5, 2 px a frame (R1); in R9 it lands with a small spring (19 px over, then 5,
  then 3). Ours: `data-wipe`.
- **A word not yet said** may stand in pale grey and darken when it is spoken (R5, R8).
- **Small paragraphs** arrive a line every 2 to 7 frames, each line lighter than the last.
- **The faces changed over the year.** R2 (July) is set in Inter: bold capitals in Inter Display 700 at normal
  spacing (fit 0.95) under a medium lead-in at 0.76 of the size. R3's italic is a heavy, narrow display serif (nearest:
  DM Serif Display Italic, 0.76) and all its lettering is one violet grey `#5c5662`. From R5 on it is the tight
  Helvetica kind with Times, which is what the kit has.

## 7. The look

- **Ground:** off-white `#f2f2f2` (`#f1f1f1` to `#f4f4f4`) PAPER. Dark scenes are `#272727` (R4, R7). R3's ground
  is a faint lilac `#f4f2fc`. (Corrected 2 Dec 2026. This line read "flat, no grain (a flat patch varies by 0.0 to
  0.2 grey levels), no vignette": a small patch of a 720 px video is that flat, the whole ground is not. Looked at
  again at full size: R9's columns differ by 0.25 to 0.49 grey levels, with a soft mottle; R1 and R4 darken towards
  the corners; R1's ground carries the shadow of a window blind.)
- **Textures:** faint vertical lines 127 to 185 px apart and huge, very pale loops `#e5e5e5` behind everything (R9);
  grey ribbon loops with soft ends (R8); a fine halftone dot screen (dots 3.3 px apart, rows at 30 degrees) in the
  dark and mid-grey areas of R1 and R2 and over every frame of R4, fixed to the frame (it does not move or zoom
  with the camera). Ours, at 1080: `kit/textures/paper_light.jpg` and `paper_dark.jpg` (grain, mottle, lines 127 to
  185 px apart, fibres; made by `tools/textures.py`), `paper_l1` to `l6.jpg` (the same paper with a pale loop baked
  in, `tools/paper_loops.py`; `.t-flip` turns one over, which makes twelve), `light.png` (the fall-off of a light
  from the upper left, darkest 9% in the far corner), `dots.png` (the dot screen, 5 px apart at 30 degrees, 8.5%).
  A scene holds its paper in a layer of depth 0.6; light and dots lie over the whole film (`over="light dots"` on
  the film's tag).
- **Things:** real things, one a scene: photographs cut out and left in their own colour, real pages and footage
  inside phones, photoreal 3D props (grey or coloured). Often a large out-of-focus copy of the same thing sits in a
  corner (R1, R2, R5). Flat interface cards (a search bar, a player, a comment) are the ground's own colour, but
  carry the real app's coloured mark where there is one (R9's notification cards).
- **Colour, reel by reel** (looked at again on every reel's `sheets/overview_1.jpg`, 2 Dec 2026, after the user's
  correction; these are what the eye lands on, not shares of area):

  | Reel | What is in colour | What stays neutral |
  |---|---|---|
  | R1 | a pink anatomical brain (twice), pale blue nerve cells, an eye with a blue iris, a brown wooden picture frame, real brand marks on dark keys | emblem shapes, label boxes, the ground with window-blind shadows |
  | R2 | a cream and black alarm clock, a photographed man in his own colours, a gold coin with a large blurred copy | black hash signs, the grid, all lettering |
  | R3 | a colour photograph of the subject in EVERY scene (green, red, pink, yellow clothes), a real channel page, photo cards | lettering in one violet grey, a faint lilac ground |
  | R4 | dark green cards and gold lettering, cream marble statues, a BLACK scene with an hourglass of golden sand, a dark green road | paper, clips, silhouettes |
  | R5 | colour footage inside a phone (several clips, one after the other) | a grey capsule, a white ornate frame, black petals, all lettering |
  | R6 | their own profile page with its coloured thumbnails, three phones with bright blue, red, pink and green screens | a grey brain, nerve cells, pills, verdict boxes |
  | R7 | nothing: black and white photographs throughout | everything |
  | R8 | phone screens in red, pink and green; a red strike-through with a glow | a grey eye, banknotes, lettering |
  | R9 | a dark green phone body, a real profile grid in colour, notification cards with the app's coloured mark | lettering, a dark verdict box, a black and white album cover |

  So: neutral page, coloured subject. A film of ours that is grey from end to end is NOT in the style unless it is
  meant as R7 is. When a topic has real faces, pages or products, the references show them (photographs,
  screenshots); a generated stand-in is second best, and a grey prop third.
- **Out-of-focus shapes:** real things near the lens, in one or two corners, edges 16 to 70 px wide: banknotes
  (R8), a clock and a coin (R2), petals that turn 1.3 to 1.75 degrees a frame (R5), a second copy of the scene's
  own thing (R1, R2, R5). Where they are dark and plain (R6) they are still things (pills, cells), not circles.
  Ours: `art/b/<name>.png`, one or two a scene, of a thing the film already has.
- **Shadows:** long and soft, down and to the right: dark at the thing's foot, half gone 23 to 35 px out, gone by
  100 px (at 720). Ours: three layers baked into each thing's picture by `tools/art_finish.py` (for a thing 1000 px
  wide: 8/14 px off with a 9 px blur at 30%, 34/58 with 38 at 22%, 84/138 with 86 at 13%); for CSS cards the same
  in `.t-long` (about 850 px wide), `.t-long-m` (400), `.t-long-s` (270).
- **Photos and footage of real people** (R3, R7, R8): black and white in R7 and R8, in their own colour in R3 (where
  colour appears ONLY inside the photographs). The framings: a cut-out in front of or behind a dark band; a photo in
  a dark card with the head breaking out of its top; a cut-out on a dark slab that opens from a thin strip like a
  window; an instant-photo print held by two strips of tape; cards tilted 20 to 25 degrees with long soft shadows
  (dark at the edge, half gone 23 to 35 px out, gone by 100 px); strips that unroll; a real profile page kept pale
  and soft behind. In R3 a photo is swapped in place by hard cuts, 4 to 9 frames each, every swap with a click.
  Footage plays at 24 frames a second inside the 30 (R8).
- **Colour fringe:** red a little smaller, blue as much larger than green, about the frame's centre: 0.25 to 0.5%
  (R5), 0.3% (R3), 0.1 to 0.2% (R6, R8, R9); none in R1, R2, R4, R7. Ours: 0.10%, in `finish.py`.
- **The accents seen:** a red strike-through with a glow (R9), green cards inside a phone (R8), one dark green
  `#374139` and gold lettering `#d4cbad` to `#9e957b` (R4, the one reel with a second palette).

## 8. Furniture and devices (a catalogue; one or two a scene)

| Device | Seen in | In the kit |
|---|---|---|
| Barcode | R4, R6, R7, R8 | `.sz-bars[data-code]` |
| Hairline, drawn at a steady speed | R6, R9 | `.sz-hair`; an SVG line with `data-draw` |
| Dotted ring; a circle that draws itself in about 9 frames | R5, R8 | `.sz-ring`; an SVG circle with `data-draw` |
| Dot grid behind the subject | R2, R5 | `.sz-grid` |
| Bracket corners round a word | R5 | `.sz-brackets` |
| Dashed selection box with corner dots, and an arrow cursor that presses (shrinks to 0.7), drags and lets go (grows 1.19) | R5, R9 | `.sz-dash`, `.sz-dot`, an SVG arrow with `data-move` |
| Dotted path through three steps with 01, 02, 03 | R6 | a line with `data-draw`, `.t-num` (style test 2, scene 7) |
| Counter falling on a slow-fast-slow curve | R6 | `data-count` |
| A phone that buzzes, a pill that springs (17 px over, 11 under, 3, 2) | R8, R9 | `data-shake`; the spring is still to add |
| Tiny paragraph of real sentences | R1, R4, R6, R8, R9 | `.sz-micro` with `data-lines` |
| Photo flashes with a shutter sound | R3 | a `shutter` sound cue; the picture is still to add |

## 9. Sound, in short (the whole of it: `SOUND_GUIDE.md`)

- Mix -14.4 LUFS, true peak at most -1 dBTP; the voice alone about -14.5 LUFS; bed and effects 9 to 12 LU under it.
- Frame 0: a sub drop that blooms a quarter of a second in, with air.
- Every cut: a sub hit that starts to rise 2 to 3 frames before the cut and peaks 80 to 160 ms after it, with a soft
  band of air, and almost nothing between 250 Hz and 4 kHz.
- About a quarter of the words and things get a small sound.
- End card: the bed carries on, 6 to 9 dB up, to the last frame.
- **Standing user rule (4 Dec 2026):** Never reuse the same default `bed/warm` lo-fi loop across films, and never
  scatter irrelevant `tap`, `tick`, `knock`, `ding`, or `pop` SFX over text reveals or static objects. Give every new
  film an original, topic-matched instrumental score (e.g. local ComfyUI ACE-Step 1.5 XL audited via `earshot describe`
  + `timeline`) and strictly physically motivated real recorded foley synced to visible on-screen motion.

## 10. How the style changed (and what we take from when)

| Reels | Date | What marks them | We take |
|---|---|---|---|
| R1 to R3 | July 2025 | not smooth: R1 is 24 pictures a second in a 30 file (one frame in five a copy), R2 and R3 are 15 (every second frame a copy); condensed capitals in dark boxes (R1), Inter (R2); photographs in colour (R2, R3); a dot screen (R1, R2); a designed bed of hits; streaks, no focus blur; punch-ins (a cut to the same picture, closer) | the label box, the photo framings, the punch-in, the dot screen as an option. NOT the frame rate: ours is smooth on every frame, as R4 to R9 are |
| R4, R5 | late July, August | the richest props; gold and green (R4); the cursor and selection box, page scrolls with motion blur (R5); strong colour fringe | the cursor, the scroll, the flicker |
| R6 | September | the cleanest: no motion blur, no texture; verdict boxes; a sub hum with hits | the grey palette, the verdict box, the blur numbers |
| R7 | September | black and white only; a real beat; photo cards; the scroll | photo treatment, motion blur numbers |
| R8, R9 | November, December | words that slide and rise; a quiet bed with booms; music rising under the end card; spring landings | **the bar: our default** |

## 11. How we make one (the kit and its tools)

Everything is in this project: `kit/` (looks `sz.css`, motion `sz.js`, fonts), `tools/` (each says how it is called).

1. **Script** (`SCRIPT_GUIDE.md`): hook, turn, two to four beats, the line to keep, a close. Every beat names a
   thing. Written to `<film>/script.json`.
2. **Voice** (`tools/voice.py`): each line spoken and every word timed. It reports the pace.
3. **Things** (`tools/art.py`): 3D objects in their own colours as cut-outs (Codex pictures, free on the user's
   ChatGPT login); then `tools/art_finish.py <film>`: each with its long shadow baked in (`art/s/`), a copy whose
   focus falls off to one end (`art/s/<name>_t.png`; `art/finish.json` says which end), a copy out of focus for the
   corners (`art/b/`), and the sizes (`art/s/art.css`, which the build adds).
4. **Scenes** (`<film>/src/film.html`; film 2's is the pattern): one `<section>` a sentence, timed from the voice
   attributes, a sound on the things that land (`data-sfx`). Every scene: its paper in a layer of depth 0.6, its
   things with a move of their own, one or two things out of focus in a layer of depth 2 (part 5).
5. **Build and check** (`tools/hf_build.py`, `tools/hf_check.py`, a snapshot of every scene, looked at).
6. **Sound** (`tools/mix.py`): voice, bed, a hit on every cut, the small sounds; mastered and measured.
7. **Render and finish** (HyperFrames 0.9.88 with motion blur; a one-second test first, `render --start A --end B`,
   with `streak.py` on it; `tools/finish.py --fringe 0.10 --grain 2.5 --soften 0.45 --ground 242 --crf 17`: a fine
   grain, the hard digital edge off, the colour fringe, the ground lifted to the references' level, a file of about
   55 MB a minute, the sound).
8. **Measure against the references** with the same tools they were measured with: `measure.py` (the joins),
   `streak.py` (motion blur), `palette.py` (space and colour), `fringe.py`, `sound_report.py`, earshot's `timeline`.

## 12. Before a film goes out

- No two frames equal before the end card; the end card still (`holds.py`).
- Every exit speeds up into its cut and every arrival is out of focus (`measure.py`, join sheets looked at).
- Streak 0.4 to 0.7 of the move on the fast frames (`streak.py`), measured on a CAMERA move (the last frames
  before a cut), with the ground in the box: a streak on a word alone proves nothing about the whip (part 5).
- The build's first line says `data-motion-blur="on"`. (2 Dec 2026: a header comment that quoted the film's tag was
  read as the tag, and a film was built without its motion blur; `hf_build.py` now skips comments and prints the
  setting.)
- No shadow ends in a straight edge: HyperFrames' motion blur cuts a MOVING element off at its own box. Things carry
  their shadow inside their picture (`art/s/`), and the move is on the picture (part 5). (Film 1 used the kit's
  `.sz-room`, room for a CSS shadow inside a box: still there for a thing without a baked shadow.)
- One frame at full size beside a reference's frame at full size: the ground is paper, no corner holds a plain
  blob, every thing has a long shadow, the type is no larger than theirs (part 2, *What a first version missed*).
- On a sheet of every join of the FINISHED file (two frames before, two after): the subject is in the picture on the
  first frame after each cut, never bare paper (part 2, *What the second version still missed*).
- The ground measures 238 to 242 (`finish.py --ground 242` prints what it found and what it did).
- No two scenes in a row with the same framing (part 3).
- Ground at least 60% of the frame, colour under 2% unless a picture needs it (`palette.py`).
- Words within 2 frames of the voice; nothing readable for less than half a second.
- Mix -14.2 to -14.6 LUFS, peak at most -1 dBTP, voice 9 to 12 LU over the bed, a sound within a frame of every cut.
- Nothing of a reference in it: no word, picture, logo, sound or name of theirs.
- A person watches it with sound, on a phone.

## 13. Not known, or not yet done

- The exact faces: Helvetica Neue or a display grotesque such as Inter Display; Times or a Garamond in R7. A 720 px
  video cannot settle it. Ours are free faces in the same moulds.
- Whether the colour fringe and the dot screen are put on by hand or come from an export step.
- In the kit since 2 Dec 2026 (film 2): the page scroll (`data-move` with `szScroll`), the punch-in (`data-punch`;
  film 2's second version uses none), the spring landing (`data-spring`), the halftone screen and the light's
  fall-off (`over="light dots"`), the paper ground.
- Not in the kit yet: the liquid wipe, photo cards and photo swaps, a window blind's shadow on the ground (R1). Each
  is measured (the numbers are above and in the breakdowns) and is added to the kit when a film needs it.