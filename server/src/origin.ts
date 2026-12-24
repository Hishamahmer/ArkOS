import { isIP } from "node:net";

const bare = (name: string) => name.replace(/^\[|\]$/g, "").toLowerCase();
const loopback = (name: string) => ["localhost", "127.0.0.1", "::1"].includes(bare(name));
const extra = (process.env.ARKOS_PUBLIC_HOST || "").toLowerCase();

/** The address this server was called by: this PC, or its number on the home network (a paired phone). A name that merely points here is refused. */
export function ownHost(host: string | undefined): boolean {
  let name: string;
  try { name = new URL("http://" + (host || "")).hostname; } catch { return false; }
  return loopback(name) || isIP(bare(name)) !== 0 || (!!extra && name === extra);
}
/** Browsers always say which page a request comes from. Only ArkOS's own pages may talk to this server; programs on this PC send no origin. */
export function ownOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true;
  let from: URL;
  try { from = new URL(origin); } catch { return false; }
  return loopback(from.hostname) || (from.host === host && ownHost(host));
}
