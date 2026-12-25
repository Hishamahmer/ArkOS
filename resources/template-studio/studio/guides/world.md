# The film set in real 3D

For an idea that lives in one place, with things one could touch: a cup, a clock, a rope, a letter, solid words, a street of paper houses. Light, soft shadows, focus and motion blur come out as from a camera. The film is one page, `film/index.html`. It needs no `film.html`, no `build` source and no pictures.

**The way:** `./studio.cmd world` has put a small working film there. `look` shows it, and `look 0.5 3 7.2` any moment. Read its source once, then replace it with yours, thing by thing, with a `look` after each. `draft` and `final` work as for every film. The sound is `film/sound/sound.json` with times like `"f150"`; a voice is `film/script.json` and `voice`, then `const at = await s.voice()` and `at("lost", 3)` is the frame of that line's fourth word.

**One law:** every picture is worked out from its frame number `f` alone. Nothing may remember the last frame, and `Math.random()` is forbidden: `chance(i)` gives the same number every time.

## The set

```js
import {Stage, THREE, mat, turned, box, ball, rod, rope, card, piece, letters, band, ink, printed, picture, many, steam, ramp, keys, spring, wander, chance} from "/kit/stage/stage.js";
const s = await Stage({frames: 450, background: "#f2c14e", room: "window"});   // room: studio, window, day, night: what shiny things mirror. tone: "film" for dark, dramatic light
s.ground({colour: "#f2c14e", wall: 5, bend: 2.5});      // a floor that bends up into a wall 5 behind the middle. Or material: mat.wood()
s.sun({from: [-5, 5, 3], size: .18, power: 3});         // one lamp, from the side. size .05 hard edges, .3 soft ones
s.sky({power: 1});                                      // the light from everywhere; .25 for night
s.view(f => ({at: [0, 3, 8], look: [0, 1.2, 0], lens: 46, focus: [0, 1, .5], blur: .06}));
s.draw(f => { /* move things: thing.position, .rotation, .scale, .visible */ });
s.add(thing); s.say("Not yet.", {from: 12, to: 60, at: [540, 420], size: 170, font: "serif"});
await s.ready();                                        // the last line
```

- **Places:** x to the right, y up, z towards the camera; the floor is y = 0. Make the main thing 1 to 3 high. At `lens: 50` you see 0.72 × the distance in height, and in 9:16 a little more than half of that in width.
- **A cut** is another view from a frame on: `f < 112 ? {…} : {…}`. Near ones `lens: 60 to 85`, wide ones 30 to 40.
- **Time:** `ramp(f, 20, 44, "out")` goes from 0 to 1 (`in`, `out`, `inOut`, `back`, `bounce`, `none`); `keys(f, [[0, 1], [30, 2.5, "out"], [90, 2]])` through values or places; `spring(f, 40)` past the goal and back; `wander(f, 1)` a slow drift.

## Things

| | |
|---|---|
| `turned([[r, h], …], material)` | anything round: cups, bottles, bulbs, drops, bells, plates. The outline from bottom to top, as radius and height. A hollow thing goes up outside and down again inside. `{hard: true}` keeps the corners |
| `box(w, h, d, material, round)` `ball(r, material)` `rod(r, h, material, topRadius)` | |
| `rope([[x, y, z], …], r, material)` | thread, cable, road, stream, handle; `.userData.show(0.4)` shows its first 40 % |
| `letters("OPEN", {height, depth, material, font})` | solid words that stand, fall, get in the way; `.userData.width` |
| `band(ink("SATURDAY", {colour, font}), {on: cup, y: .7, height: .3})` | print that follows a turned thing; put it in the same group |
| `card(map, {height})` | a flat sheet with `ink(text)`, `printed(w, h, (g, w, h) => {…})` (draw on a canvas) or `await picture("art/x.png")`. Lying down: `rotation.x = -Math.PI / 2`, a little above the floor |
| `await piece("inputs/logo.png", {height, depth, edge})` | a cut-out picture or logo as a piece of card with an edge. Files lie in `film/`: copy what you need there |
| `many(thing, 400, i => ({at, turn, size, colour}))` | beans, coins, rain, bricks; `.userData.set(i => …)` in `draw` moves them |
| `steam({height, width})` | steam, smoke; `.userData.show(f)` in `draw` |
| `mat.` | `matt satin china gloss metal chrome glass liquid water paper linen felt stone wood` with a colour, `gold()`, `light(colour, power)` |

`THREE` is all of three.js, for what is missing. Several parts that move together go into a `new THREE.Group()`; to turn a part about its foot, give it a group of its own there. Fonts: `sans thin heavy cond serif bold typed hand`.

## What makes it look real

1. **Every thing has a thickness, a rim, a small detail:** the lip of the cup, the seam, the print, the crumb beside it. Plain balls and boxes look like a maths book.
2. **It stands on the floor, or hangs from something.** Its lowest point is y = 0.
3. **One lamp from the side,** never from the camera. Two or three colours in the picture, one of them strong.
4. **Large.** The main thing fills a third to two thirds of the frame. Look from a little above, or from low down for something mighty; change the size of the picture from shot to shot.
5. **Focus on what counts,** the rest a little soft (`blur` .04 to .09).
6. **Movement has weight:** it starts slowly, lands, gives a little (`bounce`, `spring`). Between the big ones something small goes on: steam, a swing, a drift of the camera.
7. **Words on the things first** (a label, a sign, a page), then few words in front. In 9:16 these stand between 230 and 1430 px from the top and never on the thing they speak about.
