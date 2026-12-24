# The look of this template: evidence

A true story, told only with things that prove it. Each claim gets one piece of evidence, full frame or on black: a photograph, footage, the place from above, a document in its own words, a measurement. On it stands one huge narrow figure or name; small boxes say what, where and when; one red marks the one thing to look at. Watch `reference/style.mp4` for how long each piece stands and how the next one takes over. Take its grammar, never its pictures, words or order.

This replaces section 0 above, and the lettering and grounds of section 3. Everything else on this page holds. The kit is already in this look; leave `<film />` empty unless the brand has a colour (`<film accent="#ff7a00" />`).

**See a finished one first:** `./studio.cmd example krakatoa`, then its scenes 3, 5, 6, 8 and 9 with their source.

## First the facts

- **Look everything up before you write.** Open the pages; two sources for each number, the original where there is one (the report, the paper, the agency's own page). Write `film/sources.md` as you go: what the film says, what the page says, its address. A number you can't find is left out.
- **Never invent evidence.** No made-up document, date, quotation, record or face. A document on the screen carries the original's own words, with `[…]` where you leave some out. A picture that only stands for the event says so in its label ("Poás, Costa Rica, 2025"), and so does a drawing.
- Say no more than the source does. "About four hours", if it is your own sum.

## The script

Name the claim, then prove it: claim (4 to 7 s) → place → the moment → what it did → how far it went → who saw it → how it was measured → the number that stays. 95 to 115 words make 45 to 50 seconds. Short sentences, no adjectives of your own: the evidence is the drama. **Plan one piece of evidence for each sentence before you write it down.** A sentence without one is cut.

The spoken words stand as captions in small boxes by themselves. `data-nocaps` for a scene that carries its own lettering; the first scene always does.

## The evidence

| Piece | From | On the screen |
|---|---|---|
| The event in its time: photograph, engraving, painting | `photo "krakatoa 1888"`: its name, its year | Full frame, cut two or three ways in `art.json` (whole, near, very near), each a `layer` with its own `data-zoom`: three cuts in the first two seconds |
| Footage | `photo "volcano eruption" --video`, `take`, then `edit.json` with `shots` | `data-live="burst.mp4"` full frame. Begin where it is already happening |
| The place from above | Commons, `--from nasa`; `photo take 3 sea --part 0.6 0.3 0.85 0.8` takes a piece of a huge map at full size | A ring drawn round the place, `label`s on it, the picture coming nearer |
| The way, the distance | the same map, moving under a fixed dot | see below |
| Before and after | two maps or photographs of the same scale, laid exactly over each other | One `evidence` card; `data-until` and `data-show` on the same frame; the old outline is drawn, then stays over the new state, with what was lost hatched |
| A document | the original's text (archive.org, the agency) | A `doc` page; the line is blacked over while it is read: `<span data-said="@guns @guns:4+16">` |
| A measurement | a photograph of the instrument, the numbers from the source | the instrument in an `evidence` card, its line under it (`data-wipe="f 78 none"`), cells that light up one by one |
| A person | a historic photograph; without one, the place and the name | name in `fig`, what they were in `mono` |

NASA's pictures are free to use; its logos, and its astronauts in an advert, are not. No borders on a map unless the story is about them.

## Lettering

`fig` is the voice of the film: narrow capitals, 230 to 420 px (`fig mega`), one a scene, at the top (y 236) or on black in the middle. `<small>km</small>` for a unit. `on-photo` over a picture. `ital` for the quiet half of a title: `heard` / *on the other side* / `of an ocean`. `label` (its middle is `left`; `label left` begins there) for place, date and source of a picture; `label red` once a scene, for the news. `mono` for what somebody was. `cell` for a row of numbers. `source` on the last scene.

Two sizes of time: a date passes by and stops (`data-move`, the past days dark grey, the day white, a ring drawn round it); a clock runs its last three seconds and turns red: `<span data-count="36117 36120 @blast:3 @blast:7 none" data-format="h:mm:ss">`.

Drawing: `<svg class="mark">` holds rings, routes and outlines with `pathLength="1"` and `data-draw`. A circle that spreads: `<circle r="1198" vector-effect="non-scaling-stroke" data-zoom="0 1 4 end none"/>`. `orbit` with `way` and `comet` (scene 13 of the example) sends something round a globe; its box is a square round the globe (`left`, `top`, `width`, `height`).

## One scene, whole: the distance

The dot stands still, the sea passes under it, the line grows, the kilometres run.

```html
<section class="scene" data-from="@far" data-push="1.14>1.0 0 end 0.5 0.396">
  <div class="g g-black"></div>
  <div class="layer"><div class="at" style="left:-2247px; top:-540px; width:3600px; height:3456px" data-move="1512 -490 2 @far:9 szSwing">
    <img class="at" src="film/photos/ocean.jpg" style="left:0; top:0; width:3600px; height:3456px; filter:saturate(.7) brightness(1.24)" alt="">
    <svg class="mark" viewBox="0 0 3600 3456" style="left:0; top:0; width:3600px; height:3456px"><path d="M2787 1300L1275 1790" pathLength="1" style="stroke-width:11" data-draw="2 @far:9-2 szSwing"/></svg>
    <p class="label" style="left:2787px; top:1354px">Krakatoa</p>
    <p class="label red" style="left:1275px; top:1844px" data-pop="@far:9 10">Rodrigues</p>
  </div></div>
  <div class="o-shade-t"></div><div class="o-vignette"></div>
  <i class="dot" style="left:540px; top:760px"></i>
  <p class="t fig on-photo" style="top:240px; font-size:390px"><span data-count="0 4777 2 @far:9 szSwing">0</span><small>km</small></p>
</section>
```

**Places on a map are calculated, never guessed.** On a map with straight meridians, x = (longitude − the left edge's) × px a degree, y = (the top edge's latitude − latitude) × px a degree. Here the picture begins at 28° E, 30° N and has 36 px a degree: Krakatoa, 105.42° E 6.10° S, lies at (2787, 1300). Its box starts at `left: 540 − 2787`, `top: 760 − 1300`, so that it is under the dot, and moves by the difference of the two places. Look at the still: the dot must sit on the coast.

A real speed is worth showing: in scene 9 of the example the ring and the clock run together, and the ring touches the island on the word "hours".

## The cuts

From full-frame picture to black and back, every one or two scenes. Kinds: through the picture (`data-out="none 0 1.8 9 1.4"`, then `data-in="none 0 0.9 16 5"`), a hard cut on the word, `data-join="flash 8"` with `data-jolt="0 34 20"` for the blow (once a film), `data-join="iris 16 0.5 0.396"` out of the dot on the map, `data-in="left 0.35 1.0 16 10"` for the next piece of evidence. A page of text comes with a cut and stands still when the voice begins.

## Sound

`investigative` or `epic`; low for the claim, almost nothing in the last seconds before the event, full on it, low again for the witness. The event has its real sound in layers (a deep hit, then the roar, then thunder), and the quiet pieces have theirs: a stopwatch, a page, a pencil, the shore.

## What goes wrong

- A picture of the thing in general where the thing itself exists. Search by name and year first.
- A figure nobody can check, or one that is bigger than the source's.
- Two figures in one scene; a title that only repeats the caption.
- Black scenes in a row. After two, a full-frame picture.
- A red ring round nothing in particular, or two red things at once.
- Footage that begins before anything happens.
- A map that is nearly black on a phone: brighten the sea until its grid is seen.
