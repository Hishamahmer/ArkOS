// Complete Catalog Data for ArkOS (Full 66 Studio Skills, Model Catalog, Inspirations, Techniques, Providers, Connectors, Voices, Pets)

export interface SkillSeed {
  id: string;
  name: string;
  category: string;
  description: string;
  content: string;
  bundled: boolean;
  enabled: boolean;
}

export const BUNDLED_SKILLS: SkillSeed[] = [
  ["ableton-live", "Audio & Music", "Control Ableton Live sessions, MIDI clips, tracks, tempo, and arrangement automation."],
  ["after-effects", "Video & Motion", "Build After Effects compositions, expressions, motion graphics templates, and render queues."],
  ["blender", "3D & VFX", "Build, animate and render Blender scenes, including grey-box previs, marked proxies and coverage cameras."],
  ["brand-kit", "Design & Brand", "Manage brand kits, saved design directions, palettes, typography pairs, and company logos."],
  ["canvas", "Canvas & Boards", "Show creative work on a saved infinite canvas (.vcanvas) that people can comment and draw on."],
  ["capcut", "Video & Motion", "Structure and export short-form edits, captions, speed ramps, and social cuts for CapCut."],
  ["cinema-4d", "3D & VFX", "Create Cinema 4D MoGraph rigs, lighting stages, Redshift/Octane looks, and camera sweeps."],
  ["clip-review", "Review & QA", "Review generated clips for motion, sound and sync, or collect batch keep/refine/drop feedback."],
  ["comfyui", "AI Media", "Build, validate, queue, and inspect ComfyUI image/video diffusion workflows locally or on remote GPUs."],
  ["composition-review", "Review & QA", "Present or revise a live Remotion or HyperFrames composition for frame-accurate review."],
  ["computer-use", "Automation", "Observe windows and execute guarded desktop GUI actions with explicit step confirmation."],
  ["conversation-collaboration", "Agents & Flows", "Collaborate with separate ArkOS chats when authorized; delegate subtasks and synthesize results."],
  ["custom-connectors", "Automation", "Create, repair, verify, or remove personal API/service connectors with isolated secret storage."],
  ["davinci-resolve", "Video & Motion", "Automate DaVinci Resolve timelines, media bins, Fusion titles, color nodes, and Fairlight renders."],
  ["demo-mac", "Product & Capture", "Choose host capture vs disposable demo environment for clean software product demo recordings."],
  ["descript", "Video & Motion", "Edit spoken video via transcript text cuts, filler removal, Studio Sound, and social audiograms."],
  ["edit-video", "Video & Motion", "Find, cut and finish local footage; transcript edits, captions, reframing, color grading and audio mix."],
  ["effectcraft", "Video & Motion", "Design procedural shader VFX, transitions, overlays, and GPU compositing passes."],
  ["fframes", "Video & Motion", "Author declarative programmatic video frames and ffmpeg filtergraphs."],
  ["figma", "Design & Brand", "Inspect Figma frames, extract tokens/assets, and sync design systems into projects."],
  ["final-cut-pro", "Video & Motion", "Generate FCPXML timelines, compound clips, titles, and magnetic timeline edits."],
  ["frameio", "Review & QA", "Upload deliverables to Frame.io and pull timestamped client review comments into edits."],
  ["gpu-machines", "Infrastructure", "Route heavy CUDA/diffusion/Blender/Whisper workloads to remote GPU or Google Colab instances."],
  ["houdini", "3D & VFX", "Build Houdini SOP/VEX procedural simulations, pyro/fluid FX, and USD exports."],
  ["hum-to-music", "Audio & Music", "Build full musical arrangements from a hummed, sung, or whistled melody in ArkOS DAW."],
  ["hyperframes", "Video & Motion", "Create, animate, inspect frames, and render HTML/CSS/GSAP video compositions with HyperFrames."],
  ["illustrator", "Design & Brand", "Generate clean vector artwork, SVG icon systems, dielines, and print-ready brand graphics."],
  ["instagram-edits", "Video & Motion", "Format vertical 9:16 Reels with safe zones, bold kinetic captions, and hook pacing."],
  ["library-brand", "Design & Brand", "Read and update the active Library Brand Kit, swatches, logos, and mascot assets."],
  ["lightcraft", "3D & VFX", "Design studio lighting rigs, HDRI relighting, rim-light passes, and cinematic shadows."],
  ["make-ai-video", "AI Media", "Generate video shots, ads and commercials from prompts or images; storyboard and assemble films."],
  ["make-announcement-video", "Video & Motion", "Short company news and milestone motion posts with kinetic typography and brand cards."],
  ["make-deck", "Design & Brand", "Create or revise presentation slide decks for PPTX, Keynote, or slide-format PDF delivery."],
  ["make-game", "Games & 3D", "Build and playtest desktop and browser games (Three.js, Phaser, Godot, PixiJS, Unity, Roblox) + highlight reels."],
  ["make-image", "AI Media", "Generate or edit raster pictures, stickers, cutouts, upscales, and vectors with AI models."],
  ["make-motion-graphics", "Video & Motion", "Create editable animated graphics, kinetic type, explainers, animated charts, and diagram overlays."],
  ["make-music", "Audio & Music", "Compose or revise background tracks, critique mixes against references, and manage stems."],
  ["make-product-demo", "Product & Capture", "Make software demo videos, tutorials, app promos, and interactive walkthroughs from real UI."],
  ["make-social-loop", "Video & Motion", "Create seamless designed social loops, motion-graphic GIFs, stickers, and animated backgrounds."],
  ["make-sound", "Audio & Music", "Create foley/SFX layers and mix dialogue, music, and SFX to broadcast loudness (-16 LUFS)."],
  ["make-static-graphic", "Design & Brand", "Create or revise posters, flyers, thumbnails, social cards, and logos as editable .vdesign artwork."],
  ["manim", "Video & Motion", "Write and render Manim mathematical and technical explainer animations."],
  ["mini-flows", "Agents & Flows", "Chain multi-step dependent media generations with review/choice gates inside the Flows panel."],
  ["mirage-tesseract", "3D & VFX", "Generate spatial 3D/4D visual effects and neural relighting scenes."],
  ["model-router", "AI Media", "Choose the best model for image, video, speech, music, sound, 3D, or LLM tasks by budget & quality."],
  ["obs-studio", "Product & Capture", "Configure OBS scenes, virtual cameras, audio routing, and lossless screen capture."],
  ["photocraft", "AI Media", "Retouch, relight, color-match, and composite photography with nondestructive layers."],
  ["photoshop", "Design & Brand", "Automate Photoshop layers, smart objects, masks, and batch social export presets."],
  ["pixellab", "Games & 3D", "Generate crisp pixel-art sprites, tilesets, animations, and retro game palettes."],
  ["premiere-pro", "Video & Motion", "Build Premiere Pro sequences, mogrt captions, proxies, and multicam cuts."],
  ["publish-game", "Publishing", "Package and publish playable HTML5/JS games or upload builds to itch.io."],
  ["publish-video", "Publishing", "Prepare metadata, thumbnails, safe-zone checks, and publish/schedule exports for YouTube, TikTok, IG, X."],
  ["reaper", "Audio & Music", "Automate REAPER tracks, ReaScript mixes, mastering chains, and stem renders."],
  ["remotion", "Video & Motion", "Build animated motion graphics and data-driven videos in React with Remotion."],
  ["roblox-studio", "Games & 3D", "Design Luau scripts, 3D maps, lighting, and highlight reels for Roblox Studio projects."],
  ["room-to-video", "3D & VFX", "Reconstruct a captured room from overlapping photos or video for a 3D camera tour or restyle."],
  ["sample-voice", "Audio & Music", "Style spoken lines through device/tape filters: voicemail, phone, radio, intercom, cassette, vinyl."],
  ["screen-capture", "Product & Capture", "Record screen, window, camera and audio with smooth cursor zoom and presenter overlays."],
  ["unity-engine", "Games & 3D", "Author Unity C# gameplay systems, Cinemachine shots, shaders, and URP scenes."],
  ["unreal-engine", "Games & 3D", "Direct Unreal Engine Sequencer cinematics, Lumen lighting, Blueprints, and Movie Render Queue."],
  ["vectorcraft", "Design & Brand", "Convert sketches and raster marks into precision SVG paths and clean geometric systems."],
  ["video-styles", "Video & Motion", "Style guides for named visual looks: Collage, Finance Explainer, 3D Brand, Film Noir, UGC Ad."],
  ["vmo", "Video & Motion", "Fast native frame-accurate rendering for Remotion and HyperFrames compositions."],
  ["voiceover", "Audio & Music", "Generate narration with managed voices, revise takes line-by-line, and repair speech with Voice-Fix."],
  ["arkos-setup", "Infrastructure", "Verify local runtime health, isolated .env keys, FFmpeg, Git, ComfyUI, and workspace paths."],
  ["widgets", "Agents & Flows", "Render interactive cards in chat: Clip Review, Before/After, Shot Selector, Creative Brief, Checklists."],
].map(([id, category, description]) => ({
  id,
  name: id,
  category,
  description,
  bundled: true,
  enabled: true,
  content: `---\nname: ${id}\ncategory: ${category}\ndescription: ${description}\n---\n\n# ${id}\n\n${description}\n\n## Workflow Rules\n1. Inspect project files, Brand Kit, and Cast before generating assets.\n2. Track every output version in Deliverables and present interactive review cards when comparing takes.\n3. Keep all temporary build artifacts isolated inside the project workspace.\n`,
}));

export interface ModelCatalogItem {
  id: string;
  name: string;
  vendor: string;
  providerId: string;
  modality: "chat" | "image" | "video" | "voice" | "music" | "sound" | "model3d";
  badge?: string;
  speed: "Fast" | "Balanced" | "Quality";
  costEstimate: string;
  description: string;
  promptGuide: string;
  capabilities: string[];
  localSupported?: boolean;
  schemaFields: Array<{ name: string; label: string; type: "text" | "select" | "number"; defaultValue: string | number; options?: string[] }>;
}

export const MODEL_CATALOG: ModelCatalogItem[] = [
  // Chat LLMs
  {
    id: "claude-opus-4-6",
    name: "Claude Opus",
    vendor: "Anthropic",
    providerId: "claude",
    modality: "chat",
    badge: "Recommended",
    speed: "Quality",
    costEstimate: "$15 / 1M tok",
    description: "Flagship reasoning, creative direction, code architecture, and multi-step tool orchestration.",
    promptGuide: "Give clear goals, brand constraints, and deliverable formats. Excels at structured planning and deep edits.",
    capabilities: ["Reasoning", "Tools", "Vision", "Long Context"],
    schemaFields: [
      { name: "temperature", label: "Temperature", type: "number", defaultValue: 0.7 },
      { name: "effort", label: "Reasoning Effort", type: "select", defaultValue: "high", options: ["low", "medium", "high"] },
    ],
  },
  {
    id: "claude-sonnet-4-6",
    name: "Claude Sonnet",
    vendor: "Anthropic",
    providerId: "claude",
    modality: "chat",
    badge: "Daily Driver",
    speed: "Balanced",
    costEstimate: "$3 / 1M tok",
    description: "Fast, sharp creative coding, video scripting, and agentic file editing.",
    promptGuide: "Ideal default for everyday threads, HyperFrames builds, and iterative copywriting.",
    capabilities: ["Reasoning", "Tools", "Vision", "Fast Coding"],
    schemaFields: [
      { name: "temperature", label: "Temperature", type: "number", defaultValue: 0.6 },
      { name: "effort", label: "Reasoning Effort", type: "select", defaultValue: "medium", options: ["low", "medium", "high"] },
    ],
  },
  {
    id: "gpt-4.1",
    name: "GPT-4.1 / Codex",
    vendor: "OpenAI",
    providerId: "chatgpt",
    modality: "chat",
    speed: "Balanced",
    costEstimate: "$2 / 1M tok",
    description: "Strong instruction following, JSON schemas, and multi-file engineering.",
    promptGuide: "Pair with explicit output schemas and clear step checklists.",
    capabilities: ["Tools", "Vision", "JSON Mode", "Code"],
    schemaFields: [{ name: "temperature", label: "Temperature", type: "number", defaultValue: 0.5 }],
  },
  {
    id: "gemini-2.5-pro",
    name: "Gemini 2.5 Pro",
    vendor: "Google",
    providerId: "google",
    modality: "chat",
    badge: "Multimodal",
    speed: "Balanced",
    costEstimate: "$1.25 / 1M tok",
    description: "Native video, audio, image, and 1M+ token multimodal comprehension.",
    promptGuide: "Great for analyzing long video references, transcripts, and large codebases.",
    capabilities: ["Native Video", "Audio", "Vision", "1M Context"],
    schemaFields: [{ name: "temperature", label: "Temperature", type: "number", defaultValue: 0.7 }],
  },
  {
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    vendor: "Google",
    providerId: "google",
    modality: "chat",
    speed: "Fast",
    costEstimate: "$0.15 / 1M tok",
    description: "Ultra-fast multimodal routing, title generation, and quick iterations.",
    promptGuide: "Use for batch captioning, summaries, and high-throughput subagent steps.",
    capabilities: ["Fast", "Vision", "Audio", "Low Cost"],
    schemaFields: [{ name: "temperature", label: "Temperature", type: "number", defaultValue: 0.5 }],
  },
  {
    id: "openrouter/auto",
    name: "OpenRouter Auto",
    vendor: "OpenRouter",
    providerId: "openrouter",
    modality: "chat",
    speed: "Balanced",
    costEstimate: "Pay-as-you-go",
    description: "Single API key gateway to Claude, GPT, Gemini, Qwen, DeepSeek, Kimi, and Grok.",
    promptGuide: "Specify any OpenRouter model slug in Settings or Playground.",
    capabilities: ["Multi-Vendor", "Fallback Routing", "Tools"],
    schemaFields: [{ name: "model", label: "Model Slug", type: "text", defaultValue: "anthropic/claude-sonnet-4" }],
  },
  {
    id: "grok-3",
    name: "Grok",
    vendor: "xAI",
    providerId: "xai",
    modality: "chat",
    speed: "Fast",
    costEstimate: "$3 / 1M tok",
    description: "Direct, punchy writing, social hooks, and real-time reasoning.",
    promptGuide: "Great for sharp hook ideation and trend angles.",
    capabilities: ["Reasoning", "Social Hooks", "Tools"],
    schemaFields: [{ name: "temperature", label: "Temperature", type: "number", defaultValue: 0.8 }],
  },
  {
    id: "ollama/local",
    name: "Local Studio / Ollama",
    vendor: "Local",
    providerId: "this-computer",
    modality: "chat",
    badge: "Offline",
    speed: "Fast",
    costEstimate: "Free (Local)",
    description: "Run private local models via Ollama (Qwen, Llama, Gemma, DeepSeek) or ArkOS Local Tool Mode.",
    promptGuide: "Works 100% offline with zero API spend.",
    capabilities: ["Private", "Offline", "Zero Cost", "Local Tools"],
    localSupported: true,
    schemaFields: [{ name: "model", label: "Ollama Tag", type: "text", defaultValue: "qwen2.5-coder:14b" }],
  },

  // Image Models
  {
    id: "nano-banana-2.1",
    name: "Nano Banana 2.1",
    vendor: "Google",
    providerId: "google",
    modality: "image",
    badge: "Top Pick",
    speed: "Fast",
    costEstimate: "$0.04 / img",
    description: "Crisp photorealism, consistent characters, clean typography, and precision image edits.",
    promptGuide: "Describe subject, lighting direction, lens focal length, and exact quoted text for typography.",
    capabilities: ["Text-to-Image", "Image Edit", "Consistent Cast", "Typography"],
    schemaFields: [
      { name: "aspect_ratio", label: "Aspect Ratio", type: "select", defaultValue: "9:16", options: ["1:1", "16:9", "9:16", "4:5", "3:2"] },
      { name: "quality", label: "Quality", type: "select", defaultValue: "high", options: ["standard", "high"] },
    ],
  },
  {
    id: "gpt-image-1",
    name: "GPT Image",
    vendor: "OpenAI",
    providerId: "openai",
    modality: "image",
    speed: "Balanced",
    costEstimate: "$0.04 / img",
    description: "Accurate layout following, transparent cutouts, UI mockups, and brand graphics.",
    promptGuide: "Specify background transparency or exact layout grid clearly.",
    capabilities: ["Text-to-Image", "Transparent PNG", "Inpainting"],
    schemaFields: [
      { name: "size", label: "Resolution", type: "select", defaultValue: "1024x1536", options: ["1024x1024", "1536x1024", "1024x1536"] },
    ],
  },
  {
    id: "flux-pro-1.1",
    name: "FLUX Pro / Ultra",
    vendor: "fal / Black Forest Labs",
    providerId: "fal",
    modality: "image",
    speed: "Balanced",
    costEstimate: "$0.05 / img",
    description: "Editorial photography, cinematic color science, and LoRA brand consistency.",
    promptGuide: "Use natural photographic descriptions instead of keyword soup.",
    capabilities: ["Photorealism", "LoRA", "High-Res"],
    schemaFields: [
      { name: "aspect_ratio", label: "Aspect Ratio", type: "select", defaultValue: "16:9", options: ["16:9", "9:16", "1:1", "4:3"] },
    ],
  },
  {
    id: "comfyui-local-image",
    name: "ComfyUI / Colab Diffusion",
    vendor: "Local / Colab GPU",
    providerId: "this-computer",
    modality: "image",
    badge: "Custom Workflows",
    speed: "Quality",
    costEstimate: "Free / Colab",
    description: "Execute custom Flux / SDXL / Qwen-Image ComfyUI graphs on your GPU or Colab live-gpu.",
    promptGuide: "Connects cleanly to your ComfyUI API endpoint configured in .env.",
    capabilities: ["Custom Graph", "ControlNet", "IP-Adapter", "LoRA"],
    localSupported: true,
    schemaFields: [
      { name: "width", label: "Width", type: "number", defaultValue: 1024 },
      { name: "height", label: "Height", type: "number", defaultValue: 1024 },
      { name: "steps", label: "Steps", type: "number", defaultValue: 20 },
    ],
  },

  // Video Models
  {
    id: "minimax-h3-dual",
    name: "MiniMax H3 (Dual Workflow)",
    vendor: "Colab GPU / ComfyUI",
    providerId: "this-computer",
    modality: "video",
    badge: "Studio Default",
    speed: "Quality",
    costEstimate: "Colab GPU",
    description: "Audio-locked lip-sync I2V/FL2V with Human Realism (8-step) & Stylized (6-step) routing.",
    promptGuide: "Use ONE <d> block, positive camera/room landmarks, and avoid negation words.",
    capabilities: ["I2V", "Audio Lip-Sync", "Human Realism", "Stylized"],
    localSupported: true,
    schemaFields: [
      { name: "workflow", label: "Workflow", type: "select", defaultValue: "human-realism", options: ["human-realism", "stylized-default"] },
      { name: "frames", label: "Frames", type: "number", defaultValue: 124 },
      { name: "aspect_ratio", label: "Aspect Ratio", type: "select", defaultValue: "9:16", options: ["9:16", "16:9", "1:1"] },
    ],
  },
  {
    id: "kling-3.0",
    name: "Kling 3.0 / 4.0",
    vendor: "Kling / fal / Higgsfield",
    providerId: "fal",
    modality: "video",
    badge: "Cinematic",
    speed: "Quality",
    costEstimate: "$0.35 / 5s",
    description: "Expressive character motion, camera choreography, and start/end frame interpolation.",
    promptGuide: "Pair a strong keyframe with clear single-beat camera movement.",
    capabilities: ["I2V", "T2V", "Motion Control", "1080p"],
    schemaFields: [
      { name: "duration", label: "Duration (s)", type: "select", defaultValue: "5", options: ["5", "10"] },
      { name: "aspect_ratio", label: "Aspect Ratio", type: "select", defaultValue: "9:16", options: ["9:16", "16:9", "1:1"] },
    ],
  },
  {
    id: "veo-3.1",
    name: "Veo 3.1",
    vendor: "Google",
    providerId: "google",
    modality: "video",
    badge: "Native Audio",
    speed: "Quality",
    costEstimate: "$0.50 / 8s",
    description: "High-fidelity cinematic video generation with synchronized dialogue and foley audio.",
    promptGuide: "Include ambient soundscape and dialogue tone directly in the scene description.",
    capabilities: ["T2V", "I2V", "Synchronized Audio", "Physics"],
    schemaFields: [
      { name: "duration", label: "Duration (s)", type: "select", defaultValue: "8", options: ["4", "6", "8"] },
      { name: "aspect_ratio", label: "Aspect Ratio", type: "select", defaultValue: "16:9", options: ["16:9", "9:16"] },
    ],
  },
  {
    id: "seedance-2.5",
    name: "Seedance 2.5",
    vendor: "BytePlus / fal",
    providerId: "byteplus",
    modality: "video",
    speed: "Fast",
    costEstimate: "$0.25 / 5s",
    description: "Multi-shot montage and dynamic camera choreography for high-energy ads.",
    promptGuide: "Great for fast-cut product reveals and kinetic commercials.",
    capabilities: ["Multi-Shot", "Fast", "I2V", "Commercial"],
    schemaFields: [{ name: "duration", label: "Duration (s)", type: "select", defaultValue: "5", options: ["5", "10"] }],
  },
  {
    id: "runway-gen-4.5",
    name: "Runway Gen-4.5",
    vendor: "Runway",
    providerId: "runway",
    modality: "video",
    speed: "Balanced",
    costEstimate: "$0.40 / 5s",
    description: "Consistent world lighting, Act-Two performance capture, and clean product motion.",
    promptGuide: "Lock reference lighting in the initial still frame.",
    capabilities: ["I2V", "Act-Two", "Lighting Lock"],
    schemaFields: [{ name: "duration", label: "Duration (s)", type: "select", defaultValue: "5", options: ["5", "10"] }],
  },

  // Voice / TTS
  {
    id: "eleven-v3",
    name: "ElevenLabs v3 / Turbo",
    vendor: "ElevenLabs",
    providerId: "elevenlabs",
    modality: "voice",
    badge: "Top Pick",
    speed: "Fast",
    costEstimate: "$0.10 / 1k chars",
    description: "Expressive narration, emotion tags, instant voice cloning, and word-level alignment.",
    promptGuide: "Use short natural phrases and punctuation for authentic breath pauses.",
    capabilities: ["TTS", "Voice Clone", "Timestamps", "Multilingual"],
    schemaFields: [
      { name: "voice", label: "Voice", type: "select", defaultValue: "aria-studio", options: ["aria-studio", "marcus-narrator", "zoe-ugc", "dev-hype"] },
      { name: "stability", label: "Stability", type: "number", defaultValue: 0.45 },
    ],
  },
  {
    id: "fish-s2-pro",
    name: "Fish Audio S2 Pro",
    vendor: "Fish Audio",
    providerId: "fishaudio",
    modality: "voice",
    speed: "Fast",
    costEstimate: "$0.04 / 1k chars",
    description: "Natural creator voices, zero-shot voice references, and conversational cadence.",
    promptGuide: "Great for authentic UGC ad delivery.",
    capabilities: ["TTS", "Creator Voices", "Low Latency"],
    schemaFields: [{ name: "speed", label: "Speed", type: "number", defaultValue: 1.0 }],
  },
  {
    id: "openai-tts-hd",
    name: "OpenAI Speech HD",
    vendor: "OpenAI",
    providerId: "openai",
    modality: "voice",
    speed: "Fast",
    costEstimate: "$0.03 / 1k chars",
    description: "Clean narration and steerable voice instruction presets.",
    promptGuide: "Include tone instructions like 'warm documentary narrator'.",
    capabilities: ["TTS", "Steerable Style"],
    schemaFields: [{ name: "voice", label: "Voice", type: "select", defaultValue: "alloy", options: ["alloy", "ash", "coral", "nova", "onyx", "sage"] }],
  },

  // Music & SFX
  {
    id: "eleven-music-v2",
    name: "Eleven Music v2",
    vendor: "ElevenLabs",
    providerId: "elevenlabs",
    modality: "music",
    speed: "Balanced",
    costEstimate: "$0.15 / track",
    description: "Full-arrangement royalty-free background music and stems matched to BPM and mood.",
    promptGuide: "Specify genre, BPM, instrumentation, energy arc, and instrumental-only if under VO.",
    capabilities: ["Full Tracks", "BPM Sync", "Instrumental"],
    schemaFields: [
      { name: "duration", label: "Duration (s)", type: "number", defaultValue: 30 },
      { name: "bpm", label: "BPM", type: "number", defaultValue: 120 },
    ],
  },
  {
    id: "eleven-sfx-v3",
    name: "Eleven Sound Effects v3",
    vendor: "ElevenLabs",
    providerId: "elevenlabs",
    modality: "sound",
    speed: "Fast",
    costEstimate: "$0.02 / sfx",
    description: "Whooshes, risers, UI clicks, tactile foley, and room tones for sound design.",
    promptGuide: "Describe acoustic material, duration, and mic proximity.",
    capabilities: ["Foley", "UI SFX", "Transitions", "Ambience"],
    schemaFields: [{ name: "duration", label: "Duration (s)", type: "number", defaultValue: 3 }],
  },
  {
    id: "local-daw-synth",
    name: "ArkOS Local Synth / FFmpeg Audio",
    vendor: "Local",
    providerId: "this-computer",
    modality: "sound",
    badge: "Offline",
    speed: "Fast",
    costEstimate: "Free (Local)",
    description: "Instant local procedural SFX, risers, tone beds, and Voice-Fix FFmpeg processing.",
    promptGuide: "Runs locally with zero API spend.",
    capabilities: ["Offline", "FFmpeg DSP", "WAV Export"],
    localSupported: true,
    schemaFields: [{ name: "duration", label: "Duration (s)", type: "number", defaultValue: 4 }],
  },

  // 3D Models
  {
    id: "meshy-7",
    name: "Meshy 7 (Text/Image to 3D)",
    vendor: "Meshy / fal",
    providerId: "fal",
    modality: "model3d",
    badge: "GLB Ready",
    speed: "Balanced",
    costEstimate: "$0.20 / mesh",
    description: "Generate textured PBR `.glb` 3D assets directly from reference photos or prompts.",
    promptGuide: "Use clean studio product photos on neutral backgrounds for sharpest topology.",
    capabilities: ["Image-to-3D", "Text-to-3D", "PBR GLB"],
    schemaFields: [{ name: "topology", label: "Topology", type: "select", defaultValue: "quad", options: ["quad", "triangle"] }],
  },
];

export interface ProviderSeed {
  id: string;
  name: string;
  envKey: string;
  kinds: string[];
  description: string;
  keyPage: string;
  category: "ai-provider" | "creative-app" | "local-engine";
}

export const PROVIDER_CATALOG: ProviderSeed[] = [
  { id: "claude", name: "Claude (Anthropic)", envKey: "ANTHROPIC_API_KEY", kinds: ["chat"], description: "Chat & agentic coding with Claude Opus and Sonnet.", keyPage: "https://console.anthropic.com/settings/keys", category: "ai-provider" },
  { id: "openai", name: "OpenAI / ChatGPT", envKey: "OPENAI_API_KEY", kinds: ["chat", "images", "voice"], description: "GPT models, GPT Image, and Speech HD on your API key.", keyPage: "https://platform.openai.com/api-keys", category: "ai-provider" },
  { id: "google", name: "Google Gemini", envKey: "GEMINI_API_KEY", kinds: ["chat", "images", "video"], description: "Gemini 2.5 Pro/Flash, Nano Banana images, and Veo 3.1 video.", keyPage: "https://aistudio.google.com/apikey", category: "ai-provider" },
  { id: "openrouter", name: "OpenRouter", envKey: "OPENROUTER_API_KEY", kinds: ["chat"], description: "Unified gateway to 200+ LLMs through one API key.", keyPage: "https://openrouter.ai/keys", category: "ai-provider" },
  { id: "xai", name: "xAI (Grok)", envKey: "XAI_API_KEY", kinds: ["chat"], description: "Grok models for fast creative ideation and coding.", keyPage: "https://console.x.ai", category: "ai-provider" },
  { id: "fal", name: "fal.ai", envKey: "FAL_API_KEY", kinds: ["images", "video", "model3d"], description: "FLUX, Kling, Seedance, Meshy 3D, and hundreds of media models.", keyPage: "https://fal.ai/dashboard/keys", category: "ai-provider" },
  { id: "elevenlabs", name: "ElevenLabs", envKey: "ELEVENLABS_API_KEY", kinds: ["voice", "sound", "music"], description: "Narration, voice cloning, music tracks, and foley SFX.", keyPage: "https://elevenlabs.io/app/settings/api-keys", category: "ai-provider" },
  { id: "runway", name: "Runway", envKey: "RUNWAY_API_KEY", kinds: ["video", "images"], description: "Gen-4.5 video generation and Act-Two performance capture.", keyPage: "https://dev.runway.com", category: "ai-provider" },
  { id: "fishaudio", name: "Fish Audio", envKey: "FISHAUDIO_API_KEY", kinds: ["voice"], description: "Natural creator voices and expressive UGC narration.", keyPage: "https://fish.audio/app/api-keys", category: "ai-provider" },
  { id: "higgsfield", name: "Higgsfield", envKey: "HIGGSFIELD_API_KEY", kinds: ["video", "images"], description: "Cinema-controlled video generation and camera presets.", keyPage: "https://open.higgsfield.ai", category: "ai-provider" },
  { id: "ollama", name: "Ollama (Local LLM)", envKey: "OLLAMA_URL", kinds: ["chat"], description: "Run local private LLMs offline on your workstation.", keyPage: "https://ollama.com", category: "local-engine" },
  { id: "comfyui", name: "ComfyUI Local API", envKey: "COMFYUI_URL", kinds: ["images", "video"], description: "Connect to your ComfyUI server (port 8188) without restarting it.", keyPage: "https://github.com/comfyanonymous/ComfyUI", category: "local-engine" },
  { id: "colab-gpu", name: "Colab GPU Diffusion", envKey: "COLAB_GPU_URL", kinds: ["video", "images"], description: "Route MiniMax H3 Dual-Workflow & heavy diffusion to Colab GPU.", keyPage: "https://colab.research.google.com", category: "local-engine" },
];

export const CREATIVE_APP_CONNECTORS = [
  { id: "arkos-video", name: "ArkOS Video", category: "Video", skill: "edit-video", builtin: true, description: "Built-in multi-track timeline editor (.vvideo) + FFmpeg export." },
  { id: "arkos-design", name: "ArkOS Design", category: "Design", skill: "make-static-graphic", builtin: true, description: "Built-in vector/artboard graphic studio (.vdesign) + Brand Kit sync." },
  { id: "arkos-daw", name: "ArkOS DAW", category: "Audio", skill: "make-music", builtin: true, description: "Built-in step sequencer & Web Audio studio (.vdaw) + WAV export." },
  { id: "arkos-canvas", name: "ArkOS Canvas", category: "Canvas", skill: "canvas", builtin: true, description: "Built-in infinite moodboard & AI node canvas (.vcanvas)." },
  { id: "hyperframes", name: "HyperFrames", category: "Motion", skill: "hyperframes", builtin: false, description: "HTML/CSS/GSAP programmatic video compositions rendered to MP4." },
  { id: "remotion", name: "Remotion", category: "Motion", skill: "remotion", builtin: false, description: "React-powered motion graphics, kinetic typography, and explainers." },
  { id: "ffmpeg", name: "FFmpeg Studio", category: "Video", skill: "edit-video", builtin: true, description: "Local lossless trimming, loudness leveling (-16 LUFS), and muxing." },
  { id: "davinci-resolve", name: "DaVinci Resolve", category: "Video", skill: "davinci-resolve", builtin: false, description: "Automate timelines, color grading, and Fusion graphics." },
  { id: "blender", name: "Blender", category: "3D", skill: "blender", builtin: false, description: "Headless 3D scene scripting, previs cameras, and Cycles renders." },
  { id: "after-effects", name: "After Effects", category: "Motion", skill: "after-effects", builtin: false, description: "ExtendScript motion templates and render queue control." },
  { id: "premiere", name: "Premiere Pro", category: "Video", skill: "premiere-pro", builtin: false, description: "Sequence automation, captions, and proxy workflows." },
  { id: "figma", name: "Figma", category: "Design", skill: "figma", builtin: false, description: "Import frames, tokens, and icons directly into Brand Kits." },
  { id: "frameio", name: "Frame.io", category: "Review", skill: "frameio", builtin: false, description: "Sync frame-accurate review comments and client approvals." },
  { id: "ableton", name: "Ableton Live", category: "Audio", skill: "ableton-live", builtin: false, description: "Session control, MIDI clips, and stem bounce workflows." },
  { id: "threejs", name: "Three.js", category: "3D & Games", skill: "make-game", builtin: true, description: "Interactive WebGL scenes, product viewers, and playable reels." },
  { id: "godot", name: "Godot Engine", category: "3D & Games", skill: "make-game", builtin: false, description: "Desktop/web game builds, scenes, and automated playtest reels." },
  { id: "manim", name: "Manim", category: "Motion", skill: "manim", builtin: false, description: "Mathematical diagrams and precision code-driven animations." },
  { id: "obs", name: "OBS Studio", category: "Capture", skill: "obs-studio", builtin: false, description: "Automated demo recording and multi-source scene switching." },
];

export interface InspirationItem {
  id: string;
  title: string;
  category: string;
  duration: string;
  ratio: "16:9" | "9:16" | "1:1" | "3:4";
  accent: string;
  skills: string[];
  prompt: string;
  summary: string;
}

export const EXPLORE_INSPIRATIONS: InspirationItem[] = [
  { id: "ugc-ad-remake", title: "UGC Performance Ad Remake", category: "AI Video", duration: "0:28", ratio: "9:16", accent: "from-fuchsia-600 to-indigo-700", skills: ["make-ai-video", "voiceover", "clip-review"], prompt: "Build a 9:16 UGC performance ad remake: script a 3-second scroll-stop hook, generate presenter shots with @cast consistency, mix voiceover to -16 LUFS, and add kinetic captions.", summary: "Hook-first vertical ad pipeline with consistent presenter cast, lip-sync, and bold animated captions." },
  { id: "real-ui-product-video", title: "Real UI Product Launch Video", category: "Product Demo", duration: "0:21", ratio: "16:9", accent: "from-sky-500 to-indigo-600", skills: ["make-product-demo", "hyperframes", "make-sound"], prompt: "Create a 20-second software launch film using real UI screens, smooth 3D perspective camera glides, click SFX, and an upbeat 120 BPM synth bed.", summary: "Crisp screen-capture storytelling enhanced with kinetic callouts and studio sound design." },
  { id: "3d-model-to-product-commercial", title: "3D Product Commercial", category: "3D & VFX", duration: "0:15", ratio: "16:9", accent: "from-amber-500 to-rose-600", skills: ["blender", "make-ai-video", "make-sound"], prompt: "Turn our product reference into a studio-lit 3D commercial: macro rim-light orbit, exploded feature callout, and tactile foley clicks.", summary: "Studio HDRI product showcase combining 3D turntable passes with editorial type." },
  { id: "cinematic-title-sequence", title: "Cinematic Title Sequence", category: "Motion Graphics", duration: "0:18", ratio: "16:9", accent: "from-violet-600 to-slate-900", skills: ["make-motion-graphics", "hyperframes", "make-music"], prompt: "Design an atmospheric film-festival title sequence with serif display typography, subtle film grain, light leaks, and a deep sub-bass score.", summary: "Editorial Season Serif titles over layered procedural light beams." },
  { id: "exploded-food-animation", title: "Exploded Product Assembly", category: "AI Video", duration: "0:12", ratio: "16:9", accent: "from-orange-500 to-red-600", skills: ["make-ai-video", "make-image", "clip-review"], prompt: "Create a slow-motion exploded assembly animation where every layer floats mid-air in studio lighting before snapping together with a crisp whoosh.", summary: "High-impact macro commercial sequence built via keyframe-to-video Mini-Flow." },
  { id: "actor-scenes-reel", title: "Consistent Cast Multi-Scene Reel", category: "AI Video", duration: "0:24", ratio: "3:4", accent: "from-emerald-500 to-teal-700", skills: ["make-ai-video", "canvas", "clip-review"], prompt: "Open the Cast panel, lock one hero actor across 4 distinct locations (studio, night car, cafe, rooftop), and assemble a 4-beat narrative reel.", summary: "Identity-locked multi-angle scenes staged on an infinite .vcanvas board." },
  { id: "gamer-reactions-split", title: "Split-Screen Gamer Reaction Reel", category: "Games & 3D", duration: "0:30", ratio: "9:16", accent: "from-purple-600 to-pink-600", skills: ["make-game", "edit-video", "voiceover"], prompt: "Create a 9:16 split-screen mobile ad: energetic gamer webcam on top, glossy 3D endless-runner gameplay on bottom, with punchy word-by-word captions.", summary: "High-converting gaming UA format with synchronized reactions and live Three.js gameplay." },
  { id: "animate-a-poster", title: "Animate a Static Poster", category: "Motion Graphics", duration: "0:10", ratio: "3:4", accent: "from-cyan-500 to-blue-700", skills: ["make-static-graphic", "make-social-loop", "hyperframes"], prompt: "Take a poster design, separate foreground/type/background layers, and build a seamless 10-second animated social loop with parallax motion.", summary: "Turn static .vdesign layouts into looping social motion posters." },
  { id: "drawing-to-playable-game", title: "Sketch to Playable Browser Game", category: "Games & 3D", duration: "0:35", ratio: "16:9", accent: "from-lime-500 to-emerald-700", skills: ["make-game", "publish-game"], prompt: "Turn a rough game concept into a playable Three.js browser game with tactile juice, sound effects, score HUD, and instant live Preview.", summary: "Interactive playable game right inside the Live Preview panel." },
  { id: "color-grade-log-footage", title: "Color Grade & Finish Footage", category: "Video Edit", duration: "0:16", ratio: "16:9", accent: "from-amber-600 to-stone-800", skills: ["edit-video", "video-styles", "clip-review"], prompt: "Inspect raw footage, generate 3 film-print LUT look comparisons in a Before/After widget, apply the chosen look, and export broadcast MP4.", summary: "Interactive Before/After grading comparisons directly in chat." },
  { id: "engineering-drawing-to-video", title: "Technical Explainer Animation", category: "Motion Graphics", duration: "0:25", ratio: "16:9", accent: "from-blue-600 to-slate-800", skills: ["manim", "make-motion-graphics", "voiceover"], prompt: "Convert a technical architecture diagram into a clean animated explainer with step-by-step callouts, synchronized Voice Studio narration, and crisp transitions.", summary: "Precision blueprint diagrams brought to life with clean narration." },
  { id: "liquid-product-reveal", title: "Liquid Macro Reveal", category: "AI Video", duration: "0:09", ratio: "16:9", accent: "from-yellow-500 to-amber-700", skills: ["make-ai-video", "make-sound"], prompt: "Generate a slow-motion amber liquid splash wrapping around a minimalist glass bottle on obsidian stone, scored with subtle low-pass swells.", summary: "Luxury macro texture motion ideal for hero landing banners." },
  { id: "brand-kit-launch", title: "Complete Brand Kit & Social Pack", category: "Design & Brand", duration: "Static", ratio: "1:1", accent: "from-rose-500 to-purple-700", skills: ["brand-kit", "make-static-graphic", "make-deck"], prompt: "Create a full Brand Kit (primary/accent palette, typography pair, wordmark SVG, and 4 social launch cards) and save it to the Library.", summary: "End-to-end visual identity saved directly into ArkOS Brand Kits." },
  { id: "podcast-voice-polish", title: "Voiceover Script + Audio Mastering", category: "Voice & Audio", duration: "0:45", ratio: "16:9", accent: "from-indigo-500 to-cyan-600", skills: ["voiceover", "sample-voice", "make-sound"], prompt: "Open Voice Studio, write a 6-beat narration script with pronunciation rules, audition 3 voices, apply Voice-Fix denoise, and mix a subtle music bed.", summary: "Line-by-line managed voiceover production with take history." },
  { id: "miniature-world-reveal", title: "Diorama Miniature World", category: "3D & VFX", duration: "0:14", ratio: "16:9", accent: "from-teal-500 to-emerald-700", skills: ["make-image", "make-ai-video", "blender"], prompt: "Build a tilt-shift isometric miniature world diorama that unfolds brick-by-brick as the camera arcs overhead.", summary: "Stylized diorama world-building for explainers and brand stories." },
  { id: "beat-synced-montage", title: "Beat-Synced Travel Montage", category: "Video Edit", duration: "0:20", ratio: "9:16", accent: "from-sky-600 to-violet-700", skills: ["edit-video", "make-music", "clip-review"], prompt: "Cut a fast-paced 9:16 montage locked to a 128 BPM beat grid in the .vvideo timeline with speed ramps and film flash transitions.", summary: "Timeline-locked musical cuts with automatic loudness normalization." },
];

export const CREATIVE_TECHNIQUES = [
  { id: "clip-review-card", title: "Clip Review Matrix", category: "Review", badge: "Widget", description: "Compare 2–6 generated takes side-by-side with Keep / Refine / Drop decisions and frame notes.", prompt: "Show our latest video takes in a Clip Review widget so I can mark Keep, Refine, or Drop for each shot." },
  { id: "before-after-slider", title: "Before / After Comparison", category: "Grading & Edit", badge: "Widget", description: "Interactive split-curtain slider to inspect color grades, upscales, cutouts, or frame fixes.", prompt: "Present the original and graded frame in an interactive Before/After comparison widget." },
  { id: "shot-selector", title: "Storyboard Shot Selector", category: "Pre-Production", badge: "Widget", description: "Pick winning framing and lighting candidates before spending video-generation credits.", prompt: "Generate 4 storyboard framing variants on the Canvas and open a Shot Selector card to choose the hero frame." },
  { id: "creative-brief", title: "Structured Creative Brief", category: "Strategy", badge: "Card", description: "Lock target audience, hook angle, aspect ratio, pacing, and brand guardrails before production.", prompt: "Draft a structured Creative Brief card covering hook, visual style, cast, pacing, and deliverable specs." },
  { id: "mini-flow-chain", title: "Multi-Step Mini-Flow", category: "Automation", badge: "Flow", description: "Chain Script → Keyframes → Review Gate → Video I2V → Voiceover → Final Render in one repeatable flow.", prompt: "Create a Mini-Flow in the Flows panel chaining Keyframe Generation -> Human Review Gate -> Video I2V -> Audio Mix." },
  { id: "transcript-cut", title: "Edit Video by Transcript", category: "Editing", badge: "Workflow", description: "Trim talking-head clips by deleting sentences and filler words directly from the synced transcript.", prompt: "Inspect the clip transcript, flag filler pauses, and cut a tight 25-second rough edit." },
  { id: "voice-tape-fx", title: "Device & Tape Voice Styling", category: "Audio", badge: "DSP", description: "Process dialogue lines as realistic phone calls, radio bulletins, walkie-talkies, or warm cassette tape.", prompt: "Open Voice Studio and render the intro hook line with a warm vintage radio filter while keeping the main narration studio-clean." },
  { id: "cast-lock", title: "Cast Identity Lock", category: "Consistency", badge: "Cast", description: "Attach multi-angle reference portraits and trait prompts to a Cast card and reference it with @cast.", prompt: "Create a new Cast member card with lighting-neutral traits and use @cast across a 3-shot sequence." },
  { id: "brand-capture", title: "Brand Kit Extraction", category: "Design", badge: "Brand", description: "Extract palette tokens, typography hierarchy, and logo lockups from a website or moodboard into a Brand Kit.", prompt: "Capture brand colors, font pairing, and motion style into a new Library Brand Kit." },
  { id: "render-monitor", title: "Live Render Monitor", category: "Pipeline", badge: "Widget", description: "Track multi-shot FFmpeg, HyperFrames, or Colab GPU batch jobs with live progress and QA metrics.", prompt: "Start the batch render and display a live Render Monitor card tracking completion and LUFS loudness." },
];

export const STOCK_VOICES = [
  { id: "aria-studio", name: "Aria", provider: "ElevenLabs / Local", gender: "Female", accent: "US Studio", style: "Warm, clear commercial narrator", tags: ["Narration", "Tech", "Warm"], favorite: true },
  { id: "marcus-narrator", name: "Marcus", provider: "ElevenLabs / Local", gender: "Male", accent: "US Documentary", style: "Grounded cinematic storytelling", tags: ["Documentary", "Deep", "Trailer"], favorite: true },
  { id: "zoe-ugc", name: "Zoe", provider: "Fish Audio / Local", gender: "Female", accent: "US Casual", style: "Fast, energetic UGC creator hook", tags: ["UGC", "Social", "Energetic"], favorite: true },
  { id: "dev-hype", name: "Dev", provider: "Fish Audio / Local", gender: "Male", accent: "Global Neutral", style: "Upbeat gaming & app promo host", tags: ["Gaming", "Promo", "Fast"], favorite: false },
  { id: "clara-editorial", name: "Clara", provider: "OpenAI / Local", gender: "Female", accent: "UK RP", style: "Crisp luxury & design showcase", tags: ["Luxury", "Design", "Calm"], favorite: false },
  { id: "noah-explainer", name: "Noah", provider: "OpenAI / Local", gender: "Male", accent: "US Conversational", style: "Friendly SaaS walkthrough & tutorial", tags: ["Tutorial", "SaaS", "Friendly"], favorite: false },
];

export const DEFAULT_KEYBINDINGS = [
  { command: "commandPalette.toggle", keys: "Ctrl+K", category: "General", label: "Search or run a command" },
  { command: "sidebar.toggle", keys: "Ctrl+B", category: "General", label: "Show or hide sidebar" },
  { command: "themeEditor.toggle", keys: "Ctrl+Shift+T", category: "General", label: "Open Theme Editor" },
  { command: "activity.open", keys: "Ctrl+Shift+A", category: "General", label: "Open Activity Monitor" },
  { command: "shortcuts.show", keys: "Ctrl+/", category: "General", label: "Show keyboard shortcuts" },
  { command: "chat.new", keys: "Ctrl+N", category: "Chats", label: "Start new chat" },
  { command: "chat.newPrivate", keys: "Ctrl+Shift+P", category: "Chats", label: "Start private chat" },
  { command: "sideChat.new", keys: "Ctrl+Shift+S", category: "Chats", label: "Open side chat" },
  { command: "thread.stop", keys: "Escape", category: "Composer", label: "Stop streaming response" },
  { command: "composer.dictate", keys: "Ctrl+Shift+D", category: "Composer", label: "Toggle voice dictation" },
  { command: "rightPanel.toggle", keys: "Ctrl+.", category: "Panels", label: "Show or hide right dock" },
  { command: "rightPanel.toggleMaximized", keys: "Ctrl+Shift+.", category: "Panels", label: "Maximize or restore right dock" },
  { command: "diff.toggle", keys: "Ctrl+Shift+G", category: "Panels", label: "Open Git Changes / Diff" },
  { command: "preview.toggle", keys: "Ctrl+Shift+V", category: "Panels", label: "Open Live Preview" },
  { command: "terminal.toggle", keys: "Ctrl+`", category: "Panels", label: "Show or hide Terminal" },
  { command: "filePicker.toggle", keys: "Ctrl+P", category: "Files", label: "Quick open file" },
  { command: "canvas.undo", keys: "Ctrl+Z", category: "Files", label: "Undo canvas edit" },
  { command: "canvas.redo", keys: "Ctrl+Shift+Z", category: "Files", label: "Redo canvas edit" },
];

export const PET_SPECIES = [
  { id: "orb-fox", name: "Nova Fox", style: "3D Clay", accent: "#c084fc", personality: "Curious studio sidekick who perks up whenever a render finishes." },
  { id: "pixel-cat", name: "Bit Cat", style: "Pixel", accent: "#38bdf8", personality: "Naps beside the terminal and purrs on zero-error builds." },
  { id: "sprout-bot", name: "Moss Bot", style: "Figurine", accent: "#34d399", personality: "Keeps your Creative Flows watered and organized." },
  { id: "ember-owl", name: "Ember Owl", style: "Anime", accent: "#fb923c", personality: "Late-night editing companion for overnight batch runs." },
  { id: "comet-slime", name: "Comet Jelly", style: "Plush", accent: "#f472b6", personality: "Bounces to your DAW BPM and cheers on approved takes." },
];
