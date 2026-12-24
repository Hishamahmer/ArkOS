import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Terminal,
  X,
} from "lucide-react";
import type { AppConnectorItem, CliRuntimeInfo, McpPreset, McpServerRecord, ModelItem, ProviderItem, RightSurfaceKind } from "../types";
import { api } from "../api";
import { allConnected, ConnectAI } from "../components/ConnectAI";
import { McpAndCliHub } from "./McpAndCliHub";

interface AppsAndModelsPageProps {
  models: ModelItem[];
  providers: ProviderItem[];
  apps: AppConnectorItem[];
  cliRuntimes: CliRuntimeInfo[];
  mcpPresets: McpPreset[];
  envStatus: Record<string, { configured: boolean; masked: string; isUrl: boolean }>;
  mcpServers: McpServerRecord[];
  activeProjectId: string | null;
  settings: Record<string, unknown>;
  onPatchSettings: (patch: Record<string, unknown>) => Promise<void>;
  onRefreshCatalog: (forceProbe?: boolean) => Promise<void>;
  onOpenBuiltInEngine: (kind: RightSurfaceKind, preset?: "vvideo" | "vdesign" | "vdaw") => void;
  onStartChatWithSkill: (skillName: string, prompt?: string) => void;
  onOpenCreativeDefaults: () => void;
  onRunInTerminal: (command: string) => void;
  onNotify: (msg: string, type?: "info" | "success" | "warning" | "error") => void;
  initialTab?: "providers" | "apps" | "models" | "mcp";
}

const APP_CATEGORIES = ["All", "Video", "Motion", "Design", "3D", "Audio", "Games", "Libraries & files"] as const;
const MODEL_MODALITY_PILLS = ["All", "Chat", "Images", "Video", "Audio", "3D"] as const;

export function AppsAndModelsPage({
  models,
  providers,
  apps,
  cliRuntimes,
  mcpPresets,
  envStatus,
  mcpServers,
  activeProjectId,
  settings,
  onPatchSettings,
  onRefreshCatalog,
  onOpenBuiltInEngine,
  onStartChatWithSkill,
  onOpenCreativeDefaults,
  onRunInTerminal,
  onNotify,
  initialTab = "providers",
}: AppsAndModelsPageProps) {
  const [tab, setTab] = useState<"providers" | "apps" | "models" | "mcp">(initialTab);
  const [query, setQuery] = useState("");
  const [appCategory, setAppCategory] = useState<(typeof APP_CATEGORIES)[number]>("All");
  const [modelModality, setModelModality] = useState<(typeof MODEL_MODALITY_PILLS)[number]>("All");
  const [onlyNewMonth, setOnlyNewMonth] = useState(false);
  const [providerFilter, setProviderFilter] = useState("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [probing, setProbing] = useState(false);

  // Interactive Drawers / Modals
  const [selectedProvider, setSelectedProvider] = useState<ProviderItem | null>(null);
  const [keyDraft, setKeyDraft] = useState("");
  const [testingProvider, setTestingProvider] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; status: string; latencyMs: number } | null>(null);

  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderDraft, setOrderDraft] = useState<string[]>([]);

  const [selectedApp, setSelectedApp] = useState<AppConnectorItem | null>(null);
  const [appExeDraft, setAppExeDraft] = useState("");
  const [appTokenDraft, setAppTokenDraft] = useState("");

  const [addCustomModalOpen, setAddCustomModalOpen] = useState(false);
  const [customKind, setCustomKind] = useState<"mcp" | "api">("mcp");
  const [customName, setCustomName] = useState("");
  const [customTarget, setCustomTarget] = useState("");
  const [customSecret, setCustomSecret] = useState("");

  // Live Model Playground Modal
  const [playgroundOpen, setPlaygroundOpen] = useState(false);
  const [playModel, setPlayModel] = useState<ModelItem | null>(null);
  const [playPrompt, setPlayPrompt] = useState("Minimalist studio product hero shot with crisp daylight reflections");
  const [playAspect, setPlayAspect] = useState("16:9");
  const [playDuration, setPlayDuration] = useState("5");
  const [playRunning, setPlayRunning] = useState(false);
  const [playResult, setPlayResult] = useState<{ url?: string; mime?: string; text?: string; providerUsed?: string } | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!playModel && models.length > 0) {
      setPlayModel(models.find((m) => m.modality === "image") || models[0]);
    }
  }, [models, playModel]);

  const builtinEngines = (settings.builtinEngines as Record<string, boolean> | undefined) || {
    motion: true,
    video: true,
    design: true,
    music: true,
  };

  const toggleBuiltinEngine = async (key: "motion" | "video" | "design" | "music") => {
    const next = { ...builtinEngines, [key]: !builtinEngines[key] };
    await onPatchSettings({ builtinEngines: next });
    onNotify(`${key.charAt(0).toUpperCase() + key.slice(1)} engine ${next[key] ? "enabled" : "turned off"}`);
  };

  const q = query.trim().toLowerCase();

  // Providers filtering
  const connectedProviders = useMemo(
    () => providers.filter((p) => p.group === "connected" && (!q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))),
    [providers, q]
  );
  const moreProviders = useMemo(
    () => providers.filter((p) => p.group === "more" && (!q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))),
    [providers, q]
  );

  // Apps filtering
  const filteredApps = useMemo(() => {
    return apps.filter((a) => {
      if (q && !a.name.toLowerCase().includes(q) && !a.description.toLowerCase().includes(q) && !a.category.toLowerCase().includes(q)) return false;
      if (appCategory !== "All" && a.category !== appCategory) return false;
      return true;
    });
  }, [apps, q, appCategory]);

  const connectedApps = useMemo(() => filteredApps.filter((a) => a.connected || a.installed), [filteredApps]);

  const appsByCategory = useMemo(() => {
    const cats = appCategory === "All" ? APP_CATEGORIES.filter((c) => c !== "All") : [appCategory];
    return cats
      .map((cat) => ({
        category: cat,
        items: filteredApps.filter((a) => a.category === cat),
      }))
      .filter((g) => g.items.length > 0);
  }, [filteredApps, appCategory]);

  // Models filtering
  const matchesModality = (m: ModelItem, pill: (typeof MODEL_MODALITY_PILLS)[number]) => {
    if (pill === "All") return true;
    if (pill === "Chat") return m.modality === "chat";
    if (pill === "Images") return m.modality === "image";
    if (pill === "Video") return m.modality === "video";
    if (pill === "Audio") return m.modality === "voice" || m.modality === "music" || m.modality === "sound";
    if (pill === "3D") return m.modality === "model3d";
    return true;
  };

  const filteredModels = useMemo(() => {
    return models.filter((m) => {
      if (!matchesModality(m, modelModality)) return false;
      if (onlyNewMonth && !m.isNew) return false;
      if (providerFilter === "local" && !m.local) return false;
      if (providerFilter !== "all" && providerFilter !== "local") {
        const matchProv = m.providers.some((p) => p.toLowerCase().includes(providerFilter)) || m.vendor.toLowerCase().includes(providerFilter);
        if (!matchProv) return false;
      }
      if (q && !m.name.toLowerCase().includes(q) && !m.description.toLowerCase().includes(q) && !m.vendor.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [models, modelModality, onlyNewMonth, providerFilter, q]);

  const playgroundTryModels = useMemo(
    () =>
      filteredModels
        .filter((m) => m.modality !== "chat")
        .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || b.popularity - a.popularity || a.rank - b.rank),
    [filteredModels]
  );

  const groupedModels = useMemo(() => {
    const sections: Array<{ key: string; title: string; items: ModelItem[] }> = [
      { key: "chat", title: "Chat", items: filteredModels.filter((m) => m.modality === "chat") },
      { key: "image", title: "Images", items: filteredModels.filter((m) => m.modality === "image") },
      { key: "video", title: "Video", items: filteredModels.filter((m) => m.modality === "video") },
      { key: "audio", title: "Audio", items: filteredModels.filter((m) => m.modality === "voice" || m.modality === "music" || m.modality === "sound") },
      { key: "model3d", title: "3D", items: filteredModels.filter((m) => m.modality === "model3d") },
    ];
    return sections.filter((s) => s.items.length > 0);
  }, [filteredModels]);

  const openProviderDrawer = (p: ProviderItem) => {
    setSelectedProvider(p);
    setKeyDraft("");
    setTestResult(null);
  };

  const saveProviderKey = async () => {
    if (!selectedProvider || !selectedProvider.envKey) return;
    await api.post("/api/providers/env", { key: selectedProvider.envKey, value: keyDraft.trim() });
    setKeyDraft("");
    await onRefreshCatalog(false);
    onNotify(`Saved ${selectedProvider.name} credentials to isolated .env`, "success");
  };

  const runProviderTest = async (pid: string) => {
    setTestingProvider(true);
    setTestResult(null);
    try {
      const r = await api.post<{ ok: boolean; status: string; latencyMs: number }>(`/api/providers/${pid}/test`, {});
      setTestResult(r);
      onNotify(`${pid}: ${r.status}`, r.ok ? "success" : "warning");
    } finally {
      setTestingProvider(false);
    }
  };

  const openAppDrawer = (a: AppConnectorItem) => {
    setSelectedApp(a);
    setAppExeDraft(a.detectedPath || "");
    setAppTokenDraft("");
  };

  const openModelPlayground = (m?: ModelItem) => {
    if (m) {
      setPlayModel(m);
      setPlayResult(null);
    }
    setPlaygroundOpen(true);
  };

  const runPlayground = async () => {
    if (!playModel) return;
    setPlayRunning(true);
    setPlayResult(null);
    try {
      const res = await api.post<{ result?: { url: string; mime: string; providerUsed: string }; text?: string }>("/api/models/run", {
        modelId: playModel.id,
        prompt: playPrompt,
        project_id: activeProjectId,
        options: { aspectRatio: playAspect, duration: Number(playDuration) },
      });
      if (res.result) {
        setPlayResult({ url: res.result.url, mime: res.result.mime, providerUsed: res.result.providerUsed });
      } else {
        setPlayResult({ text: res.text });
      }
      onNotify(`Generated with ${playModel.name}`, "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Model run failed", "error");
    } finally {
      setPlayRunning(false);
    }
  };

  const openExternal = (url?: string) => {
    if (!url) return;
    if (window.desktopBridge?.openExternal) void window.desktopBridge.openExternal(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  };

  const renderModelRow = (m: ModelItem) => (
    <button
      key={m.id}
      onClick={() => openModelPlayground(m)}
      className="group flex w-full items-center gap-4 rounded-xl px-2 py-2.5 text-left transition hover:bg-[var(--surface-raised)]"
    >
      <div className="flex w-[220px] shrink-0 items-center gap-2.5">
        <img
          src={m.icon}
          alt={m.vendor}
          className="size-6 shrink-0 rounded-md border border-[var(--border)]/60 bg-white object-contain p-0.5"
        />
        <span className="truncate text-[13.5px] font-medium text-[var(--text)]">{m.name}</span>
        {m.isNew && (
          <span className="shrink-0 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10.5px] font-medium text-blue-600">
            New
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1 truncate text-[13px] text-[var(--text-muted)]">
        {m.description || m.summary}
      </div>
      <div className="shrink-0 text-[12px] text-[var(--text-muted)]">{m.modalityLabel}</div>
    </button>
  );

  return (
    <div className="desk-page apps-page">
      <div className="desk-content space-y-6">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-[var(--text)]">Apps & Models</h1>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            {tab==="mcp"?"Choose which signed-in account ArkOS uses for your next message.":
             tab==="apps"?"Open a creative tool or connect an app you already use.":
             tab==="models"?"Find a model by name or by what it can create.":
             "Connect a service with an API key. To use a desktop subscription, open Accounts."}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="segmented-track">
              {([
                { id: "mcp", label: "Accounts" },
                { id: "providers", label: "API keys" },
                { id: "apps", label: "Apps" },
                { id: "models", label: "Models" },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  aria-pressed={tab===t.id} onClick={() => {setQuery("");setTab(t.id);}}
                  className={`segmented-item ${tab === t.id ? "segmented-item-active" : ""}`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab!=="mcp" && <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tab === "providers" ? "Search services" : tab === "apps" ? "Search apps" : "Search models"}
                className="studio-input w-full !pl-8 !py-1.5 !text-[13px]"
              />
              {query && (
                <button
                  onClick={() => setQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>}
          </div>

          <div className="flex items-center gap-2">
            {tab === "apps" && (
              <button
                onClick={async () => {
                  setProbing(true);
                  await onRefreshCatalog(true);
                  setProbing(false);
                  onNotify("Rescanned installed Windows desktop apps", "success");
                }}
                className="studio-btn studio-btn-outline !text-[12.5px]"
              >
                <RefreshCw className={`size-3.5 ${probing ? "animate-spin" : ""}`} /> Rescan PC
              </button>
            )}
            {tab === "models" && (
              <button
                onClick={() => openModelPlayground()}
                className="studio-btn studio-btn-primary !rounded-lg !px-3.5 !py-2 !text-[12.5px]"
              >
                <Play className="size-3.5 fill-current" /> Open playground
              </button>
            )}
          </div>
        </div>

        {/* ==================== TAB 1: PROVIDERS (EXACT SCREENSHOT 1) ==================== */}
        {tab === "providers" && (
          <div className="space-y-8 pt-1">
            {/* Connected Section */}
            <section className="space-y-2">
              <div className="flex items-center justify-between pb-1">
                <h2 className="text-[13px] font-medium text-[var(--text-muted)]">Connected</h2>
                <button
                  onClick={() => {
                    setOrderDraft(providers.map((p) => p.id));
                    setOrderModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] font-medium text-[var(--text)] hover:bg-[var(--surface-raised)]"
                >
                  <ArrowUpDown className="size-3.5 text-[var(--text-muted)]" /> Provider priority
                </button>
              </div>

              <div className="divide-y divide-[var(--border)]/50">
                {!connectedProviders.length&&<p className="py-2 text-sm text-[var(--text-muted)]">{q?"No connected services match your search.":"No API keys connected."}</p>}
                {connectedProviders.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => openProviderDrawer(p)}
                    className="flex cursor-pointer items-center gap-4 rounded-xl px-2 py-3 transition hover:bg-[var(--surface-raised)]"
                  >
                    <div className="flex w-[210px] shrink-0 items-center gap-3">
                      <div className="relative shrink-0">
                        <img
                          src={p.icon}
                          alt={p.name}
                          className="size-8 rounded-lg border border-[var(--border)] bg-white object-contain p-0.5"
                        />
                        <span className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-white">
                          <Check className="size-2.5 stroke-[3]" />
                        </span>
                      </div>
                      <span className="text-[14px] font-medium text-[var(--text)]">{p.name}</span>
                    </div>

                    <div className="flex-1 text-[13.5px] text-[var(--text-muted)]">{p.connectedSubtitle}</div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setProviderFilter(p.id === "arkos" ? "all" : p.id);
                        setTab("models");
                      }}
                      className="inline-flex items-center gap-1 text-[13px] text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      <span>{p.modelCount} models</span>
                      <ChevronRight className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* More Providers 3-Column Open Grid (Exact Screenshot 1) */}
            <section className="space-y-4">
              <h2 className="text-[13px] font-medium text-[var(--text-muted)]">Available services</h2>
              <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
                {moreProviders.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => openProviderDrawer(p)}
                    className="group flex items-start gap-3.5 rounded-xl p-2 -m-2 text-left transition hover:bg-[var(--surface-raised)]"
                  >
                    <img
                      src={p.icon}
                      alt={p.name}
                      className="size-9 shrink-0 rounded-xl border border-[var(--border)] bg-white object-contain p-1 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[14px] font-medium text-[var(--text)]">{p.name}</span>
                        {envStatus[p.envKey]?.configured && (
                          <span className="size-2 rounded-full bg-emerald-500" title="Configured" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[12.5px] leading-snug text-[var(--text-muted)]">
                        {p.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ==================== TAB 2: APPS (EXACT SCREENSHOTS 2–5) ==================== */}
        {tab === "apps" && (
          <div className="space-y-8">
            {/* Category Pill Bar + Default Apps */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {APP_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setAppCategory(cat)}
                    className={`rounded-lg px-2.5 py-1.5 text-[13px] transition ${
                      appCategory === cat
                        ? "bg-[var(--secondary)] font-medium text-[var(--text)]"
                        : "text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <button
                onClick={onOpenCreativeDefaults}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[var(--text)] hover:bg-[var(--surface-raised)]"
              >
                <Star className="size-3.5 text-[var(--text-muted)]" /> Default apps
              </button>
            </div>

            {/* Built into ArkOS — 4 Exact Visual Cards (Screenshot 2) */}
            {appCategory === "All" && !q && (
              <section className="space-y-3">
                <h2 className="text-[13px] font-medium text-[var(--text-muted)]">Built into ArkOS</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {/* 1. Motion graphics — Original ArkOS Studio Graphic */}
                  <div className="group space-y-2">
                    <div
                      onClick={() => onOpenBuiltInEngine("motion")}
                      className="relative flex aspect-[16/10] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-[var(--border)] p-4 text-center shadow-xs transition group-hover:scale-[1.01]"
                      style={{
                        background: builtinEngines.motion
                          ? "radial-gradient(circle at 50% 20%, #1d2438, #0c0d12)"
                          : "#8a8a8e",
                      }}
                    >
                      <span className="inline-flex items-center gap-1 text-[8px] font-medium tracking-[0.26em] text-slate-300/80">
                        ✦ STUDIO EDITION
                      </span>
                      <span className="mt-1 text-[19px] font-bold tracking-tight text-white">ARK MOTION</span>
                      <span className="mt-1 text-[7px] tracking-[0.22em] text-slate-400">24FPS TITLE &amp; PROMO ENGINE</span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <button onClick={() => onOpenBuiltInEngine("motion")} className="text-left">
                        <div className="text-[13.5px] font-medium text-[var(--text)]">Motion graphics</div>
                        <div className="text-[12px] text-[var(--text-muted)]">
                          {builtinEngines.motion ? "Titles, lower thirds and promos" : "Turned off"}
                        </div>
                      </button>
                      <input
                        type="checkbox"
                        checked={Boolean(builtinEngines.motion)}
                        onChange={() => void toggleBuiltinEngine("motion")}
                        title="Toggle Motion graphics"
                        className="mt-1 size-3.5 accent-[var(--text)] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* 2. Video editing — Sleek Timeline Card with Cobalt Playhead */}
                  <div className="group space-y-2">
                    <div
                      onClick={() => onOpenBuiltInEngine("files", "vvideo")}
                      className={`relative flex aspect-[16/10] cursor-pointer flex-col justify-between overflow-hidden rounded-xl border border-[var(--border)] p-3.5 transition group-hover:scale-[1.01] ${
                        builtinEngines.video ? "bg-[#18191e]" : "bg-[#8f8f92]"
                      }`}
                    >
                      <div className="mx-auto flex h-12 w-24 items-center justify-center rounded-md border border-white/10 bg-white/10">
                        <Play className="size-3.5 text-white/75 fill-white/75" />
                      </div>
                      <div className="relative space-y-1.5">
                        <div className="flex gap-1">
                          <div className="h-2.5 w-1/3 rounded bg-blue-400/50" />
                          <div className="h-2.5 flex-1 rounded bg-white/20" />
                        </div>
                        <div className="flex gap-1">
                          <div className="h-2 w-1/4 rounded bg-white/20" />
                          <div className="h-2 w-1/2 rounded bg-white/35" />
                          <div className="h-2 flex-1 rounded bg-white/15" />
                        </div>
                        <div className="absolute -top-2 bottom-0 left-[44%] w-[1.5px] bg-blue-400" />
                      </div>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <button onClick={() => onOpenBuiltInEngine("files", "vvideo")} className="text-left">
                        <div className="text-[13.5px] font-medium text-[var(--text)]">Video editing</div>
                        <div className="text-[12px] text-[var(--text-muted)]">
                          {builtinEngines.video ? "Multi-track .vvideo timeline" : "Turned off"}
                        </div>
                      </button>
                      <input
                        type="checkbox"
                        checked={Boolean(builtinEngines.video)}
                        onChange={() => void toggleBuiltinEngine("video")}
                        title="Toggle Video editing"
                        className="mt-1 size-3.5 accent-[var(--text)] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* 3. Design — Crisp Architectural Artboard */}
                  <div className="group space-y-2">
                    <div
                      onClick={() => onOpenBuiltInEngine("files", "vdesign")}
                      className="relative flex aspect-[16/10] cursor-pointer items-center gap-3 overflow-hidden rounded-xl border border-[var(--border)] bg-[#f7f7f9] p-4 transition group-hover:scale-[1.01]"
                    >
                      <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-[#111113] font-serif-display text-xl text-white shadow-xs">
                        Ag
                      </div>
                      <div className="flex-1 space-y-2">
                        <div className="h-3 w-full rounded-full bg-[#111113]/80" />
                        <div className="h-2 w-4/5 rounded-full bg-[#d4d4d8]" />
                        <div className="flex gap-1.5 pt-0.5">
                          <span className="size-3 rounded-full bg-[#111113]" />
                          <span className="size-3 rounded-full bg-blue-600" />
                          <span className="size-3 rounded-full bg-zinc-300" />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <button onClick={() => onOpenBuiltInEngine("files", "vdesign")} className="text-left">
                        <div className="text-[13.5px] font-medium text-[var(--text)]">Design</div>
                        <div className="text-[12px] text-[var(--text-muted)]">
                          {builtinEngines.design ? "Layered .vdesign artboards" : "Turned off"}
                        </div>
                      </button>
                      <input
                        type="checkbox"
                        checked={Boolean(builtinEngines.design)}
                        onChange={() => void toggleBuiltinEngine("design")}
                        title="Toggle Design"
                        className="mt-1 size-3.5 accent-[var(--text)] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* 4. Music — Precision Equalizer Waveform */}
                  <div className="group space-y-2">
                    <div
                      onClick={() => onOpenBuiltInEngine("files", "vdaw")}
                      className={`relative flex aspect-[16/10] cursor-pointer items-center justify-center gap-1 overflow-hidden rounded-xl border border-[var(--border)] px-5 transition group-hover:scale-[1.01] ${
                        builtinEngines.music ? "bg-[#18191e]" : "bg-[#8f8f92]"
                      }`}
                    >
                      {[22, 42, 34, 68, 46, 82, 58, 92, 62, 74, 40, 64, 34, 48, 24].map((h, i) => (
                        <span
                          key={i}
                          className={`w-1.5 rounded-full ${i >= 5 && i <= 9 ? "bg-blue-400" : "bg-white/70"}`}
                          style={{ height: `${h}%` }}
                        />
                      ))}
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <button onClick={() => onOpenBuiltInEngine("files", "vdaw")} className="text-left">
                        <div className="text-[13.5px] font-medium text-[var(--text)]">Music</div>
                        <div className="text-[12px] text-[var(--text-muted)]">
                          {builtinEngines.music ? "16-step .vdaw beat & synth" : "Turned off"}
                        </div>
                      </button>
                      <input
                        type="checkbox"
                        checked={Boolean(builtinEngines.music)}
                        onChange={() => void toggleBuiltinEngine("music")}
                        title="Toggle Music"
                        className="mt-1 size-3.5 accent-[var(--text)] cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Connected (Real Auto-Detected Windows Desktop Apps!) */}
            {connectedApps.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-[13px] font-medium text-[var(--text-muted)]">Connected</h2>
                <div className="divide-y divide-[var(--border)]/50">
                  {connectedApps.map((a) => (
                    <div
                      key={a.id}
                      onClick={() => openAppDrawer(a)}
                      className="group flex cursor-pointer items-center gap-4 rounded-xl px-2 py-2.5 transition hover:bg-[var(--surface-raised)]"
                    >
                      <div className="flex w-[200px] shrink-0 items-center gap-3">
                        <div className="relative shrink-0">
                          <img
                            src={a.icon}
                            alt={a.name}
                            className="size-8 rounded-lg border border-[var(--border)] bg-white object-contain p-0.5"
                          />
                          <span className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-white">
                            <Check className="size-2.5 stroke-[3]" />
                          </span>
                        </div>
                        <span className="truncate text-[14px] font-medium text-[var(--text)]">{a.name}</span>
                      </div>

                      <div className="min-w-0 flex-1 truncate text-[13px] text-[var(--text-muted)]">
                        {a.description}
                      </div>

                      <div className="flex items-center gap-1.5 opacity-0 transition group-hover:opacity-100">
                        {a.desktop && a.detectedPath && (
                          <button
                            onClick={async (e) => {
                              e.stopPropagation();
                              const r = await api.post<{ ok: boolean; error?: string }>(`/api/apps/${a.id}/launch`, {});
                              onNotify(r.ok ? `Launched ${a.name}` : r.error || `Could not launch ${a.name}`, r.ok ? "success" : "warning");
                            }}
                            className="studio-btn studio-btn-outline !py-1 !px-2.5 !text-[11.5px]"
                          >
                            Launch
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Categorized 3-Column Open Grids (Exact Screenshots 2–5) */}
            {appsByCategory.map((group) => (
              <section key={group.category} className="space-y-4">
                <h2 className="text-[13px] font-medium text-[var(--text-muted)]">{group.category}</h2>
                <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => openAppDrawer(a)}
                      className="flex items-start gap-3.5 rounded-xl p-2 -m-2 text-left transition hover:bg-[var(--surface-raised)]"
                    >
                      <div className="relative shrink-0">
                        <img
                          src={a.icon}
                          alt={a.name}
                          className="size-9 rounded-xl border border-[var(--border)] bg-white object-contain p-1 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                        />
                        {(a.installed || a.connected) && (
                          <span className="absolute -bottom-1 -right-1 flex size-3.5 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-white">
                            <Check className="size-2 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium text-[var(--text)]">{a.name}</div>
                        <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-muted)]">
                          {a.description}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))}

            {/* Registered MCP Servers if any */}
            {mcpServers.length > 0 && (
              <section className="space-y-3 border-t pt-6">
                <h2 className="text-[13px] font-medium text-[var(--text-muted)]">Custom MCP & API Services ({mcpServers.length})</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {mcpServers.map((s) => (
                    <div key={s.id} className="flex items-center justify-between rounded-xl border bg-[var(--surface)] px-3.5 py-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{s.name}</div>
                        <div className="font-mono-code text-[10.5px] text-[var(--text-muted)] truncate">{s.url || s.command}</div>
                      </div>
                      <button
                        onClick={async () => {
                          await api.del(`/api/mcp-servers/${s.id}`);
                          await onRefreshCatalog(false);
                        }}
                        className="text-[var(--text-muted)] hover:text-rose-600"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Exact Screenshot 5 Footer CTA */}
            <div className="flex items-center gap-3 border-t pt-6 text-[13px] text-[var(--text-muted)]">
              <span>Don&apos;t see your app?</span>
              <button
                onClick={() => setAddCustomModalOpen(true)}
                className="inline-flex items-center gap-1.5 font-medium text-[var(--text)] hover:underline"
              >
                <Plus className="size-3.5" /> Add an app or service
              </button>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: MODELS (EXACT SCREENSHOTS 6–7) ==================== */}
        {tab === "models" && (
          <div className="space-y-7">
            {/* Filter Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {MODEL_MODALITY_PILLS.map((pill) => (
                  <button
                    key={pill}
                    onClick={() => setModelModality(pill)}
                    className={`rounded-lg px-2.5 py-1.5 text-[13px] transition ${
                      modelModality === pill
                        ? "bg-[var(--secondary)] font-medium text-[var(--text)]"
                        : "text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
                    }`}
                  >
                    {pill}
                  </button>
                ))}
                <button
                  onClick={() => setOnlyNewMonth((v) => !v)}
                  className={`ml-1 rounded-lg border px-3 py-1.5 text-[12.5px] transition ${
                    onlyNewMonth
                      ? "border-[var(--text)] bg-[var(--text)] text-[var(--accent-foreground)] font-medium"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-raised)]"
                  }`}
                >
                  New this month
                </button>
              </div>

              <div className="relative flex items-center gap-2">
                <button
                  onClick={onOpenCreativeDefaults}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--text)] hover:bg-[var(--surface-raised)]"
                >
                  <Star className="size-3.5 text-[var(--text-muted)]" /> Default models
                </button>
                <button
                  onClick={() => setFilterOpen((o) => !o)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition ${
                    providerFilter !== "all" ? "bg-[var(--secondary)] text-[var(--text)]" : "text-[var(--text)] hover:bg-[var(--surface-raised)]"
                  }`}
                >
                  <SlidersHorizontal className="size-3.5 text-[var(--text-muted)]" />
                  Filter{providerFilter !== "all" ? `: ${providerFilter}` : ""}
                </button>

                {filterOpen && (
                  <div className="absolute right-0 top-10 z-30 w-48 rounded-xl border bg-[var(--surface-overlay)] p-1.5 text-xs shadow-xl">
                    {[
                      { id: "all", label: "All providers" },
                      { id: "anthropic", label: "Anthropic / Claude" },
                      { id: "openai", label: "OpenAI / GPT" },
                      { id: "google", label: "Google / Gemini / Veo" },
                      { id: "fal", label: "fal.ai" },
                      { id: "elevenlabs", label: "ElevenLabs" },
                      { id: "huggingface", label: "Hugging Face" },
                      { id: "local", label: "Local / Offline models" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => {
                          setProviderFilter(opt.id);
                          setFilterOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--surface-raised)] ${
                          providerFilter === opt.id ? "font-semibold" : ""
                        }`}
                      >
                        <span>{opt.label}</span>
                        {providerFilter === opt.id && <Check className="size-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Try in the playground (Exact Screenshot 6–7 Top Section) */}
            {modelModality === "All" && !q && playgroundTryModels.length > 0 && (
              <section className="space-y-1">
                <h2 className="pb-1 text-[13px] font-medium text-[var(--text-muted)]">Try in the playground</h2>
                <div>
                  {(expandedGroups["try"] ? playgroundTryModels : playgroundTryModels.slice(0, 8)).map(renderModelRow)}
                </div>
                {playgroundTryModels.length > 8 && (
                  <button
                    onClick={() => setExpandedGroups((g) => ({ ...g, try: !g.try }))}
                    className="mt-1 inline-flex items-center gap-1 px-2 py-1 text-[12.5px] text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    <span>{expandedGroups["try"] ? "Show fewer" : `Show ${playgroundTryModels.length - 8} more`}</span>
                    <ChevronDown className={`size-3.5 transition ${expandedGroups["try"] ? "rotate-180" : ""}`} />
                  </button>
                )}
              </section>
            )}

            {/* Group models by output type */}
            {groupedModels.map((sec) => {
              const isExpanded = Boolean(expandedGroups[sec.key]) || Boolean(q) || modelModality !== "All";
              const visible = isExpanded ? sec.items : sec.items.slice(0, 8);
              const hiddenCount = sec.items.length - visible.length;
              return (
                <section key={sec.key} className="space-y-1">
                  <h2 className="pb-1 text-[13px] font-medium text-[var(--text-muted)]">{sec.title}</h2>
                  <div>{visible.map(renderModelRow)}</div>
                  {hiddenCount > 0 && (
                    <button
                      onClick={() => setExpandedGroups((g) => ({ ...g, [sec.key]: true }))}
                      className="mt-1 inline-flex items-center gap-1 px-2 py-1 text-[12.5px] text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      <span>Show {hiddenCount} more</span>
                      <ChevronDown className="size-3.5" />
                    </button>
                  )}
                </section>
              );
            })}

            {filteredModels.length === 0 && (
              <div className="rounded-2xl border border-dashed py-14 text-center text-sm text-[var(--text-muted)]">
                No models matched &ldquo;{query}&rdquo;.
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 4: MCP & CLI CONNECTOR HUB ==================== */}
        {tab === "mcp" && cliRuntimes.length > 0 && !allConnected(cliRuntimes) && (
          <div className="mb-6 max-w-[720px]"><ConnectAI runtimes={cliRuntimes} onReady={async (name) => {
            await onRefreshCatalog(true);
            onNotify(`${name} is connected.`, "success");
          }} /></div>
        )}
        {tab === "mcp" && (
          <McpAndCliHub
            cliRuntimes={cliRuntimes}
            mcpServers={mcpServers}
            mcpPresets={mcpPresets}
            settings={settings}
            onPatchSettings={onPatchSettings}
            onRefreshCatalog={onRefreshCatalog}
            onRunInTerminal={onRunInTerminal}
            onNotify={onNotify}
          />
        )}
      </div>

      {/* ==================== PROVIDER DETAIL DRAWER ==================== */}
      {selectedProvider && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/25 backdrop-blur-[1px]" onClick={() => setSelectedProvider(null)}>
          <div className="flex h-full w-full max-w-md flex-col border-l bg-[var(--surface)] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img src={selectedProvider.icon} alt={selectedProvider.name} className="size-10 rounded-xl border bg-white object-contain p-1" />
                <div>
                  <h3 className="text-lg font-semibold">{selectedProvider.name}</h3>
                  <div className="text-xs text-[var(--text-muted)]">{selectedProvider.modelCount} supported models</div>
                </div>
              </div>
              <button onClick={() => setSelectedProvider(null)} className="studio-btn studio-btn-ghost !p-1.5">
                <X className="size-4" />
              </button>
            </div>

            <p className="mt-4 text-[13px] leading-relaxed text-[var(--text-muted)]">{selectedProvider.description}</p>

            <div className="mt-5 flex flex-wrap gap-1.5">
              {selectedProvider.kinds.map((k) => (
                <span key={k} className="rounded-md bg-[var(--secondary)] px-2 py-0.5 text-[11px] font-medium capitalize text-[var(--text-muted)]">
                  {k}
                </span>
              ))}
            </div>

            {/* Live Local CLI Subscription Bridge for Claude, ChatGPT/Codex, Google, Local/Ollama, OpenCode */}
            {(() => {
              const cliMap: Record<string, CliRuntimeInfo["id"]> = {
                claude: "claude",
                chatgpt: "codex",
                openai: "codex",
                google: "gemini",
                local: "ollama",
                opencode: "opencode",
              };
              const cliId = cliMap[selectedProvider.id];
              const cli = cliId ? cliRuntimes.find((c) => c.id === cliId) : undefined;
              if (!cli) return null;
              return (
                <div className="mt-5 space-y-2.5 rounded-2xl border bg-[var(--surface-raised)] p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Terminal className="size-3.5" /> {cli.name}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${cli.authenticated ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                      {cli.authenticated ? "CLI Authenticated" : cli.installed ? "Needs CLI login" : "Not installed"}
                    </span>
                  </div>
                  <div className="text-[12px] text-[var(--text-muted)]">{cli.authSummary}</div>
                  {cli.path && <div className="truncate font-mono-code text-[10.5px] text-[var(--text-muted)]">{cli.path}</div>}
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => void runProviderTest(selectedProvider.id)}
                      disabled={testingProvider}
                      className="studio-btn studio-btn-primary flex-1 !py-1.5"
                    >
                      {testingProvider ? "Running live CLI test…" : "Test Live Connection"}
                    </button>
                    <button
                      onClick={() => {
                        setSelectedProvider(null);
                        onRunInTerminal(cli.installed ? (cli.authenticated ? cli.command : cli.loginCommand) : cli.installHint);
                      }}
                      className="studio-btn studio-btn-outline !py-1.5"
                    >
                      <Terminal className="size-3.5" /> Terminal
                    </button>
                  </div>
                </div>
              );
            })()}

            {selectedProvider.envKey ? (
              <div className="mt-6 space-y-3 rounded-2xl border bg-[var(--surface-raised)] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold flex items-center gap-1.5">
                    <KeyRound className="size-3.5" /> {selectedProvider.envKey}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${envStatus[selectedProvider.envKey]?.configured ? "bg-emerald-100 text-emerald-900" : "bg-[var(--surface)] text-[var(--text)]"}`}>
                    {envStatus[selectedProvider.envKey]?.configured ? "Connected" : "Not configured"}
                  </span>
                </div>
                <input
                  type={envStatus[selectedProvider.envKey]?.isUrl ? "text" : "password"}
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  placeholder={envStatus[selectedProvider.envKey]?.configured ? `Saved: ${envStatus[selectedProvider.envKey].masked}` : `Paste ${selectedProvider.envKey}…`}
                  className="studio-input w-full font-mono-code !text-xs"
                />
                <div className="flex gap-2">
                  <button onClick={() => void saveProviderKey()} className="studio-btn studio-btn-primary flex-1">
                    Save to isolated .env
                  </button>
                  <button
                    onClick={() => void runProviderTest(selectedProvider.id)}
                    disabled={testingProvider}
                    className="studio-btn studio-btn-outline"
                  >
                    {testingProvider ? "Testing…" : "Test live"}
                  </button>
                </div>
                {testResult && (
                  <div className={`rounded-lg px-3 py-2 text-xs ${testResult.ok ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-amber-50 text-amber-800 border border-amber-200"}`}>
                    {testResult.status} · {testResult.latencyMs}ms
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border bg-emerald-50/70 p-4 text-xs text-emerald-800">
                Ready automatically inside ArkOS Desktop — no API key needed.
              </div>
            )}

            <div className="mt-auto flex items-center justify-between border-t pt-4">
              {selectedProvider.keyPage && !selectedProvider.keyPage.includes("arkos.local") ? (
                <button
                  onClick={() => openExternal(selectedProvider.keyPage)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  Get API key <ExternalLink className="size-3.5" />
                </button>
              ) : (
                <span />
              )}
              <button
                onClick={() => {
                  const pid = selectedProvider.id;
                  setSelectedProvider(null);
                  setProviderFilter(pid === "arkos" ? "all" : pid);
                  setTab("models");
                }}
                className="studio-btn studio-btn-primary"
              >
                View {selectedProvider.modelCount} models →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GENERATION ORDER MODAL ==================== */}
      {orderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setOrderModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border bg-[var(--surface)] p-5 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold">Generation order</h3>
                <p className="text-xs text-[var(--text-muted)]">Choose which provider ArkOS prefers when a model runs on multiple backends.</p>
              </div>
              <button onClick={() => setOrderModalOpen(false)} className="studio-btn studio-btn-ghost !p-1"><X className="size-4" /></button>
            </div>
            <div className="max-h-80 space-y-1.5 overflow-y-auto">
              {orderDraft.map((pid, idx) => {
                const p = providers.find((x) => x.id === pid);
                if (!p) return null;
                return (
                  <div key={pid} className="flex items-center justify-between rounded-xl border bg-[var(--surface-raised)] px-3 py-2 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="w-4 text-center font-mono-code text-[11px] text-[var(--text-muted)]">{idx + 1}</span>
                      <img src={p.icon} alt={p.name} className="size-5 rounded bg-white object-contain" />
                      <span className="font-medium">{p.name}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...orderDraft];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          setOrderDraft(next);
                        }}
                        className="rounded p-1 hover:bg-[var(--surface)] disabled:opacity-30"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        disabled={idx === orderDraft.length - 1}
                        onClick={() => {
                          const next = [...orderDraft];
                          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                          setOrderDraft(next);
                        }}
                        className="rounded p-1 hover:bg-[var(--surface)] disabled:opacity-30"
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setOrderModalOpen(false)} className="studio-btn studio-btn-outline">Cancel</button>
              <button
                onClick={async () => {
                  await api.post("/api/providers/order", { order: orderDraft });
                  await onRefreshCatalog(false);
                  setOrderModalOpen(false);
                  onNotify("Saved provider generation order", "success");
                }}
                className="studio-btn studio-btn-primary"
              >
                Save order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== APP CONNECTOR DRAWER ==================== */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/25 backdrop-blur-[1px]" onClick={() => setSelectedApp(null)}>
          <div className="flex h-full w-full max-w-md flex-col border-l bg-[var(--surface)] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img src={selectedApp.icon} alt={selectedApp.name} className="size-11 rounded-xl border bg-white object-contain p-1" />
                <div>
                  <h3 className="text-lg font-semibold">{selectedApp.name}</h3>
                  <div className="text-xs text-[var(--text-muted)]">
                    {selectedApp.category} · {selectedApp.installed || selectedApp.connected ? "Connected" : "Available"}
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedApp(null)} className="studio-btn studio-btn-ghost !p-1.5">
                <X className="size-4" />
              </button>
            </div>

            <p className="mt-4 text-[13px] leading-relaxed text-[var(--text-muted)]">{selectedApp.description}</p>

            {selectedApp.desktop && (
              <div className="mt-5 space-y-2.5 rounded-2xl border bg-[var(--surface-raised)] p-4 text-xs">
                <div className="font-semibold">Windows Executable Path</div>
                <div className="flex gap-1.5">
                  <input
                    value={appExeDraft}
                    onChange={(e) => setAppExeDraft(e.target.value)}
                    placeholder="C:\Program Files\...\app.exe"
                    className="studio-input flex-1 font-mono-code !text-[11px]"
                  />
                  {window.desktopBridge?.pickExecutable && (
                    <button
                      onClick={async () => {
                        const picked = await window.desktopBridge?.pickExecutable({ title: `Locate ${selectedApp.name}` });
                        if (picked) setAppExeDraft(picked);
                      }}
                      className="studio-btn studio-btn-outline !px-2.5"
                      title="Browse Windows executable"
                    >
                      <FolderOpen className="size-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      await api.post(`/api/apps/${selectedApp.id}/configure`, { exePath: appExeDraft.trim(), connected: Boolean(appExeDraft.trim()) });
                      await onRefreshCatalog(false);
                      onNotify(`Saved executable path for ${selectedApp.name}`, "success");
                    }}
                    className="studio-btn studio-btn-primary flex-1"
                  >
                    Save & Connect
                  </button>
                  <button
                    disabled={!appExeDraft && !selectedApp.detectedPath}
                    onClick={async () => {
                      const r = await api.post<{ ok: boolean; error?: string }>(`/api/apps/${selectedApp.id}/launch`, {});
                      onNotify(r.ok ? `Launched ${selectedApp.name}` : r.error || "Launch failed", r.ok ? "success" : "warning");
                    }}
                    className="studio-btn studio-btn-outline disabled:opacity-40"
                  >
                    Launch App
                  </button>
                </div>
              </div>
            )}

            {selectedApp.envKey && (
              <div className="mt-4 space-y-2.5 rounded-2xl border bg-[var(--surface-raised)] p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{selectedApp.envKey}</span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {envStatus[selectedApp.envKey]?.configured ? "Saved" : "Optional token"}
                  </span>
                </div>
                <input
                  type="password"
                  value={appTokenDraft}
                  onChange={(e) => setAppTokenDraft(e.target.value)}
                  placeholder={envStatus[selectedApp.envKey]?.configured ? `Current: ${envStatus[selectedApp.envKey].masked}` : "Paste API token…"}
                  className="studio-input w-full font-mono-code !text-[11px]"
                />
                <button
                  onClick={async () => {
                    await api.post("/api/providers/env", { key: selectedApp.envKey, value: appTokenDraft.trim() });
                    await api.post(`/api/apps/${selectedApp.id}/configure`, { connected: true });
                    setAppTokenDraft("");
                    await onRefreshCatalog(false);
                    onNotify(`Connected ${selectedApp.name} in isolated .env`, "success");
                  }}
                  className="studio-btn studio-btn-primary w-full"
                >
                  Save Token & Connect
                </button>
              </div>
            )}

            {selectedApp.example && (
              <div className="mt-4 rounded-xl border bg-[var(--surface)] p-3.5 text-xs">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">Try asking ArkOS</div>
                <div className="mt-1 italic text-[var(--text)]">&ldquo;{selectedApp.example}&rdquo;</div>
              </div>
            )}

            <div className="mt-auto flex items-center justify-between border-t pt-4">
              {selectedApp.website ? (
                <button
                  onClick={() => openExternal(selectedApp.website)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  Website <ExternalLink className="size-3.5" />
                </button>
              ) : (
                <span />
              )}
              <button
                onClick={() => {
                  const sk = selectedApp.skill || selectedApp.id;
                  const ex = selectedApp.example || `Work with ${selectedApp.name} on my current project`;
                  setSelectedApp(null);
                  onStartChatWithSkill(sk, ex);
                }}
                className="studio-btn studio-btn-primary"
              >
                <Sparkles className="size-3.5" /> Start workflow
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ADD CUSTOM APP / SERVICE MODAL ==================== */}
      {addCustomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setAddCustomModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border bg-[var(--surface)] p-5 shadow-2xl space-y-4 text-xs" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Add an app or service</h3>
              <button onClick={() => setAddCustomModalOpen(false)} className="studio-btn studio-btn-ghost !p-1"><X className="size-4" /></button>
            </div>
            <div className="segmented-track w-full">
              <button onClick={() => setCustomKind("mcp")} className={`segmented-item flex-1 ${customKind === "mcp" ? "segmented-item-active" : ""}`}>MCP Server</button>
              <button onClick={() => setCustomKind("api")} className={`segmented-item flex-1 ${customKind === "api" ? "segmented-item-active" : ""}`}>HTTP API / Service</button>
            </div>
            <input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Name (e.g. Custom Render Farm / Notion MCP)" className="studio-input w-full" />
            <input value={customTarget} onChange={(e) => setCustomTarget(e.target.value)} placeholder={customKind === "mcp" ? "Command or HTTP URL (e.g. npx my-mcp)" : "Base URL (e.g. https://api.service.com)"} className="studio-input w-full font-mono-code" />
            {customKind === "api" && (
              <input type="password" value={customSecret} onChange={(e) => setCustomSecret(e.target.value)} placeholder="API Key / Bearer Token (optional)" className="studio-input w-full font-mono-code" />
            )}
            <div className="flex justify-end gap-2">
              <button onClick={() => setAddCustomModalOpen(false)} className="studio-btn studio-btn-outline">Cancel</button>
              <button
                onClick={async () => {
                  if (!customName.trim()) return;
                  if (customKind === "mcp") {
                    await api.post("/api/mcp-servers", {
                      name: customName.trim(),
                      transport: customTarget.startsWith("http") ? "http" : "stdio",
                      url: customTarget.startsWith("http") ? customTarget : "",
                      command: customTarget.startsWith("http") ? "" : customTarget,
                    });
                  } else {
                    await api.post("/api/custom-connectors", { name: customName.trim(), base_url: customTarget.trim(), secret: customSecret });
                  }
                  setCustomName("");
                  setCustomTarget("");
                  setCustomSecret("");
                  setAddCustomModalOpen(false);
                  await onRefreshCatalog(false);
                  onNotify("Added custom service connector", "success");
                }}
                className="studio-btn studio-btn-primary"
              >
                Add service
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== INTERACTIVE MODEL PLAYGROUND MODAL ==================== */}
      {playgroundOpen && playModel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[1px]" onClick={() => setPlaygroundOpen(false)}>
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border bg-[var(--surface)] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <div className="flex items-center gap-3">
                <img src={playModel.icon} alt={playModel.vendor} className="size-7 rounded-lg border bg-white object-contain p-0.5" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[15px]">{playModel.name}</span>
                    {playModel.isNew && <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-600">New</span>}
                    <span className="rounded bg-[var(--secondary)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">{playModel.modalityLabel}</span>
                  </div>
                  <div className="text-[11.5px] text-[var(--text-muted)]">
                    {playModel.vendor} · Backends: {playModel.providers.join(", ") || "ArkOS Router"}
                  </div>
                </div>
              </div>
              <button onClick={() => setPlaygroundOpen(false)} className="studio-btn studio-btn-ghost !p-1.5"><X className="size-4" /></button>
            </div>

            <div className="grid flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-[1fr_1.15fr]">
              <div className="space-y-4 text-xs">
                <label className="block space-y-1">
                  <span className="font-medium text-[var(--text-muted)]">Model ({models.length} available)</span>
                  <select
                    value={playModel.id}
                    onChange={(e) => {
                      const next = models.find((m) => m.id === e.target.value);
                      if (next) {
                        setPlayModel(next);
                        setPlayResult(null);
                      }
                    }}
                    className="studio-input w-full"
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.modalityLabel} · {m.vendor})
                      </option>
                    ))}
                  </select>
                </label>

                <p className="leading-relaxed text-[var(--text-muted)]">{playModel.description || playModel.summary}</p>

                {playModel.promptGuide && (
                  <div className="rounded-xl border bg-[var(--surface-raised)] p-3">
                    <div className="text-[11px] font-semibold text-[var(--text)]">Prompting tips</div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-muted)]">{playModel.promptGuide}</p>
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="font-medium text-[var(--text-muted)]">Prompt</span>
                  <textarea
                    rows={4}
                    value={playPrompt}
                    onChange={(e) => setPlayPrompt(e.target.value)}
                    className="studio-input w-full leading-relaxed"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  <select value={playAspect} onChange={(e) => setPlayAspect(e.target.value)} className="studio-input !text-xs">
                    <option value="16:9">16:9 Landscape</option>
                    <option value="9:16">9:16 Vertical</option>
                    <option value="1:1">1:1 Square</option>
                    <option value="3:4">3:4 Portrait</option>
                  </select>
                  {playModel.modality === "video" && (
                    <select value={playDuration} onChange={(e) => setPlayDuration(e.target.value)} className="studio-input !text-xs">
                      <option value="4">4 seconds</option>
                      <option value="5">5 seconds</option>
                      <option value="8">8 seconds</option>
                    </select>
                  )}
                </div>

                <button
                  onClick={() => void runPlayground()}
                  disabled={playRunning || !playPrompt.trim()}
                  className="studio-btn studio-btn-primary w-full !py-2.5 !text-[13px]"
                >
                  <Play className="size-3.5 fill-current" /> {playRunning ? "Generating…" : `Run ${playModel.name}`}
                </button>
              </div>

              <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border bg-[var(--surface-raised)] p-4">
                {!playResult && !playRunning && (
                  <div className="text-center text-xs text-[var(--text-muted)]">
                    <Sparkles className="mx-auto mb-2 size-7 opacity-40" />
                    Run a prompt to preview live images, MP4 clips, voiceovers, or chat outputs here.
                  </div>
                )}
                {playRunning && (
                  <div className="text-center text-xs text-[var(--text-muted)]">
                    <RefreshCw className="mx-auto mb-2 size-6 animate-spin" />
                    Routing to {playModel.name}…
                  </div>
                )}
                {playResult && (
                  <div className="w-full space-y-2.5">
                    {playResult.providerUsed && (
                      <div className="text-[11px] text-[var(--text-muted)]">
                        Engine: <span className="font-mono-code font-medium text-[var(--text)]">{playResult.providerUsed}</span>
                      </div>
                    )}
                    {playResult.text && (
                      <pre className="whitespace-pre-wrap rounded-xl border bg-[var(--surface)] p-3.5 text-xs leading-relaxed">
                        {playResult.text}
                      </pre>
                    )}
                    {playResult.url && playResult.mime?.startsWith("video/") && (
                      <video src={playResult.url} controls autoPlay={!settings.reducedMotion && !matchMedia("(prefers-reduced-motion: reduce)").matches} className="max-h-[360px] w-full rounded-xl bg-black" />
                    )}
                    {playResult.url && playResult.mime?.startsWith("audio/") && (
                      <audio src={playResult.url} controls className="w-full" />
                    )}
                    {playResult.url && !playResult.mime?.startsWith("video/") && !playResult.mime?.startsWith("audio/") && (
                      <img src={playResult.url} alt="Playground Output" className="max-h-[380px] w-full rounded-xl object-contain bg-white" />
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
