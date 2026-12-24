# This template: one satisfying action, one uncut shot

Something fits, sorts, slides, clicks into place. Seen from above, very near, with exactly the sound it makes. No cut, no voice, no music. Eight to twelve seconds.

**The action explains the game** without a word: beads that roll into the cup of their colour, tiles that close a path, dough pressed through a grid. One rule, one move that obeys it, one result.

**Order.** 0 to 5.5 s: very near, the camera hardly moves; approach, touch, movement, settling. 5.5 to 8 s: it draws back smoothly until the whole board is visible. The last two seconds: everything rests, seen from straight above. A game or an app can go on from this frame.

**With a clip from the creator:** the clip is the shot. Find the best uninterrupted passage (`cuts`, `sheet --every 0.1`), keep it in one piece, keep its sound (`"sound": "keep"`), add nothing but what the brief asks for.

**Without a clip** build it in one single scene:
- Pictures (`art`): the board as a full-frame photograph from straight above; every kind of piece as its own cut-out, made in one series with the same light from the same side; the tool or the fingertips.
- All pieces lie in one `div` that the camera moves (`data-zoom="2.6 1 165 240 power2.inOut"`). Pieces travel with `data-path`, `data-move`, `data-toss`; where one lands, its neighbours give way by a few pixels (`data-jolt` is too coarse, use `data-move` on them); each has its own `o-ground`.
- Movement has weight: quick start, soft landing, a tiny settling after it. Nothing slides at constant speed.
- `sound.json`: `{"score": false}`, a quiet room (`room_tone/quiet`), and one real recording for each contact on its frame, softer and lower for small pieces: `cup/set`, `glass/set`, `chips/stack`, `click/soft`, `knock/wood`, `paper/card`. Vary the level by two to four decibels, so that no two sound alike.

**Check frame by frame:** no piece vanishes, doubles or changes size; shadows go with their piece; the last 50 frames are identical.

**Its own invention:** no board, piece, character or name of an existing game.
