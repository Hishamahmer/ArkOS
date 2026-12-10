import crypto from "node:crypto";
import { getSetting, setSetting } from "../db.js";
import { deactivateLicense, getProConfig, getStoredLicense, verifyAndActivateLicense } from "./proDrops.js";

export interface ActivationState {
  activated: boolean;
  tier: "none" | "community" | "pro";
  email: string;
  name: string;
  licenseKey: string;
  marketingOptIn: boolean;
  provider: "vault" | "polar" | "lemonsqueezy" | "local-preview";
  activatedAt: string | null;
  expiresAt: string | null;
}

interface LocalPreviewIssuance {
  email: string;
  name: string;
  marketingOptIn: boolean;
  key: string;
  issuedAt: string;
}

const EMPTY_ACTIVATION: ActivationState = {
  activated: false,
  tier: "none",
  email: "",
  name: "",
  licenseKey: "",
  marketingOptIn: true,
  provider: "vault",
  activatedAt: null,
  expiresAt: null,
};

function maskLicenseKey(k: string): string {
  const clean = k.trim();
  if (!clean) return "";
  if (clean.length <= 12) return "••••••••";
  return `${clean.slice(0, 10)}••••${clean.slice(-4)}`;
}

function getLocalSigningSeed(): string {
  let seed = getSetting<string>("localPreviewSigningSeed", "");
  if (!seed) {
    seed = crypto.randomBytes(24).toString("hex");
    setSetting("localPreviewSigningSeed", seed);
  }
  return seed;
}

function generateLocalPreviewKey(email: string): string {
  const digest = crypto
    .createHmac("sha256", getLocalSigningSeed())
    .update(email.trim().toLowerCase())
    .digest("hex")
    .toUpperCase();
  return `ARKOS-FREE-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}`;
}

export function getActivationState(): ActivationState {
  const saved = getSetting<Partial<ActivationState>>("arkosActivation", {});
  const merged: ActivationState = { ...EMPTY_ACTIVATION, ...saved };

  // Keep synced with Pro license if Pro was activated directly
  const pro = getStoredLicense();
  if (pro.active) {
    return {
      ...merged,
      activated: true,
      tier: "pro",
      email: pro.customerEmail || merged.email,
      name: pro.customerName || merged.name,
      licenseKey: pro.licenseKey || merged.licenseKey,
      provider: pro.provider,
      activatedAt: pro.activatedAt || merged.activatedAt,
      expiresAt: pro.expiresAt,
    };
  }

  return merged;
}

export function getPublicActivationSummary(localOrigin: string) {
  const state = getActivationState();
  const cfg = getProConfig();
  return {
    activated: state.activated,
    tier: state.tier,
    email: state.email,
    name: state.name,
    maskedKey: maskLicenseKey(state.licenseKey),
    marketingOptIn: state.marketingOptIn,
    provider: state.provider,
    activatedAt: state.activatedAt,
    expiresAt: state.expiresAt,
    vaultConfigured: Boolean(cfg.vaultUrl),
    vaultUrl: cfg.vaultUrl,
    checkoutUrl: cfg.checkoutUrl,
    googleAuthUrl: cfg.vaultUrl
      ? `${cfg.vaultUrl}/v1/auth/google?callback=${encodeURIComponent(`${localOrigin}/api/activation/oauth-callback`)}`
      : null,
  };
}

export async function requestCommunityLicenseKey(input: {
  email: string;
  name?: string;
  marketingOptIn?: boolean;
}): Promise<{
  ok: boolean;
  mode: "email-sent" | "local-preview";
  email: string;
  message: string;
  previewKey?: string;
}> {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error("Please enter a valid email address (for example, your Gmail).");
  }
  const name = (input.name || "").trim();
  const marketingOptIn = input.marketingOptIn !== false;
  const cfg = getProConfig();

  // Production path: real Cloudflare Worker registers subscriber in KV + sends automatic Resend email with signed ARKOS-FREE key!
  if (cfg.vaultUrl) {
    const resp = await fetch(`${cfg.vaultUrl}/v1/community/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "ArkOS/1.1" },
      body: JSON.stringify({ email, name, marketingOptIn }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || `Could not send license email (HTTP ${resp.status}).`);
    }
    return {
      ok: true,
      mode: "email-sent",
      email,
      message:
        data.message ||
        `We emailed your free lifetime ArkOS Community license key to ${email}. Check your inbox and paste it below to unlock ArkOS.`,
    };
  }

  // Local preview mode (before Cloudflare Worker + Resend are deployed): issue a signed local test key so the full lock/unlock flow can be tested immediately!
  const previewKey = generateLocalPreviewKey(email);
  const issued = getSetting<LocalPreviewIssuance[]>("localPreviewCommunityKeys", []);
  const next = [
    ...issued.filter((x) => x.email !== email),
    { email, name, marketingOptIn, key: previewKey, issuedAt: new Date().toISOString() },
  ].slice(-20);
  setSetting("localPreviewCommunityKeys", next);

  return {
    ok: true,
    mode: "local-preview",
    email,
    previewKey,
    message: `Local preview mode (Vault Worker not connected yet): generated your test Community key for ${email}. Paste it below to unlock ArkOS — once you deploy vault-worker/ with Resend, users receive this automatically in their inbox.`,
  };
}

export async function activateArkOSWithKey(input: {
  licenseKey: string;
  email?: string;
  name?: string;
}): Promise<{
  ok: boolean;
  tier: "community" | "pro";
  email: string;
  message: string;
}> {
  const key = input.licenseKey.trim();
  if (key.length < 8) {
    throw new Error("Please paste a valid ArkOS Community or ArkOS Pro license key.");
  }

  const cfg = getProConfig();
  const nowIso = new Date().toISOString();
  const isCommunityKey = /^ARKOS-FREE-/i.test(key);

  // 1. Free Open-Source Community Key (ARKOS-FREE-...)
  if (isCommunityKey) {
    if (cfg.vaultUrl) {
      const resp = await fetch(`${cfg.vaultUrl}/v1/license/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "ArkOS/1.1" },
        body: JSON.stringify({ licenseKey: key }),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        active?: boolean;
        tier?: "community" | "pro";
        customerEmail?: string;
        customerName?: string;
        expiresAt?: string | null;
        error?: string;
      };
      if (!resp.ok || !data.active) {
        throw new Error(data.error || "Invalid or unrecognized ArkOS Community license key.");
      }
      const next: ActivationState = {
        activated: true,
        tier: data.tier === "pro" ? "pro" : "community",
        email: String(data.customerEmail || input.email || ""),
        name: String(data.customerName || input.name || ""),
        licenseKey: key,
        marketingOptIn: true,
        provider: "vault",
        activatedAt: nowIso,
        expiresAt: data.expiresAt || null,
      };
      setSetting("arkosActivation", next);
      return {
        ok: true,
        tier: next.tier === "pro" ? "pro" : "community",
        email: next.email,
        message: "ArkOS activated! Welcome to ArkOS.",
      };
    }

    // Local preview verification (when no Vault URL is configured yet)
    const issued = getSetting<LocalPreviewIssuance[]>("localPreviewCommunityKeys", []);
    const match = issued.find((x) => x.key.toUpperCase() === key.toUpperCase());
    if (!match) {
      throw new Error(
        "Unrecognized Community key. Request a free key with your email above first, or connect your Cloudflare Vault Worker."
      );
    }
    const next: ActivationState = {
      activated: true,
      tier: "community",
      email: match.email,
      name: match.name,
      licenseKey: match.key,
      marketingOptIn: match.marketingOptIn,
      provider: "local-preview",
      activatedAt: nowIso,
      expiresAt: null,
    };
    setSetting("arkosActivation", next);
    return {
      ok: true,
      tier: "community",
      email: match.email,
      message: `ArkOS activated for ${match.email}!`,
    };
  }

  // 2. ArkOS Pro ($29/mo) License Key (Polar.sh / Lemon Squeezy / Vault Worker)
  const proRes = await verifyAndActivateLicense(key);
  const next: ActivationState = {
    activated: true,
    tier: "pro",
    email: proRes.license.customerEmail || input.email || "",
    name: proRes.license.customerName || input.name || "ArkOS Pro Member",
    licenseKey: key,
    marketingOptIn: true,
    provider: proRes.license.provider,
    activatedAt: nowIso,
    expiresAt: proRes.license.expiresAt,
  };
  setSetting("arkosActivation", next);
  return {
    ok: true,
    tier: "pro",
    email: next.email,
    message: proRes.message,
  };
}

export function deactivateArkOS(): void {
  setSetting("arkosActivation", EMPTY_ACTIVATION);
  deactivateLicense();
}
