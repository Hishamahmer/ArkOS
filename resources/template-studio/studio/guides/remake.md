# The remake: their form, your content

You make the same film a second time for another brand. Two people who watch both side by side should see the same cuts on the same moments, the same thing in the same place at the same size, words that arrive in the same way, the same energy. And everything they see is another one: brand, people, place, things, wording, music. The table of looks above doesn't apply. The original decides the look.

## 1. Take it apart

Run `./studio.cmd apart`, read `review/reference.md` from top to bottom and open every picture it names. For each shot it gives: its frames, counted the way your own film counts (30 a second, so they go straight into `data-f`); what the camera does; where the face is, how large, and how that changes; every word with its frame; what appears, changes and leaves, and where; the loud moments; the music.

It measures, it doesn't understand. Look at each shot yourself and at everything the sheet leaves open: `sheet inputs/reference-only.mp4 --from 3 --to 5 --every 0.1`. Then write `film/plan.md`, one row for each shot:

shot | its frames | what is seen | its job: hook, proof, turn, offer, name | **what stands there in ours** | camera and size | words on screen: where, how large, how they build up | sound

A joke, a play on words or a trick that only works with their product needs one of ours with the same turn at the same moment. Find that first. It is the film.

## 2. What stays, what changes

| Stays | Changes |
|---|---|
| the order of the jobs, the length, every cut to the frame | brand, product, claim, offer, call to action |
| how long each sentence lasts, and the pause after it | every sentence |
| the place and size of the main thing, how full the frame is | people, places, things, pictures |
| where the lettering stands, its size, how it builds up: whole, line by line, word by word | the typeface, the colours: the creator's own |
| camera moves with their first and last frame | the music; but none where theirs has none |
| how light, busy and loud it is | every logo |

Never theirs: a picture, a sound, the voice, a slogan, a number. A number in their film is their offer. Where the creator gave no number of their own, another strong word stands there just as large: a verb, the thing's name, the problem.

`format` says which shape the film has. A remake takes the original's by itself.

## 3. The script, to the frame

`apart` also wrote `review/reference-script.json`: one entry for each of their sentences with its first frame, its last frame and its syllables. Take it over into `film/script.json` and write our sentence into each:

```json
{"voice": "am_michael", "lines": [
  {"id": "name",  "at": "f7",  "until": "f45",  "text": "This is Tide Card."},
  {"id": "offer", "at": "f46", "until": "f115", "text": "Nothing to pay when you spend abroad."}]}
```

About as many syllables as theirs, a third more or fewer at most. `voice` then reads every line so that it fills its place, and names those with too many words. Change the words, not the time. The stressed word sits where theirs sits, because the picture answers it.

Does nobody speak in the original? Then there is no script, and the times come from the sheet.

## 4. The page

- One scene for each shot, with the original's own frames: `data-f="0-343"`. The frame of every cut is exact; everything else follows from it.
- A jump closer inside a shot is `data-punch` on that frame. A slow move is `data-push` or `data-zoom` with the frames and sizes from the sheet: a face that grows from 40 to 48 % of the width is a zoom of 1.2.
- What appears on their frame 49 appears on ours, at the same place, and takes as many frames to arrive. Their word that covers a third of the frame is a word that covers a third of the frame.
- Their page is white and calm? So is ours. Don't add planes, notes and effects the original doesn't have. Don't leave out one it has.

## 5. The person in front of the camera

Most ads are carried by somebody who talks. In this order:

1. **The creator's footage.** Put it through `edit`: the same sentences in the same order, cropped so that the face is as large and stands where theirs stands (`zoom`, `focus`). A person speaks at their own pace, so here the cuts follow our words. Keep the order, the framing and the graphics, and let the length differ.
2. **No footage.** The voice stays as a voice-over, and the person's place in the picture is taken by something else that is alive, as large as they were and in the same spot: a hand that holds and turns the product, hands at work, what the person would see before them, the place where it happens with something moving in it. It changes when they changed: where they moved closer, go closer. In the small round picture of a presenter stands a detail of the thing.

Never a still face with a voice, as if it spoke. Never a look-alike of the person in the original. In your last message say plainly that nobody speaks to the camera in this version, and add the script with its times, so that the creator can record it: with that clip, the film comes closest.

## 6. Moment against moment

`draft` lays both films over each other: ours in the upper row, the original below, at the same second, and once after each of its cuts. Go through every pair. Is the main thing as large? In the same place? As many words? As full, as light, as calm? Then write down the three pairs that are furthest apart, repair those, and draft again. Two to five rounds. It is done when nine pairs of ten are plainly the same shot for another brand, and when somebody who sees only our row would never think of theirs.

Remakes fail in these places:

- the first frame: theirs is full and in motion, ours is still arriving;
- the lettering is smaller, thinner or later than theirs;
- the thing that replaced the person is small, or stands still for four seconds;
- a cut is off by five frames because it followed our voice instead of the sheet;
- a number or a promise of theirs was taken over;
- the end card misses its rest, its one action or the creator's logo.
