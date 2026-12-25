import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, ChevronRight, Gauge, Search, Star } from "lucide-react";
import type { CliRuntimeInfo, ModelItem, Thread } from "../types";

const providers: Record<string, string> = {
  "antigravity-cli": "Antigravity CLI (agy)", "claude-cli": "Claude Code CLI",
  "codex-cli": "Codex CLI", auto: "Automatic",
};
const tabs: Record<string, string> = {
  all: "All", "antigravity-cli": "agy", "claude-cli": "Claude Code", "codex-cli": "Codex", auto: "Auto",
};
export const providerLabel = (id: string) => providers[id] || id;
export const levelLabel = (level: string) => level === "xhigh" ? "Extra high"
  : level === "default" ? "Default" : level.charAt(0).toUpperCase() + level.slice(1);

type Choice = {
  id: string; name: string; icon?: string; provider: string; levels: string[];
  defaultLevel?: string; unavailable?: boolean;
};
type Selection = { model: string; provider: string; effort: string };
export type AgentMessage = Selection & {
  retryOf?:string;
  production?: import("./ProductionCard").ProductionDraft;
  content: string; privateChat: boolean; runtimeMode: string; steer?: boolean;
  attachments: Array<{ name: string; path?: string; url?: string; mime?: string }>;
};
const key = (item: Choice) => item.provider + "/" + item.id;
/** The small, quick models: good pictures, but weak lettering and movement in a film. The server has the same list (studio/makers.ts). */
const isLight = (id: string) => /luna|haiku|\b(?:mini|nano|lite)\b/i.test(id);
/** Strong enough for whole films without using a plan up in one evening. The first one that is there becomes the default. */
const STARTERS = [/^claude-opus-5-6$/, /^claude-sonnet-5-6$/, /^gpt-.*-sol$/];
const starter = (options: Choice[]) => STARTERS.map(name => options.filter(o => name.test(o.id)).sort((a, b) => b.id.localeCompare(a.id, "en", { numeric: true }))[0]).find(Boolean);
function loadPreferences(): Record<string,string> {
  try {
    const saved = JSON.parse(localStorage.getItem("arkos.agent.choices") || "{}");
    if (saved && typeof saved === "object") return saved;
  } catch { /* Private sessions may have no storage. */ }
  return {};
}

/** `alone`: no assistant is signed in and no key was added, so none of the names in the list can answer. */
export function useAgentModels(models: ModelItem[], runtimes: CliRuntimeInfo[], settings: Record<string,unknown>, thread: Thread | null, alone = false) {
  const [prefs, setPrefs] = useState(loadPreferences);
  const [pick, setPick] = useState<(Selection & {scope:string}) | null>(null);
  const scope = thread?.id || "home";
  // A previous chat must not override the saved model when starting a fresh chat.
  useLayoutEffect(() => { setPick(prev => prev?.scope === scope ? prev : null); }, [scope]);
  const options = useMemo(() => {
    const chat = models.filter(m => m.modality === "chat");
    const byId = new Map(chat.map(m => [m.id, m]));
    const cli: Choice[] = [];
    for (const runtime of runtimes) {
      if (!runtime.installed) continue;
      for (const option of runtime.modelOptions || []) {
        const match = byId.get(option.id);
        const icon = match?.icon || (runtime.id === "codex" ? "/icons/tiles/chatgpt.svg" : "/icons/antigravity.svg");
        cli.push({ ...option, name: match?.name || option.name, icon, provider: runtime.id + "-cli" });
      }
    }
    cli.sort((a,b) => (byId.get(a.id)?.rank ?? 9999) - (byId.get(b.id)?.rank ?? 9999));
    const automatic: Choice[] = chat.map(({id,name,icon}) => ({id,name,icon,provider:"auto",levels:[]}));
    return [...cli, ...automatic];
  }, [models, runtimes]);
  const change = pick?.scope === scope ? pick : undefined;
  const configured = String(settings.defaultModel || "claude-opus-5-6");
  // The built-in default moved from Sonnet 4.6 to the current Opus. A model the person picked themselves stays picked.
  const hasSaved = (prefs.base === configured || prefs.base === "claude-sonnet-4-6") && prefs.preferApi === String(!!settings.preferApiOverCli);
  // "Codex default" stands in the list only until Codex has said which models it has. After its first answer the same choice has a real name.
  const real = (id?: string | false) => id !== "codex-default" || options.some(o => o.id === id) ? id
    : (starter(options.filter(o => o.provider === "codex-cli")) || options.find(o => o.provider === "codex-cli"))?.id || id;
  const picked = real(change?.model || thread?.model || (hasSaved && prefs.model));
  // Nobody has picked one yet: take an assistant that is signed in on this PC, so that the first message works.
  const ready = runtimes.filter(r => r.installed && r.authenticated).map(r => r.id + "-cli");
  const signedIn = options.filter(o => ready.includes(o.provider));
  const first = !picked && !settings.preferApiOverCli && !signedIn.some(o => o.id === configured) ? starter(signedIn) || signedIn[0] : undefined;
  const model = picked || first?.id || configured;
  const matching = options.filter(m => m.id === model).sort((a, b) => Number(ready.includes(b.provider)) - Number(ready.includes(a.provider)));
  // Older chats stored "auto" even when a CLI was used. Recover that route
  // only for pre-picker turns, keeping explicit Automatic selections intact.
  const legacy = thread?.provider === "auto" && thread.effort !== "default" && !settings.preferApiOverCli;
  const previous = matching.find(m => m.provider === thread?.cli_provider);
  const restored = legacy ? (previous || matching[0])?.provider : thread?.provider;
  const provider = change?.provider || (restored && providers[restored] ? restored : "")
    || (!thread && hasSaved && prefs.provider) || (settings.preferApiOverCli ? "auto" : "");
  const current: Choice = matching.find(m => m.provider === provider) || (!provider && matching[0]) || {
    id: model, name: matching[0]?.name || model, provider: provider || "auto", levels: [], unavailable:true,
  };
  const preferred = (option: Choice) => [
    prefs[key(option)], String(settings.defaultEffort || ""), option.defaultLevel, "medium",
  ].find(e => !!e && option.levels.includes(e)) || option.levels[0] || "default";
  const requested = change?.effort || thread?.effort || "";
  const effort = current.levels.includes(requested) ? requested : preferred(current);
  const selection = {model:current.id, provider:current.provider, effort};
  function choose(option: Choice, level = preferred(option)) {
    if (option.unavailable || (option.levels.length && !option.levels.includes(level))) return;
    setPick({scope, model: option.id, provider: option.provider, effort: level});
    const saved = {...prefs, [key(option)]:level, model:option.id, provider:option.provider, base:configured,
      preferApi:String(!!settings.preferApiOverCli)};
    setPrefs(saved);
    try { localStorage.setItem("arkos.agent.choices", JSON.stringify(saved)); } catch { /* Keep in memory. */ }
  }
  // The list of models takes a moment after the start. Until then nothing can be said about what is missing.
  return {current, options, selection, choose, preferred, alone, loading: !models.length};
}
export type AgentModels = ReturnType<typeof useAgentModels>;

const hints: Record<string, string> = {
  none: "No extra reasoning", minimal: "Very short requests", low: "Quick edits and simple questions",
  medium: "Everyday requests", high: "Planning and multi-step tasks", xhigh: "Complex work with more checks",
  max: "Extended reasoning", ultra: "Longer, intensive tasks", persistent: "Sustained reasoning",
};

export function AgentPicker({agent, favorites, favorite, browse, onOpen}:{
  agent: AgentModels; favorites: string[]; favorite:(id:string)=>void;
  browse:()=>void; onOpen:()=>void;
}) {
  const {current, options, selection, choose, preferred, alone, loading} = agent;
  const [panel, setPanel] = useState<"model"|"effort"|null>(null);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const model = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const active = model;
  function toggle(target:"model"|"effort") {
    setFilter("all"); setQuery("");
    onOpen();
    setPanel(panel === target ? null : target);
  }
  function close() { setPanel(null); active.current?.focus({preventScroll:true}); }
  useLayoutEffect(() => {
    const anchor = active.current, box = popup.current;
    if (!panel || !anchor || !box) return;
    function position() {
      const a = anchor!.getBoundingClientRect();
      const above = a.top - 54, below = innerHeight - a.bottom - 16;
      const up = below < 340 && above > below;
      Object.assign(box!.style, {
        left: Math.max(8, Math.min(innerWidth - box!.offsetWidth - 8, a.right - box!.offsetWidth)) + "px",
        top: up ? "auto" : a.bottom + 6 + "px",
        bottom: up ? innerHeight - a.top + 6 + "px" : "auto",
        maxHeight: Math.min(panel === "effort" ? 460 : 440, up ? above : below) + "px",
      });
    }
    position();
    (box.querySelector<HTMLElement>('input,button[aria-pressed="true"]') || box).focus({preventScroll:true});
    const dismiss = (event:Event) => {
      const el=event.target as Node;
      if (!box.contains(el) && !model.current?.contains(el)) setPanel(null);
    };
    const escape = (e:KeyboardEvent) => {
      if(e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setPanel(null); anchor.focus({preventScroll:true}); }
    };
    const scroll = (e:Event) => { if (!box.contains(e.target as Node)) position(); };
    window.addEventListener("resize",position);
    document.addEventListener("scroll",scroll,true);
    document.addEventListener("pointerdown",dismiss,true);
    document.addEventListener("focusin",dismiss);
    document.addEventListener("keydown",escape,true);
    return () => {
      window.removeEventListener("resize",position);
      document.removeEventListener("scroll",scroll,true);
      document.removeEventListener("pointerdown",dismiss,true);
      document.removeEventListener("focusin",dismiss);
      document.removeEventListener("keydown",escape,true);
    };
  }, [panel,active]);

  const trigger = loading ? "Loading models" : alone ? "No AI connected" : current.unavailable ? (options.length ? "Choose model" : "Connect a model") : current.name;
  const levelText = levelLabel(selection.effort);
  const adjustable = !!current.levels.length;
  const route = providerLabel(current.provider);
  const picker = () => {
    const direct = new Set(options.filter(o=>o.provider!=="auto").map(o=>o.id));
    const rows = options.filter(o => (filter === "all" ? o.provider !== "auto" || !direct.has(o.id) || key(o) === key(current) : o.provider === filter)
      && [o.name,o.id,providerLabel(o.provider)].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
      .sort((a,b)=> Number(key(b)===key(current))-Number(key(a)===key(current))
        || Number(favorites.includes(b.id))-Number(favorites.includes(a.id)));
    return <>
      <label className="agent-find">
        <Search size={15} /><input value={query} placeholder="Find a model" aria-label="Find a model"
          onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
            if(e.key==="Enter" && rows[0]){e.preventDefault();choose(rows[0]);close();}
            if(e.key==="ArrowDown"){e.preventDefault();popup.current?.querySelector<HTMLButtonElement>(".agent-pick")?.focus();}
          }}/>
      </label>
      <div className="agent-tabs" role="group" aria-label="Filter by connection">
        {Object.entries(tabs).map(([id,label])=>
          <button key={id} aria-pressed={filter===id} title={providerLabel(id)} onClick={()=>setFilter(id)}>{label}</button>)}
      </div>
      <div className="agent-list" key={filter+query} onKeyDown={e=>{
        if(!["ArrowDown","ArrowUp"].includes(e.key)) return;
        e.preventDefault();
        const choices = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>(".agent-pick"));
        const idx = choices.indexOf(document.activeElement as HTMLButtonElement);
        const next = idx + (e.key==="ArrowDown"?1:-1);
        if(next<0) popup.current?.querySelector("input")?.focus();
        else choices[next]?.focus();
      }}>
        {!rows.length && <p>{query ? "No matching models" : "No models here yet. Connect an account in Apps & Models."}</p>}
        {rows.map(o=>{
          const selected=key(o)===key(current);
          const fav=favorites.includes(o.id);
          const effort=levelLabel(selected?selection.effort:preferred(o));
          return <div className="agent-row" key={key(o)} data-selected={selected}>
            <button className="agent-pick" aria-pressed={selected} onClick={()=>{choose(o);close();}}>
              <img src={o.icon} alt="" />
              <span><strong>{o.name}</strong><small>{providerLabel(o.provider)}{isLight(o.id) && " · light: for stills, not films"}</small></span>
              <small>{effort}</small>
              {selected && <Check size={15} />}
            </button>
            <button className="agent-star" aria-label={(fav?"Unfavorite ":"Favorite ")+o.name}
              aria-pressed={fav} onClick={()=>favorite(o.id)}><Star size={14} fill={fav?"currentColor":"none"}/></button>
          </div>;
        })}
      </div>
      {adjustable && <button type="button" className="agent-more" onClick={()=>toggle("effort")}>
        <span className="inline-flex items-center gap-2"><Gauge size={15}/>Thinking effort</span>
        <span className="inline-flex items-center gap-1">{levelText}<ChevronRight size={14}/></span>
      </button>}
      <button className="agent-more" onClick={()=>{close();browse();}}>Apps &amp; Models <ChevronRight size={14}/></button>
    </>;
  };
  return <div className="agent-selector">
    <button className="agent-trigger" ref={model} aria-label={"Choose model, "+trigger+", "+route}
        aria-expanded={panel==="model"} aria-haspopup="dialog" title={trigger+" · "+route} onClick={()=>toggle("model")}>
      {current.icon && !alone && !loading && <img src={current.icon} alt=""/>}
      <span><strong>{trigger}</strong></span>
      <ChevronDown size={14}/>
    </button>
    {panel && createPortal(<div className={"agent-flyout agent-"+panel} tabIndex={-1} ref={popup}
      role="dialog" aria-label={panel==="model"?"Choose a model":"Reasoning effort"}>
      {panel==="model" ? picker() : <>
        <button className="agent-more" onClick={()=>toggle("model")}>Back to models</button>
        <div className="agent-caption"><strong>Thinking effort</strong><small>{current.name} · {route}</small></div>
        <div className="agent-list">
          {current.levels.map(e=><button key={e} aria-pressed={e===selection.effort} aria-label={levelLabel(e)}
            className="agent-pick" onClick={()=>{choose(current,e);close();}}>
            <span><strong>{levelLabel(e)}</strong><small>{hints[e]}</small></span>
            {e===selection.effort && <Check size={16}/>}
          </button>)}
        </div>
      </>}
    </div>,document.body)}
  </div>;
}
