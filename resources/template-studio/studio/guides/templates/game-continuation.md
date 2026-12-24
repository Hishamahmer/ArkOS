# This template: the game goes on from the last frame

An opening shot ends on a resting board. From exactly this picture on, somebody plays: two good moves, a mistake one would make too, and a clean end.

**The join.** `sheet inputs/footage.mp4 --every 0.1 --from <last 3 seconds>`: find the last frame in which everything rests. Save it: `frames inputs/footage.mp4 --at 9.9 --save film/photos/board.png`. The opening goes through `edit` up to this frame; the next scene shows the saved picture at the same place and size. Nobody may see where one ends and the other begins: compare both frames at full size.

**The board, in numbers.** Write into `film/plan.md`: the grid or the places in px of the frame, every piece with its place and colour, the rule, every move (from, to, why it is allowed, what it brings), the score after each. Play it through on paper first. An impossible move is the first thing the audience writes under it.

**The moves.** Cut the pieces that move out of the picture (`"src": "film/photos/board.png", "key": "object", "box": […]`) and cover the empty place with a piece of the board's own ground. A finger or pointer arrives (`data-path`), touches, then the piece moves, lands, settles. Real sounds of the material. Points count up only when something was won.

**Order after the join.** first move, easy (2 s) · second move, better, more happens (3 s) · the mistake (2 s) and a short stop · the moment one sees the solution · solved, or left open so that one wants to do it · the name and one action from the brief.

**Without an opening clip** make the opening yourself as one uncut shot from above (see the kit: one scene, the camera draws back) and go on from its last frame.

**Never** a payout, a balance or a prize that the brief doesn't give, and no board, piece or character of an existing game.
