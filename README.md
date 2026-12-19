<div align="center">
  <img src="build/icon.png" alt="" width="76" height="76" />
  <h1>ArkOS</h1>
  <p><strong>Work in progress · Public beta</strong></p>
  <p><strong>A Windows creative studio for making reels, ads and reusable brand assets.</strong></p>
  <p>
    <a href="https://github.com/Hishamahmer/ArkOS/releases/tag/v1.1.0-beta.3"><strong>Windows Beta 3</strong></a> ·
    <a href="#install-on-windows">Install from source</a> ·
    <a href="#beta-screenshots">Screenshots</a> ·
    <a href="#make-your-first-reel">Make a reel</a> ·
    <a href="#make-a-meta-ad">Make an ad</a> ·
    <a href="https://github.com/Hishamahmer/ArkOS/issues">Report an issue</a>
  </p>
</div>

Start with a style, a brief and your own footage or product screens. ArkOS keeps the instructions, reference material, editable files and exports together in your project. Reuse the same setup for your next video.

> [!NOTE]
> The [Windows Beta 3 installer](https://github.com/Hishamahmer/ArkOS/releases/tag/v1.1.0-beta.3) is available for testing. The interface, workflows and output quality are still evolving. The `main` branch includes changes that haven't reached the installer yet.
>
> Bundled drops are unlocked during testing. Connected services may require subscriptions, credits or compute time.

![Cut The Rest attached to a new brief with a full reference and 51 source files](docs/screenshots/12-production.png)

*The card above the brief shows what travels with the prompt. Open **Resources and brand** to see the files and choose your assets.*

## Where to start

| I want to… | Open | What I get |
| --- | --- | --- |
| Make a reel in a style I like | **More → Style library** | A full reference, a starter brief and the production files available for that style. |
| Change models or CLI accounts | **The model picker** or **Apps & Models → Accounts** | Continue an existing chat in the same local workspace. |
| Adapt the pacing of a competitor ad | **More → Meta ads** | An editable shot plan, with an option to export a branded MP4 from my own clips. |
| Make several versions of an idea | **Templates** | 38 templates across ads, game reels, explainers, editing, tutorials and more. Batch templates accept up to 100 entries. |
| Reuse my brand or phone UI | **Templates → Brand kits** or **UI assets** | Saved messaging, colors, logos, screens and elements available across projects in my profile. |
| Generate a single asset | **New chat → Generate media** | Image, video, voice, music and 3D options, depending on the connected provider. |
| Find a file or review a cut | **Files** or **More tools → Preview the result** | Project files, video playback and timestamped notes I can send back to chat. |

## Beta screenshots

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

| Activate the beta | Check for updates |
| :---: | :---: |
| ![Activate a Windows beta installation](docs/screenshots/07-activation.png) | ![Check the installed Windows beta version](docs/screenshots/05-updates.png) |

</details>

<details>
<summary><strong>Watch four example reels</strong></summary>

| Cobalt editorial | Studio motion | Archive collage | Photo doodle |
| :---: | :---: | :---: | :---: |
| [![Cobalt editorial reel](docs/showcase/claude-56-editors_preview.gif)](web/public-arkos/showcase/claude-56-editors/full.mp4) | [![Studio motion reel](docs/showcase/monetize-chaos_preview.gif)](web/public-arkos/showcase/monetize-chaos/full.mp4) | [![Archive collage reel](docs/showcase/marvel-vs-dc_preview.gif)](web/public-arkos/showcase/marvel-vs-dc/full.mp4) | [![Photo doodle reel](docs/showcase/sunday_preview.gif)](web/public-arkos/showcase/sunday/full.mp4) |

Select a loop to open the full reference video. Open **More → Style library** in ArkOS to watch all nine styles with sound.

</details>

## Make your first reel

1. Choose **Add project folder** and select a folder for your work. In **Apps & Models**, check which providers are available.
2. Open **More → Style library**, find **Cut The Rest — Kinetic Type Pack**, then choose **Install** and **Use in chat**.
3. Look for the **template card** above the message. Open **Resources and brand** to inspect the source files, pick a brand kit and choose an approved UI asset. Click the thumbnail to watch the reference.
4. Replace the starter text with your brief. For example, *“Make a 20-second vertical reel about planning a weekend trip. Use three short headlines, then close with ‘Plan my trip’.”*
5. Select **Antigravity CLI (agy)**, **Claude Code CLI** or **Codex CLI**, choose a model and set its reasoning effort if available. Send the message. Choose the agent directly for template work. Auto cannot start a file-based production.
6. Follow progress in chat. Open **Files → Productions** to inspect the work, then **More tools → Preview the result** to review a rendered video. Pause on a frame, add an edit note and send it back to the agent.

### What the template adds

The card attaches the production package. Pasting the same message into a blank chat sends only the words. For example, **Cut The Rest** includes 33 shared files, 18 example files and a full video reference. Other templates may start with a production guide and need your footage or a generation service.

When you send, ArkOS creates a separate folder under `Productions/` in the selected project.

| Inside the folder | Purpose |
| --- | --- |
| `PRODUCTION.md` and `production.json` | The brief, settings, steps, quality checks and expected outputs. |
| `inputs/` | Selected files, brand artwork and product screens. A competitor clip is labeled `reference-only`. |
| `reference/style.mp4` | The full style example when the chosen pack includes one. |
| `jobs/` | One numbered job per requested version. |
| `exports/` and `review/` | Finished files and space for review material. |

The agent builds the requested work using the available inputs and tools. ArkOS reports which expected files are present, missing or rejected. A file check cannot judge the quality of a cut. Watch the full result before using it.

### Continue a chat with another model or account

Choose the model and configured CLI account in the composer. To add profiles, open **Apps & Models → Accounts → Multi-Account CLI Profiles**. Switching accounts affects new requests. An active reply keeps its original account.

After a stop or interruption, reopen the same chat and use **Resume** or **Retry**. ArkOS sends the original brief, its file references and saved partial progress to the selected provider. This is a new request and may consume usage. The provider can continue from saved work. An unfinished generation step may need to run again.

ArkOS saves the transcript locally. The next provider receives the prior conversation and relevant file references from this chat. A production stays in its existing folder. For example, you can plan a reel in Claude Code, change to Codex and ask it to revise the opening without pasting the plan again.

- Each account needs its own working CLI sign-in. Profile labels alone do not change a login.
- **Reply details** above an answer shows how many earlier messages accompanied it. Long chats use selected excerpts from the original brief, recent exchanges and relevant earlier messages. The complete transcript remains local. More context can increase usage.
- Check that you trust the selected provider with the chat and files before sending. This works within one local workspace. It does not sync different devices or share another ArkOS user's library.

Every run gets a skill, production instructions, jobs, an assembly tool and a file inventory in `resources.json`. Of 38 templates, 18 include dedicated source files or a curated skill. The other 20 use recipe instructions and shared tools. The nine style choices include full reference videos. Check the inventory before assuming that a particular font, clip, script or other dependency is available.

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

**Windows Beta 3.** Download [ArkOS-Setup-1.1.0-beta.3.exe](https://github.com/Hishamahmer/ArkOS/releases/download/v1.1.0-beta.3/ArkOS-Setup-1.1.0-beta.3.exe) for Windows x64. Save your work, close ArkOS and run the installer. If you use Beta 1, run this installer once to get the new Template Studio files. The older updater skips that folder.

**Latest beta source.** Use Git with Git LFS, Node.js 22 or later, Python 3.10 or later and the Microsoft Edge WebView2 Runtime. In PowerShell, run the following from the folder where you want ArkOS installed.

```powershell
git lfs install
git clone https://github.com/Hishamahmer/ArkOS.git
Set-Location -LiteralPath .\ArkOS
git lfs pull
.\Install-ArkOS.ps1
```

The setup script installs dependencies, builds a fresh checkout and creates Desktop and Start menu shortcuts. Keep this folder in place. For an existing checkout, run `git lfs pull`, `npm ci` and `npm run build` after updating the source, then reopen ArkOS.

If the activation screen appears, use **Get Free Key** and **Enter License Key**. Follow the instructions shown for your installation. Sign in to the CLI you plan to use and check **Apps & Models** before your first agent job.

### What needs an extra tool?

- **Video edits and output checks** use FFmpeg and FFprobe. Make both commands available on your Windows PATH.
- **ASMR take review** also needs Python with NumPy, Pillow and OpenCV. Set `ARKOS_AUDIT_PYTHON` to that interpreter if ArkOS cannot find it.
- **AI generation** depends on your selected model, sign-in, provider access and available credits. A batch prepares one job per entry. The number of successful renders depends on those resources.

### Project data and privacy

ArkOS stores working files in the project folder you choose. The source installation uses `.arkos-data/` for local application data and `.env` for configuration. Connected agents and services can receive prompts, files or frames when you use them. Review your selections before sending. Keep personal workspaces, credentials and local data out of shared repositories.

<details>
<summary><strong>Build and release notes for maintainers</strong></summary>

Run `npm ci`, `npm run typecheck` and `npm run build` from the repository root. The build checks the media inventory and production file hashes. Missing full videos usually mean Git LFS has left pointers in the checkout.

After compiling the server, run `node --test scripts/test-continuity.mjs` to check conversation history, attachment references and long chats offline.

For an additional local check, provide one restricted term per line in `ARKOS_RESTRICTED_TERMS` before running `npm run audit:release`. Keep this list outside the repository. Without it the custom term search is skipped.

The [release workflow](.github/workflows/release.yml) builds the Windows installer and update bundle for a version tag or a manual release run. Match the tag to the version in both package files. Beta tags publish as GitHub pre-releases. A push to `main` updates the source only. See the [optional vault setup](vault-worker/README.md) for self-hosting.

</details>

[MIT license](LICENSE) · [Issues](https://github.com/Hishamahmer/ArkOS/issues) · [Beta downloads](https://github.com/Hishamahmer/ArkOS/releases)

### Chat interface

ArkOS adapts [Open WebUI v0.6.5](https://github.com/open-webui/open-webui/tree/v0.6.5/src/lib/components/chat) for the chat screen, composer, suggestions and history. The Svelte components use the [BSD 3-Clause license](web/src/open-webui/LICENSE.txt). The same notice is available under **Settings → Account & System → Licenses**. ArkOS continues to use its local backend for project files, accounts and video workflows.
