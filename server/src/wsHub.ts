import type { Server as HttpServer } from "node:http";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import { WebSocketServer, WebSocket } from "ws";
import { WORKSPACES_DIR } from "./config.js";
import { ownHost, ownOrigin } from "./origin.js";

interface TermSession {
  id: string;
  cwd: string;
  proc: ChildProcessWithoutNullStreams;
  history: string[];
  clients: Set<WebSocket>;
}

const clients = new Set<WebSocket>();
const terminals = new Map<string, TermSession>();

export function broadcast(event: string, payload: unknown): void {
  const msg = JSON.stringify({ event, payload, ts: Date.now() });
  for (const ws of clients) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(msg);
      } catch {}
    }
  }
}

function getOrCreateTerminal(termId: string, cwdInput: string, ws: WebSocket): TermSession {
  const existing = terminals.get(termId);
  if (existing && !existing.proc.killed) {
    existing.clients.add(ws);
    if (existing.history.length > 0 && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ event: "terminal.data", payload: { termId, data: existing.history.join("") } }));
    }
    return existing;
  }

  const cwd = cwdInput && fs.existsSync(cwdInput) ? cwdInput : WORKSPACES_DIR;
  const isWin = process.platform === "win32";
  const shell = isWin ? "powershell.exe" : process.env.SHELL || "/bin/bash";
  const args = isWin ? ["-NoLogo", "-NoProfile"] : [];

  const proc = spawn(shell, args, {
    cwd,
    env: { ...process.env, TERM: "xterm-256color" },
    stdio: "pipe",
  });

  const session: TermSession = {
    id: termId,
    cwd,
    proc,
    history: [],
    clients: new Set([ws]),
  };
  terminals.set(termId, session);

  const pushOutput = (chunk: Buffer) => {
    const text = chunk.toString("utf-8");
    session.history.push(text);
    if (session.history.length > 400) session.history.shift();
    const packet = JSON.stringify({ event: "terminal.data", payload: { termId, data: text } });
    for (const c of session.clients) {
      if (c.readyState === WebSocket.OPEN) {
        try { c.send(packet); } catch {}
      }
    }
  };

  proc.stdout.on("data", pushOutput);
  proc.stderr.on("data", pushOutput);
  proc.on("exit", (code) => {
    pushOutput(Buffer.from(`\r\n[Process exited with code ${code ?? 0}]\r\n`));
    terminals.delete(termId);
  });

  pushOutput(Buffer.from(`ArkOS Terminal · ${cwd}\r\n`));
  return session;
}

export function attachWebSocketServer(httpServer: HttpServer): WebSocketServer {
  // This socket can open a terminal, so only ArkOS's own pages may connect. Browsers don't stop other sites by themselves.
  const wss = new WebSocketServer({
    server: httpServer, path: "/ws",
    verifyClient: ({ origin, req }: { origin?: string; req: import("node:http").IncomingMessage }) => ownHost(req.headers.host) && ownOrigin(origin, req.headers.host),
  });

  wss.on("connection", (ws) => {
    clients.add(ws);
    ws.send(JSON.stringify({ event: "server.connected", payload: { status: "ok", ts: Date.now() } }));

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString("utf-8")) as { type?: string; termId?: string; cwd?: string; data?: string };
        if (msg.type === "terminal.open" && msg.termId) {
          getOrCreateTerminal(msg.termId, msg.cwd || WORKSPACES_DIR, ws);
        } else if (msg.type === "terminal.input" && msg.termId && typeof msg.data === "string") {
          const s = terminals.get(msg.termId);
          if (s && !s.proc.killed) {
            s.proc.stdin.write(msg.data);
          }
        } else if (msg.type === "terminal.close" && msg.termId) {
          const s = terminals.get(msg.termId);
          if (s) {
            try { s.proc.kill(); } catch {}
            terminals.delete(msg.termId);
          }
        }
      } catch {}
    });

    ws.on("close", () => {
      clients.delete(ws);
      for (const s of terminals.values()) {
        s.clients.delete(ws);
      }
    });
  });

  return wss;
}

export function shutdownTerminals(): void {
  for (const s of terminals.values()) {
    try { s.proc.kill(); } catch {}
  }
  terminals.clear();
}
