<div align="center">
  <img src="build/icon.png" alt="" width="76" height="76" />
  <h1>ArkOS</h1>
  <p><strong>Work in progress · Public beta</strong></p>
  <p><strong>A Windows creative studio for making reels, ads and reusable brand assets.</strong></p>
  <p>
    <a href="#made-with-arkos">Films</a> ·
    <a href="#how-a-film-is-made">How a film is made</a> ·
    <a href="#where-the-pictures-come-from">Pictures</a> ·
    <a href="#tools-and-connections">Tools and GPUs</a> ·
    <a href="#what-works-today">What works today</a> ·
    <a href="#install-on-windows">Install</a> ·
    <a href="https://github.com/Hishamahmer/ArkOS/issues">Report an issue</a>
  </p>
</div>

Type a rough idea, such as *“A promo for my coffee shop, we open on Saturday”*. ArkOS picks the kind of film and gives the job to the AI assistant you already use (Claude Code, Codex or Antigravity), together with a guide, a kit and a set of film tools. You can also start from a style and add your own files. The assistant writes the script, makes or finds the pictures and builds the film as an editable web page. ArkOS renders it, measures it, has a second reviewer look at it and sends the faults back for repair.

> [!NOTE]
> This page describes the source on `main`. The [Windows Beta 3 installer](https://github.com/Hishamahmer/ArkOS/releases/tag/v1.1.0-beta.3) is older and doesn't have the film tools shown here yet. To try them, [install from source](#install-on-windows).
>
> Bundled drops are unlocked during testing. Connected services may require subscriptions, credits or compute time.

## Made with ArkOS

GitHub can't play videos on this page, so select a film to download it with sound. In a copy of this project, `docs/index.html` plays them all.

### From one message

ArkOS made these from the one message shown. It got no files and no feedback along the way. The brands are made up.

| [![A promo for a coffee shop](docs/showcase/coffee-shop_preview.gif)](docs/showcase/coffee-shop.mp4) | [![An ad for a yuzu soda](docs/showcase/soda-ad_preview.gif)](docs/showcase/soda-ad.mp4) | [![A promo for a barbershop](docs/showcase/barbershop-ad_preview.gif)](docs/showcase/barbershop-ad.mp4) | [![A reel about checking your phone in the morning](docs/showcase/morning-reel_preview.gif)](docs/showcase/morning-reel.mp4) |
| :---: | :---: | :---: | :---: |
| **Coffee shop**<br>Seasonal campaigns · 20 s | **Hibi soda**<br>Beverage campaign · 15 s | **Fade Room**<br>Product commercial · 15 s | **Your first hour**<br>Studio objects · 30 s |

| ![Two picture ads for a bakery](docs/showcase/bakery-ads.jpg) | ![A reel about the man who sold the Eiffel Tower](docs/showcase/eiffel-tower_preview.gif) |
| :---: | :---: |
| **Miga bakery**<br>Static ad concepts · 2 pictures | **The man who sold the Eiffel Tower**<br>Archive collage · 41 s (excerpt) |

| Result | The whole message | Made with | Time |
| --- | --- | --- | ---: |
| Coffee shop | “A promo for my coffee shop, we open on Saturday” | Claude Opus 5.6, on a simulated new PC with none of the video tools installed. Free photos only. | 46 min |
| Hibi soda | “15 second ad for Hibi, a sparkling yuzu and ginger soda with no sugar. Loud, fast, summer.” | GPT-6.3 Astra, then Claude Sonnet 5.6 | 90 min |
| Fade Room | “make me a promo for my barbershop Fade Room in Austin. walk ins welcome, cuts are 35 dollars, open till 9 every day. want it to look cool, not cheesy” | GPT-6.2 Sol | 26 min |
| Your first hour | [Shown further down](#arkos-checks-its-own-work) | GPT-6.3 Astra | 31 min |
| Miga bakery | “Ads for Miga, a small bakery that bakes sourdough all night and opens at six in the morning.” | GPT-6.3 Astra | 12 min |
| Eiffel Tower | “Make a 40 second reel about the man who sold the Eiffel Tower twice. It should feel like a great true story someone tells you in a bar: quick, a bit cheeky, and every fact has to be real. End on a line people will want to repeat. No product, no call to action.” | GPT-6.3 Astra, then Claude Opus 5.6 | Interrupted by a usage limit |

The soda ad shown is its third version. ArkOS first handed over a weaker one because of a mistake in how it compared versions, which is fixed.

### Example films

These six ship with ArkOS. An AI assistant made them step by step with the same film tools, over many rounds of corrections, so they aren't one-message results. For most templates they are the level a new film is compared with.

| [![Mango, a cat adoption film](docs/showcase/mango_preview.gif)](docs/showcase/mango.mp4) | [![Krakatoa, a history film](docs/showcase/krakatoa_preview.gif)](docs/showcase/krakatoa.mp4) | [![The night shift, a film about sleep](docs/showcase/sleep_preview.gif)](docs/showcase/sleep.mp4) |
| :---: | :---: | :---: |
| **Mango**<br>Photo doodle · 23 s | **Krakatoa**<br>Mission explainer · 49 s | **The night shift**<br>Cobalt poster · 25 s |
| [![The lens that saved ships, a science film](docs/showcase/lighthouse_preview.gif)](docs/showcase/lighthouse.mp4) | [![Pottering, an app ad](docs/showcase/pottering_preview.gif)](docs/showcase/pottering.mp4) | [![Run Late, a shoe ad](docs/showcase/run-late_preview.gif)](docs/showcase/run-late.mp4) |
| **The lighthouse lens**<br>Science story · 30 s | **Pottering**<br>App ad · 16 s | **Run Late**<br>Product ad · 10 s |

The cat, the plant app and the shoe are made up.

## How a film is made

This is **Mango**, a 23-second film that asks people to adopt a cat.

```mermaid
flowchart LR
  A["Your topic<br>and files"] --> I["The idea"] --> B["Script<br>and voice"] --> C["Pictures,<br>made or found"] --> D["The film<br>as a web page"] --> E["Render<br>and sheets"] --> F{"Checks and<br>review"}
  F -- "faults" --> D
  F -- "good" --> G["MP4"]
```

**First comes the idea** (new). Before anything is built, one short turn looks for an idea that fits only this subject. It gets your message, your brand and your files, and hears nothing about the tools. You see the idea in the chat, and the film is built and reviewed by it. Mango and the other films on this page are older than this step.

### 1. Script and voice

Twelve short lines, 34 words. A free voice on your own PC speaks them. ArkOS notes when each word is said, so a word can appear the moment you hear it.

### 2. Pictures

Twenty-two pictures, made from written descriptions. ArkOS cuts the characters out of their backgrounds and puts everything on boards like this one, so a bad cut-out or a wrong pose shows before it is used.

![The board with Mango's poses, streets and cut-outs](docs/process/mango-1-pictures.jpg)

### 3. Layers

A scene is a stack of layers that move separately. The houses are cut out along the skyline and placed again in front of the cat. That puts the cat behind the town.

![The street, the cat, the houses again and the paws, then the finished frame](docs/process/mango-2-layers.jpg)

### 4. Timing

The picture follows the beat, the words and the sounds. When a paw lands, its thump is on the same frame.

![A timeline with Mango's scenes, spoken lines, landings and sound](docs/process/mango-3-timing.jpg)

### 5. Sheets

An assistant can't watch a video the way you do. So every render comes back as sheets: one picture for every half second, and the frames around every cut.

![The first half of Mango, one frame for every half second](docs/process/mango-4-sheet-a.jpg)

<details>
<summary><strong>The second half, and the frames around every cut</strong></summary>

![The second half of Mango, one frame for every half second](docs/process/mango-4-sheet-b.jpg)

![Every cut in Mango: six frames before it, the last frame, the first frame and six frames after](docs/process/mango-5-cuts.jpg)

</details>

### 6. Measurements

ArkOS measures the finished file. A film that breaks one of the hard limits goes back.

| Measured on Mango | Result |
| --- | --- |
| Size | 1080 × 1920, 30 frames a second, 23.3 s |
| Longest shot | 5.0 s |
| Part of the picture that moves in a typical frame | 47% |
| Longest standstill | 0.03 s |
| Loudness and highest peak | −14.4 LUFS, −1.9 dBTP |
| Closeness to the style's reference films | 96 of 100 |
| Still open | 6.2% of a typical frame is plain ground. In the style's two reference films it is 3.5% and 1.4%. |

The closeness score compares numbers such as movement, colour and detail. It can't tell whether a film is any good, so a reviewer looks at it too.

## Where the pictures come from

**One character, many poses.** The first picture fixes the character. Every other pose is made from it.

![One drawing of the cat, four poses made from it, and three scenes](docs/process/pictures-character.jpg)

**Real archive pictures.** ArkOS searches Wikimedia Commons, Wikipedia, NASA and Openverse, and keeps the author and licence of each picture it takes.

![An old print of Krakatoa, the scenes cut from it, and the evidence around it](docs/process/pictures-archive.jpg)

**Your own product.** Your picture is used as it is and cut out if it has a background.

![One picture of a red shoe and the five scenes made with it](docs/process/pictures-product.jpg)

**App screens and drawings made by code.** Your real screenshots go into the phone. Maps, rays, counters and lines are drawn, so they can move.

![Screens of a made-up plant app, and drawings that explain a lens, a sound wave and an orbit](docs/process/pictures-screens.jpg)

**One picture, several moments.** A second picture is made from the first with one thing changed, and each appears on its word.

![A statue with workers added, a laptop closing in three steps, and a clock with moving hands](docs/process/pictures-steps.jpg)

**A film set in real 3D** (new). For an idea that lives in one place, the assistant can build the things themselves: turned, bent, cut out or lettered, with light, soft shadows and focus as from a camera. Your own graphics card draws it. This small sample comes with the set:

![Four frames of the sample: an alarm clock that a red thread pulls back, until it breaks](docs/process/set-3d.jpg)

## ArkOS checks its own work

**Your first hour** was made in the app with Codex, from this message:

> Make a 30 second reel about why checking your phone first thing in the morning wrecks your whole day. It's for my Instagram, people around 20 to 35. Strong hook, and give them one real thing to do tomorrow morning at the end. No brand.

| Minute | What happened |
| ---: | --- |
| 0 | The brief is sent |
| 2 to 6 | Pictures |
| 6 to 10 | The page, and still frames of it |
| 10 to 14 | Drafts |
| 14 | The first complete film |
| 16 | A new session that hadn't made the film compares it with the style's reference film |
| 17 to 26 | Seven points from that review are repaired |
| 31 | Finished |

![Three scenes of the reel before and after the review](docs/process/review-before-after.jpg)

At the end ArkOS shows the film, what was checked and what is still open. It keeps the earlier versions and hands over the best one.

![A finished run in ArkOS with the film and the list of checks](docs/screenshots/22-finished-run.png)

You can change assistants in the middle. Codex began the Eiffel Tower film and Claude Code finished it in the same folder.

## Tools and connections

What the films on this page used:

| Job | Tool | Runs on |
| --- | --- | --- |
| Writing, building, reviewing | Claude Code, Codex or Antigravity, with your own sign-in | Their service |
| New pictures | Codex image generation, or Antigravity's when Codex isn't available | Their service |
| Real pictures and clips | Wikimedia Commons, Wikipedia, NASA, Openverse | Downloaded into the project |
| Voice | Kokoro, free | Your PC |
| Words and their times | Parakeet, free | Your PC |
| Cut-outs | IS-Net and ArkOS's own keying | Your PC |
| Page to video | [HyperFrames](https://github.com/heygen-com/hyperframes) and FFmpeg | Your PC |
| Music, sound effects and mix | ArkOS's own score and sound bank, with sounds from [earshot](https://github.com/Leonxlnx/earshot) | Your PC |
| Measuring | OpenCV, NumPy, FFmpeg | Your PC |

### GPUs

| Connection | What works | What doesn't yet |
| --- | --- | --- |
| **ComfyUI on your own GPU** | ArkOS looks for it at `http://127.0.0.1:8188`, or at the address you enter, and shows whether it is running. | Templates don't send it jobs yet. |
| **Google Colab GPU** | You can save the address of your session. | Templates don't send it jobs yet. |
| **Ollama** | ArkOS shows whether it is running and lists it with the local models. | It isn't used to make films. |
| **Your graphics card** | Draws the 3D set. The 9-second sample took about 40 seconds as a draft on an RTX A6000, with sound and checks. | Not tried on a weak card yet. |

No film on this page used a GPU model.

### Other services

**Apps & Models → API keys** also has OpenAI, Google, xAI, Hugging Face, Higgsfield, fal, ElevenLabs, Runway, Fish Audio, Inworld, BytePlus, Sume, OpenCode and OpenRouter. They serve chat and **Generate media**, use your own key and may cost money. Film templates don't call them.

![Apps and Models with connected assistants, services, ComfyUI and Colab GPU](docs/screenshots/23-connections.png)

## What works today

ArkOS has 39 templates. How far each one has been tested differs:

| Tested | Templates |
| --- | --- |
| **Made a complete result in the app from one message** | Seasonal campaigns, Beverage campaign, Product commercial, Static ad concepts, Studio object editorial, Archive collage, Photo doodle |
| **Has its own look and an example film, not yet run from start to finish in the app** | Mission explainer, Cobalt poster reel, Match-cut typography |
| **Has a guide, tools and checks, not yet run from start to finish in the app** | The other 29 |

- **The idea step and the 3D set are new.** They pass the automatic tests, but no complete film has been made with them from one message yet.
- **The model matters.** Claude Opus 5.6 (the default), Claude Sonnet 5.6, GPT-6.3 Astra and GPT-6.2 Sol have made the films above. The light GPT-6 Luna finished one too, but it looked clearly weaker. ArkOS now has a stronger model review what a light one makes.
- **It takes a while.** The films above took 26 to 90 minutes, the two pictures 12. You can leave ArkOS open and come back.
- **Pictures depend on the assistant.** Codex and Antigravity can make new ones. With Claude alone, films use free photos, your own files and drawings made by code.
- **Talking people:** ArkOS doesn't generate them. Presenter, podcast and creator templates edit the footage you add.
- **Your assistant's limits count.** A film uses your own plan, and on a small plan one film can use up a five-hour window. If the limit resets within six hours, ArkOS waits and goes on by itself. Otherwise the work stays in the project, and you can resume it later or with another assistant.
- **Watch the result before you post it.** The review finds many faults, not all of them. Check facts and names yourself.

## The app

![The Create page: type an idea or start from an example](docs/screenshots/21-create.png)

### Where to start

| I want to… | Open | What I get |
| --- | --- | --- |
| Make something from a rough idea | **Create** | Type it and send. ArkOS picks the template and asks only when it has to. |
| Make a reel in a style I like | **More → Style library** | A full reference, a starter brief and the production files available for that style. |
| Change models or CLI accounts | **The model picker** or **Apps & Models → Accounts** | Continue an existing chat in the same local workspace. |
| Adapt the pacing of a competitor ad | **More → Meta ads** | An editable shot plan, with an option to export a branded MP4 from my own clips. |
| Make several versions of an idea | **Templates** | 39 templates across ads, game reels, explainers, editing, tutorials and more. Batch templates accept up to 100 entries. |
| Reuse my brand or phone UI | **Templates → Brand kits** or **UI assets** | Saved messaging, colors, logos, screens and elements available across projects in my profile. |
| Generate a single asset | **New chat → Generate media** | Image, video, voice, music and 3D options, depending on the connected provider. |
| Find a file or review a cut | **Files** or **More tools → Preview the result** | Project files, video playback and timestamped notes I can send back to chat. |

### Beta screenshots

These are captures of the Windows beta interface. North is a fictional planning app used for the brand and product examples. Select a screenshot to see it at full size.

| Pick a visual style | Play the full reference |
| :---: | :---: |
| ![Browse all nine styles in Drops & Templates](docs/screenshots/06-drops.png) | ![Watch the full kinetic type reference](docs/screenshots/17-player.png) |

| Start a Meta ad from a reference | Rewrite each shot for your brand |
| :---: | :---: |
| ![Set up a reference ad and choose a brand kit](docs/screenshots/09-meta-ads.png) | ![Edit the copy, framing and footage for one shot](docs/screenshots/10-shot-editor.png) |

| Set the brand message and identity | Reuse approved product screens |
| :---: | :---: |
| ![Save your message, claims, logo and colors](docs/screenshots/11-brand-kit.png) | ![Upload a walkthrough and reuse approved UI](docs/screenshots/18-ui-assets.png) |

<details>
<summary><strong>Template Studio, production files and Generate media</strong></summary>

| Preview a static creative | Plan a batch of ASMR openings |
| :---: | :---: |
| ![Preview an App spotlight layout with your UI](docs/screenshots/08-template-studio.png) | ![Plan ASMR openings and review a take](docs/screenshots/19-asmr.png) |

| Inspect a template’s resources | Generate a single asset |
| :---: | :---: |
| ![Inspect source files and choose approved assets](docs/screenshots/13-resources.png) | ![Set the format for an image in Generate media](docs/screenshots/16-quick-create.png) |

</details>

<details>
<summary><strong>Home, agent selection and reasoning</strong></summary>

| Start a chat | Check provider connections |
| :---: | :---: |
| ![Start a new project in Agent mode](docs/screenshots/01-home.png) | ![Check which providers are connected](docs/screenshots/04-providers.png) |

| Choose the CLI and model | Adjust reasoning effort |
| :---: | :---: |
| ![Choose a model and its command-line tool](docs/screenshots/14-model-picker.png) | ![Set the reasoning effort for this model](docs/screenshots/15-reasoning.png) |

</details>

<details>
<summary><strong>Apps, models and Windows beta setup</strong></summary>

| Connect creative apps | Browse models |
| :---: | :---: |
| ![Choose creative apps and local integrations](docs/screenshots/02-apps.png) | ![Browse models by media type](docs/screenshots/03-models.png) |

| First start | Check for updates |
| :---: | :---: |
| ![The welcome page asks for a name and an e-mail address](docs/screenshots/07-activation.png) | ![Check the installed Windows beta version](docs/screenshots/05-updates.png) |

</details>

<details>
<summary><strong>Watch four of the bundled style references</strong></summary>

| Cobalt editorial | Studio motion | Archive collage | Photo doodle |
| :---: | :---: | :---: | :---: |
| [![Cobalt editorial reel](docs/showcase/claude-56-editors_preview.gif)](web/public-arkos/showcase/claude-56-editors/full.mp4) | [![Studio motion reel](docs/showcase/monetize-chaos_preview.gif)](web/public-arkos/showcase/monetize-chaos/full.mp4) | [![Archive collage reel](docs/showcase/marvel-vs-dc_preview.gif)](web/public-arkos/showcase/marvel-vs-dc/full.mp4) | [![Photo doodle reel](docs/showcase/sunday_preview.gif)](web/public-arkos/showcase/sunday/full.mp4) |

Select a loop to open the full reference video. Open **More → Style library** in ArkOS to watch all nine styles with sound.

</details>

## Make your first reel

1. Open ArkOS. On the first start, type your name and e-mail address. They stay on your PC.
2. Connect ChatGPT or Claude with the button on the first screen. ArkOS installs that company's assistant and opens its sign-in page.
3. Type your idea, or select one of the suggestions, and send it. ArkOS picks the template and starts.
4. Leave ArkOS open. The first film also downloads the video tools this PC doesn't have.
5. Watch the result in the chat. To change something, say so there.

![The first screen on a new PC, with a button for each assistant](docs/screenshots/24-connect.png)

### Start from a style instead

1. Choose **Add project folder** and select a folder for your work. In **Apps & Models**, check which providers are available.
2. Open **More → Style library**, find **Cut The Rest — Kinetic Type Pack**, then choose **Install** and **Use in chat**.
3. Look for the **template card** above the message. Open **Resources and brand** to inspect the source files, pick a brand kit and choose an approved UI asset. Click the thumbnail to watch the reference.
4. Replace the starter text with your brief. For example, *“Make a 20-second vertical reel about planning a weekend trip. Use three short headlines, then close with ‘Plan my trip’.”*
5. Select **Antigravity CLI (agy)**, **Claude Code CLI** or **Codex CLI**, choose a model and set its reasoning effort if available. Send the message. Choose the agent directly for template work. Auto cannot start a file-based production.
6. Follow progress in chat. Open **Files → Productions** to inspect the work, then **More tools → Preview the result** to review a rendered video. Pause on a frame, add an edit note and send it back to the agent.

### What the template adds

![Cut The Rest attached to a new brief, with its reference and source files](docs/screenshots/12-production.png)

The card attaches the production package. Pasting the same message into a blank chat sends only the words. For example, **Cut The Rest** includes 33 shared files, 18 example files and a full video reference. Every template also gets the film tools and a guide written for its kind of film.

When you send, ArkOS creates a separate folder under `Productions/` in the selected project.

| Inside the folder | Purpose |
| --- | --- |
| `STUDIO.md` | The guide for this film: the look, the order of work and the tools. ArkOS updates it before every turn. |
| `studio.cmd` | The film tools: voice, pictures, stills, drafts and checks. The assistant asks, ArkOS does the work. |
| `PRODUCTION.md` and `production.json` | The brief, settings, steps, quality checks and expected outputs. |
| `inputs/` | Selected files, brand artwork and product screens. A competitor clip is labeled `reference-only`. |
| `reference/style.mp4` | The full style example when the chosen pack includes one. |
| `jobs/` | One numbered job per requested version. |
| `film/` | The film's source: script, voice, pictures, page and sound. Change it and render again. |
| `review/` | Sheets, measurements, the reviewer's notes and earlier versions. |
| `exports/` | The finished files. |

The assistant builds the film from your inputs with these tools. ArkOS renders it, measures it and runs [up to two rounds of review and repair](#arkos-checks-its-own-work). The checks and the reviewer can miss things, so watch the full result before using it.

### Continue a chat with another model or account

Choose the model and configured CLI account in the composer. To add profiles, open **Apps & Models → Accounts → Multi-Account CLI Profiles**. Switching accounts affects new requests. An active reply keeps its original account.

After a stop or interruption, reopen the same chat and use **Resume** or **Retry**. ArkOS sends the original brief, its file references and saved partial progress to the selected provider. This is a new request and may consume usage. The provider can continue from saved work. An unfinished generation step may need to run again.

ArkOS saves the transcript locally. The next provider receives the prior conversation and relevant file references from this chat. A production stays in its existing folder. For example, you can plan a reel in Claude Code, change to Codex and ask it to revise the opening without pasting the plan again.

- Each account needs its own working CLI sign-in. Profile labels alone do not change a login.
- **Reply details** above an answer shows how many earlier messages accompanied it. Long chats use selected excerpts from the original brief, recent exchanges and relevant earlier messages. The complete transcript remains local. More context can increase usage.
- Check that you trust the selected provider with the chat and files before sending. This works within one local workspace. It does not sync different devices or share another ArkOS user's library.

Every run has a file inventory in `resources.json`. The nine style choices include full reference videos. Check the inventory before assuming that a particular font, clip, script or other dependency is available.

## Make a Meta ad

**More → Meta ads** in the sidebar opens **Reference ad remake**. Use the reference for timing and shot structure. Bring your own message, claims, visuals and sound.

1. Choose a **Brand kit** and an approved product screen. Enter a product angle and the claims you can support.
2. Click **Choose competitor ad**, select an MP4 or WebM up to 60 seconds and 80 MB, then click **Scan cuts**.
3. Correct the suggested cut times. For each shot, edit its purpose, copy and replacement footage.
4. Choose how to finish the ad using one of the three options below.

| Action | Result |
| --- | --- |
| **Export ZIP** | Save the plan, settings and selected assets. Keep the original videos separately. Use **Open ZIP** to resume. |
| **Add your footage → Export branded MP4** | Assign your own clips to the shots and check the framing. This route edits the first angle, up to 20 shots, using FFmpeg. |
| **Create with agent** | Send the plan and selected inputs to a connected agent for further production. New footage requires a source or an authorized generation service. |

## Make SaaS ads from screen recordings

Open **Templates → SaaS ads**. Drop in one or more app recordings and describe what the app does. The default creates a plan for **one 20-second vertical ad and ten alternative openings**. To demonstrate several features, expand **Features, story and CTA** and put each feature on its own line. Each feature gets a separate base. Set **Extra hooks** to zero for a single cut per feature. A batch can contain up to 100 ads.

1. ArkOS uses FFmpeg locally to scan the entire recording at 60 frames per second. Lower-rate footage repeats frames during analysis. It suggests up to 12 distinct moments per recording and accepts up to 24 screens per campaign. Recordings must be playable MP4, MOV or WebM files under 20 minutes and 512 MB each.
2. Review the screens, remove private details and reorder the shots. Click a control to set the camera focus, or clear it. Use **Save PNG** and **Import edited screen** to replace a capture with a redrawn version. **Preview demo** plays the screen sequence without narration. **Save preset** stores the selected screens and settings in your local profile.
3. **Create with agent** opens a chat draft. Check your brief, brand and selected screens before sending them to the connected agent. **Export ZIP** saves a reusable production kit with the selected PNGs, an editable motion preview, instructions, job plan and assembly script. The original recordings stay out of the kit.
4. The agent makes the opening, demonstration and call to action for each feature. The bundled Python 3 script uses FFmpeg and FFprobe to join each new hook to the same demo and CTA. It checks the shared audio and video and saves a receipt per MP4. Review the joins and the on-screen text before publishing.

## Save your brand and UI

- **Brand kits** hold your product description, audience, main message, approved claims, call to action, colors, logo and product artwork.
- **UI assets → Upload a walkthrough** samples 60 frames from a screen recording. Review suggested screens or browse all frames. Choose an original screen, crop an element or place the screen over a studio backdrop. Check for private details before **Approve & save**.
- **Send frame for suggestions** sends a reduced copy of the selected frame to Codex CLI or Gemini CLI. Generating a backdrop uses a connected image model. You can approve originals without either step.
- **Saved presets** let you reuse a setup within a project. Approved UI assets and brand kits are shared across projects in the same local profile.

## More ways to create

| In Template Studio | What it does |
| --- | --- |
| **App spotlight** and **Feature callout** | Export a PNG using a saved UI asset and a headline. |
| **UI on video** | Place an approved UI element over supplied footage and export an MP4. |
| **Presenter hook variations** | Prepare different openings around one shared message. |
| **ASMR game opening** | Plan takes and review a returned clip for motion and the handoff into gameplay. |
| **Game reel continuation** | Give the agent the starting board and brief so it can plan the next moves and check continuity. |

### Manage a project

- **Apps & Models** brings together installed creative apps, model providers, command-line tools and MCP servers. Use the model playground to try a single request.
- Open **Chat options** to save a draft, choose file permissions or open a terminal. During a reply, **Send now** updates the task immediately. **Send next** waits for it to finish.
- **Brand assets** organizes reusable brand kits, canvases, elements and voices. To reuse a kit in Templates, open **Brand kits** and choose **Copy from ArkOS Library**.
- **Settings** contains appearance and layout options, Phone Remote and software updates.

### Optional chat tools

Choose a chat in the sidebar to switch conversations. **More tools** opens the editors. **Files** opens the full project folder.

| Tool | Use it for |
| --- | --- |
| **Preview** and **Media library** | Leave timed notes on a video or pick a favorite version of a tracked output. |
| **Cast**, **Canvas** and **Related chats** | Save a recurring character, arrange ideas visually or follow a conversation delegated to another agent. |
| **Motion graphics**, **Video timeline** and **Design artboard** | Design a title, adjust a cut or lay out a static graphic. The timeline and artboard open or create project files. |
| **Music studio** and **Voice recording** | Sequence a beat or generate narration from a written script. |
| **Workflows (experimental)** | In the developer layout, run a sequence of model tasks. This experimental panel is separate from Template Studio. Its Review step passes automatically, and Prompt and FFmpeg steps can report completion without doing the work. |

## Install on Windows

**From source (what this page shows).** Use Git with Git LFS, Node.js 22 or later, Python 3.11 or later and the Microsoft Edge WebView2 Runtime. In PowerShell, run the following from the folder where you want ArkOS installed.

```powershell
git lfs install
git clone https://github.com/Hishamahmer/ArkOS.git
Set-Location -LiteralPath .\ArkOS
git lfs pull
.\Install-ArkOS.ps1
```

The setup script installs dependencies, builds a fresh checkout and creates Desktop and Start menu shortcuts. Keep this folder in place. For an existing checkout, run `git lfs pull`, `npm ci` and `npm run build` after updating the source, then reopen ArkOS.

**Windows Beta 3 (older).** Download [ArkOS-Setup-1.1.0-beta.3.exe](https://github.com/Hishamahmer/ArkOS/releases/download/v1.1.0-beta.3/ArkOS-Setup-1.1.0-beta.3.exe) for Windows x64. Save your work, close ArkOS and run the installer. If you use Beta 1, run this installer once to get the new Template Studio files. The older updater skips that folder. Beta 3 still opens with the older activation screen: use **Get Free Key** and **Enter License Key**.

### What needs an extra tool?

- **For films you don't have to install anything by hand.** With your first film, ArkOS gets what this PC doesn't have and keeps it in its own data folder: FFmpeg, Node.js, Python, HyperFrames, a browser for rendering, and the voice, speech and cut-out models. Together that is up to 2 GB.
- **One AI assistant** has to be connected. Codex needs a paid ChatGPT plan. Claude Code needs Claude Pro or Max.
- **New pictures** are made by Codex or Antigravity. Without either, films use free photo libraries, your own files and drawings made by code.
- **ASMR take review** uses Python with NumPy, Pillow and OpenCV. Set `ARKOS_AUDIT_PYTHON` to that interpreter if ArkOS cannot find it.
- **AI generation** depends on your selected model, sign-in, provider access and available credits. A batch prepares one job per entry. The number of successful renders depends on those resources.

### Project data and privacy

ArkOS stores working files in the project folder you choose. The source installation uses `.arkos-data/` for local application data and `.env` for configuration. Connected agents and services can receive prompts, files or frames when you use them. When a film uses a picture library, the search words go to Wikimedia Commons, Wikipedia, NASA or Openverse. Review your selections before sending. Keep personal workspaces, credentials and local data out of shared repositories.

<details>
<summary><strong>Build and release notes for maintainers</strong></summary>

Run `npm ci`, `npm run typecheck` and `npm run build` from the repository root. The build checks the media inventory and production file hashes. Missing full videos usually mean Git LFS has left pointers in the checkout.

After compiling the server, run `npm test`. It checks conversation history, attachment references, long chats, how a rough idea is understood, how a film's idea is found, how a production is prepared, how a new PC is set up and what each assistant may run, all offline.

For an additional local check, provide one restricted term per line in `ARKOS_RESTRICTED_TERMS` before running `npm run audit:release`. Keep this list outside the repository. Without it the custom term search is skipped.

The [release workflow](.github/workflows/release.yml) builds the Windows installer and update bundle for a version tag or a manual release run. Match the tag to the version in both package files. Beta tags publish as GitHub pre-releases. A push to `main` updates the source only. See the [optional vault setup](vault-worker/README.md) for self-hosting.

</details>

### Credits

The 3D set uses [three.js](https://github.com/mrdoob/three.js) 0.188.0 under the [MIT license](resources/template-studio/studio/kit/stage/three-LICENSE.txt).

Pictures, authors and licences of the example films are listed beside each one in [`resources/template-studio/studio/examples`](resources/template-studio/studio/examples). Krakatoa uses [Barograph (France, 1930)](https://commons.wikimedia.org/wiki/File:Barograph_(France,_1930).jpg) by Votpuske and [Baie aux Huîtres](https://commons.wikimedia.org/wiki/File:Baie_aux_Hu%C3%AEtres4.jpg) by Гульнара Бектемировна, both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and cropped. Photos in the coffee shop film: Homedust and Osman Bas, CC BY 2.0. Fonts and their licences are in [`LICENCES.md`](resources/template-studio/studio/kit/fonts/LICENCES.md).

[MIT license](LICENSE) · [Issues](https://github.com/Hishamahmer/ArkOS/issues) · [Beta downloads](https://github.com/Hishamahmer/ArkOS/releases)

### Chat interface

ArkOS adapts [Open WebUI v0.6.5](https://github.com/open-webui/open-webui/tree/v0.6.5/src/lib/components/chat) for the chat screen, composer, suggestions and history. The Svelte components use the [BSD 3-Clause license](web/src/open-webui/LICENSE.txt). The same notice is available under **Settings → Account & System → Licenses**. ArkOS continues to use its local backend for project files, accounts and video workflows.
