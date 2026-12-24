# Ads for an app: the real screens, one story each

An ad for software works when somebody sees their own annoying five minutes disappear. Not features, not menus: one moment before, one action, one result. The creator's own screens are the proof, so they are shown as they are and large enough to read.

## What the production holds

- `inputs/screen-001.png` … are the creator's real screens, in order. `production.json › screens` says for each one from which recording and second it comes (screens with the same `recording` are one session, so their order shows what happened) and, as `focus`, the point the creator marked as important: `{"x": 0.5, "y": 0.78}` in shares of the screen.
- Every file in `jobs/` is one ad. `group` is the feature, `feature` its wording, `style` the kind of story, `seconds` the exact length, `cta` the last line, `variant` either `Base` or `Hook 1`, `Hook 2` …

**Look at the screens first.** `inputs`, then open each one at full size. For each feature write into `film/plan.md`: which screen is the start, which control is pressed, which screen shows the result, and what the labels on them say, letter by letter. If no screen shows the result, choose a claim that a screen does show, and say so at the end.

## The base ad of each feature

| Style | How it runs |
|---|---|
| Product walkthrough | the result first (1.5 s) → where one starts → the one decisive action, very close → what changed → name and action |
| Personal story | in the middle of the problem, in the life of the person who has it → they open the app → the action → what they can do now |
| Little secret | "There's a button here most people never press." → where it is → the press → what it does → why that matters |

- **The opening is not the app.** It is the thing the app is for: the pile of receipts, the tenth message about the same meeting, the shop window at closing time. A photograph or a made picture, one second, then the screen answers it.
- **A screen is a place and the camera travels in it.** The whole phone or window once, for a second. Then so close to the control that it fills half the frame, before it is named. A tap (`o-tap`, `data-press`) on the exact spot. Then the result, just as large. Use `focus` as a hint and check it against the picture.
- **Screens in this order only:** as the app really behaves. Nothing is drawn into them, corrected or translated. Private names, balances and addresses get a plain bar.
- To lift one card out of the screen, cut it out of the screenshot (`"key": "none"` with a `box`) and lay it over its own place, 1.15 times as large, with a shadow. Everything else goes back (`data-dim`).
- 15 s: hook 3, problem 2, action 5, result 3, end card 2. 20 s: 3 · 3 · 7 · 4 · 3. 30 s: 3 · 5 · 12 · 6 · 4. 45 s: two actions, no more.
- The length is exact, to a tenth of a second. The last scene's `data-len` makes it so.

## The other openings

A set of ads that differ only in their first seconds shows which opening works. So everything after the opening has to be the same, picture and sound.

1. Finish the base ad completely: `draft`, look, repair. Its opening line has a fixed place, for example `{"id": "hook", "at": "f3", "until": "f84", "text": "…"}`, and the second line starts at a fixed frame: `"at": "f92"`. The first scene is `data-f="0-90"`, or two scenes that end at 90.
2. `./studio.cmd vary --job 2` makes the next ad a copy of it (`--from 12` for a feature whose base is output 12).
3. In `film-002/` change the text of the opening line and the scenes before frame 90, nothing else. New picture, new idea, same length.
4. `voice --job 2`, `build --job 2`, `look --job 2 0.5 1.5 2.9 3.2`, `draft --job 2`.

Openings that differ in kind, not in wording: the problem in one picture · the result, before anyone knows how · a common mistake · an objection said aloud ("I don't have time to set this up") · a question only the right person has · the control itself, very close · a comparison: before and after in one frame · a number the creator gave.

Work group by group: base, then its openings. If you run out of time, finished groups are worth more than many begun ones.
