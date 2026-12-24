# The look of this template: Swiss poster

A spoken thought, cut into posters. Each phrase of one to three seconds is one poster: one black-and-white subject, very large; one flat shape in the accent colour; the phrase in two sizes; one to three small pieces of print; and much empty paper or black. Watch `reference/style.mp4` closely where two posters meet: this style lives in its cuts. Take its grammar, never its pictures, words or order.

This replaces section 0 above, and the lettering and grounds of section 3. Everything else on this page holds. The kit is already in this look; leave `<film />` empty unless the brand has a colour (`<film accent="#e4002b" />`).

**See a finished one first:** `./studio.cmd example sleep`, then its scenes 1, 4, 5 and 7 with their source.

## The words

- Short claims with a turn in the middle. 45 to 60 words make 20 to 25 seconds. Plan one poster for every phrase before you write the script down: a phrase without a picture is rewritten.
- No captions. The phrase stands in a block: a quiet line (`lead`) leads up, one or two heavy lines (`hero`, `hero large` for the two strongest moments) carry the words that matter. Lower case, no full stops; only the film's last word has one, in the accent.
- The lines don't share an axis: move one with `margin-left`, 60 to 300 px either way. A long lead is broken into two lines.
- The words come with `snap`, each on its frame. They stand in the empty part of the poster, close to the subject or a little over its edge (add `crisp` there), between y 280 and 1100.

## The pictures

A picture is a comparison one gets in half a second: an everyday thing in an impossible state. A man with a clock for a head at the wheel; car keys in a whisky glass; a fallen statue with a cleaning crew on it. Never the noun alone ("a tired man"), never a screen or an icon. Say the sentence, then ask what it would look like if it were literally true.

```json
{"styles": {"object": "Black-and-white studio photograph, high contrast, sculptural, hard key light from the upper left and a bright rim light, deep blacks, fine film grain, no colour at all.",
            "night": "Black-and-white photograph on a pure black background, one hard rim light, most of it falling into black, fine film grain, no colour at all, nothing else in the picture."},
 "pictures": [
  {"name": "driver", "grey": true, "shape": "2:3", "prompt": "A man in a dark 1960s suit on a plain wooden chair, seen exactly from the side ... The whole figure is in the picture."},
  {"name": "head", "kind": "night", "key": "none", "grey": true, "shape": "1:1", "prompt": "A colossal weathered marble head of a sleeping person ... in the lower two thirds of the picture, black above it."},
  {"name": "crew", "kind": "night", "key": "none", "grey": true, "shape": "1:1", "refs": ["film/art/head_c1.png"], "prompt": "The same marble head, in exactly the same place, size and light. Now a dozen tiny workers with headlamps ..."}
 ]}
```

- For a pale ground: a cut-out (`"grey": true`). For black: photographed on black and kept whole (`"kind": "night", "key": "none"`), with `class="o-thing plate"` on `g-void`.
- `refs` shows the same subject changed: the strongest cut in this style is the same picture with one thing different.
- The creator's product, person or photograph: `"src"` with `"grey": true`. A product whose colour is its identity keeps it; then that colour is the film's accent.
- Eight to ten pictures for 25 seconds. No faces that look at us, no text in the pictures.

## Ground, shape, print

| Ground | For |
|---|---|
| `g-grey`, `g-gallery` (brighter) | the everyday, the claim |
| `g-slate` | the process, the doubt |
| `g-void` (black), `g-coal` | the turn, the consequence, the end |

Two or three posters of one tone, then a hard change. `<div class="lamp" data-move="70 -40 0 end none"></div>` lets the light drift over a pale one.

The accent is one flat shape behind the subject, a tenth of the picture at most: `sun` (a disc, 640 to 760 px), `block` with an `outline` set off by 44 px, one or two `orb`s; on slate add `deep-tone`. **At least every second poster has it, the black ones too:** there it is light. A `sun deep-tone` behind glass or smoke, the picture over it with `mix-blend-mode:screen`; or a `block` with `mix-blend-mode:multiply` and a `clip-path` along the edges of a white screen in the photograph; or only a line with a filled label. It never colours words, apart from the last full stop.

Print, one to three pieces a poster, small, near the edges: `slug` (a two-line note, `slug caps`), `no` (a dashed circle with a number), `boxed`, `dots3`, `hair x|y`, `corner tl|tr|bl|br`, `ring` or `ring dotted`, `ticks`, `<i class="sz-bars" data-code="x" data-bars="44">` (a barcode), `giant` (a word 292 px high, cut by the lower edge or running along with `data-move`; `giant deep` on black). What they say belongs to the film: a time, a figure number.

## What moves inside the picture

A picture that only comes nearer is a slide. In three or four posters of a film something happens in it:

- **It runs.** The clock in the first poster of the example: its painted hand is covered with a disc in the dial's grey, two real ones lie on it (`<i class="o-hand" style="left:354px; top:623px; width:11px; height:48px" data-turn="210 720 @awake:3 szSwing">`), and the small print counts along (`data-count="0 61200 0 @awake:3 szSwing" data-format="h:mm"`).
- **It changes in steps,** like stop-motion: the laptop is closed in three moments of one picture, made with `refs`, shown with `data-swap="0,@screen:2+5,@screen:4+4"`, each on its word.
- **Something flies in:** `data-toss`, crumpled paper into a basket.
- **A line rises** through the poster with its label on it: both in one box with `data-move`.

## One poster, whole

```html
<section class="scene" data-from="@awake" data-out="left 0.5 1.0 8 1.5">
  <div class="g g-grey"></div><div class="lamp" data-move="70 -40 0 end none"></div>
  <div class="layer" data-depth="0.7"><i class="sun" style="left:236px; top:470px; width:700px" data-move="-16 10 0 end none"></i></div>
  <i class="ring dotted" style="left:150px; top:392px; width:860px" data-turn="0 14 end"></i>
  <div class="layer" style="transform-origin:50% 60%" data-zoom="1 1.05"><i class="o-ground" style="left:230px; top:1574px; width:640px"></i>
    <img class="o-thing" src="assets/art/driver.png" style="left:216px; top:446px; width:640px" alt=""></div>
  <div class="lock left" style="left:96px; top:286px">
    <p class="lead">after seventeen hours</p>
    <p class="hero" data-words="@awake:3-3-1 snap">awake</p>
  </div>
  <p class="slug" style="left:96px; top:150px"><b>NIGHT</b><br>12:00</p><i class="no" style="left:918px; top:150px">1</i>
</section>
```

`lock` hangs from its middle (`left:50%`), `lock left` from its left edge. **The push belongs to the subject's layer (`data-zoom`), not to the scene:** the print stays at the edge while the subject comes nearer and the shape behind it drifts slower.

## The cuts: every one a different kind

| Cut | How |
|---|---|
| pan | `data-out="left 0.5 1.0 8 1.5"`, then `data-in="left 0.35 1.0 12 12"` |
| up into black | `data-out="up 0.7 1.0 8 1.5"`, then `data-in="up 0.45 1.0 14 14"` |
| through the words | `data-out="none 0 2.6 9 1.5"`, then `data-in="none 0 0.72 16 8"` |
| the shape stays, the subject changes | both posters have the same ground and `sun` (the second starts where the first one's drift ended); the new subject comes in with `data-enter="0 15 430 0 1 5 16"` |
| the same picture, one thing changed | same place, same size, no movement at the cut |
| a jump closer | the next scene shows the same picture at 1.7 times the size, moving |
| tone | from pale to black with nothing else |
| on a shape | `data-match="#sun #dial 14"`: the new thing begins exactly where the old one was |

## Sound

`noir`, `tech` or `investigative`, low energy, a drop before the turn. A real sound for the thing in the picture (a drawer, a glass set down, paper), none for words.

## What goes wrong

- A picture that ends in a straight line inside the frame (one made on black does, as soon as the scene grows in): `plate`, or `melt left` and so on.
- A word laid over the busiest part of the picture. A pile, a crowd, a machine: the words stand beside it.
- A screen too dark or too far away to be understood as a screen.
- A subject cut off at the feet by accident, or standing beside its shadow. A shape's edge peeping out under the subject.
- Posters that only show a thing and a caption: the picture has to say something the words don't.
- Three posters in a row with the same build. Everything in the middle.
- Too much print. If one piece can go, it goes.
- Lettering in capitals, in the accent, or larger than the subject.
