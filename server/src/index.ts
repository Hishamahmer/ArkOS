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
import { stopAllCliRuns } from "./providers/cliRuntime.js";
import { studioRouter } from "./routes/studio.js";
import { templateStudioRouter } from "./routes/templateStudio.js";
import { platformRouter } from "./routes/platform.js";
import { remoteAndOrchestratorRouter } from "./routes/remote.js";
import { proRouter } from "./routes/pro.js";
import { activationRouter, requireActivationMiddleware } from "./routes/activation.js";
import { ownHost, ownOrigin } from "./origin.js";
import { attachStudioTools, attachToolSetup, stopAllTools } from "./studio/bridge.js";

initDatabase();

const app = express();
// A website open in a browser on this PC can reach this address too. It gets nothing here.
app.use((req, res, next) => {
  if (ownHost(req.headers.host) && ownOrigin(req.headers.origin, req.headers.host)) return next();
  res.status(403).json({ error: "Open ArkOS in its own window." });
});
app.use(cors((req, done) => done(null, { origin: ownOrigin(req.headers.origin as string | undefined, req.headers.host as string | undefined) })));
// The studio's tools have their own key, one for each production. They come before the general routes.
attachStudioTools(app);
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
const tools = express.Router();
attachToolSetup(tools);
app.use("/api", tools);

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
});

let closing = false;
const shutdown = () => {
  if (closing) return;
  closing = true;
  shutdownTerminals();
  stopAllTools();
  stopAllCliRuns();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500);                                  // an open page keeps its connection; don't wait for it
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
// The window holds the other end of this pipe. When it closes, or crashes, everything ArkOS started stops with it: an assistant left behind
// would go on working, and using somebody's plan, with nobody watching. The chat keeps what was done and offers Resume.
if (process.env.ARKOS_WINDOW) {
  delete process.env.ARKOS_WINDOW;
  process.stdin.on("end", shutdown).on("close", shutdown).on("error", shutdown).resume();
}
