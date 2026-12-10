import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { db } from "../db.js";

export interface UsageAnalyticsReport {
  rangeDays: number;
  totalApiEquivalentUsd: number;
  totalCacheSavingsUsd: number;
  processedTokens: number;
  cachedInputTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
  totalSessions: number;
  byProvider: Array<{
    provider: string;
    label: string;
    color: string;
    sessions: number;
    tokens: number;
    costUsd: number;
    sharePct: number;
  }>;
  dailySeries: Array<{
    date: string;
    totalUsd: number;
    byProvider: Record<string, number>;
  }>;
  byModel: Array<{
    model: string;
    provider: string;
    calls: number;
    tokens: number;
    costUsd: number;
    sharePct: number;
  }>;
}

interface RawRecord {
  ts: number;
  provider: string;
  model: string;
  sessionId: string;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
}

// Conservative API-equivalent per-1M token pricing to compare against flat subscriptions
function estimateUsd(model: string, input: number, cached: number, output: number): { cost: number; cacheSaved: number } {
  const m = model.toLowerCase();
  let inRate = 3.0;
  let outRate = 15.0;
  let cacheRate = 0.3;

  if (m.includes("opus") || m.includes("fable")) {
    inRate = 15.0;
    outRate = 75.0;
    cacheRate = 1.5;
  } else if (m.includes("haiku") || m.includes("mini") || m.includes("flash")) {
    inRate = 0.8;
    outRate = 4.0;
    cacheRate = 0.08;
  } else if (m.includes("gpt-5") || m.includes("gpt-6") || m.includes("codex") || m.includes("o3")) {
    inRate = 2.5;
    outRate = 10.0;
    cacheRate = 0.25;
  } else if (m.includes("gemini")) {
    inRate = 1.25;
    outRate = 5.0;
    cacheRate = 0.125;
  } else if (m.includes("ollama") || m.includes("qwen4")) {
    return { cost: 0, cacheSaved: 0 };
  }

  const cost = (input * inRate + cached * cacheRate + output * outRate) / 1_000_000;
  const cacheSaved = (cached * Math.max(0, inRate - cacheRate)) / 1_000_000;
  return { cost, cacheSaved };
}

function collectJsonlFiles(dir: string, cutoffMs: number, maxFiles = 260): string[] {
  const results: Array<{ file: string; mtime: number }> = [];
  const walk = (d: string, depth: number) => {
    if (depth > 4 || !fs.existsSync(d)) return;
    try {
      for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, ent.name);
        if (ent.isDirectory()) {
          walk(full, depth + 1);
        } else if (ent.name.endsWith(".jsonl")) {
          try {
            const st = fs.statSync(full);
            if (st.mtimeMs >= cutoffMs && st.size < 25 * 1024 * 1024) {
              results.push({ file: full, mtime: st.mtimeMs });
            }
          } catch {}
        }
      }
    } catch {}
  };
  walk(dir, 0);
  return results
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, maxFiles)
    .map((r) => r.file);
}

function scanClaudeLogs(cutoffMs: number): RawRecord[] {
  const out: RawRecord[] = [];
  const base = path.join(os.homedir(), ".claude", "projects");
  const files = collectJsonlFiles(base, cutoffMs, 180);
  for (const file of files) {
    const sid = path.basename(file, ".jsonl");
    try {
      const text = fs.readFileSync(file, "utf-8");
      for (const line of text.split(/\r?\n/)) {
        if (!line.includes('"usage"')) continue;
        try {
          const obj = JSON.parse(line) as {
            timestamp?: string;
            message?: { model?: string; usage?: Record<string, number> };
          };
          const u = obj.message?.usage;
          if (!u) continue;
          const ts = obj.timestamp ? Date.parse(obj.timestamp) : fs.statSync(file).mtimeMs;
          if (!Number.isFinite(ts) || ts < cutoffMs) continue;
          const inputTokens = Number(u.input_tokens || 0) + Number(u.cache_creation_input_tokens || 0);
          const cachedTokens = Number(u.cache_read_input_tokens || 0);
          const outputTokens = Number(u.output_tokens || 0);
          if (inputTokens + cachedTokens + outputTokens === 0) continue;
          out.push({
            ts,
            provider: "claude",
            model: String(obj.message?.model || "claude-sonnet"),
            sessionId: `claude:${sid}`,
            inputTokens,
            cachedTokens,
            outputTokens,
          });
        } catch {}
      }
    } catch {}
  }
  return out;
}

function scanCodexLogs(cutoffMs: number): RawRecord[] {
  const out: RawRecord[] = [];
  const base = path.join(os.homedir(), ".codex", "sessions");
  const files = collectJsonlFiles(base, cutoffMs, 120);
  for (const file of files) {
    const sid = path.basename(file, ".jsonl");
    let modelName = "codex-gpt";
    try {
      const text = fs.readFileSync(file, "utf-8");
      for (const line of text.split(/\r?\n/)) {
        if (line.includes('"model"')) {
          const mm = line.match(/"model"\s*:\s*"([^"]+)"/);
          if (mm && mm[1]) modelName = mm[1];
        }
        if (!line.includes("token_count") && !line.includes("input_tokens")) continue;
        try {
          const obj = JSON.parse(line) as Record<string, unknown>;
          const ts = typeof obj.timestamp === "string" ? Date.parse(obj.timestamp) : fs.statSync(file).mtimeMs;
          if (!Number.isFinite(ts) || ts < cutoffMs) continue;
          const payload = (obj.payload || obj) as Record<string, unknown>;
          const info = (payload.info || payload) as Record<string, unknown>;
          const last = (info.last_token_usage || info.total_token_usage || payload.usage) as Record<string, number> | undefined;
          if (!last) continue;
          const inputTokens = Number(last.input_tokens || 0);
          const cachedTokens = Number(last.cached_input_tokens || 0);
          const outputTokens = Number(last.output_tokens || 0);
          if (inputTokens + cachedTokens + outputTokens === 0) continue;
          out.push({
            ts,
            provider: "codex",
            model: modelName,
            sessionId: `codex:${sid}`,
            inputTokens: Math.max(0, inputTokens - cachedTokens),
            cachedTokens,
            outputTokens,
          });
        } catch {}
      }
    } catch {}
  }
  return out;
}

function scanArkOSDb(cutoffMs: number): RawRecord[] {
  const rows = db
    .prepare(`SELECT provider, model, thread_id, input_tokens, output_tokens, created_at FROM usage_events ORDER BY created_at DESC LIMIT 1000`)
    .all() as Array<Record<string, unknown>>;
  const out: RawRecord[] = [];
  for (const r of rows) {
    const ts = Date.parse(String(r.created_at || ""));
    if (!Number.isFinite(ts) || ts < cutoffMs) continue;
    const rawProv = String(r.provider || "arkos").toLowerCase();
    const provider = rawProv.includes("claude") || rawProv.includes("anthropic")
      ? "claude"
      : rawProv.includes("codex") || rawProv.includes("openai")
        ? "codex"
        : rawProv.includes("gemini") || rawProv.includes("google")
          ? "gemini"
          : rawProv.includes("ollama")
            ? "ollama"
            : "arkos";
    out.push({
      ts,
      provider,
      model: String(r.model || "unknown"),
      sessionId: `ark:${String(r.thread_id || "run")}`,
      inputTokens: Number(r.input_tokens || 0),
      cachedTokens: 0,
      outputTokens: Number(r.output_tokens || 0),
    });
  }
  return out;
}

const PROVIDER_META: Record<string, { label: string; color: string }> = {
  claude: { label: "Claude Code", color: "#d97706" },
  codex: { label: "OpenAI Codex", color: "#111113" },
  gemini: { label: "Google / Antigravity", color: "#2563eb" },
  ollama: { label: "Ollama Local", color: "#16a34a" },
  arkos: { label: "ArkOS Studio", color: "#7c3aed" },
};

export function getUsageAnalytics(rangeDays = 30): UsageAnalyticsReport {
  const days = Math.max(1, Math.min(90, rangeDays));
  const cutoffMs = Date.now() - days * 86400_000;
  const records = [...scanClaudeLogs(cutoffMs), ...scanCodexLogs(cutoffMs), ...scanArkOSDb(cutoffMs)];

  let totalApiEquivalentUsd = 0;
  let totalCacheSavingsUsd = 0;
  let uncachedInputTokens = 0;
  let cachedInputTokens = 0;
  let outputTokens = 0;

  const sessionsAll = new Set<string>();
  const provMap = new Map<string, { sessions: Set<string>; tokens: number; costUsd: number }>();
  const dayMap = new Map<string, { totalUsd: number; byProvider: Record<string, number> }>();
  const modelMap = new Map<string, { provider: string; calls: number; tokens: number; costUsd: number }>();

  // Pre-seed daily buckets so chart always has smooth continuous dates
  const bucketCount = Math.min(days, 30);
  for (let i = bucketCount - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
    dayMap.set(d, { totalUsd: 0, byProvider: {} });
  }

  for (const r of records) {
    const { cost, cacheSaved } = estimateUsd(r.model, r.inputTokens, r.cachedTokens, r.outputTokens);
    const totalToks = r.inputTokens + r.cachedTokens + r.outputTokens;
    totalApiEquivalentUsd += cost;
    totalCacheSavingsUsd += cacheSaved;
    uncachedInputTokens += r.inputTokens;
    cachedInputTokens += r.cachedTokens;
    outputTokens += r.outputTokens;
    sessionsAll.add(r.sessionId);

    const pv = provMap.get(r.provider) || { sessions: new Set<string>(), tokens: 0, costUsd: 0 };
    pv.sessions.add(r.sessionId);
    pv.tokens += totalToks;
    pv.costUsd += cost;
    provMap.set(r.provider, pv);

    const dayKey = new Date(r.ts).toISOString().slice(0, 10);
    const dm = dayMap.get(dayKey) || { totalUsd: 0, byProvider: {} };
    dm.totalUsd += cost;
    dm.byProvider[r.provider] = (dm.byProvider[r.provider] || 0) + cost;
    dayMap.set(dayKey, dm);

    const mk = `${r.provider}::${r.model}`;
    const mm = modelMap.get(mk) || { provider: r.provider, calls: 0, tokens: 0, costUsd: 0 };
    mm.calls += 1;
    mm.tokens += totalToks;
    mm.costUsd += cost;
    modelMap.set(mk, mm);
  }

  const byProvider = [...provMap.entries()]
    .map(([provider, v]) => ({
      provider,
      label: PROVIDER_META[provider]?.label || provider,
      color: PROVIDER_META[provider]?.color || "#6e6e73",
      sessions: v.sessions.size,
      tokens: v.tokens,
      costUsd: Number(v.costUsd.toFixed(2)),
      sharePct: totalApiEquivalentUsd > 0 ? Number(((v.costUsd / totalApiEquivalentUsd) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.costUsd - a.costUsd);

  const byModel = [...modelMap.entries()]
    .map(([mk, v]) => ({
      model: mk.split("::")[1] || mk,
      provider: v.provider,
      calls: v.calls,
      tokens: v.tokens,
      costUsd: Number(v.costUsd.toFixed(2)),
      sharePct: totalApiEquivalentUsd > 0 ? Number(((v.costUsd / totalApiEquivalentUsd) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.costUsd - a.costUsd)
    .slice(0, 20);

  const dailySeries = [...dayMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({
      date,
      totalUsd: Number(v.totalUsd.toFixed(2)),
      byProvider: Object.fromEntries(Object.entries(v.byProvider).map(([k, val]) => [k, Number(val.toFixed(2))])),
    }));

  return {
    rangeDays: days,
    totalApiEquivalentUsd: Number(totalApiEquivalentUsd.toFixed(2)),
    totalCacheSavingsUsd: Number(totalCacheSavingsUsd.toFixed(2)),
    processedTokens: uncachedInputTokens + cachedInputTokens + outputTokens,
    cachedInputTokens,
    uncachedInputTokens,
    outputTokens,
    totalSessions: sessionsAll.size,
    byProvider,
    dailySeries,
    byModel,
  };
}

// Read recent local CLI sessions (titles & brief excerpts, zero secrets) for cross-agent summary tools
export function scanRecentCliSessions(provider: "claude" | "codex" | "all" = "all", days = 3, limit = 15): Array<{
  provider: string;
  sessionId: string;
  updatedAt: string;
  cwd: string;
  excerpt: string;
}> {
  const cutoffMs = Date.now() - Math.max(1, Math.min(30, days)) * 86400_000;
  const results: Array<{ provider: string; sessionId: string; updatedAt: string; cwd: string; excerpt: string; mtime: number }> = [];

  if (provider === "all" || provider === "claude") {
    const files = collectJsonlFiles(path.join(os.homedir(), ".claude", "projects"), cutoffMs, 40);
    for (const file of files) {
      try {
        const st = fs.statSync(file);
        const lines = fs.readFileSync(file, "utf-8").split(/\r?\n/).slice(0, 60);
        let excerpt = "";
        let cwd = "";
        for (const l of lines) {
          if (!l.trim().startsWith("{")) continue;
          try {
            const o = JSON.parse(l) as Record<string, unknown>;
            if (typeof o.cwd === "string" && !cwd) cwd = o.cwd;
            const msg = o.message as { role?: string; content?: unknown } | undefined;
            if (msg?.role === "user" && !excerpt) {
              const raw = typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);
              if (raw && !raw.startsWith("<command-")) excerpt = raw.replace(/\s+/g, " ").slice(0, 200);
            }
          } catch {}
        }
        if (excerpt) {
          results.push({
            provider: "claude",
            sessionId: path.basename(file, ".jsonl"),
            updatedAt: new Date(st.mtimeMs).toISOString(),
            cwd,
            excerpt,
            mtime: st.mtimeMs,
          });
        }
      } catch {}
    }
  }

  if (provider === "all" || provider === "codex") {
    const files = collectJsonlFiles(path.join(os.homedir(), ".codex", "sessions"), cutoffMs, 40);
    for (const file of files) {
      try {
        const st = fs.statSync(file);
        const lines = fs.readFileSync(file, "utf-8").split(/\r?\n/).slice(0, 80);
        let excerpt = "";
        let cwd = "";
        for (const l of lines) {
          if (!l.trim().startsWith("{")) continue;
          try {
            const o = JSON.parse(l) as Record<string, unknown>;
            const payload = (o.payload || o) as Record<string, unknown>;
            if (typeof payload.cwd === "string" && !cwd) cwd = payload.cwd;
            if (payload.type === "message" && payload.role === "user" && !excerpt) {
              const content = payload.content as Array<{ text?: string }> | string | undefined;
              const raw = typeof content === "string" ? content : Array.isArray(content) ? content.map((c) => c.text || "").join(" ") : "";
              if (raw) excerpt = raw.replace(/\s+/g, " ").slice(0, 200);
            }
          } catch {}
        }
        if (excerpt) {
          results.push({
            provider: "codex",
            sessionId: path.basename(file, ".jsonl"),
            updatedAt: new Date(st.mtimeMs).toISOString(),
            cwd,
            excerpt,
            mtime: st.mtimeMs,
          });
        }
      } catch {}
    }
  }

  return results
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, limit)
    .map(({ mtime: _m, ...rest }) => rest);
}
