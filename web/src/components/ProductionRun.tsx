import {useEffect, useState} from "react";
import {ChatMedia, projectFile, type FileRef, type Scope} from "./ChatMedia";
import {api} from "../api";
import "./production-run.css";

export type Run = {
  id: string; threadId: string; title: string; folder: string; label: string; tool?: string; since: string; startedAt: string; round: number; rounds: number;
  stage: "make" | "render" | "review" | "repair" | "done" | "waiting" | "stopped" | "failed";
  sheet?: {file: string; what: string; at: string};
  wait?: {who: string; until: string};
  outputs: Array<{job: number; file: string; ok: boolean; match: number | null; open: string[]; compare?: string; sheets: string[]; verdict?: string; versions?: Array<{n: number; file: string; now: boolean}>}>;
  log: Array<{at: string; text: string}>;
};
const STEPS = [["make", "Make"], ["render", "Render and measure"], ["review", "Review"], ["repair", "Repair"]] as const;
export const running = (run?: Run) => !!run && STEPS.some(([id]) => id === run.stage);

/** How the chat's production is going. The server announces every change; a slow look now and then covers a lost connection. */
export function useProductionRun(threadId: string | undefined, sending: boolean) {
  const [run, setRun] = useState<Run>();
  useEffect(() => setRun(undefined), [threadId]);
  useEffect(() => {
    if (!threadId) return;
    let live = true;
    const load = () => void api.get<{progress: Run | null}>(`/api/threads/${threadId}/production`)
      .then(r => { if (live) setRun(r.progress ?? undefined); }).catch(() => {});
    const hear = (e: Event) => { const p = (e as CustomEvent<Run>).detail; if (p?.threadId === threadId) setRun({...p}); };
    load();
    window.addEventListener("arkos:production", hear);
    const timer = sending ? window.setInterval(load, 20_000) : undefined;
    return () => { live = false; window.removeEventListener("arkos:production", hear); window.clearInterval(timer); };
  }, [threadId, sending]);
  return run;
}

function minutes(from: string) {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(from)) / 1000));
  return s < 60 ? "less than a minute" : `${Math.floor(s / 60)} min`;
}
function clock(iso: string) {
  const at = new Date(iso), time = at.toLocaleTimeString([], {hour: "numeric", minute: "2-digit"});
  return at.toDateString() === new Date().toDateString() ? "at " + time : "tomorrow at " + time;
}
function files(scope: Scope, run: Run, list: Array<{file: string; name: string; at?: string}>): FileRef[] {
  return list.flatMap(x => {
    const ref = projectFile({project: scope.project, root: scope.root}, run.folder + "/" + x.file);
    return ref ? [{...ref, name: x.name, url: ref.url + (x.at ? "&v=" + Date.parse(x.at) : "")}] : [];
  });
}

/** While ArkOS works: the step, the time so far and the newest sheet of the film. */
export function ProductionProgress({run, scope}: {run: Run; scope: Scope}) {
  const [, tick] = useState(0);
  useEffect(() => { const t = window.setInterval(() => tick(n => n + 1), 15_000); return () => window.clearInterval(t); }, []);
  const at = STEPS.findIndex(([id]) => id === run.stage);
  const sheet = run.sheet ? files(scope, run, [{file: run.sheet.file, name: run.sheet.what, at: run.sheet.at}]) : [];
  return <section className="run" aria-label="Progress">
    <ol className="run-steps">{STEPS.map(([id, name], i) => <li key={id} data-now={i === at} data-done={i < at || run.round > 0 && i !== at} aria-current={i === at ? "step" : undefined}>{name}</li>)}</ol>
    <p className="run-time">{minutes(run.startedAt)} so far{run.round > 0 && ` · repair round ${run.round} of ${run.rounds}`}</p>
    {run.wait && <p className="run-wait" role="status"><strong>{run.wait.who} has reached its limit. It resets {clock(run.wait.until)}.</strong> Keep ArkOS open and it goes on by itself then. To go on now, press Stop, choose another assistant below and press Resume.</p>}
    {sheet.length > 0 && <div className="run-sheet"><ChatMedia files={sheet}/></div>}
    {run.log.length > 1 && <details><summary>What has been done</summary>
      <ul>{run.log.slice(-40).map((l, i) => <li key={i}><time>{new Date(l.at).toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"})}</time>{l.text}</li>)}</ul>
    </details>}
  </section>;
}

/** Under a finished film: the versions before it, the sheets it was judged on and the film beside its reference. */
export function ProductionSheets({run, scope, onTake}: {run: Run; scope: Scope; onTake?: (message: string) => void}) {
  const many = run.outputs.length > 1;
  const list = run.outputs.flatMap(o => [
    ...(o.compare ? [{file: o.compare, name: (many ? `Output ${o.job}, ` : "") + "beside the reference"}] : []),
    ...o.sheets.filter(s => s !== o.file).map(s => ({file: s, name: (many ? `Output ${o.job}, ` : "") + (/cuts/.test(s) ? "around every cut" : /beside/.test(s) ? "stills beside the reference" : "a frame every half second")})),
  ]);
  const refs = files(scope, run, list);
  const others = run.outputs.flatMap(o => (o.versions ?? []).filter(v => !v.now).map(v => ({...v, of: many ? ` of output ${o.job}` : ""})));
  return <>
    {others.length > 0 && <details className="run run-end"><summary>{others.length === 1 ? "The other version" : `${others.length} other versions`}</summary>
      <p className="run-hint">ArkOS kept them with their source. Taking one is instant and needs no assistant.</p>
      <ul className="run-versions">{others.map(v => <li key={v.of + v.n}>
        <ChatMedia files={files(scope, run, [{file: v.file, name: `Version ${v.n}${v.of}`}])}/>
        {onTake && <button type="button" onClick={() => onTake(`Take version ${v.n}${v.of}`)}>Take version {v.n}{v.of}</button>}
      </li>)}</ul>
    </details>}
    {refs.length > 0 && <details className="run run-end"><summary>Sheets and side by side</summary><ChatMedia files={refs}/></details>}
  </>;
}
