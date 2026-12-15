import { getSetting, setSetting } from "../db.js";
import { readEnvStatus } from "../config.js";
import { detectCliRuntimes, testLiveCliRuntime } from "./cliRuntime.js";
import extractedModelsJson from "../extractedModels.json" with { type: "json" };

export interface RichProvider {
  id: string;
  name: string;
  envKey: string;
  kinds: string[];
  description: string;
  connectedSubtitle: string;
  keyPage: string;
  icon: string;
  modelCount: number;
  connected: boolean;
  priority: number;
  group: "connected" | "more";
}

export interface RichModel {
  id: string;
  name: string;
  vendor: string;
  types: string[];
  modality: "chat" | "image" | "video" | "voice" | "music" | "sound" | "model3d";
  description: string;
  summary: string;
  releaseDate: string;
  tier: string;
  rank: number;
  popularity: number;
  featured: boolean;
  isNew: boolean;
  badges: string[];
  providers: string[];
  providerMap: Record<string, string>;
  local: { use: string; size: string } | null;
  hfRepo: string | null;
  capabilities: unknown;
  traits: string[];
  promptGuide: string;
  icon: string;
  modalityLabel: string;
}

const VENDOR_ICON_MAP: Record<string, string> = {
  anthropic: "/icons/providers/claude.svg",
  claude: "/icons/providers/claude.svg",
  openai: "/icons/tiles/chatgpt.svg",
  chatgpt: "/icons/tiles/chatgpt.svg",
  google: "/icons/tiles/google.svg",
  xai: "/icons/providers/xai.svg",
  grok: "/icons/providers/xai.svg",
  meta: "/icons/providers/meta.svg",
  elevenlabs: "/icons/tiles/elevenlabs.svg",
  fal: "/icons/tiles/fal.svg",
  "black-forest-labs": "/icons/providers/flux.svg",
  bfl: "/icons/providers/flux.svg",
  flux: "/icons/providers/flux.svg",
  kling: "/icons/tiles/kling.svg",
  kuaishou: "/icons/tiles/kling.svg",
  runway: "/icons/tiles/runway.svg",
  byteplus: "/icons/tiles/byteplus.svg",
  bytedance: "/icons/tiles/byteplus.svg",
  fishaudio: "/icons/tiles/fishaudio.svg",
  "fish-audio": "/icons/tiles/fishaudio.svg",
  inworld: "/icons/tiles/inworld.svg",
  higgsfield: "/icons/tiles/higgsfield.svg",
  sume: "/icons/tiles/sume.svg",
  minimax: "/icons/providers/minimax.svg",
  alibaba: "/icons/tiles/wan.svg",
  qwen: "/icons/tiles/wan.svg",
  wan: "/icons/tiles/wan.svg",
  huggingface: "/icons/providers/huggingface.svg",
  openrouter: "/icons/providers/openrouter.svg",
  local: "/icons/providers/local.svg",
  meshy: "/icons/tiles/hyper3d.svg",
  hyper3d: "/icons/tiles/hyper3d.svg",
  ideogram: "/icons/tiles/hidream.svg",
  recraft: "/icons/tiles/vectorcraft.svg",
  luma: "/icons/tiles/lightcraft.svg",
};

export function iconForVendor(vendor: string, id = ""): string {
  const v = (vendor || "").toLowerCase();
  if (VENDOR_ICON_MAP[v]) return VENDOR_ICON_MAP[v];
  if (id.includes("claude")) return "/icons/providers/claude.svg";
  if (id.includes("gpt") || id.includes("sora")) return "/icons/tiles/chatgpt.svg";
  if (id.includes("gemini") || id.includes("veo") || id.includes("nano-banana") || id.includes("lyria") || id.includes("gemma")) return "/icons/tiles/google.svg";
  if (id.includes("eleven")) return "/icons/tiles/elevenlabs.svg";
  if (id.includes("kling")) return "/icons/tiles/kling.svg";
  if (id.includes("seedance") || id.includes("seedream") || id.includes("seed-")) return "/icons/tiles/byteplus.svg";
  if (id.includes("flux")) return "/icons/providers/flux.svg";
  if (id.includes("runway")) return "/icons/tiles/runway.svg";
  if (id.includes("fish")) return "/icons/tiles/fishaudio.svg";
  if (id.includes("minimax")) return "/icons/providers/minimax.svg";
  if (id.includes("grok")) return "/icons/providers/xai.svg";
  if (id.includes("muse") || id.includes("llama")) return "/icons/providers/meta.svg";
  if (id.includes("wan") || id.includes("qwen")) return "/icons/tiles/wan.svg";
  if (id.includes("meshy") || id.includes("tripo") || id.includes("rodin")) return "/icons/tiles/hyper3d.svg";
  if (id.includes("local:")) return "/icons/providers/local.svg";
  return "/arkos-logo.png";
}

function modalityDisplayLabel(m: RichModel["modality"]): string {
  switch (m) {
    case "image": return "Images";
    case "video": return "Video";
    case "voice": return "Voice";
    case "music": return "Music";
    case "sound": return "Sound";
    case "model3d": return "3D";
    default: return "Chat";
  }
}

export function getFullModelCatalog(): RichModel[] {
  const raw = extractedModelsJson as unknown as Array<Omit<RichModel, "icon" | "modalityLabel">>;
  return raw.map((m) => ({
    ...m,
    icon: iconForVendor(m.vendor, m.id),
    modalityLabel: modalityDisplayLabel(m.modality),
  }));
}

const BASE_PROVIDERS: Array<{
  id: string;
  name: string;
  envKey: string;
  kinds: string[];
  description: string;
  connectedSubtitle: string;
  keyPage: string;
  icon: string;
  alwaysConnected?: boolean;
}> = [
  { id: "arkos", name: "ArkOS", envKey: "", kinds: ["chat", "images", "video", "voice", "music", "3d"], description: "Built-in unified studio router across your connected keys & local engines", connectedSubtitle: "Your ArkOS studio router", keyPage: "https://arkos.local", icon: "/arkos-logo.png", alwaysConnected: true },
  { id: "claude", name: "Claude", envKey: "ANTHROPIC_API_KEY", kinds: ["chat"], description: "Chat with Claude models, by Anthropic", connectedSubtitle: "Your Claude API / CLI account", keyPage: "https://console.anthropic.com/settings/keys", icon: "/icons/providers/claude.svg" },
  { id: "chatgpt", name: "ChatGPT", envKey: "OPENAI_API_KEY", kinds: ["chat", "images", "voice"], description: "GPT models and images with your OpenAI / Codex account", connectedSubtitle: "Your OpenAI / ChatGPT account", keyPage: "https://platform.openai.com/api-keys", icon: "/icons/tiles/chatgpt.svg" },
  { id: "local", name: "Local", envKey: "OLLAMA_URL", kinds: ["chat", "images", "video", "voice", "sound"], description: "Ready to use offline: FFmpeg, Ollama, voice fixes and ComfyUI", connectedSubtitle: "Ready to use offline", keyPage: "https://ollama.com", icon: "/icons/providers/local.svg", alwaysConnected: true },
  { id: "openai", name: "OpenAI", envKey: "OPENAI_API_KEY", kinds: ["images", "chat", "voice"], description: "GPT Image on your OpenAI API key", connectedSubtitle: "Connected via OpenAI API key", keyPage: "https://platform.openai.com/api-keys", icon: "/icons/tiles/chatgpt.svg" },
  { id: "google", name: "Google", envKey: "GEMINI_API_KEY", kinds: ["chat", "images", "video"], description: "Gemini, Nano Banana and Veo 3.1", connectedSubtitle: "Connected via Gemini API key", keyPage: "https://aistudio.google.com/apikey", icon: "/icons/tiles/google.svg" },
  { id: "xai", name: "xAI", envKey: "XAI_API_KEY", kinds: ["chat", "images", "video"], description: "Grok models", connectedSubtitle: "Connected via xAI API key", keyPage: "https://console.x.ai", icon: "/icons/providers/xai.svg" },
  { id: "huggingface", name: "Hugging Face", envKey: "HUGGINGFACE_API_KEY", kinds: ["chat", "images", "video", "voice"], description: "Open-weights inference & diffusers models via HF Router", connectedSubtitle: "Connected via Hugging Face token", keyPage: "https://huggingface.co/settings/tokens", icon: "/icons/providers/huggingface.svg" },
  { id: "higgsfield", name: "Higgsfield", envKey: "HIGGSFIELD_API_KEY", kinds: ["video", "images"], description: "Kling, Seedance, Soul and more video models", connectedSubtitle: "Connected via Higgsfield key", keyPage: "https://open.higgsfield.ai", icon: "/icons/tiles/higgsfield.svg" },
  { id: "fal", name: "fal", envKey: "FAL_API_KEY", kinds: ["images", "video", "music", "3d"], description: "Hundreds of image and video models", connectedSubtitle: "Connected via fal.ai key", keyPage: "https://fal.ai/dashboard/keys", icon: "/icons/tiles/fal.svg" },
  { id: "elevenlabs", name: "ElevenLabs", envKey: "ELEVENLABS_API_KEY", kinds: ["voice", "sound", "music"], description: "Narration, voiceover, music and sound effects", connectedSubtitle: "Connected via ElevenLabs key", keyPage: "https://elevenlabs.io/app/settings/api-keys", icon: "/icons/tiles/elevenlabs.svg" },
  { id: "runway", name: "Runway", envKey: "RUNWAY_API_KEY", kinds: ["video", "images", "voice", "sound"], description: "Video, images, voices and sound effects", connectedSubtitle: "Connected via Runway API key", keyPage: "https://dev.runway.com", icon: "/icons/tiles/runway.svg" },
  { id: "fishaudio", name: "Fish Audio", envKey: "FISHAUDIO_API_KEY", kinds: ["voice"], description: "Natural voices, including featured creator voices", connectedSubtitle: "Connected via Fish Audio key", keyPage: "https://fish.audio/app/api-keys", icon: "/icons/tiles/fishaudio.svg" },
  { id: "inworld", name: "Inworld", envKey: "INWORLD_API_KEY", kinds: ["voice"], description: "Fast, expressive voices and voice clones", connectedSubtitle: "Connected via Inworld key", keyPage: "https://platform.inworld.ai/api-keys", icon: "/icons/tiles/inworld.svg" },
  { id: "byteplus", name: "BytePlus", envKey: "BYTEPLUS_API_KEY", kinds: ["video", "images"], description: "Seedance video and Seedream images", connectedSubtitle: "Connected via BytePlus key", keyPage: "https://console.byteplus.com", icon: "/icons/tiles/byteplus.svg" },
  { id: "sume", name: "Sume", envKey: "SUME_API_KEY", kinds: ["video", "images"], description: "Seedance, Veo, MiniMax and Nano Banana on your Sume balance", connectedSubtitle: "Connected via Sume key", keyPage: "https://www.sume.com/dashboard/api-keys", icon: "/icons/tiles/sume.svg" },
  { id: "opencode", name: "OpenCode", envKey: "", kinds: ["chat"], description: "Models from your OpenCode setup", connectedSubtitle: "OpenCode local CLI ready", keyPage: "https://opencode.ai", icon: "/icons/providers/opencode.svg" },
  { id: "openrouter", name: "OpenRouter", envKey: "OPENROUTER_API_KEY", kinds: ["chat"], description: "200+ LLMs through one unified API key", connectedSubtitle: "Connected via OpenRouter key", keyPage: "https://openrouter.ai/keys", icon: "/icons/providers/openrouter.svg" },
  { id: "comfyui", name: "ComfyUI", envKey: "COMFYUI_URL", kinds: ["images", "video"], description: "Image and video workflows on your own GPU", connectedSubtitle: "Connected to local ComfyUI API", keyPage: "https://www.comfy.org", icon: "/icons/tiles/comfyui.svg" },
  { id: "colab", name: "Colab GPU", envKey: "COLAB_GPU_URL", kinds: ["video", "images"], description: "MiniMax H3 Dual-Workflow & heavy diffusion on Colab GPU", connectedSubtitle: "Colab GPU bridge configured", keyPage: "https://colab.research.google.com", icon: "/icons/providers/colab.svg" },
];

export async function getFullProvidersCatalog(force = false): Promise<RichProvider[]> {
  const models = getFullModelCatalog();
  const envStatus = readEnvStatus();
  const cliList = await detectCliRuntimes(force);
  const cliById = Object.fromEntries(cliList.map((c) => [c.id, c]));
  const order = getSetting<string[]>("providerOrder", BASE_PROVIDERS.map((p) => p.id));

  const countFor = (pid: string): number => {
    if (pid === "arkos") return models.length;
    if (pid === "claude") return models.filter((m) => m.providers.includes("claude") || m.vendor === "anthropic").length || 14;
    if (pid === "chatgpt") return models.filter((m) => m.providers.includes("chatgpt") || m.providers.includes("openai")).length || 11;
    if (pid === "local") return models.filter((m) => Boolean(m.local) || m.providers.includes("this-computer")).length + (cliById.ollama?.models.length || 0);
    if (pid === "huggingface") return models.filter((m) => Boolean(m.hfRepo) || m.modality === "image" || m.modality === "chat").length;
    const c = models.filter((m) => m.providers.includes(pid) || m.vendor.toLowerCase() === pid).length;
    return c || 8;
  };

  const list: RichProvider[] = BASE_PROVIDERS.map((p, idx) => {
    const keyConfigured = p.envKey ? Boolean(envStatus[p.envKey]?.configured) : false;
    const claudeCli = cliById.claude;
    const codexCli = cliById.codex;
    const geminiCli = cliById.gemini;
    const opencodeCli = cliById.opencode;
    const ollamaCli = cliById.ollama;

    const cliConnected =
      (p.id === "claude" && Boolean(claudeCli?.installed && claudeCli.authenticated)) ||
      (p.id === "chatgpt" && Boolean(codexCli?.installed && codexCli.authenticated)) ||
      (p.id === "google" && Boolean(geminiCli?.installed && geminiCli.authenticated)) ||
      (p.id === "opencode" && Boolean(opencodeCli?.installed));

    let connectedSubtitle = p.connectedSubtitle;
    if (p.id === "claude" && claudeCli?.installed) {
      connectedSubtitle = `${claudeCli.version || "Claude Code CLI"} · ${claudeCli.authSummary}`;
    } else if (p.id === "chatgpt" && codexCli?.installed) {
      connectedSubtitle = `${codexCli.version || "Codex CLI"} · ${codexCli.authSummary}`;
    } else if (p.id === "google" && geminiCli?.installed) {
      connectedSubtitle = `${geminiCli.version || "Gemini CLI"} · ${geminiCli.authSummary}`;
    } else if (p.id === "local" && ollamaCli?.installed) {
      connectedSubtitle = ollamaCli.models.length > 0
        ? `Ollama (${ollamaCli.models.slice(0, 2).join(", ")}) + FFmpeg ready offline`
        : "FFmpeg, Ollama & local studio engines ready";
    }

    const connected = Boolean(p.alwaysConnected || keyConfigured || cliConnected);
    const priority = order.indexOf(p.id) >= 0 ? order.indexOf(p.id) : idx + 100;
    return {
      ...p,
      connectedSubtitle,
      modelCount: countFor(p.id),
      connected,
      priority,
      group: connected ? "connected" : "more",
    };
  });

  return list.sort((a, b) => a.priority - b.priority);
}

export function saveProviderOrder(order: string[]): void {
  setSetting("providerOrder", order);
}

export async function testProviderConnection(providerId: string): Promise<{ ok: boolean; latencyMs: number; status: string; detail: string }> {
  const start = Date.now();
  const wrap = (ok: boolean, detail: string, latencyMs = Date.now() - start) => ({ ok, latencyMs, status: detail, detail });
  const check = async (url: string, headers: Record<string, string> = {}) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    try {
      const r = await fetch(url, { headers, signal: ctrl.signal });
      clearTimeout(t);
      return { ok: r.ok, status: r.status };
    } catch (e) {
      clearTimeout(t);
      return { ok: false, status: 0, err: e instanceof Error ? e.message : "Network error" };
    }
  };

  if (providerId === "arkos") {
    return wrap(true, "ArkOS router active across local CLIs, MCPs, and .env providers.");
  }
  if (providerId === "local") {
    const r = await testLiveCliRuntime("ollama");
    return wrap(true, r.ok ? r.status : "Local FFmpeg & Studio tools ready (start Ollama for local LLMs).", r.latencyMs);
  }
  if (providerId === "claude") {
    const key = process.env.ANTHROPIC_API_KEY?.trim();
    const claudeCli = (await detectCliRuntimes(false)).find((c) => c.id === "claude");
    if (claudeCli?.installed && claudeCli.authenticated) {
      const r = await testLiveCliRuntime("claude");
      return wrap(r.ok, r.status, r.latencyMs);
    }
    if (!key) return wrap(false, "Run `claude auth login` in Terminal or paste ANTHROPIC_API_KEY.");
    const r = await check("https://api.anthropic.com/v1/models", { "x-api-key": key, "anthropic-version": "2023-06-01" });
    return wrap(r.ok, r.ok ? "Anthropic Claude API verified!" : `Anthropic returned HTTP ${r.status}`);
  }
  if (providerId === "chatgpt") {
    const codexCli = (await detectCliRuntimes(false)).find((c) => c.id === "codex");
    if (codexCli?.installed && codexCli.authenticated) {
      const r = await testLiveCliRuntime("codex");
      return wrap(r.ok, r.status, r.latencyMs);
    }
    const key = process.env.OPENAI_API_KEY?.trim();
    if (!key) return wrap(false, "Run `codex login` in Terminal or paste OPENAI_API_KEY.");
    const r = await check("https://api.openai.com/v1/models", { Authorization: `Bearer ${key}` });
    return wrap(r.ok, r.ok ? "OpenAI API verified!" : `OpenAI returned HTTP ${r.status}`);
  }
  if (providerId === "comfyui") {
    const url = (process.env.COMFYUI_URL || "http://127.0.0.1:8188").replace(/\/$/, "");
    const r = await check(`${url}/system_stats`);
    return wrap(r.ok, r.ok ? `ComfyUI live at ${url}` : `ComfyUI unreachable at ${url} (${r.err || `HTTP ${r.status}`})`);
  }
  if (providerId === "openai") {
    const key = process.env.OPENAI_API_KEY?.trim();
    if (!key) return wrap(false, "Paste OPENAI_API_KEY first to test live API (or use ChatGPT Codex CLI).");
    const r = await check("https://api.openai.com/v1/models", { Authorization: `Bearer ${key}` });
    return wrap(r.ok, r.ok ? "OpenAI API verified!" : `OpenAI returned HTTP ${r.status}`);
  }
  if (providerId === "google") {
    const key = process.env.GEMINI_API_KEY?.trim();
    const geminiCli = (await detectCliRuntimes(false)).find((c) => c.id === "gemini");
    if (!key && geminiCli?.installed) {
      const r = await testLiveCliRuntime("gemini");
      return wrap(r.ok, r.status, r.latencyMs);
    }
    if (!key) return wrap(false, "Paste GEMINI_API_KEY or install Gemini CLI (`npm i -g @google/gemini-cli`).");
    const r = await check(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    return wrap(r.ok, r.ok ? "Google Gemini API verified!" : `Gemini returned HTTP ${r.status}`);
  }
  if (providerId === "huggingface") {
    const key = process.env.HUGGINGFACE_API_KEY?.trim();
    if (!key) return wrap(false, "Paste HUGGINGFACE_API_KEY first.");
    const r = await check("https://huggingface.co/api/whoami-v2", { Authorization: `Bearer ${key}` });
    return wrap(r.ok, r.ok ? "Hugging Face token verified!" : `Hugging Face returned HTTP ${r.status}`);
  }
  if (providerId === "openrouter") {
    const key = process.env.OPENROUTER_API_KEY?.trim();
    if (!key) return wrap(false, "Paste OPENROUTER_API_KEY first.");
    const r = await check("https://openrouter.ai/api/v1/auth/key", { Authorization: `Bearer ${key}` });
    return wrap(r.ok, r.ok ? "OpenRouter API key verified!" : `OpenRouter returned HTTP ${r.status}`);
  }
  if (providerId === "elevenlabs") {
    const key = process.env.ELEVENLABS_API_KEY?.trim();
    if (!key) return wrap(false, "Paste ELEVENLABS_API_KEY first.");
    const r = await check("https://api.elevenlabs.io/v1/user", { "xi-api-key": key });
    return wrap(r.ok, r.ok ? "ElevenLabs API key verified!" : `ElevenLabs returned HTTP ${r.status}`);
  }
  const match = BASE_PROVIDERS.find((p) => p.id === providerId);
  const configured = Boolean(match?.envKey && process.env[match.envKey]?.trim());
  return wrap(
    configured,
    configured ? `${match?.name} API key saved in isolated .env and active.` : `Paste ${match?.envKey || "API key"} to activate ${match?.name || providerId}.`
  );
}
