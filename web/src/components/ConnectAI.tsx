import { useEffect, useRef, useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { api } from "../api";
import type { CliRuntimeInfo } from "../types";

/** The assistants ArkOS can set up by itself, in the words of the plan a person already has. */
const MAKERS = [
  { id: "codex", plan: "ChatGPT", program: "Codex", by: "OpenAI", needs: "a paid ChatGPT plan", icon: "/icons/tiles/chatgpt.svg",
    does: "Builds the films and makes the pictures in them." },
  { id: "claude", plan: "Claude", program: "Claude Code", by: "Anthropic", needs: "Claude Pro or Max", icon: "/icons/providers/claude.svg",
    does: "Builds the films. Connect ChatGPT too if you want pictures made." },
] as const;
type Id = (typeof MAKERS)[number]["id"];

/** Can somebody do the work? "checking" while Antigravity, which answers slowly, has not said yet whether it is signed in. */
export function assistants(runtimes: CliRuntimeInfo[]): "ready" | "checking" | "none" {
  const able = runtimes.filter(r => ["claude", "codex", "antigravity"].includes(r.id) && r.installed);
  return able.some(r => r.authenticated) ? "ready" : able.some(r => r.id === "antigravity" && /^checking/i.test(r.authSummary)) ? "checking" : "none";
}

const reason = (err: unknown) => {
  const text = err instanceof Error ? err.message : String(err);
  try { return String(JSON.parse(text).error || text); } catch { return text; }
};

/** True once both are there: then this panel has nothing left to offer. */
export const allConnected = (runtimes: CliRuntimeInfo[]) => MAKERS.every(m => runtimes.some(r => r.id === m.id && r.installed && r.authenticated));

/** The first thing on a new PC: get the AI that does the work, sign in, done. One window of the maker's own installer, no terminal knowledge needed. */
export function ConnectAI({ runtimes, onReady, onOther }: { runtimes: CliRuntimeInfo[]; onReady: (name: string) => Promise<void> | void; onOther?: () => void }) {
  const [waiting, setWaiting] = useState<Id | null>(null);
  const [step, setStep] = useState<"install" | "sign-in" | "checking">("install");
  const [problem, setProblem] = useState("");
  const looking = useRef(false);
  const state = (id: Id) => runtimes.find(r => r.id === id);

  async function look(id: Id) {
    if (looking.current) return;
    looking.current = true;
    try {
      const { runtimes: now } = await api.get<{ runtimes: CliRuntimeInfo[] }>("/api/cli/runtimes?refresh=1");
      const own = now.find(r => r.id === id);
      if (own?.installed && !own.authenticated) setStep(s => s === "install" ? "sign-in" : s);
      if (!own?.installed || !own.authenticated) {
        const { problem: said } = await api.get<{ problem: string | null }>("/api/cli/connect/" + id);
        if (said) { setWaiting(null); setProblem(said); }
        return;
      }
      // Signed in is not yet "it works": a plan can be missing or used up. One short question tells, and Codex learns its list of models from it.
      setStep("checking");
      const test = await api.post<{ ok: boolean; status: string }>("/api/cli/test/" + id);
      const maker = MAKERS.find(m => m.id === id)!;
      setWaiting(null);
      if (!test.ok) { setProblem(`${maker.plan} is signed in, but it did not answer: ${test.status}`); return; }
      await onReady(maker.plan);
    } catch (err) {
      setWaiting(null);
      setProblem(reason(err));
    } finally { looking.current = false; }
  }
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => void look(waiting), 5000);
    return () => window.clearInterval(timer);
  }, [waiting]);

  async function start(id: Id) {
    setProblem("");
    setStep(state(id)?.installed ? "sign-in" : "install");
    setWaiting(id);
    try {
      const made = await api.post<{ step: "install" | "sign-in" }>("/api/cli/connect/" + id);
      setStep(s => s === "checking" ? s : made.step);
    } catch (err) { setWaiting(null); setProblem(reason(err)); }
  }

  return <section className="ow-setup" aria-label="Connect an AI">
    <header>
      {assistants(runtimes) === "ready" ? <>
        <h2>Connect another AI</h2>
        <p>ArkOS can use both: one builds the film while the other makes pictures for it.</p>
      </> : <>
        <h2>First, connect the AI that does the work</h2>
        <p>ArkOS plans, directs and checks. An AI you already have makes the films, on your own plan. This is needed once.</p>
      </>}
    </header>
    <div>
      {MAKERS.map(m => {
        const own = state(m.id), busy = waiting === m.id;
        return <article key={m.id} data-busy={busy || undefined}>
          <img src={m.icon} alt="" />
          <div>
            <strong>{m.plan}</strong>
            <p>{m.does}</p>
            <small>{own?.installed && own.authenticated ? "Connected" : `Works with ${m.needs}, through ${m.by}'s ${m.program}.`}</small>
          </div>
          {own?.installed && own.authenticated ? <span><Check size={16} /> Ready</span>
            : <button type="button" disabled={!!waiting} onClick={() => void start(m.id)}>
              {busy ? <><LoaderCircle size={15} className="animate-spin" /> {step === "checking" ? "Trying it" : "Waiting"}</> : own?.installed ? "Sign in" : "Connect"}
            </button>}
        </article>;
      })}
    </div>
    <footer aria-live="polite">
      {problem ? <p data-problem>{problem}</p>
        : waiting ? <p>{step === "checking" ? "Signed in. ArkOS asks it one short question to be sure that it works."
          : step === "install" ? `A window has opened and gets ${MAKERS.find(m => m.id === waiting)!.program}. After that your browser asks you to sign in. ArkOS notices by itself.`
          : "Sign in in the browser window that opened. ArkOS notices by itself."} <button type="button" onClick={() => setWaiting(null)}>Stop waiting</button></p>
        : <p>ArkOS never sees your password. {onOther && <button type="button" onClick={onOther}>I use something else</button>}</p>}
    </footer>
  </section>;
}
