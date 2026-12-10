#!/usr/bin/env node
/**
 * ArkOS Native Orchestrator MCP Server (stdio JSON-RPC 2.0)
 * -------------------------------------------------------------
 * Automatically attached to Claude Code CLI & Codex CLI runs so agents can:
 *   1. delegate_to_agent      -> consult or hand off work to Codex, Claude, Gemini, or Ollama
 *   2. spawn_parallel_agents  -> run multiple CLI agents in parallel and compare outputs
 *   3. read_recent_cli_sessions -> inspect recent local Claude & Codex sessions (last N days)
 *   4. list_review_comments   -> fetch unresolved timestamped V2 Video Review comments
 */

import readline from "node:readline";

const API_BASE = (process.env.ARKOS_API_BASE || "http://127.0.0.1:4780").replace(/\/$/, "");
const PARENT_THREAD_ID = process.env.ARKOS_PARENT_THREAD_ID || "";
const PROJECT_ID = process.env.ARKOS_PROJECT_ID || "";

const TOOLS = [
  {
    name: "delegate_to_agent",
    description:
      "Delegate a sub-task or ask a second opinion from another subscribed local CLI agent (claude, codex, gemini, or ollama). Creates a linked child thread visible in ArkOS's Lineage panel and returns the agent's full response.",
    inputSchema: {
      type: "object",
      properties: {
        provider: {
          type: "string",
          enum: ["claude", "codex", "gemini", "ollama"],
          description: "Target CLI agent provider to consult.",
        },
        prompt: {
          type: "string",
          description: "Clear prompt/question/task for the target agent.",
        },
        title: {
          type: "string",
          description: "Short display title for the sub-agent thread in Lineage.",
        },
        model: {
          type: "string",
          description: "Optional model override (e.g. opus, sonnet, gpt-5.3-codex, qwen4:35b-a3b).",
        },
      },
      required: ["provider", "prompt"],
    },
  },
  {
    name: "spawn_parallel_agents",
    description:
      "Run 2 or more local CLI agents in parallel (e.g., Claude + Codex + Ollama) on separate or identical creative/coding prompts and return all responses side by side.",
    inputSchema: {
      type: "object",
      properties: {
        tasks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              provider: { type: "string", enum: ["claude", "codex", "gemini", "ollama"] },
              prompt: { type: "string" },
              title: { type: "string" },
              model: { type: "string" },
            },
            required: ["provider", "prompt"],
          },
        },
      },
      required: ["tasks"],
    },
  },
  {
    name: "read_recent_cli_sessions",
    description:
      "Inspect recent local session summaries from Claude Code and OpenAI Codex across the last N days to build daily digests, priority lists, or cross-tool context.",
    inputSchema: {
      type: "object",
      properties: {
        provider: { type: "string", enum: ["all", "claude", "codex"], default: "all" },
        days: { type: "number", default: 3 },
        limit: { type: "number", default: 15 },
      },
    },
  },
  {
    name: "list_review_comments",
    description:
      "Read all open timestamped V2 Video Review comments left by the user on rendered video clips inside the current ArkOS project.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Optional project ID (defaults to active project)." },
      },
    },
  },
];

function send(obj: unknown): void {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

async function handleToolCall(name: string, args: Record<string, unknown>): Promise<unknown> {
  if (name === "delegate_to_agent") {
    const resp = await fetch(`${API_BASE}/api/orchestrator/delegate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        parent_thread_id: PARENT_THREAD_ID || undefined,
        project_id: PROJECT_ID || undefined,
        provider: args.provider,
        prompt: args.prompt,
        title: args.title || `Consult ${String(args.provider)}`,
        model: args.model,
      }),
    });
    const data = await resp.json();
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], isError: !resp.ok };
  }

  if (name === "spawn_parallel_agents") {
    const tasks = Array.isArray(args.tasks) ? args.tasks : [];
    const resp = await fetch(`${API_BASE}/api/orchestrator/parallel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        parent_thread_id: PARENT_THREAD_ID || undefined,
        project_id: PROJECT_ID || undefined,
        tasks,
      }),
    });
    const data = await resp.json();
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], isError: !resp.ok };
  }

  if (name === "read_recent_cli_sessions") {
    const qs = new URLSearchParams({
      provider: String(args.provider || "all"),
      days: String(args.days || 3),
      limit: String(args.limit || 15),
    });
    const resp = await fetch(`${API_BASE}/api/orchestrator/recent-sessions?${qs.toString()}`);
    const data = await resp.json();
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], isError: !resp.ok };
  }

  if (name === "list_review_comments") {
    const pid = String(args.project_id || PROJECT_ID || "");
    const resp = await fetch(`${API_BASE}/api/video-review/all-comments?projectId=${encodeURIComponent(pid)}`);
    const data = await resp.json();
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], isError: !resp.ok };
  }

  return { content: [{ type: "text", text: `Unknown tool: ${name}` }], isError: true };
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed.startsWith("{")) return;
  let req: { id?: string | number; method?: string; params?: Record<string, unknown> };
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const { id, method, params = {} } = req;
  if (method === "initialize") {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "arkos-orchestrator", version: "1.0.0" },
      },
    });
    return;
  }
  if (method === "notifications/initialized") return;

  if (method === "tools/list") {
    send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    return;
  }

  if (method === "tools/call") {
    try {
      const result = await handleToolCall(String(params.name || ""), (params.arguments as Record<string, unknown>) || {});
      send({ jsonrpc: "2.0", id, result });
    } catch (err) {
      send({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: `Error: ${err instanceof Error ? err.message : String(err)}` }], isError: true },
      });
    }
    return;
  }

  if (id !== undefined) {
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
});
