import { Router, type NextFunction, type Request, type Response } from "express";
import {
  activateArkOSWithKey,
  deactivateArkOS,
  getActivationState,
  getPublicActivationSummary,
  requestCommunityLicenseKey,
} from "../providers/activation.js";

export const activationRouter = Router();

/**
 * Server-side lock middleware:
 * Until ArkOS is activated with a valid Community (free) or ArkOS Pro ($29/mo) license key,
 * all core app APIs return 403 { requiresActivation: true }.
 */
export function requireActivationMiddleware(req: Request, res: Response, next: NextFunction) {
  const p = req.path || "";
  const allowed =
    p === "/health" ||
    p.startsWith("/activation") ||
    p.startsWith("/updates") ||
    p === "/pro/config";

  if (allowed) return next();

  const state = getActivationState();
  if (!state.activated) {
    return res.status(403).json({
      ok: false,
      requiresActivation: true,
      error: "ArkOS activation required. Enter your email to receive your free lifetime Community license key.",
    });
  }
  return next();
}

activationRouter.get("/activation/status", (req, res) => {
  const origin = `${req.protocol}://${req.get("host") || "127.0.0.1:4780"}`;
  res.json(getPublicActivationSummary(origin));
});

activationRouter.post("/activation/request-key", async (req, res) => {
  try {
    const b = req.body || {};
    const out = await requestCommunityLicenseKey({
      email: String(b.email || ""),
      name: b.name ? String(b.name) : undefined,
      marketingOptIn: b.marketingOptIn !== false,
    });
    res.json(out);
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : "Could not request license key" });
  }
});

activationRouter.post("/activation/activate", async (req, res) => {
  try {
    const b = req.body || {};
    const out = await activateArkOSWithKey({
      licenseKey: String(b.licenseKey || ""),
      email: b.email ? String(b.email) : undefined,
      name: b.name ? String(b.name) : undefined,
    });
    const origin = `${req.protocol}://${req.get("host") || "127.0.0.1:4780"}`;
    res.json({ ...out, activation: getPublicActivationSummary(origin) });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : "Activation failed" });
  }
});

activationRouter.post("/activation/deactivate", (req, res) => {
  deactivateArkOS();
  const origin = `${req.protocol}://${req.get("host") || "127.0.0.1:4780"}`;
  res.json({ ok: true, activation: getPublicActivationSummary(origin) });
});

// One-click Google Sign-In callback from the Cloudflare Vault Worker
activationRouter.get("/activation/oauth-callback", async (req, res) => {
  try {
    const key = String(req.query.key || "").trim();
    const email = String(req.query.email || "").trim();
    const name = String(req.query.name || "").trim();
    if (!key) {
      return res.redirect("/?activation_error=missing_key");
    }
    await activateArkOSWithKey({ licenseKey: key, email, name });
    return res.redirect("/?activated=1");
  } catch (err) {
    const msg = encodeURIComponent(err instanceof Error ? err.message : "Google activation failed");
    return res.redirect(`/?activation_error=${msg}`);
  }
});
