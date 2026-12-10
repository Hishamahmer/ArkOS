<div align="center">
  <img src="build/icon.png" alt="ArkOS Logo" width="88" height="88" />
  <h1>ArkOS <sup><code>BETA</code></sup></h1>
  <p><strong>Your All-in-One Desktop AI Operating System for Windows</strong></p>
  <p>
    Connect the AI tools you already pay for — Claude, ChatGPT, Gemini, ElevenLabs, fal, Runway, ComfyUI, and local offline models — inside one clean desktop app built for making videos, designs, motion graphics, voiceovers, and music.
  </p>

  <p>
    <a href="https://github.com/Hishamahmer/ArkOS/releases/latest">
      <img src="https://img.shields.io/badge/Download_ArkOS_Beta_(Windows)-Latest_Build-111113?style=for-the-badge&logo=windows&logoColor=white" alt="Download ArkOS Beta for Windows" />
    </a>
    &nbsp;
    <img src="https://img.shields.io/badge/Status-Public_Beta-f59e0b?style=for-the-badge" alt="Public Beta" />
    &nbsp;
    <a href="https://github.com/Hishamahmer/ArkOS/releases">
      <img src="https://img.shields.io/github/v/release/Hishamahmer/ArkOS?style=for-the-badge&label=Version&color=10b981" alt="Latest Version" />
    </a>
  </p>
</div>

> [!NOTE]
> **Public Beta Notice:** ArkOS is currently in **Public Beta** — this is **not** the final main version yet. Everything shown below is live and working today, and new improvements, skills, and fixes ship rapidly via the built-in one-click updater. Feedback and bug reports are welcome in [Issues](https://github.com/Hishamahmer/ArkOS/issues).

<br />

<p align="center">
  <img src="docs/screenshots/01-home.png" alt="ArkOS Desktop Home Screen" width="100%" />
</p>

---

## Real Videos Made in One Shot with ArkOS

Normally, getting studio-grade motion graphics, archive-collage documentaries, or photo-doodle reels out of regular Claude or ChatGPT takes hours of messy back-and-forth prompting.

**ArkOS packs proven style systems, skills, and multi-step creative pipelines right into the app** — so you can create videos at this exact quality in **one shot**:

| Editorial Motion (`Now It's Editors`) | Motion Graphics (`They Monetize Chaos`) | Archive Collage (`Rivalry in Comics`) | Photo-Doodle Reel (`Sunday`) |
| :---: | :---: | :---: | :---: |
| [<img src="docs/showcase/claude-56-editors_preview.gif" width="210" alt="Now It's Editors One-Shot Reel" />](docs/showcase/claude-56-editors.mp4)<br/>[▶ Watch with Sound](docs/showcase/claude-56-editors.mp4) | [<img src="docs/showcase/monetize-chaos_preview.gif" width="210" alt="They Monetize Chaos One-Shot Reel" />](docs/showcase/monetize-chaos.mp4)<br/>[▶ Watch with Sound](docs/showcase/monetize-chaos.mp4) | [<img src="docs/showcase/marvel-vs-dc_preview.gif" width="210" alt="The Biggest Rivalry in Comics One-Shot Reel" />](docs/showcase/marvel-vs-dc.mp4)<br/>[▶ Watch with Sound](docs/showcase/marvel-vs-dc.mp4) | [<img src="docs/showcase/sunday_preview.gif" width="210" alt="Sunday Photo-Doodle One-Shot Reel" />](docs/showcase/sunday.mp4)<br/>[▶ Watch with Sound](docs/showcase/sunday.mp4) |

> **Tip:** Click any animated preview above to watch the full clip with sound. Every style system, timing rule, and skill behind these reels is built directly into ArkOS **Drops & Templates**.

---

## What is ArkOS?

Most creators juggle 10 different browser tabs, terminal windows, and creative apps just to finish one project.

**ArkOS** brings everything into **one fast, clean Windows desktop app**:

- **Use the AI subscriptions you already pay for** — connect your existing Claude, ChatGPT, or Gemini CLI logins (or paste your own API keys), plus free local offline models with Ollama.
- **Create inside built-in studio tools** — motion graphics, multi-track video editing, graphic design artboards, voiceover studio, music beats, and an infinite visual canvas.
- **Work directly in your own folders** — point ArkOS to any folder on your PC. Your files, chats, and API keys stay 100% private on your computer.
- **Connect your creative apps & MCP tools** — detects and launches apps you already have (After Effects, Blender, Premiere Pro, DaVinci Resolve, CapCut, OBS, ComfyUI, Figma) and connects MCP plugins in one place.
- **Stay up to date automatically** — whenever a new version of ArkOS is released, the app notifies you and updates in one click without touching your saved keys or projects.

---

## How to Install (Simple 2-Minute Setup)

You do **not** need to be a programmer to install ArkOS. Pick whichever option feels easiest:

### Option 1: Windows Installer (`.exe`) — Easiest

1. Go to the **[Latest Release page](https://github.com/Hishamahmer/ArkOS/releases/latest)**.
2. Click **`ArkOS-Setup-x.x.x.exe`** to download the installer.
3. Double-click the downloaded file and follow the simple setup wizard.
4. Open **ArkOS** anytime from your **Start Menu** or **Desktop**.

> **Windows SmartScreen tip:** Because ArkOS is an independent open-source app, Windows may show a *"Windows protected your PC"* popup the first time you run the installer. Click **More info → Run anyway**.  
> If your PC uses **Windows 11 Smart App Control** and blocks unsigned `.exe` installers, use **Option 2** below — it runs using 100% Microsoft & Python signed runtimes.

### Option 2: 1-Click Native Windows Setup (Works Even With Smart App Control)

1. Make sure you have **[Node.js (LTS)](https://nodejs.org/en/download)** and **[Python 3](https://www.python.org/downloads/windows/)** installed (just click *Next → Finish* on both).
2. Click the green **Code** button at the top of this page → **Download ZIP**, and extract the folder anywhere on your PC (for example, `Documents\ArkOS`).
3. Inside the extracted folder, right-click **`Install-ArkOS.ps1`** and choose **Run with PowerShell**.
4. Wait ~1 minute while it sets up ArkOS and creates **Start Menu** and **Desktop** shortcuts automatically!

### First Launch — Free Open-Source License Activation (15 Seconds)
When you open **ArkOS (Beta)** for the first time, you'll see a clean activation screen (just like n8n Community Edition):
1. Click **Continue with Google (Gmail)** or enter your email under **1. Get Free Key** — your free lifetime **ArkOS Community License Key** is emailed to you automatically.
2. Paste your key (or an **ArkOS Pro** key) to unlock ArkOS immediately.

<p align="center">
  <img src="docs/screenshots/07-activation.png" alt="ArkOS Public Beta License Activation Screen" width="100%" />
</p>

---

## Inside ArkOS

### 1. Built-In Creative Apps & Desktop Bridges
Switch on built-in editors for **Motion Graphics (`ARK MOTION`)**, **Video Editing (`.vvideo`)**, **Design (`.vdesign`)**, and **Music (`.vdaw`)**, or launch the creative software already installed on your PC directly from ArkOS.

<p align="center">
  <img src="docs/screenshots/02-apps.png" alt="ArkOS Built-in Creative Apps and Bridges" width="100%" />
</p>

### 2. 260+ AI Models & Live Playground
Browse chat, image, video, voice, music, and 3D models in one clean list, star your favorites, and test prompts immediately in the built-in **Playground**.

<p align="center">
  <img src="docs/screenshots/03-models.png" alt="ArkOS Models Catalog and Playground" width="100%" />
</p>

### 3. Connect Your Providers, Subscriptions & MCP Plugins
Use your real local **Claude Code**, **ChatGPT / Codex**, **Gemini**, and **Ollama** subscriptions — or connect **OpenAI, Google, xAI, Hugging Face, Higgsfield, fal, ElevenLabs, Runway, Fish Audio, ComfyUI**, and **MCP servers** with automatic backup handoff if one account hits a usage limit.

<p align="center">
  <img src="docs/screenshots/04-providers.png" alt="ArkOS Connected AI Providers" width="100%" />
</p>

### 4. Drops & Templates — Open Source Forever, Instant Access with ArkOS Pro ($29/mo)
New trending templates, skills, video styles, and creative workflows drop regularly inside **Drops & Templates**:
- **ArkOS Pro ($29/month):** Unlock and install every brand-new drop on **Day 1**.
- **Open Source (Free):** Every drop automatically unlocks **100% free 30 days after release** — with a clear countdown date shown on every card.

<p align="center">
  <img src="docs/screenshots/06-drops.png" alt="ArkOS Drops & Templates — Open Source and Pro Early Access" width="100%" />
</p>

| What You Get | Open Source ($0 forever) | ArkOS Pro ($29/month) |
| :--- | :---: | :---: |
| Full ArkOS desktop app & built-in editors | ✅ | ✅ |
| Bring your own Claude, Codex, Gemini, Ollama & MCPs | ✅ | ✅ |
| Automatic app updates & Phone Remote | ✅ | ✅ |
| New trending templates, skills & video style drops | Free after **30 days** | **Instant Day-1 access** |

### 5. Automatic One-Click Updates
Every installed copy of ArkOS checks GitHub Releases automatically. Whenever a new update is ready, you will see a small **Update ready** badge in the sidebar — click it to update in seconds while keeping all of your `.env` API keys, projects, and chat history untouched.

<p align="center">
  <img src="docs/screenshots/05-updates.png" alt="ArkOS Automatic Software Updates" width="100%" />
</p>

---

## Helpful Highlights

| Feature | What it does for you |
| :--- | :--- |
| **Pure-White Studio Interface** | Clean, distraction-free workspace with 9 optional themes and a **Creative vs. Engineering** layout toggle. |
| **Prompt Stash (`Ctrl + S`)** | Save your best prompts and reusable templates so you never retype them. |
| **Steer or Queue** | Redirect the AI mid-response (**Steer**) or line up your next instruction (**Queue**) without waiting. |
| **Versioned Video Review** | Play your rendered clips side by side (`v1`, `v2`, `v3`), drop frame-accurate timestamp comments, and send notes straight back to the AI. |
| **Agent Lineage** | Let one AI delegate parallel subtasks to your other connected AI CLIs and track every child thread cleanly. |
| **Usage Analytics** | See real token usage and savings across your connected Claude and Codex subscriptions. |
| **Phone Remote** | Open **Settings → Phone Remote**, scan the QR code on Wi-Fi, and monitor or start jobs right from your phone. |

---

## Frequently Asked Questions

**Does ArkOS send my files or API keys to any server?**  
No. ArkOS runs **100% locally on your Windows PC**. Your API keys stay inside your local `.env` file, and your chats/projects stay inside a local `.arkos-data` folder on your computer. Requests only go to the AI providers you choose to connect.

**Do I need to pay for ArkOS?**  
No — ArkOS itself is free and open source (MIT License). You connect your own existing AI subscriptions (like Claude or ChatGPT) or free local offline models (Ollama). If you want **instant Day-1 access** to every brand-new template, skill, and trending style drop instead of waiting 30 days, you can optionally upgrade to **ArkOS Pro ($29/month)** inside **Drops & Templates**.

**Will updating ArkOS erase my settings or keys?**  
Never. The built-in updater only refreshes the app's interface and engine files while leaving `.env`, `.arkos-data/`, and your project folders completely untouched.

---

## For Developers & Maintainers

### Run from Source
```powershell
git clone https://github.com/Hishamahmer/ArkOS.git
cd ArkOS
npm install
npm run build
.\Install-ArkOS.ps1
```

### Hosting Your Private Pro Drops Vault ($0/month)
See **[`vault-worker/README.md`](vault-worker/README.md)** for the 5-minute guide to deploying the included free Cloudflare Worker in front of a private GitHub drops repo with Polar.sh or Lemon Squeezy license keys.

### Publish a New Update to All Users
Whenever you want everyone who installed ArkOS to receive an update:

1. Bump `"version"` in `package.json` (for example, `1.0.0` → `1.0.1`).
2. Commit and push a matching version tag:
   ```powershell
   git add -A
   git commit -m "Release v1.0.1"
   git push origin main
   git tag v1.0.1
   git push origin v1.0.1
   ```
3. GitHub Actions (`.github/workflows/release.yml`) automatically builds:
   - **`ArkOS-Setup-1.0.1.exe`** (Windows installer)
   - **`ArkOS-OTA-Bundle-1.0.1.zip`** + **`sha256.txt`** (instant in-app update bundle)
   and publishes them directly to **[GitHub Releases](https://github.com/Hishamahmer/ArkOS/releases)**, where every installed ArkOS app picks it up automatically.

---

<div align="center">
  <sub>Built with care · <a href="LICENSE">MIT License</a> · <a href="https://github.com/Hishamahmer/ArkOS/releases">Releases</a></sub>
</div>
