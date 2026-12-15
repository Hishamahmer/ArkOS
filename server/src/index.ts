import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import express from "express";
import cors from "cors";
import { HOST, PORT, STORAGE_DIR, WEB_DIST_DIR } from "./config.js";
import { initDatabase } from "./db.js";
import { attachWebSocketServer, shutdownTerminals } from "./wsHub.js";
import { workspaceRouter } from "./routes/workspace.js";
import { threadsRouter, recoverInterruptedTurns } from "./routes/threads.js";
import { studioRouter } from "./routes/studio.js";
import { templateStudioRouter } from "./routes/templateStudio.js";
import { platformRouter } from "./routes/platform.js";
import { remoteAndOrchestratorRouter } from "./routes/remote.js";
import { proRouter } from "./routes/pro.js";
import { slackRouter } from "./routes/slack.js";
import { activationRouter, requireActivationMiddleware } from "./routes/activation.js";
import { slackBridge } from "./providers/slackBridge.js";

initDatabase();

const app = express();
app.use(cors());
app.use(express.json({ limit: "25mb" }));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, app: "ArkOS", port: PORT, isolated: true, ts: Date.now() });
});

// Activation routes & server-side lock middleware (locks all core APIs until activated!)
app.use("/api", activationRouter);
app.use("/api", requireActivationMiddleware);
app.use("/api/template-studio", templateStudioRouter);

// Mount core API routes
app.use("/api", workspaceRouter);
app.use("/api", threadsRouter);
app.use("/api", studioRouter);
app.use("/api", platformRouter);
app.use("/api", remoteAndOrchestratorRouter);
app.use("/api", proRouter);
app.use("/api", slackRouter);

// Serve generated media, renders & uploads with range support
app.use("/media", express.static(STORAGE_DIR));

// Serve built React frontend SPA in production
if (fs.existsSync(WEB_DIST_DIR)) {
  app.use(express.static(WEB_DIST_DIR));
  app.get("/{*splat}", (req, res, next) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/media") || req.path.startsWith("/ws")) return next();
    const indexHtml = path.join(WEB_DIST_DIR, "index.html");
    if (fs.existsSync(indexHtml)) return res.sendFile(indexHtml);
    next();
  });
}

const server = http.createServer(app);
attachWebSocketServer(server);

server.listen(PORT, HOST, () => {
  recoverInterruptedTurns();
  console.log(`[ArkOS] Isolated server listening on http://${HOST}:${PORT}`);
  slackBridge.autoConnectIfConfigured();
});

const shutdown = () => {
  slackBridge.disconnect();
  shutdownTerminals();
  server.close(() => process.exit(0));
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
