# The look of this template: a drawn giant in a real street

Real photographs of ordinary places, and in them one giant drawn character who lives there: it peeps over the roofs, sits on a bus shelter, sleeps in the park. Black brush outlines, candy colours, small doodles in the air, huge letters in the sky. Watch `reference/style.mp4` for how the drawing touches the real things. Take its grammar, never its characters, places or words.

This replaces section 0 above, and the lettering and grounds of section 3. Everything else on this page holds. The kit is already in this look; leave `<film />` empty unless the brand has a colour (`<film accent="#1fb6ff" />`).

**See a finished one first:** `./studio.cmd example mango`, then its scenes 1, 3, 4, 6 and 9 with their source.

## The story

- **The topic becomes one character with one wish.** An animal shelter: a cat looking for a place to sleep. A slow delivery: a snail with a parcel on its shell. A café: the first bean of the morning, not awake yet. A brand's own mascot or product comes first. A real product stays a photograph: the drawn character carries it, hides behind it, wants it.
- The character tries two or three places that don't work, each a joke one gets without words, then the one that does; the last scene says what to do.
- 20 to 30 seconds, eight to ten scenes, 25 to 50 spoken words: two or three words a scene ("The roof?" … "Too loud."). The pictures tell it. No captions; the one or two words that matter stand huge in the picture.

## The pictures

Three kinds, all in one `art.json`:

```json
{"styles": {"drawn": "Drawn by hand as a doodle: confident black brush-pen outlines of uneven thickness, saturated candy colours filled in a little carelessly, soft airbrushed shading with visible speckled spray grain, a few loose hatching strokes, big simple shapes, funny and lovable. A flat drawing, not 3D, not clay, not glossy vector art.",
            "plate": "A real photograph from a good phone camera: natural colours, crisp and detailed, everything in focus, believable wear and dirt. No people, no animals, no readable signs, no words, no logos."},
 "pictures": [
  {"name": "sit", "kind": "drawn", "shape": "2:3", "prompt": "Mango, a chubby giant ginger tabby ... The whole cat from the ears to the paws."},
  {"name": "peek", "kind": "drawn", "shape": "1:1", "refs": ["film/art/sit_c1.png"], "cut_by_edge": true, "prompt": "Exactly the same cat as in the reference picture ... He looks over a wall: only his head and the top of his chest; the picture's lower edge cuts him off."},
  {"name": "roofs", "kind": "plate", "key": "photo", "front": true, "prompt": "Seen from across the street, looking slightly up: a row of three-storey pastel houses ... They fill only the lowest third of the tall picture; above them a clear, empty, cloudless sky."}
 ]}
```

1. **Draw the model first,** alone: describe the character once, completely (shape, colours, eyes, one odd mark, one piece of clothing in the accent colour). Run `art`, look at it, make it again until it is lovable. Every other pose names it in `refs` and begins "Exactly the same … as in the reference picture". One pose for each scene, each with another face.
2. **The places:** ordinary and a little shabby, seen from low down, with a large clear sky. The character needs a place on or behind something: a straight roof edge, a shelter, a wall. For behind add `"front": true`: `art` then also writes `<name>-front.png`, everything but the sky, and says at which y the roofs begin. The creator's own photograph (`"src"`, `"key": "photo"`) is better than a made one.
3. The same place in another light (`refs` to the first photograph: "half an hour after sunset") closes the story.
4. A paw, a hand, a foot that lies on something real is a picture of its own with a closed outline all round, never a cut-off limb.

15 to 20 pictures for 25 seconds.

## One scene, whole

```html
<section class="scene" data-from="@mango" data-push="1 1.06 0.5 0.62">
  <img class="o-photo" src="assets/art/p/roofs.jpg">
  <i class="doo sun drawn" style="left:58px;top:606px;width:196px" data-float="12 5 3.2"></i>
  <p class="t mast" style="top:226px" data-letters="-6 4.5">Mango</p>
  <div class="at drawn" style="left:120px;top:560px;width:840px" data-spring="0 0 330 30">
    <div data-breathe="0.016 2.2"><img data-wobble src="assets/art/peek.png" style="width:840px"></div>
  </div>
  <img class="o-photo" src="assets/art/p/roofs-front.png">
  <div class="at drawn" style="left:166px;top:1074px;width:270px" data-drop="14 4 190 .26"><img data-wobble src="assets/art/mitt.png" style="width:270px"></div>
</section>
```

The order is the depth: photograph, doodles, letters, giant, the front of the photograph, what lies over the front.

- **`drawn`** on every drawn thing: it moves 15 times a second, as if drawn; the camera and the photograph run smoothly.
- **`data-wobble`** on the drawing's `<img>`: its lines live. `data-breathe="0.016 2.2"` (amount, seconds), `data-sway="1.3 1.5"` (degrees, seconds). A giant that doesn't breathe is a sticker.
- **It touches.** Feet end exactly on the edge they stand on. A soft shadow on the ground: `<i class="foot" style="left:…;top:…;width:…;height:…">` before the drawing.
- **Weight:** `data-drop="10 8 1300 .16"` (frame, frames it falls, from how high, how much it gives) with `data-jolt="18 26 14"` on the scene, on the frame it lands.
- **Eyes:** a lid over each (`<i class="lid" style="left:211px;top:213px;width:182px;height:188px" data-blink="38">`, in the box of the drawing, with `--fur` set to the colour round the eye).
- **Doodles:** `<i class="doo bird" style="…;width:300px;--c1:#39c7ff">`. There are sun, sun-sleepy, moon, cloud, cloud-face, puff, butterfly, bird, kite, heart, star, sparkle, flower, tulip, leaf, note, bolt, bang, zzz, squiggle, arrow, burst, drop, crown, balloon, bush, lines, pin, paw, smile. Three to six a scene, 160 to 350 px, near the character and about what happens. The first frame has two.

| Lettering | For |
|---|---|
| `mast` (360 px), `mast two` (236), with `fat` on a busy wall | one to three words in the sky, `data-letters="6 3"`: each letter falls and lands (`rise`, `pop` as third word) |
| `sung`, `sung sun`, `sung pink` | the voice's aside, in brush script |
| `pill`, `place` with `<i class="doo pin"></i>`, `num`, `bubble`, `aside` | what to do, where, how many |

## The camera and the joins

- **A walk beside the character:** the front layer twice, the second mirrored (`style="left:1144px;scale:-1 1"`), both in one box with `data-move="-1010 0 0 54 none"`; the character bobs behind it (`data-float="20 2.2 .6"`, one step every 0.6 s).
- **A whip:** `data-out="left 1 1 7 1.4 14"` on one scene (the last value blurs it on its way), `data-in="left 1 1 12"` on the next. The street goes on past its edge by itself.
- **A burst of clouds:** `data-join="puff 18"`, once a film, for the wonder.
- A face that fills a window: a box of class `pane` over the glass, the drawing inside it.
- Otherwise a plain cut, on a beat.

## The picture plays the music

Lay the beat first: 100 a minute is 18 frames a beat. Give the lines their places (`"at": "f51"`) so that the scenes begin on a beat or half a beat; let steps, landings, birds and letters fall on the beats between. Then

```json
{"score": {"mood": "street", "key": "F major", "bpm": 100, "sections": [{"from": 0, "energy": 0.5}, {"from": "@park", "energy": 0.32}, {"from": "@every", "energy": 0.8}],
           "runs": [{"at": "f9", "notes": 3, "every": 4.5, "with": "vibraphone"}]},
 "foley": [{"at": "f63", "sound": "bass_drum/orchestral", "level": -9}, {"at": "f108", "sound": "tom/floor", "level": -13}]}
```

`runs` gives each landing letter a note of the score. A giant's step is a low drum. Each place has its own quiet room (`forest/morning`, `night/crickets`).

## What goes wrong

- The giant floats before the place instead of standing on it or behind it.
- The character changes from scene to scene: a pose was made without `refs`.
- A straight cut edge inside the frame: at a wrist, at a chest beside something it should hide behind.
- A photograph with clouds, or with hardly any sky: no front part can be made, and the letters have no place.
- Doodles as confetti: small, everywhere, about nothing.
- A scene in which only the camera moves. In each scene the character does or notices something.
- Yellow, brownish pictures. Bright, clean, saturated.
