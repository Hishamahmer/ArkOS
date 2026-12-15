# How their scripts are built, and how to write one on any topic

Every one of the nine reference reels is driven by a short spoken script; the words on screen follow the voice.
This file takes the nine scripts apart and turns what they share into a way of writing a new one.

**Where the numbers come from.** The scripts were read off the reels' sound with `tools/transcribe.py` (Whisper
large-v3; `study/reels/R<n>/measures/transcript.*`) and counted with `tools/voice_stats.py`
(`study/voice_all.json`). The recogniser is good to about 3 frames and can mishear a name ("Kai Tanat" is Kai Cenat).
How the words show on screen is from the frame-by-frame breakdowns (`study/reels/R<n>/BREAKDOWN.md`, section 1).

**The references' sentences are quoted here as evidence only. A script of ours never reuses one of them.**

## 1. The numbers

| | The nine reels | Write to |
|---|---|---|
| Words | 37 to 71, median 49 | 36 to 50 |
| Spoken length | 14.1 to 20.0 s | 15 to 21 s |
| Whole reel (with the end card) | 15.6 to 22.7 s | 17 to 23 s |
| Pace inside a sentence | 3.1 to 4.05 words a second, median 3.43 | 2.5 to 2.9 (the voice at its own speed, never sped up) |
| Pace over all (words for each minute of the spoken length) | about 195 to 205 | **135 to 150** |
| Pause between sentences | 0.24 to 0.52 s, median 0.36 s | 0.36 to 0.45 s |
| Words in a sentence or clause | median 5 | 3 to 9; one longer line at most |
| Scenes | 7 to 11 a reel (R6: 9, R8: 11, R9: 7) | one scene for each sentence or clause |
| A scene | 52 frames at the median (1.7 s); half of them 1.3 to 2.4 s | 3 to 6 spoken words, so that a scene still lasts 40 to 75 frames |
| The voice starts | at 0.00 s, on the first frame | on the first frame |
| The voice ends | 0.2 to 0.9 s before the end card | 0.3 to 0.8 s before it |
| End card | 1.1 to 3.0 s, still | 2.0 s |

**Why ours is slower than theirs.** The references' narrator speaks about 205 words a minute. On 1 Dec 2026 the user
called a narration of 168 words a minute "over fast" (another project), and asked for a natural pace of about 130
to 150, made to fit by having fewer words, never by speeding the voice. So we keep their word count at the low end,
their reel length at the high end, and cut the picture on clauses, so that scenes stay as short as theirs. If the
user asks for the references' pace, only `speed` and `pause` in `script.json` change.

## 2. Two kinds of script

- **Advice** for people who make content or run a brand (R1, R2, R4, R5, R6, R8, R9): one belief the viewer holds
  is turned over, and the last line tells them what to do.
- **A profile** of one person in the news (R3 Kai Cenat, R7 Owen Cooper): what he did, three facts that raise the
  stakes, his name, and a last line that says more is coming.

## 3. The shape (every reel has these four parts, in this order)

| Part | What it does | Share of the words | In the references |
|---|---|---|---|
| **Hook** | names the viewer's belief or situation in the first sentence | 6 to 12 words, the first 2 to 3 s | see the table below |
| **Turn** | says it is wrong, or what is really going on | 4 to 10 words | "You are wasting time." (R2) / "They have an attention problem." (R8) / "But here's the truth. There is no magic pill." (R5) / "It's not the algorithm." (R9) |
| **Body** | two to four short beats that prove or unpack the turn; often a list of three | 12 to 30 words | "It's hard work, daily grind, skill over scroll." (R5) / "No storytelling, no scripting, just flashy transitions." (R4) / "Build loyalty with value, consistency, and storytelling" (R6) |
| **Close** | one line the viewer keeps, then (since R4) an offer to comment a word | 5 to 9 words, plus 8 to 14 for the offer | "You're not just creating content. You're creating you." (R1) / "Want the full step-by-step guide? Comment audience, and I'll send it to you." (R6) |

### The nine hooks

| Reel | First sentence | The move |
|---|---|---|
| R1 | "Your brand isn't just a logo." | denies the small version of a big thing |
| R2 | "Still using hashtags to grow in 2025?" | asks about a habit, with a date, so that it sounds out of date |
| R3 | "He didn't just go viral, he flipped the whole streaming world on its head." | "didn't just X, he Y": a bigger claim after a known one |
| R4 | "This might sound stupid, but the market isn't saturated with video editors." | admits the claim sounds wrong, then makes it |
| R5 | "Everyone's chasing shortcuts, looking for that magic pill." | says what everyone does |
| R6 | "This is the real reason your audience keeps vanishing overnight." | promises the hidden cause of a pain |
| R7 | "He didn't just act." | the same move as R3, in four words |
| R8 | "Most brands don't have a sales problem." | denies the problem people think they have |
| R9 | "If your brand is posting consistently but still not growing, here's the part nobody tells you." | names the viewer's exact case, then promises what is kept from them |

Seven of the nine hooks hold a "not" ("isn't", "didn't just", "don't have", "not growing"): the hook is the denial,
and the turn is what stands in its place.

### The closes

- R1, R2, R5: an order to the viewer ("So stop chasing shortcuts and start creating scroll-stopping content.").
- R3, R7 (profiles): the name with a title, then "And this? This is just the prologue." / "This is only the
  beginning."
- R4, R6, R8, R9 (from late July 2025 on): the line to keep, then an offer for one word in the comments ("Comment
  hook below."). The word is the script's subject in one word: editor, audience, hook, roadmap.

## 4. How the sentences are written

- **Second person, present tense, short.** "You are just posting content, but you don't have any real connection
  with your audience." The viewer is "you" or "your brand"; the profile's subject is "he".
- **Pairs that oppose each other.** "not X. It's Y", "X mean nothing if Y", "stop X and start Y".
- **Lists of three**, the third a little longer or turned ("no storytelling, no scripting, just flashy
  transitions"; "every post, every reel, every frame builds trust").
- **Plain words; one figure of speech at most** ("magic pill", "attention is the new currency").
- **A thing in every beat.** Each sentence names something that can be shown: a logo, a megaphone, a mask, an eye
  (R1); a clock, a coin (R2); a pill, a frame, a phone (R5); a brain, a statue, three pills (R6); an eye, a ring of
  phones, banknotes (R8); a phone, a text selection, a music player, a folder with a map (R9). A sentence that names
  nothing leaves the picture with only lettering.
- **One authority at most**, named and real ("According to Adam Mosseri, the CEO of Instagram", R2).
- **No filler openers** ("So", "Well", "Basically" never start a script; "So" only starts the close).

## 5. From the voice to the words on screen

- **The screen shows what the voice says, as it says it** (R8: the word shows 1 frame after it is spoken, at the
  median of 46 words; R9: 1.4 frames before, at the mean of 56). Within a line the words keep a steady beat of 4 to
  8 frames, which is why single words run a few frames early or late.
- **The voice leads the picture across every cut**: a scene's first word is spoken 1 to 7 frames before the cut
  to that scene (R9).
- **The screen shortens a little**: contractions are opened ("you are", "i will"), small words dropped, and the
  list items become labels. R1 keeps only the key words ("JUST A LOGO", "YOU MOVE", "YOU SPEAK", "YOU SHOW UP").
- **Each sentence is set as a two-level line**: a lead-in (lighter or smaller, or in the serif) and the stressed
  words (bold, larger, or white in a dark box). So when writing, mark in every sentence the 1 to 3 words that carry
  it: they become the heavy line.
- **A small paragraph of 2 to 4 lines** may stand under the subject: real sentences about the scene's key word, not
  spoken (R6, R8, R9). It is written with the script.
- The spelling on screen is theirs to get wrong ("loyality", R6); ours is checked.

## 6. Writing one on any topic

1. **The belief.** Write down what the viewer believes or does about the topic, in their words.
2. **The turn.** Write what is true instead, as one sentence of at most ten words.
3. **Three proofs or steps**, each something that can be shown. If a beat has no thing to show, change the beat.
4. **The line to keep**: the turn again, sharper, in at most nine words.
5. **The close**: an order, or the offer for one comment word (only if the user wants a call to action).
6. Fit it to the table in part 1: count the words, then let `tools/voice.py` speak it and read the pace it reports.
   Over 150 words a minute: cut words (a filler line first, never a fact), never speed the voice up.
7. Mark each sentence's heavy words, and write the small paragraphs.
8. Break it into scenes: one for each sentence or clause, 3 to 6 words each (a long sentence is cut at a clause,
   on the word where its second thing appears); name each scene's thing.

**A profile** follows the same steps with facts in place of proofs. Every fact (a number, an award, an age, a
name) is checked against a source before the voice is made, and the script file keeps the source beside it: a
profile with one wrong fact is worse than no reel.

### The skeleton

```
HOOK    (6-12 words)   the belief, with a "not" in it or a question
TURN    (4-10 words)   what is true instead
BODY 1  (4-9 words)    a thing that can be shown
BODY 2  (4-9 words)    a thing that can be shown
BODY 3  (4-9 words)    a thing that can be shown   (two beats are enough for a short reel)
KEEP    (5-9 words)    the line the viewer keeps
CLOSE   (0-14 words)   an order, or the offer for one comment word
[end card: 2 s, no voice]
```

### An example of ours (style test 2: 49 words, 20.9 s spoken, 141 words a minute, ten scenes)

| Part | Spoken | Scene(s) and their things | Heavy words |
|---|---|---|---|
| Hook | "You don't need more hours." | a stopwatch | more hours |
| Turn | "You need fewer tabs." | a browser window, one tab chosen by a cursor | fewer tabs |
| Body 1 | "Every open tab is a promise you haven't kept." | two scenes: nine tabs piling up / a note with four unticked boxes | open tab; promise |
| Body 2 | "And every buzz from your phone opens one more." | two scenes: a phone that shakes, with two notifications / one dark tab sliding into the row | buzz; one more |
| Body 3 | "So close the door, silence the phone, and pick one thing." | one list scene: a door, a bell struck through in red, one ball, numbered 01 to 03 | door, phone, one thing |
| Keep | "Focus isn't found. It's protected." | a padlock; the verdict in a dark box | It's protected |
| Close | "Start with the next ten minutes." | a "10" inside a ring that draws itself | 10 minutes |

The script is `tests/style-test-2/script.json`; the film that came of it, `tests/style-test-2/renders/`.

## 7. Checks before a voice is made

- 36 to 50 words; no sentence over 14 words; at least six sentences.
- The first sentence can stand alone as the reel's cover.
- Every beat names a thing; no two beats show the same thing.
- Nothing about a real person, product or number that has not been checked; no promise the user would not make.
- Read aloud once at speed: no tongue-twisters, no two stressed words side by side.