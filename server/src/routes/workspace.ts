import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Router } from "express";
import multer from "multer";
import { v4 as uuid } from "uuid";
import { db, type SqlRow } from "../db.js";
import { DEFAULT_MODEL, safeResolveInside, UPLOADS_DIR, WORKSPACES_DIR } from "../config.js";
import { broadcast } from "../wsHub.js";

const execFileAsync = promisify(execFile);
const upload = multer({ dest: UPLOADS_DIR });

export const workspaceRouter = Router();

function getProjectRow(projectId: string) {
  return db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId) as SqlRow | undefined;
}

// --- Projects CRUD ---
workspaceRouter.get("/projects", (_req, res) => {
  const rows = db.prepare(`SELECT * FROM projects WHERE hidden = 0 ORDER BY pinned DESC, updated_at DESC`).all();
  res.json({ projects: rows });
});

workspaceRouter.post("/projects", (req, res) => {
  const { title, workspace_root, icon, color, default_model, brief, brand_kit_id } = req.body || {};
  const cleanTitle = String(title || "Untitled Project").trim() || "Untitled Project";
  const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `project-${Date.now()}`;
  const id = `proj-${uuid().slice(0, 8)}`;
  const root = workspace_root && String(workspace_root).trim() ? path.resolve(String(workspace_root).trim()) : path.join(WORKSPACES_DIR, slug);
  fs.mkdirSync(root, { recursive: true });
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO projects (id, title, slug, workspace_root, icon, color, default_model, brief, brand_kit_id, scripts_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)`
  ).run(id, cleanTitle, slug, root, icon || "folder", color || "#7c3aed", default_model || DEFAULT_MODEL, brief || "", brand_kit_id || null, now, now);
  const project = getProjectRow(id);
  broadcast("project.created", project);
  res.json({ project });
});

workspaceRouter.patch("/projects/:id", (req, res) => {
  const existing = getProjectRow(req.params.id);
  if (!existing) return res.status(404).json({ error: "Project not found" });
  const body = req.body || {};
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE projects SET
      title = ?, icon = ?, color = ?, default_model = ?, brief = ?, brand_kit_id = ?,
      scripts_json = ?, pinned = ?, auto_pull = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    body.title ?? existing.title,
    body.icon ?? existing.icon,
    body.color ?? existing.color,
    body.default_model ?? existing.default_model,
    body.brief ?? existing.brief,
    body.brand_kit_id !== undefined ? body.brand_kit_id : existing.brand_kit_id,
    body.scripts_json !== undefined ? (typeof body.scripts_json === "string" ? body.scripts_json : JSON.stringify(body.scripts_json)) : existing.scripts_json,
    body.pinned !== undefined ? (body.pinned ? 1 : 0) : existing.pinned,
    body.auto_pull !== undefined ? (body.auto_pull ? 1 : 0) : existing.auto_pull,
    now,
    req.params.id
  );
  const project = getProjectRow(req.params.id);
  broadcast("project.updated", project);
  res.json({ project });
});

workspaceRouter.delete("/projects/:id", (req, res) => {
  // Soft-hide project from database only — NEVER deletes user files on disk!
  db.prepare(`UPDATE projects SET hidden = 1, updated_at = ? WHERE id = ?`).run(new Date().toISOString(), req.params.id);
  broadcast("project.deleted", { id: req.params.id });
  res.json({ ok: true });
});

// Project storage summary
workspaceRouter.get("/projects/:id/storage", (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const root = String(project.workspace_root);
  let totalBytes = 0;
  let fileCount = 0;
  let mediaBytes = 0;
  const walk = (dir: string, depth: number) => {
    if (depth > 4 || !fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === "node_modules" || ent.name === ".git") continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full, depth + 1);
      else {
        try {
          const st = fs.statSync(full);
          totalBytes += st.size;
          fileCount += 1;
          if (/\.(mp4|mov|webm|wav|mp3|png|jpg|jpeg|webp|glb)$/i.test(ent.name)) mediaBytes += st.size;
        } catch {}
      }
    }
  };
  walk(root, 0);
  res.json({ workspace_root: root, totalBytes, mediaBytes, fileCount });
});

// --- Files Explorer & Editor ---
interface TreeEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  mtimeMs: number;
  ext: string;
  children?: TreeEntry[];
}

function buildTree(root: string, dir: string, depth: number): TreeEntry[] {
  if (depth > 4 || !fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const out: TreeEntry[] = [];
  for (const ent of entries) {
    if (ent.name === "node_modules" || ent.name === ".git" || ent.name === ".DS_Store") continue;
    const full = path.join(dir, ent.name);
    const rel = path.relative(root, full).replace(/\\/g, "/");
    let size = 0;
    let mtimeMs = 0;
    try {
      const st = fs.statSync(full);
      size = st.size;
      mtimeMs = st.mtimeMs;
    } catch {}
    if (ent.isDirectory()) {
      out.push({ name: ent.name, path: rel, isDir: true, size: 0, mtimeMs, ext: "", children: buildTree(root, full, depth + 1) });
    } else {
      out.push({ name: ent.name, path: rel, isDir: false, size, mtimeMs, ext: path.extname(ent.name).toLowerCase() });
    }
  }
  return out.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name));
}

workspaceRouter.get("/projects/:id/files", (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const root = String(project.workspace_root);
  fs.mkdirSync(root, { recursive: true });
  res.json({ root, tree: buildTree(root, root, 0) });
});

workspaceRouter.get("/projects/:id/file", (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const rel = String(req.query.path || "");
  try {
    const full = safeResolveInside(String(project.workspace_root), rel);
    if (!fs.existsSync(full)) return res.status(404).json({ error: "File not found" });
    const st = fs.statSync(full);
    const ext = path.extname(full).toLowerCase();
    const isBinary = /\.(png|jpg|jpeg|webp|gif|mp4|webm|mov|mp3|wav|ogg|pdf|glb|gltf|ico|woff2?|zip)$/i.test(ext);
    if (isBinary) {
      return res.json({
        path: rel,
        size: st.size,
        mtimeMs: st.mtimeMs,
        ext,
        binary: true,
        rawUrl: `/api/projects/${req.params.id}/raw?path=${encodeURIComponent(rel)}`,
      });
    }
    const content = fs.readFileSync(full, "utf-8");
    res.json({ path: rel, size: st.size, mtimeMs: st.mtimeMs, ext, binary: false, content });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Invalid path" });
  }
});

// Stream raw workspace file (with Range support for smooth video/audio scrubbing!)
workspaceRouter.get("/projects/:id/raw", (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).end();
  const rel = String(req.query.path || "");
  try {
    // Desktop projects live under .arkos-data. Only check for hidden files
    // inside the project, without disabling Express's dotfile protection.
    const root = fs.realpathSync(String(project.workspace_root));
    const full = safeResolveInside(root, rel);
    if (path.relative(root, full).split(path.sep).some(part => part.startsWith(".")) ||
        !fs.statSync(full, { throwIfNoEntry: false })?.isFile()) return res.status(404).end();
    const file = safeResolveInside(root, fs.realpathSync(full));
    res.sendFile(path.relative(root, file), { root, dotfiles: "ignore" });
  } catch {
    res.status(400).end();
  }
});

workspaceRouter.put("/projects/:id/file", (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const { path: rel, content, isDir } = req.body || {};
  try {
    const full = safeResolveInside(String(project.workspace_root), String(rel || ""));
    if (isDir) {
      fs.mkdirSync(full, { recursive: true });
    } else {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, String(content ?? ""), "utf-8");
    }
    broadcast("files.changed", { projectId: req.params.id, path: rel });
    res.json({ ok: true, path: rel });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Failed to save file" });
  }
});

workspaceRouter.post("/projects/:id/files/rename", (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const { from, to } = req.body || {};
  try {
    const src = safeResolveInside(String(project.workspace_root), String(from || ""));
    const dst = safeResolveInside(String(project.workspace_root), String(to || ""));
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.renameSync(src, dst);
    broadcast("files.changed", { projectId: req.params.id, path: to });
    res.json({ ok: true, from, to });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Rename failed" });
  }
});

workspaceRouter.post("/projects/:id/files/upload", upload.array("files", 20), (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const targetDir = String(req.body?.dir || "uploads");
  const uploaded: Array<{ name: string; path: string; url: string; mime: string; size: number }> = [];
  const files = (req.files as Express.Multer.File[]) || [];
  for (const f of files) {
    const safeName = path.basename(f.originalname).replace(/[<>:"/\\|?*]/g, "_");
    let rel = path.posix.join(targetDir, safeName);
    let dest = safeResolveInside(String(project.workspace_root), rel);
    if (fs.existsSync(dest)) {
      rel = path.posix.join(targetDir,uuid().slice(0,8)+"-"+safeName);
      dest = safeResolveInside(String(project.workspace_root),rel);
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(f.path, dest,fs.constants.COPYFILE_EXCL);
    try { fs.unlinkSync(f.path); } catch {}
    uploaded.push({
      name: safeName,
      path: rel,
      url: `/api/projects/${req.params.id}/raw?path=${encodeURIComponent(rel)}`,
      mime: f.mimetype,
      size: f.size,
    });
  }
  broadcast("files.changed", { projectId: req.params.id });
  res.json({ uploaded });
});

workspaceRouter.get("/projects/:id/search", (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const q = String(req.query.q || "").trim().toLowerCase();
  if (!q) return res.json({ matches: [] });
  const root = String(project.workspace_root);
  const matches: Array<{ path: string; line: number; preview: string }> = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 4 || matches.length >= 60 || !fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === "node_modules" || ent.name === ".git") continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full, depth + 1);
      else if (/\.(md|txt|ts|tsx|js|jsx|mjs|cjs|json|css|html|py|yml|yaml|vvideo|vdesign|vdaw|vcanvas|sh|sql)$/i.test(ent.name)) {
        try {
          const st = fs.statSync(full);
          if (st.size > 400_000) continue;
          const lines = fs.readFileSync(full, "utf-8").split(/\r?\n/);
          const rel = path.relative(root, full).replace(/\\/g, "/");
          for (let i = 0; i < lines.length && matches.length < 60; i++) {
            if (lines[i].toLowerCase().includes(q)) {
              matches.push({ path: rel, line: i + 1, preview: lines[i].trim().slice(0, 140) });
            }
          }
        } catch {}
      }
    }
  };
  walk(root, 0);
  res.json({ matches });
});

// --- Git / Source Control ---
async function runGit(cwd: string, args: string[]): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync("git", args, { cwd, maxBuffer: 4 * 1024 * 1024 });
    return { ok: true, stdout, stderr };
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    return { ok: false, stdout: e.stdout || "", stderr: e.stderr || e.message || "git error" };
  }
}

workspaceRouter.get("/projects/:id/git/status", async (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const cwd = String(project.workspace_root);
  const check = await runGit(cwd, ["rev-parse", "--is-inside-work-tree"]);
  if (!check.ok) {
    return res.json({ isGitRepo: false, branch: null, files: [], branches: [], log: [] });
  }
  const [branchR, statusR, branchesR, logR] = await Promise.all([
    runGit(cwd, ["branch", "--show-current"]),
    runGit(cwd, ["status", "--porcelain=v1"]),
    runGit(cwd, ["branch", "--format=%(refname:short)"]),
    runGit(cwd, ["log", "-n", "12", "--pretty=format:%h|%s|%an|%ar"]),
  ]);
  const files = statusR.stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => ({
      code: line.slice(0, 2).trim(),
      path: line.slice(3).trim(),
    }));
  const log = logR.stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      const [hash, subject, author, relative] = l.split("|");
      return { hash, subject, author, relative };
    });
  res.json({
    isGitRepo: true,
    branch: branchR.stdout.trim() || "main",
    files,
    branches: branchesR.stdout.split(/\r?\n/).filter(Boolean),
    log,
  });
});

workspaceRouter.post("/projects/:id/git/init", async (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const r = await runGit(String(project.workspace_root), ["init"]);
  res.json(r);
});

workspaceRouter.get("/projects/:id/git/diff", async (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const cwd = String(project.workspace_root);
  const file = req.query.path ? String(req.query.path) : null;
  const args = file ? ["diff", "HEAD", "--", file] : ["diff"];
  const r = await runGit(cwd, args);
  res.json({ diff: r.stdout || "", ok: r.ok });
});

workspaceRouter.post("/projects/:id/git/commit", async (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const cwd = String(project.workspace_root);
  const msg = String(req.body?.message || "Update from ArkOS").trim();
  await runGit(cwd, ["add", "-A"]);
  const r = await runGit(cwd, ["commit", "-m", msg]);
  res.json(r);
});

workspaceRouter.post("/projects/:id/git/branch", async (req, res) => {
  const project = getProjectRow(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const cwd = String(project.workspace_root);
  const name = String(req.body?.name || "").trim();
  const create = Boolean(req.body?.create);
  if (!name) return res.status(400).json({ error: "Branch name required" });
  const r = await runGit(cwd, create ? ["checkout", "-b", name] : ["checkout", name]);
  res.json(r);
});

// --- Deliverables / Assets ---
workspaceRouter.get("/projects/:id/deliverables", (req, res) => {
  const rows = db.prepare(`SELECT * FROM deliverables WHERE project_id = ? ORDER BY created_at DESC`).all(req.params.id);
  res.json({ deliverables: rows });
});

workspaceRouter.patch("/deliverables/:id", (req, res) => {
  const row = db.prepare(`SELECT * FROM deliverables WHERE id = ?`).get(req.params.id) as SqlRow | undefined;
  if (!row) return res.status(404).json({ error: "Deliverable not found" });
  const b = req.body || {};
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE deliverables SET picked = ?, promoted = ?, verdict = ?, notes = ?, updated_at = ? WHERE id = ?`
  ).run(
    b.picked !== undefined ? (b.picked ? 1 : 0) : row.picked,
    b.promoted !== undefined ? (b.promoted ? 1 : 0) : row.promoted,
    b.verdict ?? row.verdict,
    b.notes ?? row.notes,
    now,
    req.params.id
  );
  res.json({ deliverable: db.prepare(`SELECT * FROM deliverables WHERE id = ?`).get(req.params.id) });
});
