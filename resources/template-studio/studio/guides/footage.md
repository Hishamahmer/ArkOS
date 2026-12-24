# The creator's footage

Real footage leads, graphics serve it. The film keeps the person, the room, the light and the sound that were recorded; it takes out what is weak and adds what can't be seen.

**First `./studio.cmd inputs`.** It looks through every file once: sheets of each video, every shot, everything that is said with its seconds, music and its beat, which pictures fit. Open each sheet it names and write into `film/plan.md` which passages you use and why. Search in long recordings with `./studio.cmd words inputs/talk.mp4 --from 60 --to 180`.

## The cut → `film/edit.json`, then `edit`

```json
{"base": [
   {"id": "hook", "src": "inputs/talk.mp4", "quote": "the words exactly as they are said", "text": "The same words, spelled right."},
   {"id": "why",  "src": "inputs/talk.mp4", "quote": "another passage", "zoom": 1.15},
   {"id": "demo", "src": "inputs/screen.mov", "from": 3, "to": 9, "window": [0, 860, 1080, 1060], "sound": "none"}],
 "tighten": 0.32, "jump_zoom": 1.12,
 "shots": [
   {"id": "pour", "src": "inputs/pour.mov", "from": 2, "to": 5, "speed": 0.5},
   {"id": "man", "of": "hook", "from": 0, "to": 2.5, "cutout": true}]}
```

- **`base`** carries the film: the passages in the order they are seen, joined into one clip with every word timed. Then `@hook`, `@why:3` work in the page as they do for a written script, and no `voice` is needed. **`shots`** are cutaways, each its own silent clip.
- **`quote`** finds the passage by its words; `from`/`to` are for clips without speech. Names, brands and numbers are often heard wrong: read `film/voice/lines.json` and correct them with `"text"`, word for word what was said.
- **Order.** The strongest sentence first, even if it was said late. Then what makes it true. Then the turn. Then the line to remember. Never join two halves so that the person says something they didn't say, and keep their "if" and "maybe".
- **Air.** `tighten` is the longest pause that stays: 0.25 to 0.35 for social clips, 0.5 to 0.7 for a calm person, `false` where the silence says something. Hesitations go by themselves (`"fillers": false` keeps them). After a pause that was cut, the next piece stands `jump_zoom` closer, so the jump looks meant.
- **Crop.** The face is found and kept in the upper third. `focus` moves the crop to something else (`"centre"` or `[x, y]`), `zoom` goes closer. A picture that has to be enlarged more than 1.6 times gets soft: give it a `window` of its own shape and let the page fill the rest.
- **Sound.** `"sound": "keep"` for a pour, a crowd, an engine: it goes into the mix by itself. `"none"` for a take whose sound is useless.
- Open `review/edit.jpg` after every `edit`. Is a chin or a hand cut off? Does a passage start or end inside a word? Is a blink the first frame?

If the footage already is a finished film, keep its cuts and work between them.

## The page

**The person fills the frame; words and things come over them.** `<film base="edit.mp4" captions="bold" captions-y="1240" />`, and scenes of class `over`, which have no ground of their own. The footage moves with the scene's camera:

```html
<section class="scene over" data-from="@hook" data-push="1>1.06 0 end 0.5 0.35"> … words, things … </section>
```

**A cutaway while the voice goes on.** `<section class="scene" data-from="@why:4" data-live="pour.mp4">`: the clip fills the frame, the next scene of class `over` returns to the person. Cut away on the noun, not a second later.

**Words behind the person.** A cut-out of the same passage lies over them; it has to last as long as the words:

```html
<div class="t t-huge heavy white" style="top:430px" data-behind data-words="@hook:3-4 punch">very different</div>
<video data-clip="man.webm" data-at="0 75" style="position:absolute; inset:0; width:1080px; height:1920px"></video>
```

**Half and half.** The clip in the lower half (`"window": [0, 960, 1080, 960]`), above it a ground with the thing that is being talked about: `<div class="g g-night" style="height:960px">…`. For explanations and for soft pictures.

**The person in a frame**, beside a large thing or a chart: a scene with its own ground, and `<div class="o-frame" style="left:140px; top:900px; width:800px; height:900px; overflow:hidden"><video data-clip="base" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover"></video></div>`.

**A screen recording** is a place, and the camera travels in it: the whole window for one second, then close to the control before it is named, a tap or a ring on it when it is pressed, then the result, large. `data-push="1>2.2 8 26 0.72 0.31"` goes to the point (0.72, 0.31) and stays there. In an upright film show the part that matters at full width, or put it on an `o-phone` or in an `o-window`. Text on a screen must be readable on a phone, or it isn't shown. Cover names, addresses, keys, balances and notifications with a plain bar.

## The rhythm

- Something changes at least every three seconds: closer, a cutaway, a thing beside the person, a word behind them. In the first three seconds twice.
- The person is seen at the hook, at each turn and at the end. In between the pictures may take over for up to three scenes.
- **One graphic idea for the film**, which comes back and grows (a list that fills, a counter, a line that is drawn further each time), instead of a new trick at each sentence.
- Every scene that isn't the person obeys the rules of the look above: full frame, a mechanism, no cut onto an empty page.
- **Captions** for all speech, below the chin, never over a mouth, a product or a label. `data-nocaps` on a scene that shows the same words large.
- Cuts sit on breaths and stressed words. A graphic arrives one or two frames before its word.

## The sound

The voice first; the studio brings it to level and takes out rumble. A quiet bed under it (`"bed_under_voice": 14` to 17), or none when the person says something personal. The room of the footage stays audible in gaps; no sound for a caption.

## What footage never gets

No change to a real person's face, body, clothes or words, and no invented person who looks like them. No sentence they didn't say. No voice clone. No client, competitor or stranger recognisable who has nothing to do with it. A stock watermark in a clip means it isn't licensed yet: tell the creator.
