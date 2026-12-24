# The look of this template: words inside objects, cuts that match

A thought of 20 to 45 seconds in which every phrase is typed into its own believable object: a search box with suggestions, a note on a phone, a social post, a track in a playlist, a poster on a wall, a race card with two bars, a chat, a page with one lit line, a camera's viewfinder. Each cut lands on a shape of the object before. There is no example film for this look yet, so plan from this page: write down for every cut which shape hands over to which.

This replaces section 0 above. The objects are built in the page, with the general kit.

## The plan: one object for each phrase

Before you write the page, make a table: phrase, object, what happens inside it, which of its shapes becomes which shape of the next one. An object that could hold any phrase is the wrong one. "Nobody finishes it" is a progress bar that stops; "three people replied" is a chat with three bubbles. Never the same kind of object twice in a film. Neutral designs only: no real service's logo, colours or name, unless the film is about it.

## The cut

`data-match="#from #to 14"` on the scene that arrives: `#to` begins exactly where and as large as `#from` was, and grows into its own scene. It works between two shapes of about the same form: a pill and a bar, a round avatar and a dial, a card and a window. Give both an `id`. Change to another kind of cut after two of them: a push through the middle (`data-out="none 0 1.7 9 1.3"`), a punch, a plain cut on the word.

```html
<section class="scene" data-f="0-40" data-push="1 1.05 0.5 0.45">
  <div class="g g-soft"></div>
  <div class="at" id="ask" style="left:90px;top:760px;width:900px;height:148px;border-radius:74px;background:#fff;box-shadow:0 30px 60px rgba(20,24,40,.16)">
    <p class="t left" style="left:64px;top:42px;font-size:56px;font-weight:560;color:#17181c" data-type="4" data-caret>how to start a hard</p>
  </div>
</section>
<section class="scene" data-f="40-90" data-match="#ask #bar 14">
  <div class="g g-ink"></div>
  <p class="t white" style="top:560px;font-size:96px" data-words="10 4 mask">Do four minutes of it.</p>
  <div class="at" id="bar" style="left:120px;top:840px;width:840px;height:96px;border-radius:48px;background:#2a2d38;overflow:hidden">
    <div style="position:absolute;inset:0;border-radius:48px;background:var(--accent)" data-grow="16 26 x"></div>
  </div>
</section>
```

## What makes it look real

- **An object has everything it would have:** a search box has a caret and suggestions, a note has a date, a post has a small round picture, a time and a count. Small print is real words, never grey bars.
- **It stands in space.** Tilted in most scenes (`o-space` around it, `data-tilt="14 -22 4 -8 0 end"`), with something soft in front and behind (`o-near`, `o-far`). A flat card in the middle of the frame is a slide.
- **Typing is acting.** `data-type` with `data-caret`, sometimes with a wrong word that is taken back. The word that matters gets a colour, a line, a stamp.
- **Very little stands still:** each scene pushes, pulls or turns from its first to its last frame, and once in a film the camera jumps closer for a moment (`data-punch="20 1.6 0.5 0.5; 26 1"`).
- **Light and dark take turns.** Two or three dark scenes in ten.
- Real objects help: a photograph of a desk, a wall or a hand with a phone (`art`), with the page's object laid on it.
- **The end** is one object with the last line, still for two seconds.

The voice, if there is one, is close and quick; the objects change on its words. A dark, driving score fits: mood `tech` or `street`.
