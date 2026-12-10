async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: init?.body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => res.statusText);
    throw new Error(txt || `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export const api = {
  get: <T>(url: string) => req<T>(url),
  post: <T>(url: string, body?: unknown) => req<T>(url, { method: "POST", body: body !== undefined ? JSON.stringify(body) : undefined }),
  put: <T>(url: string, body?: unknown) => req<T>(url, { method: "PUT", body: body !== undefined ? JSON.stringify(body) : undefined }),
  patch: <T>(url: string, body?: unknown) => req<T>(url, { method: "PATCH", body: body !== undefined ? JSON.stringify(body) : undefined }),
  del: <T>(url: string) => req<T>(url, { method: "DELETE" }),
  upload: <T>(url: string, formData: FormData) => req<T>(url, { method: "POST", body: formData }),
};

export function createArkWebSocket(onMessage: (event: string, payload: unknown) => void): WebSocket {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
  ws.onmessage = (ev) => {
    try {
      const parsed = JSON.parse(String(ev.data)) as { event?: string; payload?: unknown };
      if (parsed.event) onMessage(parsed.event, parsed.payload);
    } catch {}
  };
  return ws;
}
