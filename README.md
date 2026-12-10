<div align="center">
  <img src="build/icon.png" alt="ArkOS Logo" width="88" height="88" />
  <h1>ArkOS</h1>
  <p><strong>Your All-in-One Desktop AI Creative Studio for Windows</strong></p>
  <p>
    Connect the AI tools you already pay for — Claude, ChatGPT, Gemini, ElevenLabs, fal, Runway, ComfyUI, and local offline models — inside one clean desktop app built for making videos, designs, motion graphics, voiceovers, and music.
  </p>

  <p>
    <a href="https://github.com/Hishamahmer/ArkOS/releases/latest">
      <img src="https://img.shields.io/badge/Download_ArkOS_for_Windows-Latest_Release-111113?style=for-the-badge&logo=windows&logoColor=white" alt="Download ArkOS for Windows" />
    </a>
    &nbsp;
    <a href="https://github.com/Hishamahmer/ArkOS/releases">
      <img src="https://img.shields.io/github/v/release/Hishamahmer/ArkOS?style=for-the-badge&label=Version&color=10b981" alt="Latest Version" />
    </a>
  </p>
</div>

<br />

<p align="center">
  <img src="docs/screenshots/01-home.png" alt="ArkOS Desktop Home Screen" width="100%" />
</p>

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

---

## Inside ArkOS

### 1. Built-In Creative Studios & Desktop App Bridges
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

### 4. Automatic One-Click Updates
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
No — ArkOS itself is free and open source (MIT License). You simply connect your own existing AI subscriptions (like Claude or ChatGPT) or free local offline models (Ollama).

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
