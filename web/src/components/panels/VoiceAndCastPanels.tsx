import { useEffect, useState } from "react";
import { AtSign, Mic, Plus, Save, Sparkles, Star, Trash2, Users, Volume2 } from "lucide-react";
import type { CastMember, VoiceClone, VoiceProduction } from "../../types";
import { api } from "../../api";

export function VoicePanel({ projectId, onNotify }: { projectId: string | null; onNotify: (msg: string) => void }) {
  const [prods, setProds] = useState<VoiceProduction[]>([]);
  const [voices, setVoices] = useState<VoiceClone[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [tab, setTab] = useState<"script" | "voices" | "takes" | "lexicon">("script");
  const [generating, setGenerating] = useState(false);

  const load = async () => {
    const [pRes, vRes] = await Promise.all([
      api.get<{ productions: VoiceProduction[] }>(projectId ? `/api/voice/productions?projectId=${projectId}` : "/api/voice/productions"),
      api.get<{ voices: VoiceClone[] }>("/api/voices"),
    ]);
    setProds(pRes.productions);
    setVoices(vRes.voices);
    if (!activeId && pRes.productions[0]) setActiveId(pRes.productions[0].id);
  };

  useEffect(() => {
    void load();
  }, [projectId]);

  const active = prods.find((p) => p.id === activeId) || prods[0] || null;
  const script: Array<{ id: string; speaker: string; text: string; pauseMs: number; style: string }> = (() => {
    try { return JSON.parse(active?.script_json || "[]"); } catch { return []; }
  })();
  const lexicon: Array<{ id: string; term: string; pronunciation: string }> = (() => {
    try { return JSON.parse(active?.lexicon_json || "[]"); } catch { return []; }
  })();
  const takes: Array<{ id: string; voice_id: string; style_preset: string; url: string; provider: string; text: string; created_at: string }> = (() => {
    try { return JSON.parse(active?.takes_json || "[]"); } catch { return []; }
  })();

  const saveProd = async (patch: Record<string, unknown>) => {
    if (!active) return;
    const res = await api.put<{ production: VoiceProduction }>(`/api/voice/productions/${active.id}`, patch);
    setProds((p) => p.map((x) => (x.id === active.id ? res.production : x)));
  };

  const generateTake = async () => {
    if (!active) return;
    setGenerating(true);
    try {
      const res = await api.post<{ production: VoiceProduction }>(`/api/voice/productions/${active.id}/generate-take`, {
        voice_id: active.voice_id,
        style_preset: active.style_preset,
      });
      setProds((p) => p.map((x) => (x.id === active.id ? res.production : x)));
      setTab("takes");
      onNotify("Rendered new Voice Studio take with Voice-Fix!");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-[var(--surface)] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Mic className="size-4 text-[var(--accent)]" />
          <select value={active?.id || ""} onChange={(e) => setActiveId(e.target.value)} className="studio-input !py-1 !text-xs max-w-[160px]">
            {prods.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <button
            onClick={async () => {
              const res = await api.post<{ production: VoiceProduction }>("/api/voice/productions", { project_id: projectId, title: `Narration ${prods.length + 1}` });
              setProds((p) => [res.production, ...p]);
              setActiveId(res.production.id);
            }}
            className="studio-btn studio-btn-outline !p-1"
          >
            <Plus className="size-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          {(["script", "voices", "takes", "lexicon"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`studio-btn capitalize !px-2 !py-1 !text-[11px] ${tab === t ? "studio-btn-primary" : "studio-btn-ghost"}`}>
              {t}
            </button>
          ))}
        </div>
      </div>

      {active && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-[var(--surface-raised)] px-3 py-2">
          <select value={active.voice_id} onChange={(e) => void saveProd({ voice_id: e.target.value })} className="studio-input !py-1 !text-xs">
            {voices.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.accent})</option>)}
          </select>
          <select value={active.style_preset} onChange={(e) => void saveProd({ style_preset: e.target.value })} className="studio-input !py-1 !text-xs">
            <option value="clean">Voice-Fix Clean (-16 LUFS)</option>
            <option value="radio">Radio Bulletin</option>
            <option value="voicemail">Phone / Voicemail</option>
            <option value="cassette">Warm Cassette</option>
            <option value="intercom">Intercom</option>
            <option value="vinyl">Vintage Vinyl</option>
          </select>
          <button onClick={() => void generateTake()} disabled={generating} className="studio-btn studio-btn-primary ml-auto !py-1 !text-[11.5px]">
            <Sparkles className="size-3.5" /> {generating ? "Rendering…" : "Render Take"}
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {tab === "script" && active && (
          <>
            {script.map((line, idx) => (
              <div key={line.id} className="rounded-xl border bg-[var(--surface)] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <input
                    value={line.speaker}
                    onChange={(e) => {
                      const next = script.map((l, i) => (i === idx ? { ...l, speaker: e.target.value } : l));
                      void saveProd({ script: next });
                    }}
                    className="studio-input w-28 !py-0.5 !text-[11px] font-semibold"
                  />
                  <span className="font-mono-code text-[10.5px] text-[var(--text-muted)]">Pause {line.pauseMs}ms</span>
                </div>
                <textarea
                  rows={2}
                  value={line.text}
                  onChange={(e) => {
                    const next = script.map((l, i) => (i === idx ? { ...l, text: e.target.value } : l));
                    void saveProd({ script: next });
                  }}
                  className="studio-input w-full resize-none !text-xs"
                />
              </div>
            ))}
            <button
              onClick={() => void saveProd({ script: [...script, { id: `vl-${Date.now()}`, speaker: "Narrator", text: "New narration line…", pauseMs: 250, style: "clean" }] })}
              className="studio-btn studio-btn-outline w-full"
            >
              <Plus className="size-3.5" /> Add Script Line
            </button>
          </>
        )}

        {tab === "voices" && (
          <div className="space-y-2">
            {voices.map((v) => (
              <div key={v.id} className="flex items-center justify-between rounded-xl border bg-[var(--surface)] p-2.5">
                <div>
                  <div className="font-semibold flex items-center gap-1.5">
                    <Volume2 className="size-3.5 text-[var(--accent)]" /> {v.name}
                    <span className="rounded bg-[var(--secondary)] px-1.5 py-0.5 text-[10px] font-normal">{v.accent}</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">{v.style}</div>
                </div>
                <button
                  onClick={async () => {
                    await api.patch(`/api/voices/${v.id}`, { favorite: !v.favorite });
                    void load();
                  }}
                  className={v.favorite ? "text-amber-400" : "text-[var(--text-muted)]"}
                >
                  <Star className={`size-4 ${v.favorite ? "fill-current" : ""}`} />
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === "takes" && (
          <div className="space-y-2.5">
            {takes.length === 0 && <div className="py-10 text-center text-[var(--text-muted)]">Click "Render Take" above to generate a studio audio take.</div>}
            {takes.map((t) => (
              <div key={t.id} className="rounded-xl border bg-[var(--surface)] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{t.voice_id} · <span className="text-[var(--accent)]">{t.style_preset}</span></span>
                  <span className="font-mono-code text-[10px] text-[var(--text-muted)]">{t.provider}</span>
                </div>
                <audio src={t.url} controls className="w-full h-8" />
                <div className="text-[11px] text-[var(--text-muted)] truncate">{t.text}</div>
              </div>
            ))}
          </div>
        )}

        {tab === "lexicon" && active && (
          <div className="space-y-2">
            {lexicon.map((lx, idx) => (
              <div key={lx.id} className="flex items-center gap-2">
                <input value={lx.term} onChange={(e) => void saveProd({ lexicon: lexicon.map((x, i) => (i === idx ? { ...x, term: e.target.value } : x)) })} className="studio-input flex-1 !py-1" placeholder="Word" />
                <input value={lx.pronunciation} onChange={(e) => void saveProd({ lexicon: lexicon.map((x, i) => (i === idx ? { ...x, pronunciation: e.target.value } : x)) })} className="studio-input flex-1 !py-1" placeholder="Pronunciation" />
              </div>
            ))}
            <button onClick={() => void saveProd({ lexicon: [...lexicon, { id: `lx-${Date.now()}`, term: "", pronunciation: "" }] })} className="studio-btn studio-btn-outline w-full">
              <Plus className="size-3.5" /> Add Pronunciation Rule
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function CastPanel({
  projectId,
  cast,
  onReload,
  onInsertMention,
}: {
  projectId: string | null;
  cast: CastMember[];
  onReload: () => void;
  onInsertMention: (mention: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState("Presenter");
  const [traits, setTraits] = useState("");

  const createMember = async () => {
    if (!name.trim()) return;
    await api.post("/api/cast", {
      project_id: projectId,
      name: name.trim(),
      role,
      prompt_traits: traits.trim(),
      accent: "#ec4899",
    });
    setName("");
    setTraits("");
    setCreating(false);
    onReload();
  };

  return (
    <div className="flex h-full flex-col overflow-hidden text-xs">
      <div className="flex items-center justify-between border-b bg-[var(--surface)] px-3 py-2">
        <span className="flex items-center gap-1.5 font-semibold">
          <Users className="size-4 text-[var(--accent)]" /> Project Cast ({cast.length})
        </span>
        <button onClick={() => setCreating((c) => !c)} className="studio-btn studio-btn-primary !py-1 !text-[11px]">
          <Plus className="size-3" /> Add Cast
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {creating && (
          <div className="rounded-xl border bg-[var(--surface-raised)] p-3 space-y-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (e.g. Alex Vance)" className="studio-input w-full" />
            <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role (Presenter / Mascot / Product)" className="studio-input w-full" />
            <textarea rows={2} value={traits} onChange={(e) => setTraits(e.target.value)} placeholder="Visual consistency traits (lighting, wardrobe, lens…)" className="studio-input w-full resize-none" />
            <button onClick={() => void createMember()} className="studio-btn studio-btn-primary w-full"><Save className="size-3" /> Save Cast Member</button>
          </div>
        )}

        {cast.map((m) => (
          <div key={m.id} className="rounded-xl border bg-[var(--surface)] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex size-8 items-center justify-center rounded-full font-bold text-white" style={{ background: m.accent }}>
                  {m.name.slice(0, 1)}
                </div>
                <div>
                  <div className="font-semibold">{m.name}</div>
                  <div className="font-mono-code text-[10.5px] text-[var(--accent)]">@{m.handle} · {m.role}</div>
                </div>
              </div>
              <div className="flex gap-1">
                <button onClick={() => onInsertMention(`@${m.handle} `)} title="Insert @mention in composer" className="studio-btn studio-btn-outline !px-2 !py-1 !text-[11px]">
                  <AtSign className="size-3" /> Use
                </button>
                <button onClick={async () => { await api.del(`/api/cast/${m.id}`); onReload(); }} className="studio-btn studio-btn-ghost !p-1 text-rose-400">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
            <p className="text-[11.5px] leading-relaxed text-[var(--text-muted)]">{m.prompt_traits || m.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
