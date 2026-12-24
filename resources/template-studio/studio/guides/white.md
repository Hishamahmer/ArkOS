# The look: light paper, real things, a voice that leads

A calm voice says short sentences. For each of them a different real thing stands on light paper: large, in its own colours, with a long soft shadow. The key words appear exactly as they are said. The picture never rests and whips from one scene into the next.

`study/STYLE_GUIDE.md` holds the measurements behind this (parts 2, 3, 5 and 6 matter most) and `study/SCRIPT_GUIDE.md` the writing. Where they name scripts such as `tools/voice.py`, `tools/art.py` or `tools/mix.py`, use the studio's tools.

**Before you plan, run `./studio.cmd example`.** It lists 68 finished scenes of this style. Open at least six that are close to what you have in mind (`./studio.cmd example monetize-chaos 23`): each shows its source and eight of its frames. `monetize-chaos` and `ai-money-chain` are the level. `cut-the-rest` is older and grey; take its framings, not its colour.

## 1. The script → `film/script.json`, then `voice`

```json
{"voice": "am_michael", "speed": 0.85, "pause": 0.42,
 "lines": [
  {"id": "hook", "text": "You don't need more hours."},
  {"id": "turn", "text": "You need fewer tabs.", "pause": 0.5},
  {"id": "body1", "text": "Every open tab is a promise you haven't kept."}
 ]}
```

- **Shape:** a hook that turns over something the viewer believes, the turn, two to four beats that each name something you can show, one line to keep, a close. After it comes a still end card without voice.
- **Length:** 36 to 50 words make 17 to 23 seconds, about 85 make 35, about 145 make a minute. If the creator asked for a length, write to it.
- **Pace:** 130 to 150 words a minute over the whole. `voice` prints it. `speed` 0.85 with pauses of 0.42 s gives that with most voices; too fast means fewer words or longer pauses, never a faster voice.
- One sentence or clause of 3 to 7 words is one scene. A longer sentence is cut at the word where its second thing appears.
- Write numbers as they are spoken ("two hundred billion"), and show them as figures.
- `voices` lists the free voices. Choose one that fits the brief. If the creator supplied a recording, set `"recording": "inputs/…"` and write the lines exactly as they are spoken in it.

`voice` writes every word's frame into `film/voice/lines.json`. The whole film hangs on these times, so finish the script before you build.

## 2. The pictures → `film/art/art.json`, then `art`

```json
{"styles": {"object": "Photoreal studio product photograph in rich, natural, slightly muted colours; soft light from the upper left; crisp real material with small signs of use; seen three-quarters from slightly above."},
 "pictures": [
  {"name": "alarm-clock", "kind": "object", "prompt": "A vintage twin-bell alarm clock in deep brick-red enamel, brass bells, a cream dial without numbers."},
  {"name": "office-door", "kind": "object", "shape": "2:3", "prompt": "A heavy oak office door in its frame, half open, brass handle, seen from slightly to the left."}
 ],
 "tilt": {"alarm-clock": "down-right"}}
```

- Plan about one picture for every two seconds of film. Most scenes have one of their own; a few come back later, or stand out of focus near the lens.
- Name material, colour, age and view. "A clock" gives a stock icon; "a chipped brass ship's clock" gives a thing. Choose things with colour: only the page and the lettering are neutral.
- Ask for no words, numbers or logos in a picture. Everything readable is set in the page.
- `art` makes what is missing (about half a minute each, several at once), cuts it out and puts all of them on `film/art/board.jpg`. Open the board. A thing that is cropped, deformed or looks like plastic is made again: change its prompt, then `art --again alarm-clock`.
- `"gaps": true` for a net, a lattice, spokes or loose hair, so that the ground between the parts goes too; `"gaps": false` if a small bright green detail disappears.
- The creator's own pictures and logo are in `inputs/`. A picture that exists already is named with `"src": "inputs/product.png"` in place of a prompt: `art` cuts it out where that is needed and gives it its shadow the same way.

For each picture you get, under `assets/art/` in the page:
`s/<name>.png` with its long shadow (use this one) · `s/<name>_t.png` the same with one end out of focus (only for names in `tilt`) · `b/<name>.png` out of focus, for the plane near the lens · `<name>.png` the bare cut-out.

## 3. The page → `film/src/film.html`, then `build`

The file is one `<film>` tag, one `<style>` with your own looks, and one `<section>` for each scene. The builder adds the kit, the fonts and the times. This is a whole scene, with everything a scene needs:

```html
<film motion-blur="180" blur-phase="-180" lead="3" over="light dots" />
<style>
  .t-block { position: absolute; left: 0; width: 1080px; text-align: center; }
  .t-stack { position: absolute; }
  .t-stack .sz-head, .t-stack .sz-hero, .t-stack .sz-para { text-align: left; }
  .t-shape { position: absolute; max-width: none; }
  .t-flip { position: absolute; inset: 0; transform: scaleX(-1); }
  .t-long { box-shadow: 7px 12px 9px rgba(24,24,26,.20), 29px 50px 33px rgba(24,24,26,.15), 72px 118px 74px rgba(24,24,26,.10); }
</style>

<!-- 2 TURN "You need fewer tabs." What is seen, what moves, how it joins. -->
<section id="s2" class="sz-scene" data-from="@turn" data-in="left 0.13 1.18 32 28" data-push="1.08 12 end-9 0.4 0.5" data-out="up 0.08 1 10 1.36">
  <div class="sz-in"><div class="sz-push"><div class="sz-out">
    <div class="sz-layer" data-depth="0.6">
      <img class="sz-paperimg" src="assets/kit/textures/paper_l2.jpg" data-move="20 -36 0 end none" data-layout-ignore alt="" />
    </div>
    <div class="sz-layer" data-depth="1">
      <div class="sz-abs" style="left: 470px; top: 800px; width: 760px;" data-layout-ignore>
        <img id="s2-door" class="sz-obj o-office-door" src="assets/art/s/office-door.png" data-turn="7 0 40" alt="" />
      </div>
      <div class="t-stack" style="left: 110px; top: 420px;">
        <p id="s2-l1" class="sz-head" style="font-size: 86px;" data-words="@turn:0-2 pop">You need</p>
        <p id="s2-l2" class="sz-hero sz-lift" style="font-size: 190px; margin-top: 6px;" data-words="@turn:2-4 rise">fewer tabs.</p>
      </div>
    </div>
    <div class="sz-layer" data-depth="2">
      <img class="t-shape" src="assets/art/b/alarm-clock.png" style="left: -230px; top: 1430px; width: 560px;" data-move="-30 40 0 end none" data-layout-ignore alt="" />
    </div>
  </div></div></div>
</section>
```

**When things happen.** Times are frames, 30 a second, counted from the scene's first frame, or words: `@turn` is the first word of that line, `@turn:2` its third word (counting starts at 0), `end` the scene's last frame; each takes `+4` or `-9`. The first scene starts with `data-from="0"`. A scene ends where the next begins. The end card is `data-from="end+12" data-len="60"`.

**Words.** `data-words="@turn:2-4 rise"` shows words 2 and 3 of the line, each on the frame it is said. The element must hold exactly as many words as the range. Kinds: `pop` (in place), `rise`, `slide`, `flick` (for one stressed word). Small print comes line by line: `<p class="sz-para" data-lines="@turn:1 6"><span class="sz-l">…</span><span class="sz-l">…</span></p>`.

**Movement.** `data-turn="7 0 40"` (from 7° to 0 in 40 frames) · `data-move="-40 0 10 50 szSwing"` (that many px, from frame 10 to 50) · `data-spring="12 0 140 16"` (lands from 140 px below at frame 12) · `data-pop="10 12"` · `data-grow="20 14"` (a bar grows from its foot; add `x` for from the left) · `data-wipe="20 24"` · `data-draw="10 12"` (an SVG line with `pathLength="1"`) · `data-count="0 103 @fact:2 @fact:3-2"`, with `data-comma` for 2,500 · `data-typeclip="8 30 20"` (typed on) · `data-shake="20 14 8 6"` · `data-fade="7 7"`. `move`, `spring` and `shake` all shift an element: use one of them per element, and put a second one on a box around it.

**More than attributes can do** (a dial that swings, blocks that light up, a phone that turns in space) goes into one script at the end of the file. It adds to the film's own timeline; never use timers, random numbers or CSS animations:

```html
<script>
  document.addEventListener("DOMContentLoaded", function () {
    var tl = window.__timelines.main, F = function (n) { return n / 30; };
    var at = function (id, f) { return parseFloat(document.getElementById(id).getAttribute("data-start")) + F(f); };
    tl.fromTo("#s6-needle", { rotation: -60 }, { rotation: 48, duration: F(26), ease: "szIn", immediateRender: false }, at("s6", 10));
  });
</script>
```

**Joins.** The way out and the next way in carry one movement across the cut:

| Leaves | Arrives |
|---|---|
| `data-out="left 0.13 1 10 1.38"` | `data-in="left 0.13 1.18 32 28"` |
| `data-out="right 0.13 1 10 1.38"` | `data-in="right 0.13 1.18 32 28"` |
| `data-out="up 0.08 1 10 1.36"` | `data-in="up 0.09 1.2 32 28"` |
| `data-out="down 0.08 1 10 1.36"` | `data-in="down 0.09 1.2 32 28"` |
| `data-out="none 0 0.84 8 1.45"` | `data-in="none 0 1.39 40 28"` |

Change the direction from cut to cut. The first scene arrives with `data-in="none 0 1.26 30 0"`: no blur, because its first frame is the cover. `data-push` runs from about frame 12 to `end-9`, towards the thing the words are about.

**What the page must have, or it looks cheap:**

1. **Paper in every scene**, in the 0.6 layer, with its own `data-move`: `paper_l1` to `paper_l6`, `paper_light`, for a dark scene `paper_dark` with `class="sz-scene sz-dark"`. Never the same one twice in a row; `t-flip` turns one over.
2. **Three planes:** paper behind, the thing with its words, something out of focus near the lens (`b/…`, 480 to 700 px wide, half outside the frame, away from the words).
3. **The thing is there when the cut lands.** Give it a `data-turn` or a `data-move` from frame 0, not a fade. What the words bring is added to it.
4. **Every thing moves by itself**, on the `<img>`, not on a box around it. Only then does the renderer give it real motion blur. For a thing that must stand still, write `data-move="0 0 0 end none"`.
5. **Large.** The thing is 560 to 1000 px wide, often cut by an edge. Two or three things of different size beat one in the middle.
6. **Type has two voices:** a lead-in (`sz-head`, 68 to 92 px, or `sz-head sz-it` for the italic serif) and the stressed words (`<b class="sz-lift">` at 104 to 116 px, or one `sz-hero` word at 164 to 236 px). No line wider than 860 px. A small paragraph `sz-para` under the subject, real sentences, where there is room.
7. **Never the same framing twice in a row:** a stack at the left with the thing running off the right edge; the words in the middle with things around them; the thing above and its words below; one small line alone in the centre with things flying past; a card or a page that holds the words; a verdict in a dark box; a figure that counts up as the hero.
8. **One accent colour**, from the brand kit or the subject, for the one thing that matters (a ring, a strike, a label, a bar). Lettering stays near-black.
9. A box or card gets `t-long`, so that its shadow matches the things.

**A scene can be a thing, or a mechanism.** At least every third scene should do something a photograph can't, built in the page from HTML and SVG: a phone whose feed scrolls past; a chart that grows on the numbers; a ring that fills to a share; a receipt or an invoice that slides out of its folder; a stamp that lands with a jolt; a tall page scrolled a whole screen; a belt that carries the things through; a search bar being typed into; cards that fan out; a scale that tips; a map of nodes that connect; a selection box dragged by a cursor; a wall of tickets drifting diagonally; a meter whose needle swings; a line that strikes out what is wrong. The examples have most of these. Give each film some of its own.

**The end card** arrives and then stands still: the line to keep or the creator's name, logo and call to action, one small line under it, paper and near object with `data-move="0 0 0 end none"`, no `data-out`.

`build` prints the scenes with their frames, and what is wrong with the page: text that runs out, things that cover words, spans without picture. Then `look` for a still of each scene and `look --scene 3` for eight moments of one. Build and look scene by scene; don't write the whole film blind.

## 4. The sound → `film/sound/sound.json`

```json
{"score": {"mood": "editorial", "sections": [{"from": 0, "energy": 0.3}, {"from": "@turn", "energy": 0.55}, {"from": "@close", "energy": 0.4}]},
 "foley": [{"at": "@body2:3", "sound": "stamp/press", "level": -13}, {"at": "@body3", "sound": "page/turn", "level": -18}],
 "rooms": []}
```

- The score is written for this film's length, cuts and turns. `sounds moods` describes the moods. Choose by what the film feels like, and let the energy follow the argument.
- Every cut gets its low, soft hit by itself. `data-cut="boom"` on the two or three scenes that matter most, `data-cut="none"` where it should stay quiet.
- `foley`: 4 to 10 real sounds for what is seen to happen, on the frame it happens. `sounds stamp` searches; use a name exactly as it is listed. Don't put `data-sfx="pop"`, `"tick"` or `"chime"` on words: the older examples do, and it was rejected.

## 5. Before you stop

Run `draft`, open every sheet, and answer honestly:

- In the pairs with the reference: is mine as full, as large, as rich in material and colour? Does every third frame show something worth stopping for?
- In the cuts: is the first frame after each one already the next subject? Do both sides blur in the same direction?
- Does every picture say what the voice says at that moment? Is every word spelled right, inside the frame, and there when it is said?
- Are there two scenes that could be swapped without anyone noticing? Then one of them has no idea of its own.
- Is there a moment to remember? If not, make one.
