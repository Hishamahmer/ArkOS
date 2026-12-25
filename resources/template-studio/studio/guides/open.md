# The look: decided by the topic

This template has no fixed style. You choose a look from what the film is about and who will watch it, and keep to it from the first frame to the last. The level doesn't change: it is that of the finished films in the studio. What this kind of film needs is at the end of this page; read that part first.

**Before you plan, run `./studio.cmd example`.** It lists finished films made with exactly these tools. Open the one nearest to your task as a whole (`./studio.cmd example lighthouse`: its brief, script, picture list, sound and every scene), then at least five single scenes with their source (`./studio.cmd example pottering 2`). Take how they are built. Subject, words and pictures are yours.

## 0. Choose the look

| What the film is about | Ground | Pictures | Lettering | See |
|---|---|---|---|---|
| history, science, places, nature, food, travel, a documentary, a true story | the photographs themselves, full frame, a shade under the words | real photographs (`photo`): one very near, one wide, one face, one document, one drawing | `serif`, large, few words | lighthouse |
| an app, a website, a service, money in an app | `g-soft` in the brand's colours, and photographs of the life around it | the creator's real screens; real places and things it is used for | sans, heavy | pottering |
| a thing one can buy: drink, food, shoes, cosmetics, a gadget | `g-studio` in a strong colour, a new one for each scene | the product picture, cut out and very large; one detail; the thing doing its job | `heavy` or sans, three to five words | run-late |
| technology, data, security, energy, business | `g-night` or `g-ink`, one accent, light on the thing | things in light, charts and mechanisms drawn by code, photographs of the real machines | sans with `num` figures | lighthouse 6 and 8 |
| home, health, craft, learning, family | `g-paper` or `g-white`, warm photographs | real things in their own colours | `serif`, with `hand` for notes | pottering 1 and 6 |

- A brand kit decides `accent`, `ground` and `ink`. Without one, take the accent from the main picture.
- The era and the place belong to the subject: 1920s things for a 1920s story, today's rooms for today's.
- **How the pictures follow each other comes from the idea.** A short promo or a joke is often strongest in one world, where one thing changes from shot to shot. An explainer needs four or five kinds: a photograph, a mechanism, a thing on a ground, a screen, a number. A row of photographs with a line on each is a slide show, however good they are.
- **An idea that lives in one place with real things in it** (a cup, a letter, a rope, a clock, a street of houses) can be built in real 3D, with light, shadow and focus as from a camera: `./studio.cmd world` explains the set and puts a small working film into `film/`. It takes the place of sections 2 and 3. Living creatures and faces are drawn, photographed or generated, not modelled.

## 1. The script → `film/script.json`, then `voice`

```json
{"voice": "am_michael", "speed": 0.84, "pause": 0.4, "pronounce": {"Fresnel": "Fray-nell"},
 "lines": [
  {"id": "fire", "text": "For most of history, a lighthouse was a wood fire on a tower."},
  {"id": "lost", "text": "And most of its light never reached a ship."}
 ]}
```

- **The first line** is the viewer's own situation, a claim that turns something round, or the thing already happening. No greeting, no "did you know", no "in this video".
- **Every sentence names something you can show.** "Seamless productivity" can't be filmed; "the invoice you forgot" can.
- **Length:** 34 to 45 words make 15 to 18 seconds, 68 make 30, 85 make 35, 145 make a minute. If the creator asked for a length, write to it.
- **Pace:** 130 to 150 words a minute. `voice` prints it. Too fast means fewer words or longer pauses.
- `voices` lists the free voices: one that fits the brand and the viewer. `voice` also says which names it may have said wrongly: write those as they sound under `"pronounce"`; the screen keeps the real spelling.
- Numbers are written as spoken ("thirty-two kilometres") and shown as figures.
- Two people: give a line its own `"voice"`. Each keeps theirs through the whole film, and they sound clearly different.
- A line that has to fill a fixed place (a version, a remake): `"at": 3.83, "until": 6.87` in seconds. `voice` fits the pace to it and says if the words are too many.
- The creator's own recording: `"recording": "inputs/…"`, with the lines exactly as spoken in it.
- **No voice** (loud product ads, music, and often a promo under 25 seconds whose pictures tell it alone): leave script.json out, and give scenes exact frames (`data-f="0-46"`), 1.3 to 2.2 seconds each. To cut on a song: `./studio.cmd beats inputs/song.mp3`, then `data-from="#12"` is its beat 12 (the first is 0; the bars it prints say which beats are strong: cut on those).

## 2. The pictures → `film/art/art.json`, then `art`

In this order:

1. **The creator's files.** `./studio.cmd inputs` shows what each one is and what it is good for. A product, a logo, a screenshot or a person in `inputs/` is always used as it is, never made again.
2. **Free photographs:** `./studio.cmd photo "lighthouse storm" --from commons`. Plain nouns, two or three words, several searches. Look at the sheet, then `./studio.cmd photo take 7 storm`. The credit is kept for you. `--video` finds short clips instead (cut them with `edit`); `take 3 map --part 0.6 0.3 0.85 0.8` takes only a piece of a huge map or scan, at its full size. Real places, animals, machines, food, weather, art, old documents and historic people come from here. In an advert: no recognisable private person and no other company's brand.
3. **Made pictures** (`"prompt"`): things and scenes nobody has photographed, or a set that must match. Name material, colour, age, light and view; ask for no words, numbers or logos. People are seen from behind, from the side, or as hands at work; never a face that seems to speak.
4. **Drawn by code** in the page: diagrams, charts, maps of routes, screens, dials.

```json
{"pictures": [
  {"name": "fire", "src": "film/photos/fire.jpg", "key": "photo", "focus": [0.5, 0.4], "zoom": 1.1},
  {"name": "bottle", "src": "inputs/product.png"},
  {"name": "cup", "src": "film/photos/cup.jpg", "key": "object", "box": [0.2, 0.1, 0.8, 0.95]},
  {"name": "kitchen", "key": "photo", "prompt": "A small lived-in kitchen at seven in the morning, low sun through a window on the left, steam over a pan, seen from the table"},
  {"name": "keys", "prompt": "A worn brass house key on a plain steel ring, seen from slightly above"}
]}
```

A made picture without a `"key"` is a thing cut out of its ground; `"key": "photo"` makes one that fills the frame. For a picture that exists, `"key": "photo"` fits it to the whole frame (`focus` is the point that must stay in it, `zoom` goes closer, `"pan": true` keeps all of a long picture so that you can travel along it). `"object"` and `"person"` cut something out of its background; `"none"` leaves the picture whole, for a frame or a screen.

In the page: `assets/art/p/<name>.jpg` a photograph for the whole frame · `assets/art/<name>.png` a cut-out · `assets/art/s/<name>.png` with `class="o-<name>"`, the same with a soft shadow baked in.

Open `film/art/board.jpg` after every `art`. Cut the same photograph in two ways when you need a second shot of it. A thing that changes (a lid that closes, a glass that empties): make its first moment, then the next ones with `"refs": ["film/art/lid_c1.png"]` and a prompt that begins "The same laptop, the same hand, the same camera, size, place and light as in the reference picture. Only one thing has changed: …", and show them in turn with `data-swap`. A picture smaller than the frame goes into an `o-frame`, never blown up. Something new happens every two seconds or so: another picture, or a change in this one.

## 3. The page → `film/src/film.html`, then `build`

One `<film>` tag, one `<style>` for your own looks, one `<section>` a scene. A whole scene:

```html
<film accent="#ffc04a" ground="#07080c" ink="#f6eee0" dust="0.35" />
<style> .say { font-weight: 760; letter-spacing: -.055em; line-height: .96; } </style>

<!-- 3: what is seen, what moves, how it joins the next -->
<section class="scene" data-from="@lost" data-in="up 0.24 1.0 22 14" data-push="1.0>1.06 0 end 0.5 0.4" data-out="left 0.2 1.0 7 1.5">
  <div class="layer" data-depth="0.8"><img class="o-photo" src="assets/art/p/ship.jpg" alt=""></div>
  <div class="o-shade-b"></div>
  <div class="layer" data-depth="1.6"><img class="o-thing o-nearer" src="assets/art/rope.png" style="left:700px; top:1300px; width:700px" data-move="-40 -30 0 end none" alt="" data-layout-ignore></div>
  <p class="t say white lift" style="top:1150px; font-size:112px" data-words="@lost:0-4-2 mask">And most of its light</p>
  <p class="t say acc lift" style="top:1268px; font-size:112px" data-words="@lost:5-8-2 mask">never reached a ship.</p>
</section>
```

**Time.** Everything is in frames, 30 a second, counted from the scene's first frame. `@lost` is the first word of that line, `@lost:3` its fourth (counting starts at 0), `end` the last frame, `#12` a beat; each takes `+4` or `-6`. A scene starts at `data-from="@line"`, `"@line:3"`, `"#12"` or `"120"`, or lasts exactly `data-f="46-88"`. It ends where the next one begins; the last one needs `data-len="100"`.

**The scene moves.**

| Attribute | Example | What it does |
|---|---|---|
| `data-in` | `left 0.3 1.08 26 18` | arrives: direction, distance (1 = a whole frame), size it starts at, frames, blur. `none 0 1.35 16 1` arrives from close |
| `data-push` | `1.0>1.08 0 end 0.6 0.4` | the camera moves on or back during the scene, towards a point. Several moves with ";": `1.0>1.6 24 46 0.48 0.48; 1.7 46 end`. Up to 9 times as near dives into a thing |
| `data-out` | `left 0.2 1.0 7 1.5` | leaves, faster and faster (the last number, 1.3 to 1.5; a sixth one blurs it). `none 0 1.7 9 1.3` flies through the middle into the next scene |
| `data-join` | `dissolve 10` · `wipe-left 12` · `iris 16 0.5 0.4` · `slide-up 16` · `flash 6` | lies over the cut while the scene before still shows |
| `data-match` | `#sun #dial 14` | the cut lands on a shape: the second thing begins exactly where and as large as the first one was (give both an `id`). With ` camera` at the end the whole picture begins that near and pulls back. A push that leads to it ends on `end-1` |
| `data-punch` | `20 1.25 0.5 0.4; 34 1` | jumps closer on a frame, and back |
| `data-jolt` | `12 22 14` | a blow: frame, px, frames |

A way out and the next way in go in one direction: `data-out="left …"` is followed by `data-in="left …"`, a zoom through by `data-in="none 0 0.72 18 1"` or `"none 0 1.35 16 1"`. Change the kind from cut to cut. Every scene has its own size: near, wide, very near.

**A push moves the words too.** For a strong move, put it on the picture's own layer: `<div class="layer" style="transform-origin:58% 17%" data-zoom="3.1 1.03 0 50 power3.out">`. To cut to a second picture while the words stay, use two layers, one with `data-until="@lost:6"` and one with `data-show="@lost:6"`.

**Things move.**

- Come and go: `data-enter="f frames dx dy size turn blur"` (on frame 0 it is already there and finds its place), `data-leave` the same, `data-pop="f 12"`, `data-fade="f 8"`, `data-slam="f 2.2 5"` (falls onto the page), `data-toss="f frames dx dy peak turn"` (thrown), `data-spring="f dx dy frames"` (flies in and settles), `data-wipe="f 14"`, `data-show="f"`, `data-until="f"`.
- All the time: `data-move="dx dy f0 f1 none"`, `data-zoom="1 1.1"`, `data-turn="-4 3 end"` (from, to, frames, pace, start: `"0 1080 60 szSwing 8"`; an `<i class="o-hand">` turns about its foot, as a clock's does), `data-float="px degrees seconds"`, `data-boil="3 0.3 3"` (flickers like flame or handmade paper), `data-tilt="16 -24 5 -9 0 end"` (turns in space; its parent has `o-space`), `data-sheen="f"`, `data-focus="f 14 12 0"` (comes into focus), `data-dim="f 10 0.3"`, `data-blink="every 30"` (a lamp, a REC sign, a clock's colon) or `"18 70"` (an eyelid, shut on those frames).
- Say something: `data-count="0 32 f0 f1"` with `data-suffix=" km"`, `data-prefix`, `data-decimals`, or as a clock with `data-format="h:mm:ss"` or `"m:ss"` (the values are then seconds); `data-grow="f 14"` (a bar from its foot; add `x` for from the left; `"f 60 none"` runs at an even pace, and so does `data-wipe`); `data-draw="f 14"` (an SVG line with `pathLength="1"`); `data-type="f"`, `data-typeclip="f 30 20"` (typed; `data-caret` adds the cursor); `data-swap="0,14,28"` (its children take turns); `data-cycle="0 5"` (the same, over and over: a walk, a hand).
- Touch: `<i class="o-tap" style="left:…; top:…" data-tap="f">` and `data-press="f"` on what it touches; `data-scroll="900 f0 f1"` (a page under a thumb); `<i class="o-cursor" data-path="0 0 0 | 20 300 -120">`; `data-shake="f 14 8 6"` (a phone that buzzes).

- Weight and life: `data-drop="f frames px give"` (falls and lands, giving a little), `data-letters="6 3"` (each letter of a word falls and lands; `rise` or `pop` as third word), `data-sway="degrees seconds"`, `data-breathe="0.016 2.2"`.

One thing may have several of these: places and turns add up, sizes multiply, and its own `rotate`, `scale` and `filter` in the style stay as they are. Only two that both change how visible or how sharp it is (enter, leave, drop, slam, stick, spring, pop, fade, show, dim, focus) can't share an element at the same time: `build` says so, and the second goes on a box around it. `float` and `sway` don't share one either.

**Words.** `data-words="@line:2-4-2 mask"` shows words 2 to 4 of the line, each as it is said (here two frames early); the element holds exactly those words. Without a voice: `data-words="6 4 mask"`, from frame 6, one every 4 frames. Kinds: `mask` (rises out of its own line, the calm default), `snap` (simply there, crisp), `pop`, `rise`, `slide`, `blur`, `punch`, `flick`. Sizes: `t-huge` 268, `t-big` 154, `t-head` 108, `t-mid` 72, `t-text` 43, `t-small` 31 px, or your own `font-size`. Voices: plain (sans), `serif`, `heavy`, `cond`, `typed`, `hand`; `num` for figures. A `letter-spacing` such as -.055em is for the plain sans in large sizes; `heavy`, `cond` and `hand` are drawn tight already and get none. Position: every `t` is one centred line, and `left:300px` in its style is where its middle goes; the class `left` sets it at the left, `wrap` lets it break. Colours: `acc`, `white`, `black`, `dim`; `lift` for words on a photograph. Lines of different sizes, set off against each other: `<div class="lock" style="left:50%; top:420px">` with a `<p>` for each line, moved with `margin-left`.

**Grounds** `g g-night|g-ink|g-soft|g-paper|g-white|g-studio|g-flat` (`style="--x:540px; --y:700px"` places the light, `--tone:#f5b81a; --floor:1290px` for a studio), over them `g-lines` or `g-dots`. **Light** `o-shade-t|b|l`, `o-shade`, `o-vignette`, `o-pool` (a glow: `--light:rgba(255,190,80,.9)`), and `data-lit="assets/art/p/desk.jpg 0.6"` on a thing you lay on a photograph: that photograph's light and shadows go on across it (0.4 for a screen, 0.7 for deep shadows). The lettering follows a ground: light on a dark one, dark on a light one, also when the scene or the screen has its own `background:#…`. `build` measures every text in every scene; what it calls unreadable stops the film. **Parts** `o-frame (sharp, edge)`, `o-card`, `o-glass`, `o-tag (dark, tone, line)`, `o-btn`, `o-note` (a notification), `o-bubble (me)`, `o-comment`, `o-track` with `o-fill`, `o-bar`, `o-ground` (the shadow where a thing stands), `o-near|nearer|far` (out of focus), `plate` (a picture whose four sides fade into the ground), `melt left|right|top|bottom` (one side does). **Screens** `o-space > o-phone > o-screen` (640 × 1312, the screen 606 × 1278), `o-window` with `.bar > .url` and `.o-screen`.

**The creator's screens.** A screenshot goes into the phone as `<img class="page" src="inputs/screen-1.png">`, at its own proportions, and stays readable: show the whole phone once, then go so near that the part being talked about fills the frame. Put the tap, the highlight or the cut-out of one card over the real picture at its place. Never redraw, translate or correct their app. Hide private data with a plain bar in the ground's colour. Only when no screenshot was given do you build a screen, from what the brief says and nothing more.

**Spoken words as captions** (over footage, or for a film full of screens): `<film captions="bold" captions-y="1240" />` (also `heavy`, `clean`, `box`, `dark`). `data-nocaps` on a scene that has its own lettering. Never the same words twice on the screen.

**Other frame sizes.** The frame is in "This production" above; positions are px of that frame. Wide (1920 × 1080): words on one side, the thing on the other. Square and 4:5: the thing in the middle, words above or below.

**Where words may stand** in 9:16: between 230 and 1430 px from the top, 84 px from the sides. Lower down the platforms put their own caption and buttons; only small notes go there.

**What the page must have, or it looks cheap:**

1. **The first frame is a cover:** the thing, large, and the first words plainly there, without an entrance. They are a whole thought: "Make Saturday a coffee day" stands there complete, not "Make Saturday" with the rest a second later.
2. **No cut onto an empty ground.** What the scene is about is there on its first frame, moving.
3. **The picture is the sentence.** On "drowning", water rises. On "lands", it lands. If the sentence could stand under another picture, find the right picture.
4. **Large.** The thing fills a third to all of the frame and may run off an edge.
5. **Three planes** in most scenes: ground, thing, something soft near the lens; or a photograph with depth of its own.
6. **At least every third scene is a mechanism:** water that rises, a scale that settles, rays that bend, a ring that fills, a road that streams, a list that sorts itself, a page that scrolls to the point.
7. **Light and value change:** after three dark scenes a light one. After three full photographs a ground.
8. **Every object stands on something or flies on purpose:** `o-ground` right under its foot, or `data-toss`.
9. **One accent** for the one thing that matters in a scene.
10. **The end card finishes building, then stands still** for about two seconds: the line to keep or the name, the logo from `inputs/`, one action. Its parts arrive one after another, large, and use the whole height. A card that is complete at once and stays four seconds looks as if the film had stopped.

`build` prints the scenes and what is wrong with the page. Then `look` (a still of each scene) and `look 4.2 4.4 4.6`. Build and look scene by scene; don't write the whole film blind.

## 4. The sound → `film/sound/sound.json`

```json
{"score": {"mood": "epic", "sections": [{"from": 0, "energy": 0.25}, {"from": "@beam:7", "energy": 0.7}, {"from": "@end", "energy": 0.6}]},
 "rooms": [{"sound": "waves/sand", "from": "@lost", "to": "@rings", "level": -32}],
 "foley": [{"at": "@beam:1", "sound": "glass/set", "level": -22}, {"at": "f102", "sound": "metal/drop", "level": -20}]}
```

- The score is written for this film's length and cuts. `sounds moods` describes the moods; `energy` follows the argument, and drops before the thing that matters.
- A loud, funny or fast film: mood `street`, a beat with a heavy bass. `"runs": [{"at": "f9", "notes": 3, "every": 4.5, "with": "vibraphone"}]` in the score gives things that land one after another a note each.
- A tune of the film's own, for a film about music or a joke that comes back: `"tune": {"notes": "5 5 6 5 3 . 2 1:4", "with": "celesta", "play": [{"at": "f0", "stop": 6}, {"land": "@finish:9"}]}` in the score. The notes are steps of the key (1 = home, 8 = the home above), an eighth each, `.` a rest, `:4` four times as long. `stop` breaks it off, `land` puts its last note on that word, `up: 12` plays it higher.
- `rooms` are places one can hear: a fire, waves, rain on a window, a street. A film of photographs lives from them.
- `foley`: a real sound for each thing that visibly lands, turns, pours or closes, on its frame. `sounds glass` searches; use a name exactly as listed. No sound for a word that appears.
- The creator's own music, in place of the score: `"music": "inputs/song.mp3", "music_from": 12.5` (seconds into it).
- `"score": false` is only for a film whose creator asked for no music, or whose footage brings its own.

## 5. Before you stop

Run `draft`, open every sheet, and answer honestly:

- Would the first second stop someone who doesn't care about the subject?
- With the sound off: is the argument still there? With the pictures off: does the script still make sense?
- In the cuts sheet: is the first frame after each cut already the next subject? Is there a frame that is empty, blurred without reason, or showing the edge of a picture?
- Is every word right, inside the frame, readable on a phone, and there when it is said?
- Is each thing in its right place: does it stand on its shadow, does the label name what the picture shows, does the tap hit the button?
- Which scene is the weakest? Give it a new idea, not a new effect.
