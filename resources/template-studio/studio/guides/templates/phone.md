# This template: a screen from the app, as an ad

The app's own screen is the picture. The phone only holds it.

- The screenshot (`inputs/product.png` or `inputs/…`) goes into the phone at its own proportions, `<img class="page" src="inputs/…">`, never stretched, never redrawn. Is it longer than the screen? Show the part that matters.
- The phone is large: at least 60 % of the frame's width, or so near that it runs off two edges and one card on the screen can be read from a distance. A slight turn (`o-space`, up to 14 degrees) gives depth; more makes text unreadable.
- Lift the one element the headline speaks about out of the screen: cut it from the screenshot (`"key": "none"`, `box`), 1.2 times as large, over its own place, with a soft shadow.
- Headline from the brief, above or below, never over the screen. Call to action as `o-btn` only if the brief gives one.
- Status bar, names, balances, messages: plain bars over everything private.
- `settings.color` is the creator's colour if they chose one; else take the ground from the app's own accent, darker or lighter.

**No screenshot supplied?** Build one screen from the brief: one title, one main element, one button, in a real app's proportions. Nothing on it that the brief doesn't say. Mention at the end that a real screenshot belongs there.
