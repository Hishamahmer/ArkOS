# The look of this template: a paper theatre

A story of 20 to 75 seconds told on a small stage of cut paper: people, houses, waves and animals as flat pieces of card, standing one behind the other, lit from one side, with the shadow of each piece on the next. The camera travels through the layers. Wide frame, 16:9, unless the creator chose another. Watch `reference/style.mp4` for its depth and its transitions; take the grammar, never its figures or its story.

This replaces section 0 above. It is built with the general kit: pictures of cut paper, laid in planes.

## The pictures

One style sentence for all of them, so that they come from one box:

```json
{"styles": {"piece": "A piece of cut and layered card for a paper theatre: matt coloured paper with visible fibres, clean scissor edges with a thin pale rim, two or three layers glued on each other with small real shadows, light from the upper left. Seen exactly from the front. Nothing printed, no words.",
            "set": "A paper theatre backdrop made of large sheets of torn and cut card in layers, matt, visible fibres, soft studio light from the upper left, empty in the middle. No figures, no words."},
 "pictures": [
  {"name": "sea", "kind": "set", "key": "photo", "prompt": "..."},
  {"name": "boat", "kind": "piece", "prompt": "..."},
  {"name": "boat2", "kind": "piece", "refs": ["film/art/boat_c1.png"], "prompt": "The same boat, the same paper, size and light. Now ..."}
 ]}
```

- Each figure is one cut-out in two or three states (`refs`), shown with `data-swap`: an arm up, an arm down. Paper doesn't bend; it changes its position in steps.
- Waves, hills, clouds and grass are long strips, wider than the frame, two or three of each in different tones.
- Five to eight pieces a scene. The nearest is large, dark and out of focus.

## The stage

- **Planes:** `<div class="layer" data-depth="0.4">` for the sky up to `data-depth="1.8"` for what is nearest. Strips of water move against each other (`data-move="-160 0 0 end none"`, the next one the other way).
- **Standing pieces** rock a little about their foot: `data-sway="1.2 2.4"` on a box with `transform-origin:50% 100%`. They come up like in a pop-up book (`data-enter="6 14 0 300 1 -8"`), they don't fade in.
- **Handmade:** `data-boil="1.5 0.3 5"` on a box around a figure gives the small jumps of stop-motion.
- **Light** changes with the story: `o-pool` for a lamp or the moon, `o-shade` for the night, `o-vignette` always.

## Joins

A sheet of paper crosses the frame, and behind it is the next scene: `data-join="wipe-left 16"` with a torn strip that travels along its edge (`data-move`), or the camera dives into one piece (`data-out="none 0 1.7 9 1.3"`). Two or three of these in a film; the rest are plain cuts on the voice.

Lettering is cut out too: `heavy`, in one paper colour, with `lift`, and rarely more than three words. A storyteller's voice, slow (130 words a minute). The score: `dreamy`, `epic` or `playful`, with a `rooms` sound for each place: waves, wind, a fire.
