/**
 * ArkOS Vault & Activation Worker — Free Cloudflare Worker ($0/month)
 * -------------------------------------------------------------------
 * Powers BOTH:
 * 1. n8n-Style Open-Source Activation & Email Capture:
 *    - POST /v1/community/register    -> Captures email + marketing opt-in in KV / Resend Audience / Webhook,
 *                                        issues signed ARKOS-FREE-... license key, emails it via Resend.
 *    - GET  /v1/auth/google           -> 1-click Google (Gmail) sign-in -> verifies Gmail, captures email,
 *                                        emails copy of key, redirects back to unlock ArkOS automatically.
 *    - GET  /v1/admin/subscribers     -> Export your subscriber list (JSON or CSV) with ADMIN_API_KEY.
 *
 * 2. ArkOS Pro ($29/month) 30-Day Early-Access Drops Vault:
 *    - GET  /v1/catalog               -> Public metadata/previews only (zero private payloads).
 *    - POST /v1/license/verify        -> Verifies BOTH signed Community keys AND Polar.sh / Lemon Squeezy Pro keys.
 *    - POST /v1/drops/:id/download    -> Day 0..29: active ArkOS Pro key required; Day 30+: FREE for everyone!
 */

interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  list(options?: { prefix?: string; cursor?: string }): Promise<{ keys: Array<{ name: string }>; list_complete: boolean; cursor?: string }>;
}

export interface Env {
  /** Cloudflare KV namespace storing registered users & keys (bind as USERS_KV in wrangler.toml) */
  USERS_KV?: KVNamespaceLike;
  /** Secret used to HMAC-SHA256 sign ARKOS-FREE-... keys (`wrangler secret put LICENSE_SIGNING_SECRET`) */
  LICENSE_SIGNING_SECRET?: string;
  /** Resend API key for automatic welcome/license emails (`wrangler secret put RESEND_API_KEY`) */
  RESEND_API_KEY?: string;
  /** Verified sender address in Resend (e.g. "ArkOS <hello@yourdomain.com>") */
  EMAIL_FROM?: string;
  /** Optional Resend Audience ID to automatically add subscribers for release broadcasts */
  RESEND_AUDIENCE_ID?: string;
  /** Optional webhook URL (n8n, Loops, Beehiiv, ConvertKit, Zapier) receiving { email, name, marketingOptIn, tier } */
  MARKETING_WEBHOOK_URL?: string;
  /** Optional Google OAuth credentials for 1-click "Continue with Google (Gmail)" */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Optional admin token for exporting subscriber emails via GET /v1/admin/subscribers */
  ADMIN_API_KEY?: string;

  /** Fine-grained read-only GitHub PAT for private ArkOS-Pro-Drops repo (`wrangler secret put GITHUB_TOKEN`) */
  GITHUB_TOKEN?: string;
  /** Private repository in owner/repo format (e.g. Hishamahmer/ArkOS-Pro-Drops) */
  DROPS_REPO?: string;
  DROPS_BRANCH?: string;
  /** "polar" or "lemonsqueezy" */
  BILLING_PROVIDER?: string;
  POLAR_ORG_ID?: string;
  FREE_DELAY_DAYS?: string;
  CHECKOUT_URL?: string;
}

interface PrivateCatalogEntry {
  id: string;
  title: string;
  kind: "template" | "skill" | "style" | "workflow";
  category: string;
  tagline: string;
  description: string;
  publishedAt: string;
  version?: string;
  trending?: boolean;
  previewImage?: string;
  previewVideo?: string;
  tags?: string[];
  includedItems?: string[];
}

interface StoredSubscriber {
  email: string;
  name: string;
  marketingOptIn: boolean;
  licenseKey: string;
  tier: "community" | "pro";
  source: "email" | "google";
  createdAt: string;
}

interface LicenseResult {
  active: boolean;
  tier?: "community" | "pro";
  status: string;
  customerName?: string;
  customerEmail?: string;
  expiresAt?: string | null;
  error?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

async function signCommunityKey(secret: string, email: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`arkos-community:${email.trim().toLowerCase()}`));
  const hex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return `ARKOS-FREE-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
}

async function sendLicenseEmail(env: Env, sub: StoredSubscriber): Promise<void> {
  if (!env.RESEND_API_KEY) return;
  const from = env.EMAIL_FROM || "ArkOS <onboarding@resend.dev>";
  const checkout = env.CHECKOUT_URL || "https://polar.sh";
  const greeting = sub.name ? `Hi ${sub.name},` : "Hi there,";
  const html = `
    <div style="font-family:Inter,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111113;">
      <h2 style="margin:0 0 12px;">Your ArkOS Community License Key</h2>
      <p style="color:#52525b;line-height:1.6;">${greeting} thanks for downloading <strong>ArkOS</strong>! Paste this free lifetime key inside ArkOS to unlock everything:</p>
      <div style="background:#f5f5f7;border:1px solid #e4e4e7;border-radius:12px;padding:16px;text-align:center;margin:20px 0;">
        <code style="font-size:17px;font-weight:700;letter-spacing:0.06em;color:#111113;">${sub.licenseKey}</code>
      </div>
      <p style="color:#52525b;font-size:13px;line-height:1.6;">
        Every new trending template, skill, and video style unlocks free for Community users 30 days after release.
        Want <strong>instant Day-1 access</strong> to every drop? <a href="${checkout}" style="color:#111113;font-weight:600;">Upgrade to ArkOS Pro ($29/mo)</a>.
      </p>
    </div>
  `;

  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [sub.email],
      subject: "Your Free ArkOS License Key",
      html,
    }),
  });

  // Automatically add opted-in subscribers to your Resend Audience for release & drop emails
  if (sub.marketingOptIn && env.RESEND_AUDIENCE_ID) {
    await fetch(`https://api.resend.com/audiences/${env.RESEND_AUDIENCE_ID}/contacts`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: sub.email,
        first_name: sub.name || undefined,
        unsubscribed: false,
      }),
    }).catch(() => {});
  }
}

async function notifyMarketingWebhook(env: Env, sub: StoredSubscriber): Promise<void> {
  if (!env.MARKETING_WEBHOOK_URL) return;
  await fetch(env.MARKETING_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event: "arkos.community.registered",
      email: sub.email,
      name: sub.name,
      marketingOptIn: sub.marketingOptIn,
      tier: sub.tier,
      source: sub.source,
      createdAt: sub.createdAt,
    }),
  }).catch(() => {});
}

async function registerCommunityUser(
  env: Env,
  emailRaw: string,
  nameRaw: string,
  marketingOptIn: boolean,
  source: "email" | "google"
): Promise<StoredSubscriber> {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error("Please provide a valid email address.");
  }
  if (!env.LICENSE_SIGNING_SECRET) {
    throw new Error("Vault worker is missing LICENSE_SIGNING_SECRET secret.");
  }
  const licenseKey = await signCommunityKey(env.LICENSE_SIGNING_SECRET, email);
  const sub: StoredSubscriber = {
    email,
    name: nameRaw.trim(),
    marketingOptIn,
    licenseKey,
    tier: "community",
    source,
    createdAt: new Date().toISOString(),
  };

  if (env.USERS_KV) {
    await env.USERS_KV.put(`user:${email}`, JSON.stringify(sub));
    await env.USERS_KV.put(`key:${licenseKey}`, JSON.stringify(sub));
  }
  await sendLicenseEmail(env, sub);
  await notifyMarketingWebhook(env, sub);
  return sub;
}

async function fetchPrivateRepoJson<T>(env: Env, filePath: string): Promise<T> {
  if (!env.GITHUB_TOKEN || !env.DROPS_REPO) {
    throw new Error("Vault worker is missing GITHUB_TOKEN secret or DROPS_REPO variable.");
  }
  const branch = env.DROPS_BRANCH || "main";
  const cleanPath = filePath.replace(/^\/+/, "");
  const url = `https://api.github.com/repos/${env.DROPS_REPO}/contents/${cleanPath}?ref=${encodeURIComponent(branch)}`;
  const resp = await fetch(url, {
    headers: {
      Accept: "application/vnd.github.raw+json",
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      "User-Agent": "ArkOS-Vault-Worker/1.1",
    },
  });
  if (!resp.ok) {
    throw new Error(`Private vault could not read ${cleanPath} (GitHub HTTP ${resp.status})`);
  }
  return (await resp.json()) as T;
}

async function verifyLicense(env: Env, rawKey: string): Promise<LicenseResult> {
  const key = rawKey.trim();
  if (key.length < 8) {
    return { active: false, status: "invalid", error: "License key is too short." };
  }

  // 1. Check signed Free Community License Keys (ARKOS-FREE-...)
  if (/^ARKOS-FREE-/i.test(key)) {
    if (!env.USERS_KV) {
      return { active: false, status: "misconfigured", error: "Vault worker missing USERS_KV binding." };
    }
    const raw = await env.USERS_KV.get(`key:${key.toUpperCase()}`);
    if (!raw) {
      return { active: false, status: "invalid", error: "Community license key not found. Request a free key with your email." };
    }
    const sub = JSON.parse(raw) as StoredSubscriber;
    return {
      active: true,
      tier: "community",
      status: "active",
      customerName: sub.name || "ArkOS Community Member",
      customerEmail: sub.email,
      expiresAt: null,
    };
  }

  // 2. Check ArkOS Pro ($29/mo) License Keys (Lemon Squeezy or Polar.sh)
  const provider = (env.BILLING_PROVIDER || "polar").toLowerCase();

  if (provider === "lemonsqueezy") {
    const body = new URLSearchParams({ license_key: key });
    const resp = await fetch("https://api.lemonsqueezy.com/v1/licenses/validate", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      valid?: boolean;
      error?: string;
      license_key?: { status?: string; expires_at?: string | null };
      meta?: { customer_name?: string; customer_email?: string };
    };
    const active = Boolean(resp.ok && data.valid && data.license_key?.status === "active");
    return {
      active,
      tier: active ? "pro" : undefined,
      status: active ? "active" : String(data.license_key?.status || "invalid"),
      customerName: data.meta?.customer_name || "ArkOS Pro Member",
      customerEmail: data.meta?.customer_email || "",
      expiresAt: data.license_key?.expires_at || null,
      error: active ? undefined : data.error || "License key is not active.",
    };
  }

  if (!env.POLAR_ORG_ID) {
    return { active: false, status: "misconfigured", error: "Vault worker missing POLAR_ORG_ID variable." };
  }
  const resp = await fetch("https://api.polar.sh/v1/customer-portal/license-keys/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ key, organization_id: env.POLAR_ORG_ID }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    status?: string;
    expires_at?: string | null;
    customer?: { name?: string; email?: string };
    detail?: string;
  };
  const active = Boolean(resp.ok && data.status === "granted");
  return {
    active,
    tier: active ? "pro" : undefined,
    status: active ? "active" : String(data.status || "invalid"),
    customerName: data.customer?.name || "ArkOS Pro Member",
    customerEmail: data.customer?.email || "",
    expiresAt: data.expires_at || null,
    error: active ? undefined : typeof data.detail === "string" ? data.detail : "License key is not active.",
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const delayDays = Math.max(1, Number(env.FREE_DELAY_DAYS || "30") || 30);

    try {
      // Health check
      if (url.pathname === "/" || url.pathname === "/health") {
        return json({
          ok: true,
          service: "ArkOS Vault & License Activation",
          plan: "ArkOS Pro ($29/month)",
          freeUnlockDelayDays: delayDays,
          billingProvider: env.BILLING_PROVIDER || "polar",
          googleOAuthEnabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
        });
      }

      // 1A. n8n-Style Email Signup -> Issue & Email Free Community License Key
      if (url.pathname === "/v1/community/register" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as {
          email?: string;
          name?: string;
          marketingOptIn?: boolean;
        };
        const sub = await registerCommunityUser(
          env,
          String(body.email || ""),
          String(body.name || ""),
          body.marketingOptIn !== false,
          "email"
        );
        return json({
          ok: true,
          email: sub.email,
          message: `We emailed your free lifetime ArkOS Community license key to ${sub.email}. Check your inbox and paste it into ArkOS to unlock.`,
        });
      }

      // 1B. One-Click Google (Gmail) Sign-In Start
      if (url.pathname === "/v1/auth/google" && request.method === "GET") {
        if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
          return json({ ok: false, error: "Google OAuth is not configured on this Vault Worker yet." }, 501);
        }
        const localCallback = url.searchParams.get("callback") || "http://127.0.0.1:4780/api/activation/oauth-callback";
        const redirectUri = `${url.origin}/v1/auth/google/callback`;
        const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("scope", "openid email profile");
        authUrl.searchParams.set("state", localCallback);
        authUrl.searchParams.set("prompt", "select_account");
        return Response.redirect(authUrl.toString(), 302);
      }

      // 1C. Google OAuth Callback -> Verify Gmail, Save Subscriber, Email Key, Unlock ArkOS!
      if (url.pathname === "/v1/auth/google/callback" && request.method === "GET") {
        if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
          return new Response("Google OAuth not configured", { status: 501 });
        }
        const code = url.searchParams.get("code") || "";
        const localCallback = url.searchParams.get("state") || "http://127.0.0.1:4780/api/activation/oauth-callback";
        const redirectUri = `${url.origin}/v1/auth/google/callback`;

        const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: env.GOOGLE_CLIENT_ID,
            client_secret: env.GOOGLE_CLIENT_SECRET,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }).toString(),
        });
        const tokenData = (await tokenResp.json()) as { access_token?: string };
        if (!tokenResp.ok || !tokenData.access_token) {
          return new Response("Google sign-in failed. Please try again.", { status: 400 });
        }

        const profResp = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        const prof = (await profResp.json()) as { email?: string; name?: string };
        if (!prof.email) {
          return new Response("Could not read Gmail address from Google.", { status: 400 });
        }

        const sub = await registerCommunityUser(env, prof.email, prof.name || "", true, "google");
        // Only allow localhost redirect callbacks to prevent open-redirect abuse
        if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/api\/activation\/oauth-callback$/i.test(localCallback)) {
          const dest = new URL(localCallback);
          dest.searchParams.set("key", sub.licenseKey);
          dest.searchParams.set("email", sub.email);
          if (sub.name) dest.searchParams.set("name", sub.name);
          return Response.redirect(dest.toString(), 302);
        }
        return new Response(
          `ArkOS Activated! Copy your free Community License Key into ArkOS: ${sub.licenseKey}`,
          { headers: { "Content-Type": "text/plain; charset=utf-8" } }
        );
      }

      // 1D. Admin Subscriber Export (JSON or CSV) for Marketing / Release Emails
      if (url.pathname === "/v1/admin/subscribers" && request.method === "GET") {
        const auth = request.headers.get("Authorization") || "";
        if (!env.ADMIN_API_KEY || auth !== `Bearer ${env.ADMIN_API_KEY}`) {
          return json({ ok: false, error: "Unauthorized" }, 401);
        }
        if (!env.USERS_KV) return json({ ok: true, subscribers: [] });

        const list = await env.USERS_KV.list({ prefix: "user:" });
        const subs: StoredSubscriber[] = [];
        for (const k of list.keys) {
          const raw = await env.USERS_KV.get(k.name);
          if (raw) subs.push(JSON.parse(raw) as StoredSubscriber);
        }
        if (url.searchParams.get("format") === "csv") {
          const lines = ["email,name,tier,marketingOptIn,source,createdAt"];
          for (const s of subs) {
            lines.push(`"${s.email}","${s.name.replace(/"/g, '""')}",${s.tier},${s.marketingOptIn},${s.source},${s.createdAt}`);
          }
          return new Response(lines.join("\n"), {
            headers: { "Content-Type": "text/csv; charset=utf-8", ...CORS_HEADERS },
          });
        }
        return json({ ok: true, count: subs.length, subscribers: subs });
      }

      // 2. Public Drops Catalog (Metadata & Previews ONLY — zero private payloads!)
      if (url.pathname === "/v1/catalog" && request.method === "GET") {
        const raw = await fetchPrivateRepoJson<{ drops: PrivateCatalogEntry[] }>(env, "catalog.json");
        const drops = (raw.drops || []).map((d) => ({
          id: d.id,
          title: d.title,
          kind: d.kind,
          category: d.category,
          tagline: d.tagline,
          description: d.description,
          publishedAt: d.publishedAt,
          version: d.version || "1.0.0",
          trending: Boolean(d.trending),
          previewImage: d.previewImage || "/showcase/claude-56-editors/poster.jpg",
          previewVideo: d.previewVideo || "",
          tags: Array.isArray(d.tags) ? d.tags : [],
          includedItems: Array.isArray(d.includedItems) ? d.includedItems : [],
        }));
        return json({ ok: true, freeUnlockDelayDays: delayDays, drops }, 200, {
          "Cache-Control": "public, max-age=60",
        });
      }

      // 3. Live License Verification (Community Keys + Polar.sh / Lemon Squeezy Pro Keys)
      if (url.pathname === "/v1/license/verify" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as { licenseKey?: string };
        const result = await verifyLicense(env, String(body.licenseKey || ""));
        return json(result, result.active ? 200 : 403);
      }

      // 4. Gated Drop Download (Pro Instant Access < 30 days; Free for Everyone on Day 30+)
      const dlMatch = url.pathname.match(/^\/v1\/drops\/([A-Za-z0-9_-]+)\/download$/);
      if (dlMatch && request.method === "POST") {
        const dropId = dlMatch[1];
        const catalog = await fetchPrivateRepoJson<{ drops: PrivateCatalogEntry[] }>(env, "catalog.json");
        const entry = (catalog.drops || []).find((d) => d.id === dropId);
        if (!entry) {
          return json({ ok: false, error: `Drop "${dropId}" not found.` }, 404);
        }

        const publishedMs = Date.parse(entry.publishedAt) || Date.now();
        const unlockMs = publishedMs + delayDays * DAY_MS;
        const isFreeNow = Date.now() >= unlockMs;
        const daysUntilFree = isFreeNow ? 0 : Math.ceil((unlockMs - Date.now()) / DAY_MS);

        if (!isFreeNow) {
          const authHeader = request.headers.get("Authorization") || "";
          const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
          const body = (await request.json().catch(() => ({}))) as { licenseKey?: string };
          const key = bearer || String(body.licenseKey || "").trim();

          if (!key) {
            return json(
              {
                ok: false,
                error: `"${entry.title}" is an ArkOS Pro Early-Access drop. Subscribe to ArkOS Pro ($29/mo) for instant access, or wait ${daysUntilFree} day(s) when it unlocks free.`,
                daysUntilFree,
                freeUnlockAt: new Date(unlockMs).toISOString(),
                checkoutUrl: env.CHECKOUT_URL || "https://polar.sh",
              },
              402
            );
          }

          const lic = await verifyLicense(env, key);
          if (!lic.active || lic.tier !== "pro") {
            return json(
              {
                ok: false,
                error: lic.tier === "community"
                  ? `This drop is in 30-day ArkOS Pro Early Access (${daysUntilFree} days until free). Upgrade to ArkOS Pro ($29/mo) to install today.`
                  : lic.error || "Your ArkOS Pro license key is inactive or expired.",
                daysUntilFree,
                freeUnlockAt: new Date(unlockMs).toISOString(),
                checkoutUrl: env.CHECKOUT_URL || "https://polar.sh",
              },
              402
            );
          }
        }

        const bundle = await fetchPrivateRepoJson<Record<string, unknown>>(env, `drops/${dropId}/bundle.json`);
        return json({ ok: true, id: dropId, isFreeNow, payload: bundle });
      }

      return json({ ok: false, error: "Not found" }, 404);
    } catch (err) {
      return json(
        { ok: false, error: err instanceof Error ? err.message : "Internal vault error" },
        500
      );
    }
  },
};
