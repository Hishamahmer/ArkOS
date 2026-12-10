import fs from "node:fs";
import path from "node:path";
import { CUSTOM_SKILLS_DIR, DATA_DIR } from "../config.js";
import { db, getSetting, setSetting, type SqlRow } from "../db.js";

export const PRO_PLAN_NAME = "ArkOS Pro";
export const PRO_PRICE_MONTHLY_USD = 29;
export const PRO_PRICE_LABEL = "$29/month";
export const FREE_UNLOCK_DELAY_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type BillingProvider = "polar" | "lemonsqueezy";
export type DropKind = "template" | "skill" | "style" | "workflow";

export interface ProConfig {
  vaultUrl: string;
  checkoutUrl: string;
  billingProvider: BillingProvider;
  polarOrganizationId: string;
}

export interface StoredLicense {
  active: boolean;
  provider: BillingProvider | "vault";
  licenseKey: string;
  customerName: string;
  customerEmail: string;
  planName: string;
  status: "active" | "inactive" | "expired" | "revoked";
  expiresAt: string | null;
  activatedAt: string | null;
  lastVerifiedAt: string | null;
}

export interface DropBundlePayload {
  skillSlug?: string;
  skillCategory?: string;
  skillMarkdown?: string;
  composerPrompt: string;
  flowTitle?: string;
  flowSteps?: Array<{ title: string; kind: string; prompt: string }>;
  styleTokens?: Record<string, unknown>;
}

export interface DropCatalogRaw {
  id: string;
  title: string;
  kind: DropKind;
  category: string;
  tagline: string;
  description: string;
  publishedAt: string; // ISO date
  version: string;
  trending?: boolean;
  previewImage: string;
  previewVideo?: string;
  tags: string[];
  includedItems: string[];
  /** Only present for >= 30-day free open-source archive drops; < 30-day Pro drops live strictly in the private vault! */
  openSourcePayload?: DropBundlePayload;
}

export interface DropCatalogItem {
  id: string;
  title: string;
  kind: DropKind;
  category: string;
  tagline: string;
  description: string;
  publishedAt: string;
  freeUnlockAt: string;
  daysUntilFree: number;
  isFreeNow: boolean;
  canInstallNow: boolean;
  requiresPro: boolean;
  installed: boolean;
  installedAt: string | null;
  version: string;
  trending: boolean;
  previewImage: string;
  previewVideo: string;
  tags: string[];
  includedItems: string[];
  source: "vault" | "open-source";
}

const DEFAULT_CONFIG: ProConfig = {
  vaultUrl: (process.env.ARKOS_VAULT_URL || "").trim(),
  checkoutUrl: (process.env.ARKOS_PRO_CHECKOUT_URL || "https://polar.sh").trim(),
  billingProvider: (process.env.ARKOS_BILLING_PROVIDER === "lemonsqueezy" ? "lemonsqueezy" : "polar"),
  polarOrganizationId: (process.env.ARKOS_POLAR_ORG_ID || "").trim(),
};

const EMPTY_LICENSE: StoredLicense = {
  active: false,
  provider: "polar",
  licenseKey: "",
  customerName: "",
  customerEmail: "",
  planName: "Open Source (Free)",
  status: "inactive",
  expiresAt: null,
  activatedAt: null,
  lastVerifiedAt: null,
};

function daysAgoIso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * DAY_MS).toISOString();
}

/**
 * Curated starter catalog:
 * - Drops >= 30 days old are 100% FREE & Open Source with full installable payloads included.
 * - New trending drops (< 30 days old) include ONLY public preview metadata here — their real
 *   templates, skills, and style packs live exclusively inside the private vault repository
 *   and are delivered via the Cloudflare Worker Vault to ArkOS Pro ($29/mo) subscribers immediately
 *   and automatically unlocked for everyone on Day 30.
 */
const STARTER_DROPS: DropCatalogRaw[] = [
  // ---- NEW TRENDING PRO EARLY-ACCESS DROPS (< 30 days old — payloads strictly in private vault!) ----
  {
    id: "drop-editorial-cobalt-reel",
    title: "Editorial Cobalt One-Shot Reel Pack",
    kind: "style",
    category: "Motion Graphics",
    tagline: "Surreal halftone cutouts, bold cobalt typography, cinema lens transitions & rhythmic cuts in one shot.",
    description:
      "Produce studio-grade editorial motion reels (like 'Claude 5.6: Now It's Editors') without endless back-and-forth prompting — complete with timing beats, typography rules, and transition curves.",
    publishedAt: "2026-12-10T00:00:00Z",
    version: "1.0.0",
    trending: true,
    previewImage: "/showcase/claude-56-editors/poster.jpg",
    previewVideo: "/showcase/claude-56-editors/preview.mp4",
    tags: ["One Shot", "Editorial", "Motion Graphics", "Trending"],
    includedItems: ["Halftone & cobalt style spec", "One-shot scene builder skill", "Camera & lens cut presets", "-16 LUFS sound design map"],
  },
  {
    id: "drop-viral-motion-commentary",
    title: "Clean Studio Motion-Graphics Reel",
    kind: "workflow",
    category: "Short-Form Video",
    tagline: "Crisp white-canvas commentary reels with floating 3D props, spring-pop text & broadcast audio.",
    description:
      "Turn any script or hot take into a clean, high-retention commentary reel (like 'They Monetize Chaos') with automated pacing, visual prop cues, and kinetic typography.",
    publishedAt: "2026-12-08T00:00:00Z",
    version: "2.1.0",
    trending: true,
    previewImage: "/showcase/monetize-chaos/poster.jpg",
    previewVideo: "/showcase/monetize-chaos/preview.mp4",
    tags: ["One Shot", "Commentary", "24fps Type", "Trending"],
    includedItems: ["3-hook script framework", "White-canvas motion spec", "4-step Mini-Flow pipeline", "Audio loudness checklist"],
  },
  {
    id: "drop-archive-collage-documentary",
    title: "Archive-Collage Documentary System",
    kind: "style",
    category: "YouTube & Storytelling",
    tagline: "Sepia photography, animated yellow highlighter sweeps, paper textures & documentary beat cuts.",
    description:
      "Build high-retention historical & cultural storytelling reels (like 'The Biggest Rivalry in Comics') in one shot with archival framing, typewriter titles, and textured sound beds.",
    publishedAt: "2026-12-04T00:00:00Z",
    version: "1.4.0",
    trending: true,
    previewImage: "/showcase/marvel-vs-dc/poster.jpg",
    previewVideo: "/showcase/marvel-vs-dc/preview.mp4",
    tags: ["Archive Collage", "Documentary", "One Shot", "Trending"],
    includedItems: ["Archival cutout prompt kit", "Highlighter sweep animation rules", "Beat-cut pacing skill", "Sound design cues sheet"],
  },
  {
    id: "drop-photo-doodle-music-reel",
    title: "Photo-Doodle Music & Character Reel",
    kind: "template",
    category: "AI Video & Design",
    tagline: "Hand-illustrated cartoon characters composited seamlessly onto real sunlit photography & street scenes.",
    description:
      "Recreate vibrant photo-doodle reels (like 'Crazy For You' and 'Sunday') with locked character styling, crisp shadow integration, animated stickers, and music-synced cuts.",
    publishedAt: "2026-11-28T00:00:00Z",
    version: "1.2.0",
    trending: true,
    previewImage: "/showcase/crazy-for-you/poster.jpg",
    previewVideo: "/showcase/crazy-for-you/preview.mp4",
    tags: ["Photo Doodle", "Music Reel", "Character", "Trending"],
    includedItems: ["Character-over-photo prompt kit", "Animated sticker cues", "Beat-sync cut template", "Color & shadow matching guide"],
  },
  {
    id: "drop-space-science-explainer",
    title: "Minimalist Space & Science Explainer",
    kind: "skill",
    category: "Motion & 3D",
    tagline: "Dark-canvas orbital diagrams, NASA-style telemetry counters, red signal alerts & documentary narration.",
    description:
      "Structured visual explainer skill (like 'Artemis II') that turns complex technical or science topics into crisp, hypnotic vertical explainers in one shot.",
    publishedAt: "2026-11-22T00:00:00Z",
    version: "1.3.0",
    trending: false,
    previewImage: "/showcase/artemis-ii/poster.jpg",
    previewVideo: "/showcase/artemis-ii/preview.mp4",
    tags: ["Space Explainer", "Data Motion", "Skill"],
    includedItems: ["Orbital diagram generator skill", "Telemetry HUD typography tokens", "Documentary script blueprint"],
  },

  // ---- FREE OPEN-SOURCE ARCHIVE DROPS (>= 30 days old — unlocked for EVERYONE in 1 click!) ----
  {
    id: "drop-clean-kinetic-captions",
    title: "Cut The Rest — Kinetic Type Pack",
    kind: "template",
    category: "Short-Form Video",
    tagline: "Punchy editorial typography mixing bold sans & italic serif contrasts with minimalist 3D icon beats.",
    description:
      "Graduated to Open Source after 30 days! Installs a ready-to-use kinetic typography prompt template and safe-zone timing blueprint directly into ArkOS.",
    publishedAt: "2026-10-15T00:00:00Z",
    version: "1.0.0",
    trending: false,
    previewImage: "/showcase/cut-the-rest/poster.jpg",
    previewVideo: "/showcase/cut-the-rest/preview.mp4",
    tags: ["Kinetic Type", "Reels", "Open Source"],
    includedItems: ["Sans + italic serif hierarchy", "9:16 safe-zone coordinates", "Ready-to-run Composer prompt"],
    openSourcePayload: {
      composerPrompt:
        "Use the Cut The Rest Kinetic Type Pack on my active project: format for 9:16 (1080x1920, 24fps), pair clean white canvas with bold sans + italic serif emphasis, keep all text inside safe margins (top >= 220px, bottom <= 1480px, sides >= 90px), and normalize dialogue audio to -16 LUFS.",
      styleTokens: {
        fps: 24,
        aspect: "9:16",
        fontFamily: "Inter + Instrument Serif",
        safeTopPx: 220,
        safeBottomPx: 440,
        accentHighlight: "#111113",
      },
    },
  },
  {
    id: "drop-podcast-to-clips-flow",
    title: "Finance & Tech Chart Motion Flow",
    kind: "workflow",
    category: "Motion Graphics",
    tagline: "4-step automated workflow: script data points, animate clean charts, layer visual metaphors & master audio.",
    description:
      "Graduated to Open Source after 30 days! Installs a complete 4-stage Mini-Flow inside your workspace (like 'AI Money Chain') to turn business or tech stories into crisp visual reels.",
    publishedAt: "2026-10-08T00:00:00Z",
    version: "1.0.0",
    trending: false,
    previewImage: "/showcase/ai-money-chain/poster.jpg",
    previewVideo: "/showcase/ai-money-chain/preview.mp4",
    tags: ["Finance Reel", "Charts", "Mini-Flow", "Open Source"],
    includedItems: ["4-step runnable Mini-Flow", "Animated chart callout rules", "Audio mastering checklist"],
    openSourcePayload: {
      composerPrompt:
        "Run the Finance & Tech Chart Motion workflow: break my topic into 5 crisp visual beats with clean white-canvas line charts, bold red/emerald metric callouts, tactile visual metaphors, and -16 LUFS voiceover mastering.",
      flowTitle: "Finance & Tech Chart Motion (Open Source Drop)",
      flowSteps: [
        { title: "Extract Key Numbers & Hook", kind: "analyze", prompt: "Distill the topic into a 45–60 second narration script with one sharp numerical hook in the first 2 seconds." },
        { title: "Design Clean Chart Beats", kind: "motion", prompt: "Map each script beat to a clean animated chart, card callout, or visual metaphor on a bright studio canvas." },
        { title: "Render 24fps Motion & Captions", kind: "video", prompt: "Assemble the 1080x1920 24fps sequence with spring-pop transitions and readable safe-zone emphasis." },
        { title: "Master Audio & Review", kind: "review", prompt: "Normalize voiceover to -16 LUFS (true peak <= -1.2 dBTP) and open a Clip Review card." },
      ],
    },
  },
  {
    id: "drop-cinematic-thumbnail-skill",
    title: "Rooftop Photo-Doodle Director Skill",
    kind: "skill",
    category: "Design & Brand",
    tagline: "Compose giant playful illustrated characters over real city photography with bright sticker energy.",
    description:
      "Graduated to Open Source after 30 days! Installs the `$photo-doodle-director` skill (inspired by 'Sunday') into your ArkOS Skills library so you can invoke it in any chat.",
    publishedAt: "2026-10-01T00:00:00Z",
    version: "1.0.0",
    trending: false,
    previewImage: "/showcase/sunday/poster.jpg",
    previewVideo: "/showcase/sunday/preview.mp4",
    tags: ["Photo Doodle", "Illustration", "Skill", "Open Source"],
    includedItems: ["$photo-doodle-director SKILL.md", "Perspective & scale rules", "Sticker animation guide"],
    openSourcePayload: {
      skillSlug: "photo-doodle-director",
      skillCategory: "Design & Brand",
      composerPrompt:
        "$photo-doodle-director Design a vibrant 15-second photo-doodle reel placing a stylized giant illustrated character into a real sunlit street or rooftop scene for my concept:",
      skillMarkdown: `# Rooftop Photo-Doodle Director\n\n## Core Visual Rules\n1. **Real sunlit photo plate:** Choose a crisp daylight street, rooftop, or coastal scene with clean sky negative space.\n2. **Bold ink illustration overlay:** Thick clean outlines, saturated flat-shaded colors, playful forced-perspective scale (e.g. sneakers closer to camera).\n3. **Grounded contact:** Match rim highlights and drop shadows onto real architectural ledges.\n4. **Micro-motion doodles:** Add 3–4 simple animated stickers (sun, clouds, kites, hearts) bobbing gently on twos (12fps).\n`,
    },
  },
  {
    id: "drop-podcast-voice-polish-skill",
    title: "Paper-Cutout Storytelling Skill",
    kind: "skill",
    category: "YouTube & Storytelling",
    tagline: "Layered theatrical paper-cutout diorama worlds with warm depth shadows and epic narration.",
    description:
      "Graduated to Open Source after 30 days! Installs the `$paper-cutout-storyteller` skill (inspired by 'Thor: Norse Mythology') for storybook visual explainers.",
    publishedAt: "2026-09-22T00:00:00Z",
    version: "1.0.0",
    trending: false,
    previewImage: "/showcase/thor-mythology/poster.jpg",
    previewVideo: "/showcase/thor-mythology/preview.mp4",
    tags: ["Paper Cutout", "Storytelling", "Skill", "Open Source"],
    includedItems: ["$paper-cutout-storyteller SKILL.md", "3-plane parallax layer guide", "Narration & -16 LUFS chain"],
    openSourcePayload: {
      skillSlug: "paper-cutout-storyteller",
      skillCategory: "Video & Motion",
      composerPrompt:
        "$paper-cutout-storyteller Build a 60-second layered paper-cutout storytelling scene plan with foreground/midground/background parallax props and punchy narration for:",
      skillMarkdown: `# Paper-Cutout Storyteller\n\n## Layered Stage Architecture\n- **Background plane:** Deep textured sky or architectural silhouette with subtle atmospheric depth.\n- **Midground stage:** Cutout characters and props with crisp paper edges and soft directional drop shadows.\n- **Foreground framing:** Parallax silhouettes drifting smoothly across camera pans.\n\n## Audio & Pacing\n- Keep narration clauses punchy (< 12 words), pair scene flips with tactile paper-rustle foley, and master to **-16 LUFS**.\n`,
    },
  },
];

export function getProConfig(): ProConfig {
  const saved = getSetting<Partial<ProConfig>>("proConfig", {});
  return {
    vaultUrl: String(saved.vaultUrl ?? DEFAULT_CONFIG.vaultUrl).trim().replace(/\/+$/, ""),
    checkoutUrl: String(saved.checkoutUrl ?? DEFAULT_CONFIG.checkoutUrl).trim() || DEFAULT_CONFIG.checkoutUrl,
    billingProvider: saved.billingProvider === "lemonsqueezy" ? "lemonsqueezy" : DEFAULT_CONFIG.billingProvider,
    polarOrganizationId: String(saved.polarOrganizationId ?? DEFAULT_CONFIG.polarOrganizationId).trim(),
  };
}

export function updateProConfig(patch: Partial<ProConfig>): ProConfig {
  const curr = getProConfig();
  const next: ProConfig = {
    vaultUrl: patch.vaultUrl !== undefined ? String(patch.vaultUrl).trim().replace(/\/+$/, "") : curr.vaultUrl,
    checkoutUrl: patch.checkoutUrl !== undefined ? String(patch.checkoutUrl).trim() : curr.checkoutUrl,
    billingProvider:
      patch.billingProvider === "lemonsqueezy" || patch.billingProvider === "polar"
        ? patch.billingProvider
        : curr.billingProvider,
    polarOrganizationId:
      patch.polarOrganizationId !== undefined ? String(patch.polarOrganizationId).trim() : curr.polarOrganizationId,
  };
  if (next.vaultUrl && !/^https?:\/\//i.test(next.vaultUrl)) {
    throw new Error("Vault URL must start with https:// (or http:// for local testing)");
  }
  if (next.checkoutUrl && !/^https?:\/\//i.test(next.checkoutUrl)) {
    throw new Error("Checkout URL must start with https://");
  }
  setSetting("proConfig", next);
  return next;
}

export function getStoredLicense(): StoredLicense {
  const saved = getSetting<Partial<StoredLicense>>("proLicense", {});
  const merged: StoredLicense = { ...EMPTY_LICENSE, ...saved };
  if (merged.active && merged.expiresAt) {
    const exp = Date.parse(merged.expiresAt);
    if (!Number.isNaN(exp) && exp < Date.now()) {
      merged.active = false;
      merged.status = "expired";
    }
  }
  return merged;
}

function maskKey(k: string): string {
  const clean = k.trim();
  if (!clean) return "";
  if (clean.length <= 8) return "••••••••";
  return `${clean.slice(0, 5)}••••••${clean.slice(-4)}`;
}

export async function verifyAndActivateLicense(rawKey: string): Promise<{
  ok: boolean;
  license: StoredLicense;
  message: string;
}> {
  const key = rawKey.trim();
  if (key.length < 8) {
    throw new Error("Please enter a valid ArkOS Pro license key.");
  }
  const cfg = getProConfig();
  const nowIso = new Date().toISOString();

  // 1. Preferred: Verify through configured Cloudflare Vault Worker
  if (cfg.vaultUrl) {
    const res = await fetch(`${cfg.vaultUrl}/v1/license/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "ArkOS-Desktop/1.1" },
      body: JSON.stringify({ licenseKey: key }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      active?: boolean;
      status?: string;
      customerName?: string;
      customerEmail?: string;
      expiresAt?: string | null;
      error?: string;
    };
    if (!res.ok || !data.active) {
      throw new Error(data.error || "License key is not active or has expired.");
    }
    const lic: StoredLicense = {
      active: true,
      provider: "vault",
      licenseKey: key,
      customerName: String(data.customerName || "ArkOS Pro Member"),
      customerEmail: String(data.customerEmail || ""),
      planName: `${PRO_PLAN_NAME} (${PRO_PRICE_LABEL})`,
      status: "active",
      expiresAt: data.expiresAt || null,
      activatedAt: nowIso,
      lastVerifiedAt: nowIso,
    };
    setSetting("proLicense", lic);
    return { ok: true, license: lic, message: "ArkOS Pro activated! Instant access to all drops unlocked." };
  }

  // 2. Direct Polar.sh Customer Portal License Key Validation
  if (cfg.billingProvider === "polar" && cfg.polarOrganizationId) {
    const res = await fetch("https://api.polar.sh/v1/customer-portal/license-keys/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ key, organization_id: cfg.polarOrganizationId }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      expires_at?: string | null;
      customer?: { name?: string; email?: string };
      detail?: string;
    };
    if (!res.ok || data.status !== "granted") {
      throw new Error(typeof data.detail === "string" ? data.detail : "Polar.sh reported this license key as inactive or invalid.");
    }
    const lic: StoredLicense = {
      active: true,
      provider: "polar",
      licenseKey: key,
      customerName: String(data.customer?.name || "ArkOS Pro Member"),
      customerEmail: String(data.customer?.email || ""),
      planName: `${PRO_PLAN_NAME} (${PRO_PRICE_LABEL})`,
      status: "active",
      expiresAt: data.expires_at || null,
      activatedAt: nowIso,
      lastVerifiedAt: nowIso,
    };
    setSetting("proLicense", lic);
    return { ok: true, license: lic, message: "ArkOS Pro verified via Polar.sh! Instant access unlocked." };
  }

  // 3. Direct Lemon Squeezy License Key Validation
  if (cfg.billingProvider === "lemonsqueezy") {
    const body = new URLSearchParams({ license_key: key });
    const res = await fetch("https://api.lemonsqueezy.com/v1/licenses/validate", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      valid?: boolean;
      error?: string;
      license_key?: { status?: string; expires_at?: string | null };
      meta?: { customer_name?: string; customer_email?: string };
    };
    if (!res.ok || !data.valid || data.license_key?.status !== "active") {
      throw new Error(data.error || "Lemon Squeezy reported this license key as inactive or invalid.");
    }
    const lic: StoredLicense = {
      active: true,
      provider: "lemonsqueezy",
      licenseKey: key,
      customerName: String(data.meta?.customer_name || "ArkOS Pro Member"),
      customerEmail: String(data.meta?.customer_email || ""),
      planName: `${PRO_PLAN_NAME} (${PRO_PRICE_LABEL})`,
      status: "active",
      expiresAt: data.license_key?.expires_at || null,
      activatedAt: nowIso,
      lastVerifiedAt: nowIso,
    };
    setSetting("proLicense", lic);
    return { ok: true, license: lic, message: "ArkOS Pro verified via Lemon Squeezy! Instant access unlocked." };
  }

  throw new Error(
    "Vault URL or Polar Organization ID is not configured yet. Open Settings → Plan & Billing → Creator Vault Settings to connect your Cloudflare Vault Worker or Polar.sh / Lemon Squeezy store."
  );
}

export function deactivateLicense(): void {
  setSetting("proLicense", EMPTY_LICENSE);
}

function computeDropState(raw: DropCatalogRaw, isPro: boolean, installedRow: SqlRow | undefined, source: "vault" | "open-source"): DropCatalogItem {
  const publishedMs = Date.parse(raw.publishedAt) || Date.now();
  const unlockMs = publishedMs + FREE_UNLOCK_DELAY_DAYS * DAY_MS;
  const remainingMs = unlockMs - Date.now();
  const isFreeNow = remainingMs <= 0;
  const daysUntilFree = isFreeNow ? 0 : Math.ceil(remainingMs / DAY_MS);

  return {
    id: raw.id,
    title: raw.title,
    kind: raw.kind,
    category: raw.category,
    tagline: raw.tagline,
    description: raw.description,
    publishedAt: new Date(publishedMs).toISOString(),
    freeUnlockAt: new Date(unlockMs).toISOString(),
    daysUntilFree,
    isFreeNow,
    canInstallNow: isFreeNow || isPro,
    requiresPro: !isFreeNow,
    installed: Boolean(installedRow),
    installedAt: installedRow ? String(installedRow.installed_at || "") : null,
    version: raw.version || "1.0.0",
    trending: Boolean(raw.trending),
    previewImage: raw.previewImage || "/showcase/claude-56-editors/poster.jpg",
    previewVideo: raw.previewVideo || "",
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    includedItems: Array.isArray(raw.includedItems) ? raw.includedItems : [],
    source,
  };
}

async function fetchRemoteVaultCatalog(vaultUrl: string): Promise<DropCatalogRaw[] | null> {
  if (!vaultUrl) return null;
  try {
    const res = await fetch(`${vaultUrl}/v1/catalog`, {
      headers: { Accept: "application/json", "User-Agent": "ArkOS-Desktop/1.1" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { drops?: DropCatalogRaw[] };
    return Array.isArray(data.drops) ? data.drops : null;
  } catch {
    return null;
  }
}

export async function listDropsCatalog(): Promise<{
  drops: DropCatalogItem[];
  vaultConnected: boolean;
  isPro: boolean;
}> {
  const cfg = getProConfig();
  const lic = getStoredLicense();
  const installedRows = db.prepare(`SELECT * FROM installed_drops`).all() as SqlRow[];
  const installedMap = new Map(installedRows.map((r) => [String(r.id), r]));

  const remote = await fetchRemoteVaultCatalog(cfg.vaultUrl);
  const byId = new Map<string, { raw: DropCatalogRaw; source: "vault" | "open-source" }>();

  for (const d of STARTER_DROPS) {
    byId.set(d.id, { raw: d, source: "open-source" });
  }
  if (remote) {
    for (const d of remote) {
      byId.set(d.id, { raw: d, source: "vault" });
    }
  }

  const drops = Array.from(byId.values())
    .map(({ raw, source }) => computeDropState(raw, lic.active, installedMap.get(raw.id), source))
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

  return { drops, vaultConnected: Boolean(remote), isPro: lic.active };
}

export async function getProStatusSummary() {
  const cfg = getProConfig();
  const lic = getStoredLicense();
  const { drops, vaultConnected } = await listDropsCatalog();
  const installedCount = drops.filter((d) => d.installed).length;
  const earlyAccessCount = drops.filter((d) => !d.isFreeNow).length;
  const freeNowCount = drops.filter((d) => d.isFreeNow).length;

  return {
    planName: lic.active ? PRO_PLAN_NAME : "Open Source (Free)",
    tier: lic.active ? ("pro" as const) : ("free" as const),
    isPro: lic.active,
    priceMonthlyUsd: PRO_PRICE_MONTHLY_USD,
    priceLabel: PRO_PRICE_LABEL,
    freeUnlockDelayDays: FREE_UNLOCK_DELAY_DAYS,
    license: {
      active: lic.active,
      status: lic.status,
      provider: lic.provider,
      maskedKey: maskKey(lic.licenseKey),
      customerName: lic.customerName,
      customerEmail: lic.customerEmail,
      expiresAt: lic.expiresAt,
      activatedAt: lic.activatedAt,
      lastVerifiedAt: lic.lastVerifiedAt,
    },
    config: cfg,
    vaultConnected,
    counts: {
      total: drops.length,
      earlyAccess: earlyAccessCount,
      freeNow: freeNowCount,
      installed: installedCount,
    },
  };
}

export async function installDropById(dropId: string, projectId?: string | null): Promise<{
  ok: boolean;
  drop: DropCatalogItem;
  composerPrompt: string;
  skillId: string | null;
  flowId: string | null;
  message: string;
}> {
  const cfg = getProConfig();
  const lic = getStoredLicense();
  const { drops } = await listDropsCatalog();
  const target = drops.find((d) => d.id === dropId);
  if (!target) {
    throw Object.assign(new Error(`Drop "${dropId}" was not found.`), { statusCode: 404 });
  }

  // Enforce the 30-day rule server-side!
  if (!target.isFreeNow && !lic.active) {
    throw Object.assign(
      new Error(
        `"${target.title}" is an ArkOS Pro Early-Access drop. Unlock it immediately with ArkOS Pro (${PRO_PRICE_LABEL}), or wait ${target.daysUntilFree} day(s) when it becomes free for open-source users.`
      ),
      { statusCode: 402, daysUntilFree: target.daysUntilFree, freeUnlockAt: target.freeUnlockAt }
    );
  }

  // Resolve real payload:
  // 1) From Cloudflare Vault Worker (required for all < 30-day Pro drops!)
  // 2) Or from the bundled open-source archive for >= 30-day free drops
  let payload: DropBundlePayload | null = null;
  if (cfg.vaultUrl) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "User-Agent": "ArkOS-Desktop/1.1",
    };
    if (lic.active && lic.licenseKey) {
      headers.Authorization = `Bearer ${lic.licenseKey}`;
    }
    const resp = await fetch(`${cfg.vaultUrl}/v1/drops/${encodeURIComponent(dropId)}/download`, {
      method: "POST",
      headers,
      body: JSON.stringify({ licenseKey: lic.licenseKey || undefined }),
      signal: AbortSignal.timeout(20_000),
    });
    if (resp.ok) {
      const body = (await resp.json()) as { payload?: DropBundlePayload };
      if (body.payload) payload = body.payload;
    } else if (!target.isFreeNow) {
      const errBody = (await resp.json().catch(() => ({}))) as { error?: string };
      throw Object.assign(new Error(errBody.error || `Vault declined download (HTTP ${resp.status})`), { statusCode: resp.status });
    }
  }

  if (!payload) {
    const starter = STARTER_DROPS.find((d) => d.id === dropId);
    if (starter?.openSourcePayload && target.isFreeNow) {
      payload = starter.openSourcePayload;
    }
  }

  if (!payload) {
    throw Object.assign(
      new Error(
        `Connect your ArkOS Vault Worker URL in Settings → Plan & Billing to download Pro Early-Access bundles from your private repository.`
      ),
      { statusCode: 422 }
    );
  }

  // Persist bundle cleanly inside isolated .arkos-data/drops/<id>/
  const dropDir = path.join(DATA_DIR, "drops", dropId);
  fs.mkdirSync(dropDir, { recursive: true });
  const bundlePath = path.join(dropDir, "bundle.json");
  fs.writeFileSync(bundlePath, JSON.stringify({ meta: target, payload, installedAt: new Date().toISOString() }, null, 2), "utf-8");

  const now = new Date().toISOString();
  let installedSkillId: string | null = null;
  let installedFlowId: string | null = null;

  // If drop includes a Skill, install real SKILL.md + upsert into `skills` table
  if (payload.skillSlug && payload.skillMarkdown) {
    const slug = payload.skillSlug.replace(/[^a-z0-9-_]/gi, "-").toLowerCase();
    const skillDir = path.join(CUSTOM_SKILLS_DIR, slug);
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(path.join(skillDir, "SKILL.md"), payload.skillMarkdown, "utf-8");
    db.prepare(
      `INSERT INTO skills (id, name, category, description, content, bundled, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET description = excluded.description, content = excluded.content, enabled = 1, updated_at = excluded.updated_at`
    ).run(slug, slug, payload.skillCategory || target.category, target.tagline, payload.skillMarkdown, now, now);
    installedSkillId = slug;
  }

  // If drop includes Mini-Flow steps, install into `miniflows` table
  if (payload.flowSteps && payload.flowSteps.length > 0) {
    const flowId = `flow-drop-${dropId.slice(0, 24)}`;
    const steps = payload.flowSteps.map((s, idx) => ({
      id: `step-${idx + 1}`,
      title: s.title,
      kind: s.kind || "task",
      prompt: s.prompt,
      status: "pending",
    }));
    const activeProject =
      projectId ||
      ((db.prepare(`SELECT id FROM projects WHERE hidden = 0 ORDER BY updated_at DESC LIMIT 1`).get() as { id: string } | undefined)?.id ?? null);
    db.prepare(
      `INSERT INTO miniflows (id, project_id, thread_id, title, description, template_category, steps_json, revision, created_at, updated_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title = excluded.title, description = excluded.description, steps_json = excluded.steps_json, updated_at = excluded.updated_at`
    ).run(flowId, activeProject, payload.flowTitle || target.title, target.tagline, target.category, JSON.stringify(steps), now, now);
    installedFlowId = flowId;
  }

  db.prepare(
    `INSERT INTO installed_drops (id, title, kind, category, version, source, skill_id, flow_id, composer_prompt, bundle_path, installed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET version = excluded.version, composer_prompt = excluded.composer_prompt, bundle_path = excluded.bundle_path, installed_at = excluded.installed_at`
  ).run(
    dropId,
    target.title,
    target.kind,
    target.category,
    target.version,
    target.source,
    installedSkillId,
    installedFlowId,
    payload.composerPrompt || "",
    bundlePath,
    now
  );

  return {
    ok: true,
    drop: { ...target, installed: true, installedAt: now },
    composerPrompt: payload.composerPrompt || `Use the "${target.title}" drop on my project.`,
    skillId: installedSkillId,
    flowId: installedFlowId,
    message: installedSkillId
      ? `Installed "${target.title}" (skill $${installedSkillId} is now live in chat!)`
      : installedFlowId
        ? `Installed "${target.title}" into Flows & ready to launch in chat!`
        : `Installed "${target.title}" and ready to use in chat!`,
  };
}

export function getInstalledDropLaunchPrompt(dropId: string): {
  ok: boolean;
  composerPrompt: string;
  title: string;
  skillId: string | null;
  flowId: string | null;
} {
  const row = db.prepare(`SELECT * FROM installed_drops WHERE id = ?`).get(dropId) as SqlRow | undefined;
  if (!row) {
    throw Object.assign(new Error("Drop is not installed yet."), { statusCode: 404 });
  }
  return {
    ok: true,
    title: String(row.title || ""),
    composerPrompt: String(row.composer_prompt || ""),
    skillId: row.skill_id ? String(row.skill_id) : null,
    flowId: row.flow_id ? String(row.flow_id) : null,
  };
}

export function daysAgoHelperForTests(n: number): string {
  return daysAgoIso(n);
}
