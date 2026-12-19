import { requestName } from "../components/requestName";
import { useEffect, useState } from "react";
import {
  BookOpen,
  Boxes,
  Check,
  LayoutGrid,
  Mic,
  Palette,
  Plus,
  Trash2,
} from "lucide-react";
import type { BrandKit, CanvasBoard, PageRoute, VoiceClone } from "../types";
import { api } from "../api";

export function LibraryPage({
  subRoute,
  onNavigate,
  brandKits,
  onReloadBrandKits,
  onOpenCanvasDock,
  onNotify,
}: {
  subRoute: PageRoute;
  onNavigate: (r: PageRoute) => void;
  brandKits: BrandKit[];
  onReloadBrandKits: () => void;
  onOpenCanvasDock: () => void;
  onNotify: (msg: string) => void;
}) {
  const [canvases, setCanvases] = useState<CanvasBoard[]>([]);
  const [voices, setVoices] = useState<VoiceClone[]>([]);
  const [elements, setElements] = useState<Array<{ id: string; name: string; kind: string; url: string }>>([]);
  const [widgets, setWidgets] = useState<Array<{ id: string; title: string; kind: string; code: string }>>([]);
  const [activeKitId, setActiveKitId] = useState<string | null>(brandKits[0]?.id || null);

  const [problem,setProblem]=useState("");
  const [busy,setBusy]=useState(false);
  const loadAll = async (signal?:AbortSignal) => {
    setProblem("");setBusy(true);
    try{
      if(subRoute==="library-canvases"){
        const r=await api.get<{canvases:CanvasBoard[]}>("/api/canvases");
        if(!signal?.aborted)setCanvases(r.canvases);
      }else if(subRoute==="library-voices"){
        const r=await api.get<{voices:VoiceClone[]}>("/api/voices");
        if(!signal?.aborted)setVoices(r.voices);
      }else if(subRoute==="library-elements"){
        const r=await api.get<{elements:typeof elements}>("/api/elements");
        if(!signal?.aborted)setElements(r.elements);
      }else if(subRoute==="library-widgets"){
        const r=await api.get<{widgets:typeof widgets}>("/api/widgets");
        if(!signal?.aborted)setWidgets(r.widgets);
      }
    }catch{if(!signal?.aborted)setProblem("Couldn’t load this collection.");}
    finally{if(!signal?.aborted)setBusy(false);}
  };
  useEffect(() => {
    const controller=new AbortController();
    void loadAll(controller.signal);
    return ()=>controller.abort();
  }, [subRoute]);

  const activeKit = brandKits.find((k) => k.id === activeKitId) || brandKits[0] || null;
  const kitColors: Array<{ name: string; hex: string; role: string }> = (() => {
    try { return JSON.parse(activeKit?.colors_json || "[]"); } catch { return []; }
  })();
  const kitFonts: { display?: string; body?: string; mono?: string } = (() => {
    try { return JSON.parse(activeKit?.fonts_json || "{}"); } catch { return {}; }
  })();

  const tabs: Array<{ route: PageRoute; label: string; Icon: typeof Palette }> = [
    { route: "library-brand-kits", label: "Brand guidelines", Icon: Palette },
    { route: "library-canvases", label: "Canvases", Icon: LayoutGrid },
    { route: "library-elements", label: "Elements", Icon: Boxes },
    { route: "library-voices", label: "Voices", Icon: Mic },
    { route: "library-widgets", label: "Widgets", Icon: BookOpen },
  ];

  return (
    <div className="desk-page library-page" aria-busy={busy}>
      <div className="desk-content space-y-6">
        <button type="button" className="studio-btn studio-btn-ghost" onClick={()=>onNavigate("screens")}>&larr; My library</button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-semibold tracking-tight text-[var(--text)]">Project resources</h1>
            <p className="text-[13px] text-[var(--text-muted)]">
              Manage shared guidelines, canvases, voices and design elements.
            </p>
          </div>
          <div className="desk-tabs w-full">
            {tabs.map((t) => (
              <button
                key={t.route} aria-pressed={subRoute===t.route}
                onClick={() => onNavigate(t.route)}
                className={`segmented-item inline-flex items-center gap-1.5 ${subRoute === t.route ? "segmented-item-active" : ""}`}
              >
                <t.Icon className="size-3.5" /> {t.label}
              </button>
            ))}
          </div>
        </div>

        {problem&&<div className="desk-empty" role="alert">{problem}<button className="studio-btn studio-btn-outline" onClick={()=>void loadAll()}>Retry</button></div>}
        {/* BRAND KITS */}
        {subRoute === "library-brand-kits" && (
          <div className="kit-editor">
            <div className="space-y-2">
              <button
                onClick={async () => {
                  const name = await requestName("New brand kit", "My Brand");
                  if (!name) return;
                  const res = await api.post<{ brandKit: BrandKit }>("/api/brand-kits", { name });
                  setActiveKitId(res.brandKit.id);
                  onReloadBrandKits();
                }}
                className="studio-btn studio-btn-primary w-full"
              >
                <Plus className="size-3.5" /> New Brand Kit
              </button>
              {brandKits.map((bk) => (
                <button
                  key={bk.id}
                  onClick={() => setActiveKitId(bk.id)}
                  className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs transition ${
                    activeKit?.id === bk.id ? "border-[var(--text)] bg-[var(--surface-raised)]" : "bg-[var(--surface)] hover:bg-[var(--surface-raised)]/60"
                  }`}
                >
                  <div>
                    <div className="font-semibold">{bk.name}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{bk.tagline || "Brand direction"}</div>
                  </div>
                  {Boolean(bk.selected) && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700">Active</span>
                  )}
                </button>
              ))}
            </div>

            {activeKit && (
              <div key={activeKit.id} className="library-kit space-y-6 text-[13px]">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">{activeKit.name}</h2>
                    <p className="text-[var(--text-muted)]">{activeKit.tagline}</p>
                  </div>
                  <button disabled={Boolean(activeKit.selected)}
                    onClick={async () => {
                      await api.put(`/api/brand-kits/${activeKit.id}`, { selected: true });
                      onNotify(`Set "${activeKit.name}" as active Brand Kit`);
                      onReloadBrandKits();
                    }}
                    className="studio-btn studio-btn-primary"
                  >
                    <Check className="size-3.5" /> {activeKit.selected?"Active brand":"Set active brand"}
                  </button>
                </div>

                <div>
                  <div className="mb-2 font-medium text-[var(--text-muted)]">Color Palette</div>
                  <div className="library-palette">
                    {kitColors.map((sw, idx) => (
                      <div key={idx} className="library-swatch">
                        <input
                          aria-label={sw.name+" color"} type="color"
                          value={sw.hex}
                          onChange={async (e) => {
                            const next = kitColors.map((c, i) => (i === idx ? { ...c, hex: e.target.value } : c));
                            await api.put(`/api/brand-kits/${activeKit.id}`, { colors: next });
                            onReloadBrandKits();
                          }}
                          className="h-12 w-full cursor-pointer rounded-lg border-0 bg-transparent"
                        />
                        <div className="mt-1 truncate font-medium">{sw.name}</div>
                        <div className="font-mono-code text-[10.5px] text-[var(--text-muted)]">{sw.hex}</div>
                      </div>
                    ))}
                    <button
                      onClick={async () => {
                        await api.put(`/api/brand-kits/${activeKit.id}`, { colors: [...kitColors, { name: "Accent", hex: "#2563eb", role: "accent" }] });
                        onReloadBrandKits();
                      }}
                      className="flex h-24 w-24 items-center justify-center rounded-xl border border-dashed text-[var(--text-muted)] hover:border-[var(--text)] hover:text-[var(--text)]"
                    >
                      <Plus className="size-5" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border bg-[var(--surface-raised)] p-3">
                    <div className="text-[11px] text-[var(--text-muted)]">Display Font</div>
                    <div className="mt-1 font-serif-display text-lg">{kitFonts.display || "Season Serif"}</div>
                  </div>
                  <div className="rounded-xl border bg-[var(--surface-raised)] p-3">
                    <div className="text-[11px] text-[var(--text-muted)]">Body Font</div>
                    <div className="mt-1 text-sm font-semibold">{kitFonts.body || "Optimo Plain"}</div>
                  </div>
                  <div className="rounded-xl border bg-[var(--surface-raised)] p-3">
                    <div className="text-[11px] text-[var(--text-muted)]">Mono Font</div>
                    <div className="mt-1 font-mono-code text-sm">{kitFonts.mono || "IBM Plex Mono"}</div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 font-medium text-[var(--text-muted)]">Motion Guidelines</div>
                    <textarea
                      rows={2}
                      aria-label="Motion guidelines" defaultValue={activeKit.motion_notes}
                      onBlur={(e) => void api.put(`/api/brand-kits/${activeKit.id}`, { motion_notes: e.target.value }).then(onReloadBrandKits)}
                      className="studio-input w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 font-medium text-[var(--text-muted)]">Voice &amp; Copy Tone</div>
                    <textarea
                      rows={2}
                      aria-label="Voice and copy tone" defaultValue={activeKit.voice_tone}
                      onBlur={(e) => void api.put(`/api/brand-kits/${activeKit.id}`, { voice_tone: e.target.value }).then(onReloadBrandKits)}
                      className="studio-input w-full"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* CANVASES */}
        {subRoute === "library-canvases" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {canvases.map((c) => (
              <div key={c.id} className="studio-card p-4 text-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{c.title}</span>
                  <span className="font-mono-code text-[10.5px] text-[var(--text-muted)]">rev {c.revision}</span>
                </div>
                <button onClick={onOpenCanvasDock} className="studio-btn studio-btn-primary w-full">Open in Canvas Studio</button>
              </div>
            ))}
          </div>
        )}

        {/* ELEMENTS */}
        {subRoute === "library-elements" && (
          <div className="space-y-4 text-xs">
            <button
              onClick={async () => {
                const name = await requestName("New reusable element", "Brand Intro Sting");
                if (!name) return;
                await api.post("/api/elements", { name, kind: "overlay" });
                void loadAll();
              }}
              className="studio-btn studio-btn-primary"
            >
              <Plus className="size-3.5" /> Add Element
            </button>
            <div className="grid gap-3 sm:grid-cols-3">
              {elements.map((e) => (
                <div key={e.id} className="studio-card p-4">
                  <div className="font-semibold">{e.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{e.kind}</div>
                </div>
              ))}
              {elements.length === 0 && (
                <div className="studio-card p-10 sm:col-span-3 text-center text-[var(--text-muted)]">
                  Save logos, LUTs, lower thirds, and SFX clips here for reuse across projects.
                </div>
              )}
            </div>
          </div>
        )}

        {/* VOICES */}
        {subRoute === "library-voices" && (
          <div className="space-y-4 text-xs">
            <button
              onClick={async () => {
                const name = await requestName("New custom voice", "Founder Voice Clone");
                if (!name) return;
                await api.post("/api/voices", { name, accent: "Custom Clone", style: "Personal studio narrator" });
                onNotify(`Added "${name}" to Voice Library`);
                void loadAll();
              }}
              className="studio-btn studio-btn-primary"
            >
              <Plus className="size-3.5" /> Clone / Add Voice
            </button>
            <div className="grid gap-3 sm:grid-cols-3">
              {voices.map((v) => (
                <div key={v.id} className="studio-card p-4 space-y-1">
                  <div className="font-semibold text-sm">{v.name}</div>
                  <div className="text-[11px] font-medium text-[var(--text-muted)]">{v.accent} · {v.provider}</div>
                  <p className="text-[11.5px] text-[var(--text-muted)]">{v.style}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* WIDGETS */}
        {subRoute === "library-widgets" && (
          <div className="space-y-4 text-xs">
            <button
              onClick={async () => {
                const title = await requestName("New interactive widget", "Hook A/B Scorer");
                if (!title) return;
                await api.post("/api/widgets", { title, kind: "custom-html" });
                void loadAll();
              }}
              className="studio-btn studio-btn-primary"
            >
              <Plus className="size-3.5" /> New Widget
            </button>
            <div className="grid gap-4 sm:grid-cols-2">
              {widgets.map((w) => (
                <div key={w.id} className="studio-card overflow-hidden">
                  <div className="flex items-center justify-between border-b px-3.5 py-2.5 font-semibold">
                    <span>{w.title}</span>
                    <button onClick={async () => { await api.del(`/api/widgets/${w.id}`); void loadAll(); }} className="text-[var(--text-muted)] hover:text-rose-600">
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                  {w.code ? (
                    <iframe title={w.title} srcDoc={w.code} className="h-36 w-full bg-[var(--surface-raised)]" />
                  ) : (
                    <div className="p-4 text-[var(--text-muted)]">
                      Built-in native studio widget: <code className="font-mono-code">{w.kind}</code>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
