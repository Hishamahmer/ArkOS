# This template: one element over the creator's clip

The clip stays what it is: length, cuts, picture, sound. One thing from their app or brand is laid over it: a card, a button, a message, a screen. Nothing else.

**What was chosen** stands in `production.json › settings`: the element is `inputs/product.png`, the clip `inputs/footage.mp4`, `position` is top, center or bottom, `size` its width in percent of the frame. If position or size is missing, choose them from the clip: where nothing important ever happens.

**How to work.**
1. `inputs`: watch the whole clip. Note where faces, hands, products and burnt-in words are, second by second. `format` to the clip's own shape.
2. `film/edit.json`: `{"base": [{"id": "clip", "src": "inputs/footage.mp4", "sound": "keep"}], "tighten": false, "fillers": false}`, so that nothing is cut. Then `edit`.
3. `art.json`: the element with `"src": "inputs/product.png", "key": "none"`, or `"object"` if it has a background that isn't part of it.
4. One scene, class `over`, from frame 0 to the end, `<film base="edit.mp4">`. The element comes when it is spoken of or needed, one or two frames before the word; in a clip without words after about a second. It rises a little and settles in 12 frames, stays long enough to read twice, and leaves the same way, or stays to the end if it is the action.
5. `sound.json`: `{"score": false}`. The clip's sound is the sound.

**It has to belong to the picture:** a soft shadow in the direction of the clip's light, no pure white on a dark scene, the tiniest drift if the camera is held by hand. Its letters stay readable: at least 28 px.

**Never** over a mouth, eyes, hands at work, the product or other words, and not where the platform puts its buttons.

**No clip supplied?** Then a free one (`photo "<scene>" --video`) or a photograph with life in it, and say so. **No element?** Build one from the brief: one sentence, one button.
