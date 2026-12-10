import { Router } from "express";
import {
  deactivateLicense,
  getInstalledDropLaunchPrompt,
  getProStatusSummary,
  installDropById,
  listDropsCatalog,
  updateProConfig,
  verifyAndActivateLicense,
} from "../providers/proDrops.js";

export const proRouter = Router();

proRouter.get("/pro/status", async (_req, res) => {
  try {
    res.json(await getProStatusSummary());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load Pro status" });
  }
});

proRouter.post("/pro/activate", async (req, res) => {
  try {
    const key = String(req.body?.licenseKey || "");
    const out = await verifyAndActivateLicense(key);
    res.json({ ...out, status: await getProStatusSummary() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : "License activation failed" });
  }
});

proRouter.post("/pro/deactivate", async (_req, res) => {
  deactivateLicense();
  res.json({ ok: true, status: await getProStatusSummary() });
});

proRouter.patch("/pro/config", async (req, res) => {
  try {
    const config = updateProConfig(req.body || {});
    res.json({ ok: true, config, status: await getProStatusSummary() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : "Invalid Pro Vault configuration" });
  }
});

proRouter.get("/pro/drops", async (_req, res) => {
  try {
    const out = await listDropsCatalog();
    res.json(out);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load Drops catalog" });
  }
});

proRouter.post("/pro/drops/:id/install", async (req, res) => {
  try {
    const projectId = req.body?.projectId ? String(req.body.projectId) : null;
    const result = await installDropById(req.params.id, projectId);
    res.json(result);
  } catch (err) {
    const e = err as Error & { statusCode?: number; daysUntilFree?: number; freeUnlockAt?: string };
    res.status(e.statusCode || 500).json({
      ok: false,
      error: e.message || "Failed to install drop",
      daysUntilFree: e.daysUntilFree,
      freeUnlockAt: e.freeUnlockAt,
    });
  }
});

proRouter.post("/pro/drops/:id/use", (req, res) => {
  try {
    res.json(getInstalledDropLaunchPrompt(req.params.id));
  } catch (err) {
    const e = err as Error & { statusCode?: number };
    res.status(e.statusCode || 404).json({ ok: false, error: e.message || "Drop not installed" });
  }
});
