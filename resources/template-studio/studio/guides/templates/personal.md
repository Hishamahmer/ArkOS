# This template: the same film, made for each person who gets it

A pitch for twenty people. Ninety percent is the same demonstration. What makes them watch is the first sentence and one example that could only be theirs.

Each line of the brief is one recipient. **What changes:** the greeting with the name (up to 3 s), one example from their work (5 to 8 s), the closing line. **What never changes:** the demonstration in the middle, its voice, sound and length.

**How to work.**
1. Finish output 1 with its recipient. The personal lines have fixed places in `script.json` (`"at"`, `"until"`), so that the middle always starts on the same frame.
2. `vary --job 2`, then change only name, example and closing, in the text, the page and the pictures.
3. After the last one, search every `film-*/` for the names of the others. One wrong name ruins all of it.

**Names** are spelled exactly as in the brief, on the screen and in the voice. `voice` says which ones it may have said wrongly: write them as they sound under `"pronounce"` and listen to what the check heard. If a name stays wrong, let the voice greet without it and show the name in large letters.

**The example** comes from the brief or from the company's own public page, which you opened: what they sell, where they are, what their customers do. It is friendly and exact, never a criticism, and never something about the person that they wouldn't expect a stranger to know. If you know nothing about them, take the everyday situation of their trade.

**The demonstration** follows the rules for screens: whole once, then near, one action, the result. With a recording: `edit`. Without: the creator's screenshots, or the thing itself.

**45 to 90 seconds.** The first frame shows the name. The end is one small question that can be answered in a sentence, not "book a call now".
