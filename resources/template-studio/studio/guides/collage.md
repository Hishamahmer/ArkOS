# The look: a story told with cut-outs, by hand

A narrator tells a true story in short sentences. Full-frame photographs and sheets of pale paper take turns. People and things are cut out like stickers and are slammed, thrown or pushed onto the page, often by a real hand. A marker rings the word that matters. The whole looks printed (a dot screen, a dark rounded edge, dust, a lamp that flickers) and moves in steps, 15 pictures a second. Something new happens every few frames.

`study/STYLE_GUIDE.md` holds the measurements behind this.

**Before you plan, run `./studio.cmd example`.** It lists the 25 scenes of `marvel-vs-dc`. Open at least six that are close to what you have in mind (`./studio.cmd example marvel-vs-dc 9`): each shows its source and eight of its frames. Scenes marked "a living shot" lie over filmed footage. You build such a moment from a photograph with cut-outs that move in it, as in the first scene of part 3. The example's own classes start with `c-`; the kit gives you the same things ready made, starting with `k-` (part 3).

## 1. The story → `film/script.json`, then `voice`

```json
{"voice": "bm_george", "speed": 0.86, "pause": 0.4,
 "lines": [
  {"id": "leave", "text": "In 1921, he left his office for good."},
  {"id": "plan", "text": "All he had was a pile of plans."},
  {"id": "bank", "text": "Every bank said no."}
 ]}
```

- **Shape:** the hook says how something small started something large. Then who, when and what they wanted; what went wrong; the meeting or the slight; the turn; what came of it. The last line says the hook again, and now it means more. After it a still end card without voice.
- **It is true.** Every name, date, place and number has a source that you opened, with its link in `film/sources.md`. A legend is told as one ("as the story goes"). Words in a speech bubble were really said or written, or the bubble holds only "!" or "?!".
- **Length:** 60 to 75 words make half a minute, about 145 a minute. `speed` 0.86 with pauses of 0.4 s reads at 125 to 150 words a minute; `voice` prints it.
- One clause of 3 to 7 words is one scene, 2.2 seconds on average, none longer than 4. Cut a longer sentence at the word where its second picture begins.

`voice` writes every word's frame into `film/voice/lines.json`. The whole film hangs on these times, so finish the script before you build.

**Which time is it?** An old story gets aged photographs, cream paper and one saturated thing in a grey world. A story of today gets photographs in full natural colour, clean drafting paper and a colour for each part of the story. Never put sepia on the present.

## 2. The pictures → `film/art/art.json`, then `art`

```json
{"styles": {
  "photo": "An archive photograph from the early 1920s as printed in an old magazine: sepia, fine print dots, a soft lens, worn at the edges.",
  "thing": "Photographed alone from slightly above, soft light from the upper left, real material with signs of use, natural colour."},
 "pictures": [
  {"name": "street", "kind": "photo", "key": "photo", "zoom": 1.07, "prompt": "A city street in front of a tall stone bank, two parked cars, mist, seen from the pavement. Nobody near the camera."},
  {"name": "walker", "kind": "thing", "prompt": "A man in a brown suit and hat of 1921, the whole figure, walking to the right with a roll of plans in his hand. Seen from the side and a little from behind, his face turned away.", "poses": ["the right foot far forward", "passing, the weight on the right foot", "the left foot far forward", "passing, the weight on the left foot"]},
  {"name": "stamp", "kind": "thing", "outline": 0, "cut_by_edge": true, "prompt": "A man's hand holding a wooden rubber stamp, a white cuff and a dark suit sleeve that leaves the picture at the bottom.", "poses": ["the stamp raised and tilted", "the stamp pressed flat"]},
  {"name": "marker", "kind": "thing", "outline": 0, "cut_by_edge": true, "prompt": "A hand holding a yellow felt marker, its tip at the upper left, the wrist leaving the picture at the lower right."},
  {"name": "plans", "kind": "thing", "prompt": "A high pile of old building plans and folders with faded red covers."}
 ]}
```

- `"key": "photo"` makes a whole photograph that fills the frame: `assets/art/p/street.jpg`. Everything else is cut out and gets a thin cream edge and a short shadow: `assets/art/s/plans.png`; `b/plans.png` is the same out of focus. `"outline": 0` leaves the edge away, which is right for hands.
- `"poses"` asks for several moments of one subject on one sheet and splits it: `s/walker-1.png` to `-4`, all on one canvas with the feet on one line. Four moments are a walk; two are a hand that stamps, an open hand and a fist, a door shut and open.
- `"cut_by_edge": true` for an arm or a pole that runs out of the picture. `"gaps": true` for a lattice, a net, spokes or loose hair, so that the ground between the parts goes too; `"gaps": false` if a small bright green detail disappears.
- For a minute plan 25 to 30 pictures: five to eight photographs, at least one figure that walks, at least two hands at work, the rest things and papers. For half a minute, half of that.
- **People are seen from behind, from far off, or only as hands.** No made-up face of a real person, no company's logo, no costume or figure that somebody owns. Say who it is in type.
- Nothing readable inside a picture. All words are set in the page. A front page or a cover that you made up never carries the name of a real paper.
- Say how a thing lies, or it becomes something else: "a thick bundle of banknotes held by a paper band", because loose notes in a hand look like playing cards.
- A person in dark clothes needs a bright place behind them: a lit doorway, a window, mist, a pale wall. Ask for it in the photograph's prompt. Dark on dark can't be read on a phone.
- Open `film/art/board.jpg`. Six fingers, a walker who changes clothes between moments, a coloured rim, a thing that is cropped: change the prompt, then `art --again walker`.

## 3. The page → `film/src/film.html`, then `build`

The file is one `<film>` tag, a `<style>` with your own looks if you need any, and one `<section>` for each scene. The builder adds the kit, the fonts and the times. Two whole scenes that work as they stand:

```html
<film lead="3" over="edge halftone" flicker="0.045" dust="0.3" />

<!-- 1 LEAVE "In 1921, he left his office for good." A photograph, and he walks through it. -->
<section id="s1" class="sz-scene" data-from="0" data-in="none 0 1.12 16 0" data-push="1.09 0 end 0.6 0.5" data-out="left 0.6 1 6 1.5 14">
  <div class="sz-in"><div class="sz-push"><div class="sz-out">
    <div class="sz-layer" data-depth="0.7"><img class="k-photo" src="assets/art/p/street.jpg" data-move="24 -24 0 end none" alt="" /></div>
    <div class="sz-layer">
      <div class="k-type k-white" style="top: 250px; font-size: 330px;" data-count="1900 1921 0 @leave:2">1921</div>
      <div class="k-at" style="left: -40px; top: 620px;" data-move="520 0 0 end none"><div class="k-poses" style="width: 760px;" data-cycle="0 6">
        <img class="sz-obj o-walker-1" src="assets/art/s/walker-1.png" alt="" /><img class="sz-obj o-walker-2" src="assets/art/s/walker-2.png" alt="" />
        <img class="sz-obj o-walker-3" src="assets/art/s/walker-3.png" alt="" /><img class="sz-obj o-walker-4" src="assets/art/s/walker-4.png" alt="" />
      </div></div>
      <div class="k-shade-b"></div>
      <div class="k-cap k-white k-left" style="left: 100px; top: 1392px;" data-words="@leave:2-6 pop" data-until="@leave:6">he left his office</div>
      <div class="k-cap k-white k-big" style="top: 1360px;" data-words="@leave:6-8 pop">for good.</div>
    </div>
  </div></div></div>
</section>

<!-- 3 BANK "Every bank said no." A hand brings the stamp down on the word. -->
<section id="s3" class="sz-scene" data-from="@bank" data-in="none 0 1.08 10 8" data-push="1.06 0 end 0.5 0.45" data-jolt="@bank:3 22 12" data-cut="boom">
  <div class="sz-in"><div class="sz-push"><div class="sz-out">
    <div class="sz-layer" data-depth="0.6"><div class="k-ground k-cream" data-move="22 -20 0 end none"></div></div>
    <div class="sz-layer">
      <div class="k-sheet" style="left: 120px; top: 260px; width: 840px; height: 1240px; transform: rotate(-3deg);"></div>
      <div class="k-cap" style="top: 380px; font-size: 100px;" data-words="@bank:0-3 pop">Every bank said</div>
      <div class="k-box k-red" style="left: 330px; top: 700px; font-size: 300px; transform: rotate(-7deg);" data-show="@bank:3">NO</div>
      <div class="k-at" style="left: 190px; top: 760px; width: 960px;" data-spring="@bank:3-10 420 700 9"><div class="k-at" style="left: 0; top: 0; width: 960px;" data-move="420 1300 @bank:3+7 @bank:3+18 power2.in">
        <div class="k-poses" style="width: 960px;">
          <img class="sz-obj o-stamp-1" src="assets/art/s/stamp-1.png" data-until="@bank:3" alt="" />
          <img class="sz-obj o-stamp-2" src="assets/art/s/stamp-2.png" data-show="@bank:3" data-until="@bank:3+5" alt="" />
          <img class="sz-obj o-stamp-1" src="assets/art/s/stamp-1.png" data-show="@bank:3+5" alt="" />
        </div>
      </div></div>
    </div>
  </div></div></div>
</section>
```

A hand that rings a word: the line and the hand lie in the same layer, both placed with `left` and `top`. The last two numbers of `data-follow` are where the pen's tip is in the hand's picture:

```html
<svg class="k-draw" style="left: 560px; top: 1372px; width: 460px; height: 200px;" viewBox="0 0 460 200"><path id="s2-ring" d="M 416 64 C 368 2, 90 -8, 30 74 C -12 142, 120 200, 252 188 C 392 174, 492 122, 404 44" pathLength="1" data-draw="@plan:7+4 9" /></svg>
<div class="k-at" style="left: 0; top: 0;" data-spring="@plan:7-6 520 800 9"><div class="k-at" data-move="600 1000 @plan:7+16 @plan:7+26 power2.in"><img class="k-at" src="assets/art/s/marker.png" style="left: 0; top: 0; width: 620px;" data-follow="s2-ring @plan:7+4 9 74 93" alt="" /></div></div>
```

**The kit's parts.** Place each with `left`, `top` and, where it needs one, `width`:

| For | Classes |
|---|---|
| ground (one in every paper scene, in the 0.6 layer) | `k-ground` with `k-cream` (old paper), `k-draft` or `k-draft k-2` (drafting paper of today), `k-dark`, `k-black`. A pencil drawing lies on it with `k-pencil` |
| photograph | `k-photo`; `k-soft` puts it out of focus and darker, as a ground for things; `k-shade-b`, `k-shade-t` darken the bottom or top where words lie; `k-window` leaves a rounded window in black |
| things | `<div class="k-at" style="left:…; top:…; width:…"><img class="sz-obj o-plans" src="assets/art/s/plans.png" alt="" /></div>`; `k-near` softens what is near the lens; `k-poses` holds the moments of one subject |
| words | `k-cap` (plain; `k-mid`, `k-big`), `k-type` (typewriter: years, the last line), `k-cond` (narrow capitals, for today), `k-hand` (written by hand), with `k-white` on a photograph, `k-pale` for the lead-in, `k-left` to place it by its left edge |
| labels | `k-tag`, `k-label`, `k-marker` (written on a yellow stripe), `k-box` with `k-red`, `k-blue`, `k-yellow`, `k-copper` or `k-paper` (and `k-now` for the square one of today), `k-bubble` |
| paper and pen | `k-sheet` (lined), `k-strip`, `k-tape`, `k-draw` around an SVG (yellow marker; a path with `k-ink`, `k-redink` or `k-chalk` is another pen) |

**When things happen.** Times are frames, 30 a second, counted from the scene's first frame, or words: `@bank` is the first word of that line, `@bank:3` its fourth (counting starts at 0), `end` the scene's last frame; each takes `+4` or `-9`. The first scene starts with `data-from="0"`, the end card with `data-from="end+12" data-len="60"`. A scene ends where the next begins.

**What things do:**

| Attribute | What it does |
|---|---|
| `data-slam="@bank:3 1.8 4 -7"` | comes down onto the page: from 1.8 times its size, in 4 frames, turned -7° |
| `data-stick="12 -6"` | is stuck on at frame 12: there at once, a little too large, settled in 8 frames |
| `data-toss="8 14 380 560 600 200"` | is thrown at frame 8, for 14 frames, 380 right and 560 down, along an arc 600 high, turning 200° |
| `data-spring="8 0 820 12"` | pushed in from 820 px below, with a small spring |
| `data-show="20"`, `data-until="34"` | simply there from a frame on, or gone from it |
| `data-cycle="0 6"` | shows its children one after the other, 6 frames each: a walk, a flapping flag |
| `data-move="520 0 0 end none"` | 520 px to the right from frame 0 to the end, steadily. Sideways first, then down |
| `data-zoom="1 1.12"` | grows faster than the scene does: it is nearer |
| `data-boil="2 0.4 4"` | sits a hair elsewhere every 4 frames, like paper moved by hand |
| `data-turn`, `data-shake`, `data-wipe="20 10"`, `data-draw="10 9"`, `data-count="1900 1921 0 26"`, `data-type="8 1"` | turns into place, shakes, is uncovered from the left, draws itself, counts, is typed |
| on the scene: `data-jolt="@bank:3 22 12"`, `data-bump="@bank:3"` | the whole picture takes the blow; it is out of focus for an instant |

`slam`, `stick`, `toss`, `spring`, `move`, `boil`, `zoom` and `follow` move the element itself. Use one of them per element and put a second on a box around it, as the stamp does.

**Words** come on the frame they are said, one to four at a time: `data-words="@bank:0-3 pop"`. The element holds exactly as many words as the range. `data-until` takes a phrase away when the next one stands in its place. The word that matters is half as large again, or in a box, or ringed.

**Joins.** Most scenes change with a hard cut onto a picture that is already moving: no `data-out`, and `data-in="none 0 1.08 10 8"` on the next. Every fourth or fifth is a whip that goes on across the cut: `data-out="left 0.6 1 6 1.5 14"`, then `data-in="left 0.5 1.06 10 16"` (or `up` to `up`, `down` to `down`). Once or twice a sheet of paper comes up over the scene instead. Every scene has a steady `data-push`, from `1.05` on paper to `1.16` on a photograph.

**What a scene must have, or it looks cheap:**

1. **Size.** The main thing is at least half the frame wide; a walking figure is two thirds of its height; a hand with its sleeve fills the lower half. Things overlap and are cut by the edge.
2. **A photograph that lives.** A still photograph with a slow push is the fault this style was sent back for. Put somebody through it (`k-poses` in a `data-move`), a hand into it, something near the lens in front of it, smoke or birds as a cut-out that drifts across. Its near things move faster than its far ones.
3. **An event every 8 to 12 frames:** a word, then a thing that lands, then a ring, a label, a jolt. Write down for each scene what happens at which word.
4. **A hand at work** in at least every fifth scene: it stamps, pushes a thing in, takes it away, rings a word, tears a sheet, slaps a label over another. Its arm always runs out of the frame.
5. **The first thing is in the picture on the first frame after the cut**, already moving.
6. **Paper with depth:** a ground, a pencil drawing or a sheet on it, the thing, and something out of focus near the lens (`b/…` or `k-near`).
7. **Each device once, or for a reason twice:** the counting year, the window in black, the sheet that comes up, two piles that meet, cards that are dealt, a cover struck out, a line of figures that argue, a map with a string from pin to pin, a letter that is crushed and thrown, a row of front pages running past, the red box for the last words.
8. Words stay out of the top 230 px, the lowest 320 px and 70 px at the sides. Dark on anything light, white on photographs, never light on light. They don't lie across walking legs, and no edge of a thing runs behind them.
9. **Whoever and whatever is named is seen, on that word.** "He invites scrap dealers" shows the dealers arriving, not an envelope. A question is asked with the thing it is about: "Did he sell it twice?" needs the tower and two receipts, not two blank sheets.
10. **New pictures to the end.** No picture carries more than two scenes, and what lies near the lens is another thing each time, one that can be recognised although it is soft: the brim of a hat, a lamp, a shoulder.
11. **Nobody stands still for longer than a second.** Change the moment, let a hand in, or let something pass.
12. **A thing is whole, or cut by one edge.** Cropped on both sides it looks like a mistake.

Yellow words on red with a pale rim are the reference's own sign for one of its two companies: don't use them for yours. A counting year stops on a year that belongs to the story and starts at most twenty years from it.

For a story of today use `<film lead="3" over="edge halftone" flicker="0.016" dust="0.12" />`, `k-draft`, `k-cond` with `k-cap`, `k-now` boxes, and photographs in full colour.

**Filmed footage** makes a photograph walk by itself, and only counts if the creator supplied it or named a connection for AI video. Put the clip, silent, in 1080 × 1920 and at least as long as its scene, into `film/src/assets/live/`, and write `data-live="name.mp4"` on the scene. Then leave out the photograph and the ground, because the clip lies under everything.

**The end card** comes within a second of the last word, arrives and stands still: the last two or three words in `k-type` or a red box, or the creator's name and call to action, on a ground with `data-move="0 0 0 end none"`, no `data-out`.

`build` prints the scenes with their frames, and what is wrong with the page. Then `look` for a still of each scene and `look --scene 3` for eight moments of one. Build and look scene by scene; don't write the whole film blind.

## 4. The sound → `film/sound/sound.json`

```json
{"score": {"mood": "noir", "sections": [{"from": 0, "energy": 0.4}, {"from": "@bank", "energy": 0.65}, {"from": "@close", "energy": 0.45}]},
 "foley": [{"at": "@plan:0+4", "sound": "book/place", "level": -14}, {"at": "@bank:3", "sound": "stamp/press", "level": -11}],
 "rooms": [{"from": 0, "to": "@plan", "sound": "city/street", "level": -32}]}
```

- The score is written for this film's length, cuts and turns. `sounds moods` describes the moods: one for the time and the feeling of the story.
- Every cut gets its low, soft hit by itself. `data-cut="boom"` on the two or three scenes that matter most, `data-cut="none"` where it should stay quiet.
- `foley`: what is seen to touch something is heard, on the frame it touches: the stamp, the pile that lands, a marker on paper, a page, coins, steps for the walker. 8 to 16 in a minute. Nothing for a word that appears.
- `rooms`: the quiet air of a place under a photograph of it (a street, rain, a hall, a harbour), -30 to -35.
- `sounds stamp` searches; use a name exactly as it is listed.

## 5. Before you stop

Run `draft`, open every sheet, and answer honestly:

- In the pairs with the reference: is my main thing as large as theirs? Does something change as often? Does what lives in their photographs live in mine?
- In the cuts: is the next subject there on the first frame?
- Could anyone tell the story from the pictures alone?
- Is every fact in `film/sources.md`? Is every word spelled right, inside the frame, and there when it is said?
- Does every hand have five fingers and an arm that leaves the frame? Is any face of a real person made up? Then change it.
- Which moment would someone show a friend? If there is none, make one.
