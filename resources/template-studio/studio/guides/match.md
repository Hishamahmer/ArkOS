# The look of this template: words inside objects, cuts that match

A thought of 20 to 45 seconds in which every phrase is written into its own believable object, and each cut lands on a shape of the object before. The example, `earworm`, is a film about songs that won't leave the head. Open its sheets first (`example`), then its page: `examples/earworm/film.html`.

This replaces section 0 above. The objects are built in the page, with the general kit and the ready-made things below. Photographs carry them: a wall, a desk, a night table, a mouth.

## The plan: one object for each phrase

Before you write the page, make a table: phrase, object, what happens inside it, which of its shapes becomes which shape of the next one. From the example:

| Phrase | Object | What happens in it | What hands over |
|---|---|---|---|
| There's a song in your head. | a printed record sleeve on a shelf, a window's light on it | the record turns where the brain would be | its yellow label is the play button |
| You didn't press play. | a music player | the time runs all the same | the repeat sign |
| Same line. Over and over. | the song's words | the light jumps between the same two lines, faster and faster | the counter's pill |
| At three in the morning. | an alarm clock on a night table | 3:12 turns to 3:13, the words glow on the wall | its dark face is the search card |
| So why won't it stop? | a search with proposals | typed, and the last proposal is the answer | whip up |
| … what isn't finished. | a note with ticked tasks | what is done fades, one ring stays open | the ring is the song's knob |
| Play the song right to the end. | the song's bar | it fills with the voice and turns mint | the bar is a stick of gum |
| Or chew gum. | the stick | printed on its wrapper | the mint is a marker's line |
| Somebody tested it. | the study's first page, a sticky note on it | the marked words, the note stuck on | whip left |
| A busy mouth is bad at humming. | a gum bubble | it grows with the words | it bursts, and there is the record again |

- An object that could hold any phrase is the wrong one. "Nobody finishes it" is a bar that stops; "three people replied" is a chat with three bubbles. The object proves the phrase.
- Never the same kind of object twice. About half of them from the real world (paper, gum, a clock, a hand, a street), half screens. Ten cards of an interface in a row are a slide show.
- The end takes up the beginning: the first object again, changed by what was said.
- Neutral designs only: no real service's logo, colours or name, unless the film is about it. A study, a number, a quotation is real and looked up, and its page shows the true title and names.

## The cut

`data-match="#from #to 14"` on the scene that arrives: `#to` begins exactly where and as large as `#from` was, and goes to its own place. With `camera` at the end (`"#label #go 18 camera"`) the whole picture does it: it begins as near as the first thing was and pulls back. Give both things an `id`. They need about the same form: a pill and a bar, a ring and a knob, a label and a button, a card and a page.

- **Go to the thing before the cut.** A push into it, and the cut comes when it is large: `data-push="1.0>5.2 38 end-1 0.872 0.704 power4.in"`. It ends on `end-1`, the last frame, or the shapes miss each other. Where to aim: for a thing at `p` (its middle, as a share of the frame) and a push to the size `s`, the point `(s × p − 0.5) ÷ (s − 1)` brings it to the middle.
- **After the cut the picture moves on**, by the `camera` match or by a push that goes on: `data-push="1.0>1.6 24 46 0.48 0.48 power3.inOut; 1.7 46 end-1"`.
- After two or three matches another kind of cut: a whip (`data-out="up 0.2 1.0 8 1.5"`, then `data-in="up 0.26 1.14 20 14"`), a plain cut on the word.
- Look at both sides of every cut: `look 1.87 1.95`. The same place, the same size, the same form.

## Things that are ready (style them, fill them, put them in space)

They bring their design, not their content. Real words everywhere, never grey bars. `<i class="ic NAME">` is a small sign in the text's colour: play pause next prev repeat shuffle heart search mic send plus check close back more share reply bell lock eye clip list pen camera signal wifi battery.

```html
<!-- a search, and what it proposes; add "dark" to both for night -->
<div class="search" style="left:90px; top:420px; width:900px"><i class="ic search"></i><p data-type="@ask 0.6" data-caret>why won't it stop</p></div>
<div class="hits" style="left:90px; top:600px; width:900px"><p><i class="ic search"></i>why won't it stop <b>raining</b></p><p class="on"><i class="ic search"></i>why won't it stop <b>snoring</b></p></div>
<!-- a player ("pale" for a light one): cover, title, seek bar, times, keys -->
<div class="player" style="left:110px; top:300px; width:860px">
  <div class="cover" style="height:470px"><img src="assets/art/cover.jpg" alt=""></div>
  <h3 style="margin-top:40px">You didn't press play.</h3><p>Stuck in your head · Side A</p>
  <div class="seek knob" style="margin-top:46px; --at:.32"><i data-move="86 0 0 end none"></i></div>   <!-- --at: how far it is; the knob takes the bar along -->
  <div class="times"><span data-count="62 64 0 56 none" data-format="m:ss">1:02</span><span>-1:56</span></div>
  <div class="keys" style="margin-top:44px"><i class="ic shuffle side"></i><i class="ic prev"></i><b class="go"><i class="ic play"></i></b><i class="ic next"></i><i class="ic repeat side on"></i></div>
</div>
<!-- a list of songs or chapters; a song's words, the lit line on top of the dim one -->
<div class="queue" style="left:90px; top:400px; width:900px"><p class="on"><i>1</i>The same song<small>Again and again</small><time>2:58</time></p><p><i>2</i>Silence<small>Not available</small><time>0:00</time></p></div>
<div class="lyrics" style="left:100px; top:300px"><p><u>Same line.</u><b data-show="0" data-until="26">Same line.</b></p><p><u>Over and over.</u><b data-show="26">Over and over.</b></p></div>
<!-- a note with tasks; .hi is a marker's line under words -->
<div class="memo" style="left:110px; top:300px; width:860px"><nav><i class="ic back"></i><span>Notes</span><i class="ic share"></i><i class="ic more"></i></nav><time>Monday, 07:42</time><h2>What stays <span class="hi"><s data-grow="20 9 x"></s>open</span></h2>
  <p class="todo"><i></i><b data-pop="8 7"><i class="ic check"></i></b>Pay the rent<s data-grow="11 7 x"></s></p><p class="todo"><i></i>That song</p></div>
<!-- a chat's head, a voice message ("me": sent, "dark": at night), somebody typing; bubbles are o-bubble and o-bubble me -->
<div class="chat" style="top:200px"><i class="ic back"></i><b class="face">M</b><p>Mira<small>online</small></p><i class="ic camera"></i></div>
<div class="voice" style="left:60px; top:460px; width:640px"><b><i class="ic play"></i></b><div class="wave"><i></i><b data-wipe="6 60 none"></b></div>0:14</div>
<div class="dots" style="left:60px; top:660px"><i></i><i></i><i></i></div>
<!-- a post -->
<div class="post" style="left:90px; top:420px; width:900px"><header><b class="face">J</b><p>Jonas Weber<small>4 h</small></p><i class="ic more"></i></header><p>I hummed it in a job interview.</p><footer><span class="on"><i class="ic heart"></i>2,140</span><span><i class="ic reply"></i>318</span></footer></div>
<!-- a record, its sleeve, a poster on the wall, a printed page, a sticky note -->
<div class="vinyl" style="left:240px; top:560px; width:600px"><div class="lab" data-turn="0 380 60 none">SIDE A</div></div>
<div class="sleeve" style="left:110px; top:395px; width:860px; height:1184px; --tone:#f4ead7"></div> <div class="poster" style="left:160px; top:380px; width:760px; height:1060px; --tone:#d8472b"></div>
<div class="paper" style="left:96px; top:214px; width:880px; height:1400px; rotate:3deg"><small>The Quarterly Journal, 2015</small><h1>Want to block earworms? <span class="hi" style="--mark:#a5e6b0"><s data-grow="20 9 x"></s>Buy gum!</span></h1><div class="rule"></div><p>Three experiments examine …</p></div>
<div class="sticky" style="left:440px; top:968px; width:560px; height:462px; rotate:-6deg" data-stick="2 -10"><p>Really.</p></div>
<!-- a clock with lit figures (--d the figure, --dw its width), a calendar's leaf, a till receipt -->
<div class="led" style="left:210px; top:700px; width:660px; height:312px; --lit:#ff4b33; --dw:138px"><i style="--d:3"></i><u></u><i style="--d:1"></i><i style="--d:2"></i></div>
<div class="leaf" style="left:270px; top:560px; width:540px"><b>Monday</b><p>14</p><small>March 2026</small></div>
<div class="receipt" style="left:200px; top:360px; width:680px"><h4>CORNER SHOP</h4><p><span>Gum, mint</span><span>1.20</span></p><p class="sum"><span>TOTAL</span><span>1.20</span></p></div>
<!-- a key, a switch, a sleeping phone's face, a camera's finder, a board of flaps -->
<div class="key" style="left:420px; top:800px; width:240px; height:220px" data-press="12">esc</div>
<div class="switch" style="left:430px; top:860px"><i data-fade="14 4"></i><b data-move="92 0 12 20"></b></div>
<div class="wake"><p>Monday, 14 March</p><h1>3:12</h1></div>   <!-- inside .o-screen (its own ground as a colour in its style: the lettering follows); .status goes there too: <div class="status"><span>7:42</span><i class="ic signal"></i><i class="ic wifi"></i><i class="ic battery"></i></div> -->
<div class="finder"><i></i><i></i><i></i><i></i><p class="rec"><b data-blink="every 30"></b>REC</p><p class="tc">00:00:14</p></div>
<div class="flap" style="left:120px; top:800px; font-size:200px"><b>D</b><b>E</b><b>L</b><b>A</b><b>Y</b></div>
```

What isn't here is easily built or photographed: a road sign, a ticket, a chalkboard, a shop window, a label on a jar, a jersey's back, a page of a dictionary.

## What makes it look real

- **It lies in a photograph, in that photograph's light.** Make the place first (`art` with `"key": "photo"`: an empty wall with a window's light, a desk from above, a night table), lay the object on it, and put `data-lit="assets/art/p/wall.jpg 0.6"` on the object: the light and the shadows of the photograph go on across it (the number is how deep the shadows are; 0.4 on a screen). Give it the shadow that light would throw: `box-shadow:34px 40px 36px rgba(4,14,12,.55), 5px 9px 12px rgba(0,0,0,.42)` for a sun from the upper left.
- **On a built ground** (`g g-blur` with `--c1 --c2 --c3`, `g-wall`, `g-desk`, `g-flat`) a window's light helps: `<div class="beam" style="left:-60px; top:60px; width:1200px; height:1760px; --lean:37deg">`, also `beam slats`.
- **It stands in space.** Tilted in most scenes: `o-space` around it, `data-tilt="12 -24 3 -8 0 end"`, a few degrees of `rotate`; something soft in front and behind (`o-nearer`, `o-far`). A flat card in the middle of the frame is a slide.
- **An object has everything it would have:** a time, a name, a count, a caret, small print in real words.
- **Near, then far, then near.** At least three scenes in which the object is larger than the frame.
- **Light and dark take turns**, and the grounds change colour: two or three dark scenes in ten.
- **Typing and marking are acting.** A wrong word taken back; a marker that hits the one word, one frame after it is said (`data-grow="@theory:8+1 6 x"`), never before; a tick; a stamp.
- **Words printed on a thing lie on it:** `mix-blend-mode:multiply` on paper and packaging, the thing's own angle, its own typeface.

## The sound

The voice is close, quick and dry, and the objects change on its words. The score has a pulse from the first frame (`playful`, `tech`, `street`), and falls away for the one quiet scene. When the film is about music, or has a joke that returns, give it a tune of its own (`"tune"` in `open.md`, section 4). Sounds belong to the objects: keys, a marker, paper that is stuck on, a bubble that bursts.
