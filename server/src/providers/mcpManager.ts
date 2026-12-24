import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { v4 as uuid } from "uuid";
import { APP_ROOT, AS_NODE, DATA_DIR, PORT } from "../config.js";
import { db, type SqlRow } from "../db.js";

export interface McpToolDef {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpServerRecord {
  id: string;
  name: string;
  transport: "stdio" | "http";
  command: string;
  args: string[];
  url: string;
  env: Record<string, string>;
  headers: Record<string, string>;
  cwd: string;
  source: string;
  enabled: boolean;
  status: string;
  tools: McpToolDef[];
  lastError: string;
  lastCheckedAt: string | null;
  createdAt: string;
}

export const MCP_QUICK_PRESETS: Array<{
  id: string;
  name: string;
  category: string;
  description: string;
  transport: "stdio" | "http";
  command: string;
  args: string[];
  url: string;
  envKeys: string[];
}> = [
  {
    id: "filesystem",
    name: "Filesystem MCP",
    category: "Local Files",
    description: "Read, write, and inspect local folders over CLI stdio",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "."],
    url: "",
    envKeys: [],
  },
  {
    id: "playwright",
    name: "Playwright Browser MCP",
    category: "Browser Automation",
    description: "Control real Chromium browser tabs via CLI",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@playwright/mcp@latest"],
    url: "",
    envKeys: [],
  },
  {
    id: "context7",
    name: "Context7 Docs MCP",
    category: "Documentation",
    description: "Live up-to-date framework & API documentation lookup",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@upstash/context7-mcp"],
    url: "",
    envKeys: [],
  },
  {
    id: "github",
    name: "GitHub MCP",
    category: "Code & PRs",
    description: "Repos, issues, pull requests, and actions",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-github"],
    url: "",
    envKeys: ["GITHUB_PERSONAL_ACCESS_TOKEN"],
  },
  {
    id: "sequential-thinking",
    name: "Sequential Thinking MCP",
    category: "Reasoning",
    description: "Structured multi-step reasoning tool over stdio",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-sequential-thinking"],
    url: "",
    envKeys: [],
  },
  {
    id: "figma-mcp",
    name: "Figma MCP",
    category: "Design",
    description: "Read Figma frames, design tokens, and components",
    transport: "http",
    command: "",
    args: [],
    url: "https://mcp.figma.com/mcp",
    envKeys: [],
  },
  {
    id: "notion-mcp",
    name: "Notion MCP",
    category: "Docs & Notes",
    description: "Search pages, briefs, and production trackers in Notion",
    transport: "http",
    command: "",
    args: [],
    url: "https://mcp.notion.com/mcp",
    envKeys: [],
  },
  {
    id: "uvx-fetch",
    name: "Fetch Web MCP (uvx)",
    category: "Web & Research",
    description: "Fetch and convert web pages to Markdown via uvx",
    transport: "stdio",
    command: "uvx",
    args: ["mcp-server-fetch"],
    url: "",
    envKeys: [],
  },
];

function safeParseJson<T>(raw: unknown, fallback: T): T {
  try {
    if (typeof raw === "string" && raw.trim()) return JSON.parse(raw) as T;
  } catch {}
  return fallback;
}

function maskRecordSecrets(rec: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec)) {
    const val = String(v || "");
    if (/(key|token|secret|auth|pass|bearer)/i.test(k) && val.length > 6) {
      out[k] = `${val.slice(0, 4)}••••${val.slice(-3)}`;
    } else {
      out[k] = val;
    }
  }
  return out;
}

function rowToServer(row: SqlRow, maskSecrets = true): McpServerRecord {
  const env = safeParseJson<Record<string, string>>(row.env_json, {});
  const headers = safeParseJson<Record<string, string>>(row.headers_json, {});
  return {
    id: String(row.id),
    name: String(row.name),
    transport: String(row.transport) === "http" ? "http" : "stdio",
    command: String(row.command || ""),
    args: safeParseJson<string[]>(row.args_json, []),
    url: String(row.url || ""),
    env: maskSecrets ? maskRecordSecrets(env) : env,
    headers: maskSecrets ? maskRecordSecrets(headers) : headers,
    cwd: String(row.cwd || ""),
    source: String(row.source || "arkos"),
    enabled: Boolean(row.enabled),
    status: String(row.status || "configured"),
    tools: safeParseJson<McpToolDef[]>(row.tools_json, []),
    lastError: String(row.last_error || ""),
    lastCheckedAt: row.last_checked_at ? String(row.last_checked_at) : null,
    createdAt: String(row.created_at || ""),
  };
}

// Parse Codex's ~/.codex/config.toml [mcp_servers.<name>] blocks cleanly without needing an external TOML dep
function parseCodexTomlMcpServers(tomlText: string): Array<{ name: string; transport: "stdio" | "http"; command: string; args: string[]; url: string; env: Record<string, string> }> {
  const map = new Map<string, { name: string; transport: "stdio" | "http"; command: string; args: string[]; url: string; env: Record<string, string> }>();
  let currentName: string | null = null;
  let inEnv = false;

  for (const rawLine of tomlText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const secMatch = line.match(/^\[mcp_servers\.([a-zA-Z0-9_-]+)(\.env)?\]$/);
    if (secMatch) {
      currentName = secMatch[1];
      inEnv = Boolean(secMatch[2]);
      if (!map.has(currentName)) {
        map.set(currentName, { name: currentName, transport: "stdio", command: "", args: [], url: "", env: {} });
      }
      continue;
    }
    if (line.startsWith("[")) {
      currentName = null;
      inEnv = false;
      continue;
    }
    if (!currentName) continue;
    const rec = map.get(currentName)!;
    const kv = line.match(/^([a-zA-Z0-9_.-]+)\s*=\s*(.+)$/);
    if (!kv) continue;
    const key = kv[1];
    const val = kv[2].trim();

    const unquote = (s: string) => {
      if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
        return s.slice(1, -1).replace(/\\\\/g, "\\");
      }
      return s;
    };

    if (inEnv) {
      rec.env[key] = unquote(val);
    } else if (key === "command") {
      rec.command = unquote(val);
      rec.transport = "stdio";
    } else if (key === "url") {
      rec.url = unquote(val);
      rec.transport = "http";
    } else if (key === "args" && val.startsWith("[")) {
      try {
        const jsonLike = val.replace(/'([^']*)'/g, '"$1"');
        const arr = JSON.parse(jsonLike) as unknown[];
        rec.args = arr.map(String);
      } catch {
        const matches = [...val.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
        rec.args = matches;
      }
    }
  }
  return [...map.values()].filter((s) => s.command || s.url);
}

// Read-only import from ~/.claude.json and ~/.codex/config.toml (never modifies user's original CLI configs!)
export function syncLocalCliMcpConfigs(): { imported: number; total: number } {
  const home = os.homedir();
  const discovered: Array<{
    name: string;
    transport: "stdio" | "http";
    command: string;
    args: string[];
    url: string;
    env: Record<string, string>;
    headers: Record<string, string>;
    source: string;
  }> = [];

  // 1. ~/.claude.json
  const claudeJsonPath = path.join(home, ".claude.json");
  if (fs.existsSync(claudeJsonPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(claudeJsonPath, "utf-8")) as {
        mcpServers?: Record<string, Record<string, unknown>>;
      };
      for (const [name, cfg] of Object.entries(parsed.mcpServers || {})) {
        const url = typeof cfg.url === "string" ? cfg.url : "";
        const command = typeof cfg.command === "string" ? cfg.command : "";
        const transport: "stdio" | "http" = url || cfg.type === "http" || cfg.type === "sse" ? "http" : "stdio";
        const args = Array.isArray(cfg.args) ? cfg.args.map(String) : [];
        const env = (cfg.env && typeof cfg.env === "object" ? cfg.env : {}) as Record<string, string>;
        const headers = (cfg.headers && typeof cfg.headers === "object" ? cfg.headers : {}) as Record<string, string>;
        if (command || url) {
          discovered.push({ name, transport, command, args, url, env, headers, source: "claude-cli" });
        }
      }
    } catch {}
  }

  // 2. ~/.codex/config.toml
  const codexTomlPath = path.join(home, ".codex", "config.toml");
  if (fs.existsSync(codexTomlPath)) {
    try {
      const parsed = parseCodexTomlMcpServers(fs.readFileSync(codexTomlPath, "utf-8"));
      for (const s of parsed) {
        if (!discovered.some((d) => d.name.toLowerCase() === s.name.toLowerCase())) {
          discovered.push({ ...s, headers: {}, source: "codex-cli" });
        }
      }
    } catch {}
  }

  let imported = 0;
  const now = new Date().toISOString();
  for (const item of discovered) {
    const existing = db.prepare(`SELECT id FROM mcp_servers WHERE LOWER(name) = LOWER(?)`).get(item.name) as { id: string } | undefined;
    if (!existing) {
      db.prepare(
        `INSERT INTO mcp_servers (id, name, transport, command, args_json, url, env_json, headers_json, cwd, source, enabled, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, 1, 'ready', ?)`
      ).run(
        `mcp-${item.name.toLowerCase().replace(/[^a-z0-9-]+/g, "-")}-${uuid().slice(0, 4)}`,
        item.name,
        item.transport,
        item.command,
        JSON.stringify(item.args),
        item.url,
        JSON.stringify(item.env),
        JSON.stringify(item.headers),
        item.source,
        now
      );
      imported += 1;
    }
  }

  const total = (db.prepare(`SELECT COUNT(*) AS c FROM mcp_servers`).get() as { c: number }).c;
  return { imported, total };
}

let syncedOnce = false;
export function listMcpServers(): McpServerRecord[] {
  if (!syncedOnce) {
    syncedOnce = true;
    try { syncLocalCliMcpConfigs(); } catch {}
  }
  const rows = db.prepare(`SELECT * FROM mcp_servers ORDER BY enabled DESC, source ASC, name ASC`).all() as SqlRow[];
  return rows.map((r) => rowToServer(r, true));
}

export function upsertMcpServer(input: {
  id?: string;
  name: string;
  transport: "stdio" | "http";
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  headers?: Record<string, string>;
  cwd?: string;
  enabled?: boolean;
}): McpServerRecord {
  const now = new Date().toISOString();
  const id = input.id || `mcp-${uuid().slice(0, 8)}`;
  const existing = db.prepare(`SELECT * FROM mcp_servers WHERE id = ?`).get(id) as SqlRow | undefined;

  if (existing) {
    const oldEnv = safeParseJson<Record<string, string>>(existing.env_json, {});
    const oldHeaders = safeParseJson<Record<string, string>>(existing.headers_json, {});
    const mergedEnv = input.env ? { ...oldEnv, ...input.env } : oldEnv;
    const mergedHeaders = input.headers ? { ...oldHeaders, ...input.headers } : oldHeaders;
    db.prepare(
      `UPDATE mcp_servers
       SET name = ?, transport = ?, command = ?, args_json = ?, url = ?, env_json = ?, headers_json = ?, cwd = ?, enabled = ?
       WHERE id = ?`
    ).run(
      input.name ?? existing.name,
      input.transport ?? existing.transport,
      input.command ?? existing.command,
      input.args ? JSON.stringify(input.args) : existing.args_json,
      input.url ?? existing.url,
      JSON.stringify(mergedEnv),
      JSON.stringify(mergedHeaders),
      input.cwd ?? existing.cwd,
      input.enabled !== undefined ? (input.enabled ? 1 : 0) : existing.enabled,
      id
    );
  } else {
    db.prepare(
      `INSERT INTO mcp_servers (id, name, transport, command, args_json, url, env_json, headers_json, cwd, source, enabled, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'arkos', ?, 'configured', ?)`
    ).run(
      id,
      String(input.name || "Custom MCP"),
      input.transport === "http" ? "http" : "stdio",
      String(input.command || ""),
      JSON.stringify(Array.isArray(input.args) ? input.args : []),
      String(input.url || ""),
      JSON.stringify(input.env || {}),
      JSON.stringify(input.headers || {}),
      String(input.cwd || ""),
      input.enabled === false ? 0 : 1,
      now
    );
  }

  return rowToServer(db.prepare(`SELECT * FROM mcp_servers WHERE id = ?`).get(id) as SqlRow, true);
}

// Writes ArkOS's built-in Orchestrator MCP + enabled ArkOS-native MCP servers to an isolated runtime config JSON passed to `claude --mcp-config`
export function exportRuntimeMcpConfigFile(ctx?: { threadId?: string; projectId?: string }): string | null {
  const rows = db.prepare(`SELECT * FROM mcp_servers WHERE enabled = 1 AND source = 'arkos'`).all() as SqlRow[];
  const mcpServers: Record<string, unknown> = {};

  const orchestratorJs = path.join(APP_ROOT, "server", "dist", "providers", "orchestratorMcp.js");
  if (fs.existsSync(orchestratorJs)) {
    mcpServers["arkos-orchestrator"] = {
      command: process.execPath,
      args: [orchestratorJs],
      env: {
        ARKOS_API_BASE: `http://127.0.0.1:${PORT}`,
        ...AS_NODE,
        ...(ctx?.threadId ? { ARKOS_PARENT_THREAD_ID: ctx.threadId } : {}),
        ...(ctx?.projectId ? { ARKOS_PROJECT_ID: ctx.projectId } : {}),
      },
    };
  }

  for (const r of rows) {
    const rec = rowToServer(r, false);
    if (rec.transport === "http" && rec.url) {
      mcpServers[rec.name] = {
        type: "http",
        url: rec.url,
        ...(Object.keys(rec.headers).length ? { headers: rec.headers } : {}),
      };
    } else if (rec.command) {
      mcpServers[rec.name] = {
        command: rec.command,
        args: rec.args,
        ...(Object.keys(rec.env).length ? { env: rec.env } : {}),
      };
    }
  }
  if (Object.keys(mcpServers).length === 0) return null;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const outPath = path.join(DATA_DIR, "runtime-mcp-config.json");
  fs.writeFileSync(outPath, JSON.stringify({ mcpServers }, null, 2), "utf-8");
  return outPath;
}

// Real JSON-RPC 2.0 Stdio MCP Session Helper (initialize -> tools/list -> optional tools/call)
async function runStdioMcpRpc(
  rec: McpServerRecord,
  toolCall?: { name: string; arguments: Record<string, unknown> },
  timeoutMs = 15_000
): Promise<{ ok: boolean; serverInfo?: Record<string, unknown>; tools: McpToolDef[]; callResult?: unknown; error?: string }> {
  const cmd =
    process.platform === "win32" && /^(npx|npm|uvx|pnpm|yarn)$/i.test(rec.command)
      ? `${rec.command}.cmd`
      : rec.command;

  const isWinCmd = process.platform === "win32" && /\.(cmd|bat)$/i.test(cmd);

  return await new Promise((resolve) => {
    let settled = false;
    const finish = (res: { ok: boolean; serverInfo?: Record<string, unknown>; tools: McpToolDef[]; callResult?: unknown; error?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { proc.kill(); } catch {}
      resolve(res);
    };

    const proc = spawn(cmd, rec.args, {
      cwd: rec.cwd && fs.existsSync(rec.cwd) ? rec.cwd : DATA_DIR,
      env: { ...process.env, ...rec.env },
      shell: isWinCmd,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    let buf = "";
    let stderrBuf = "";
    let serverInfo: Record<string, unknown> | undefined;
    let tools: McpToolDef[] = [];

    const timer = setTimeout(() => {
      finish({
        ok: false,
        tools,
        error: `Timed out waiting for MCP stdio response after ${timeoutMs / 1000}s.${stderrBuf ? ` stderr: ${stderrBuf.slice(0, 260)}` : ""}`,
      });
    }, timeoutMs);

    const sendJson = (payload: unknown) => {
      try {
        proc.stdin.write(JSON.stringify(payload) + "\n");
      } catch {}
    };

    const handleRpcMessage = (msg: Record<string, unknown>) => {
      if (msg.id === 1) {
        if (msg.error) {
          finish({ ok: false, tools: [], error: JSON.stringify(msg.error) });
          return;
        }
        const res = (msg.result || {}) as Record<string, unknown>;
        serverInfo = (res.serverInfo as Record<string, unknown>) || undefined;
        sendJson({ jsonrpc: "2.0", method: "notifications/initialized" });
        if (toolCall) {
          sendJson({
            jsonrpc: "2.0",
            id: 3,
            method: "tools/call",
            params: { name: toolCall.name, arguments: toolCall.arguments || {} },
          });
        } else {
          sendJson({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
        }
      } else if (msg.id === 2) {
        const res = (msg.result || {}) as { tools?: McpToolDef[] };
        tools = Array.isArray(res.tools) ? res.tools : [];
        finish({ ok: true, serverInfo, tools });
      } else if (msg.id === 3) {
        if (msg.error) {
          finish({ ok: false, serverInfo, tools, error: JSON.stringify(msg.error) });
        } else {
          finish({ ok: true, serverInfo, tools, callResult: msg.result });
        }
      }
    };

    const drainBuffer = () => {
      // Support both LSP Content-Length framing and newline-delimited JSON-RPC
      while (buf.length > 0) {
        if (buf.startsWith("Content-Length:")) {
          const headerEnd = buf.indexOf("\r\n\r\n");
          if (headerEnd === -1) return;
          const lenMatch = buf.slice(0, headerEnd).match(/Content-Length:\s*(\d+)/i);
          const len = lenMatch ? Number(lenMatch[1]) : 0;
          const bodyStart = headerEnd + 4;
          if (buf.length < bodyStart + len) return;
          const body = buf.slice(bodyStart, bodyStart + len);
          buf = buf.slice(bodyStart + len);
          try { handleRpcMessage(JSON.parse(body)); } catch {}
        } else {
          const nl = buf.indexOf("\n");
          if (nl === -1) return;
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line.startsWith("{")) {
            try { handleRpcMessage(JSON.parse(line)); } catch {}
          }
        }
      }
    };

    proc.stdout.on("data", (d: Buffer) => {
      buf += d.toString("utf-8");
      drainBuffer();
    });
    proc.stderr.on("data", (d: Buffer) => {
      stderrBuf += d.toString("utf-8");
    });
    proc.on("error", (err) => {
      finish({ ok: false, tools: [], error: `Spawn failed (${cmd}): ${err.message}` });
    });
    proc.on("exit", (code) => {
      if (!settled) {
        finish({
          ok: false,
          tools,
          error: `MCP process exited early (code ${code ?? 0}). ${stderrBuf.slice(0, 300)}`,
        });
      }
    });

    sendJson({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "ArkOS", version: "1.0.0" },
      },
    });
  });
}

// Real Streamable HTTP / SSE MCP JSON-RPC Helper
async function runHttpMcpRpc(
  rec: McpServerRecord,
  toolCall?: { name: string; arguments: Record<string, unknown> }
): Promise<{ ok: boolean; serverInfo?: Record<string, unknown>; tools: McpToolDef[]; callResult?: unknown; error?: string }> {
  const parseResponsePayload = async (resp: Response): Promise<Record<string, unknown>> => {
    const ct = resp.headers.get("content-type") || "";
    const text = await resp.text();
    if (ct.includes("text/event-stream") || text.includes("\ndata:")) {
      const dataLines = text
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .filter((l) => l.startsWith("{"));
      const last = dataLines[dataLines.length - 1];
      return last ? (JSON.parse(last) as Record<string, unknown>) : {};
    }
    return text.trim().startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : {};
  };

  try {
    const baseHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...rec.headers,
    };

    const initResp = await fetch(rec.url, {
      method: "POST",
      headers: baseHeaders,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "ArkOS", version: "1.0.0" },
        },
      }),
    });

    if (initResp.status === 401 || initResp.status === 403) {
      return {
        ok: false,
        tools: [],
        error: `HTTP ${initResp.status} Auth Required — add Bearer Authorization header or authenticate via Claude/Codex OAuth.`,
      };
    }
    if (!initResp.ok) {
      return { ok: false, tools: [], error: `HTTP ${initResp.status} ${initResp.statusText}` };
    }

    const sessionId = initResp.headers.get("mcp-session-id");
    const initJson = await parseResponsePayload(initResp);
    const serverInfo = ((initJson.result as Record<string, unknown>)?.serverInfo as Record<string, unknown>) || undefined;

    const reqHeaders = sessionId ? { ...baseHeaders, "Mcp-Session-Id": sessionId } : baseHeaders;
    const nextResp = await fetch(rec.url, {
      method: "POST",
      headers: reqHeaders,
      body: JSON.stringify(
        toolCall
          ? { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: toolCall.name, arguments: toolCall.arguments || {} } }
          : { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }
      ),
    });

    if (!nextResp.ok) {
      return { ok: false, serverInfo, tools: [], error: `HTTP ${nextResp.status} on ${toolCall ? "tools/call" : "tools/list"}` };
    }
    const nextJson = await parseResponsePayload(nextResp);
    if (nextJson.error) {
      return { ok: false, serverInfo, tools: [], error: JSON.stringify(nextJson.error) };
    }
    if (toolCall) {
      return { ok: true, serverInfo, tools: [], callResult: nextJson.result };
    }
    const tools = Array.isArray((nextJson.result as { tools?: McpToolDef[] })?.tools)
      ? ((nextJson.result as { tools: McpToolDef[] }).tools)
      : [];
    return { ok: true, serverInfo, tools };
  } catch (err) {
    return { ok: false, tools: [], error: err instanceof Error ? err.message : String(err) };
  }
}

export async function inspectMcpServer(id: string): Promise<{
  ok: boolean;
  latencyMs: number;
  serverInfo?: Record<string, unknown>;
  tools: McpToolDef[];
  error?: string;
  server: McpServerRecord;
}> {
  const row = db.prepare(`SELECT * FROM mcp_servers WHERE id = ?`).get(id) as SqlRow | undefined;
  if (!row) throw new Error("MCP server not found");
  const rec = rowToServer(row, false);
  const start = Date.now();

  const res = rec.transport === "http" ? await runHttpMcpRpc(rec) : await runStdioMcpRpc(rec);
  const latencyMs = Date.now() - start;
  const now = new Date().toISOString();

  db.prepare(`UPDATE mcp_servers SET status = ?, tools_json = ?, last_error = ?, last_checked_at = ? WHERE id = ?`).run(
    res.ok ? "connected" : "error",
    JSON.stringify(res.tools || []),
    res.error || "",
    now,
    id
  );

  return {
    ok: res.ok,
    latencyMs,
    serverInfo: res.serverInfo,
    tools: res.tools || [],
    error: res.error,
    server: rowToServer(db.prepare(`SELECT * FROM mcp_servers WHERE id = ?`).get(id) as SqlRow, true),
  };
}

export async function executeMcpServerTool(
  id: string,
  toolName: string,
  args: Record<string, unknown> = {}
): Promise<{ ok: boolean; latencyMs: number; result?: unknown; error?: string }> {
  const row = db.prepare(`SELECT * FROM mcp_servers WHERE id = ?`).get(id) as SqlRow | undefined;
  if (!row) throw new Error("MCP server not found");
  const rec = rowToServer(row, false);
  const start = Date.now();
  const res = rec.transport === "http"
    ? await runHttpMcpRpc(rec, { name: toolName, arguments: args })
    : await runStdioMcpRpc(rec, { name: toolName, arguments: args }, 30_000);
  return {
    ok: res.ok,
    latencyMs: Date.now() - start,
    result: res.callResult,
    error: res.error,
  };
}
