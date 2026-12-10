import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Clock,
  Crown,
  Download,
  ExternalLink,
  Flame,
  KeyRound,
  Layers,
  Lock,
  RefreshCw,
  Search,
  Sparkles,
  Unlock,
  X,
} from "lucide-react";
import type { DropCatalogItem, ProStatusSummary } from "../types";
import { api } from "../api";

interface DropsPageProps {
  activeProjectId: string | null;
  proStatus: ProStatusSummary | null;
  onRefreshProStatus: () => Promise<void>;
  onReloadSkills: () => Promise<void>;
  onUsePromptInChat: (prompt: string) => void;
  onOpenPlanSettings: () => void;
  onNotify: (title: string, type?: "info" | "success" | "warning" | "error", description?: string) => void;
}

const KIND_TABS = [
  { id: "all", label: "All Drops" },
  { id: "trending", label: "Trending" },
  { id: "template", label: "Templates" },
  { id: "skill", label: "Skills" },
  { id: "style", label: "Video Styles" },
  { id: "workflow", label: "Workflows" },
] as const;

const ACCESS_FILTERS = [
  { id: "all", label: "All" },
  { id: "available", label: "Available Now" },
  { id: "pro", label: "Pro Early Access" },
  { id: "installed", label: "Installed" },
] as const;

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return iso.slice(0, 10);
  }
}

function kindDisplayLabel(kind: DropCatalogItem["kind"]): string {
  if (kind === "style") return "Style Pack";
  if (kind === "workflow") return "Workflow";
  if (kind === "skill") return "Skill";
  return "Template";
}

export function DropsPage({
  activeProjectId,
  proStatus,
  onRefreshProStatus,
  onReloadSkills,
  onUsePromptInChat,
  onOpenPlanSettings,
  onNotify,
}: DropsPageProps) {
  const [drops, setDrops] = useState<DropCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [kindTab, setKindTab] = useState<(typeof KIND_TABS)[number]["id"]>("all");
  const [accessFilter, setAccessFilter] = useState<(typeof ACCESS_FILTERS)[number]["id"]>("all");
  const [query, setQuery] = useState("");
  const [installingId, setInstallingId] = useState<string | null>(null);

  // Upgrade & License Activation Modal
  const [upgradeModalDrop, setUpgradeModalDrop] = useState<DropCatalogItem | null>(null);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [licenseInput, setLicenseInput] = useState("");
  const [activating, setActivating] = useState(false);
  const [activateErr, setActivateErr] = useState<string | null>(null);

  const loadDrops = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ drops: DropCatalogItem[]; vaultConnected: boolean; isPro: boolean }>("/api/pro/drops");
      setDrops(res.drops || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDrops();
  }, [loadDrops]);

  const isPro = Boolean(proStatus?.isPro);
  const checkoutUrl = proStatus?.config.checkoutUrl || "https://polar.sh";
  const priceLabel = proStatus?.priceLabel || "$29/month";

  const filteredDrops = useMemo(() => {
    const q = query.trim().toLowerCase();
    return drops.filter((d) => {
      if (kindTab === "trending" && !d.trending) return false;
      if (kindTab !== "all" && kindTab !== "trending" && d.kind !== kindTab) return false;
      if (accessFilter === "available" && !d.canInstallNow) return false;
      if (accessFilter === "pro" && d.isFreeNow) return false;
      if (accessFilter === "installed" && !d.installed) return false;
      if (q) {
        const hay = `${d.title} ${d.tagline} ${d.category} ${d.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [drops, kindTab, accessFilter, query]);

  const handleInstall = async (drop: DropCatalogItem) => {
    if (!drop.canInstallNow) {
      setUpgradeModalDrop(drop);
      setActivateErr(null);
      setUpgradeModalOpen(true);
      return;
    }
    setInstallingId(drop.id);
    try {
      const res = await api.post<{ ok: boolean; message: string; composerPrompt: string }>(`/api/pro/drops/${drop.id}/install`, {
        projectId: activeProjectId,
      });
      await Promise.all([loadDrops(), onRefreshProStatus(), onReloadSkills()]);
      onNotify(res.message, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not install drop";
      onNotify(msg, "warning");
    } finally {
      setInstallingId(null);
    }
  };

  const handleUseInChat = async (drop: DropCatalogItem) => {
    try {
      const res = await api.post<{ composerPrompt: string }>(`/api/pro/drops/${drop.id}/use`, {});
      onUsePromptInChat(res.composerPrompt || `Use the "${drop.title}" template on my project.`);
    } catch {
      await handleInstall(drop);
    }
  };

  const handleActivateLicense = async () => {
    if (!licenseInput.trim()) return;
    setActivating(true);
    setActivateErr(null);
    try {
      const res = await api.post<{ ok: boolean; message: string }>("/api/pro/activate", {
        licenseKey: licenseInput.trim(),
      });
      await Promise.all([onRefreshProStatus(), loadDrops()]);
      setLicenseInput("");
      setUpgradeModalOpen(false);
      onNotify(res.message, "success");
    } catch (err) {
      setActivateErr(err instanceof Error ? err.message : "License activation failed");
    } finally {
      setActivating(false);
    }
  };

  const openExternal = (url: string) => {
    if (window.desktopBridge?.openExternal) void window.desktopBridge.openExternal(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  };

  const earlyCount = drops.filter((d) => !d.isFreeNow).length;
  const freeCount = drops.filter((d) => d.isFreeNow).length;

  return (
    <div className="h-full overflow-y-auto bg-[var(--canvas)]">
      <div className="mx-auto max-w-[1180px] px-8 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-[28px] font-semibold tracking-tight text-[var(--text)]">Drops &amp; Templates</h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  isPro ? "bg-[#111113] text-white" : "bg-[var(--secondary)] text-[var(--text-muted)]"
                }`}
              >
                {isPro ? <Crown className="size-3" /> : <Unlock className="size-3" />}
                {isPro ? "ArkOS Pro Active" : "Open Source · Free"}
              </span>
            </div>
            <p className="text-[13px] text-[var(--text-muted)]">
              Fresh templates, skills, video styles, and trending workflows — instant access on ArkOS Pro, free for everyone 30 days after release.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => void loadDrops()} className="studio-btn studio-btn-outline">
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
            {isPro ? (
              <button onClick={onOpenPlanSettings} className="studio-btn studio-btn-outline">
                <Crown className="size-3.5" /> Manage Pro Plan
              </button>
            ) : (
              <button
                onClick={() => {
                  setUpgradeModalDrop(null);
                  setActivateErr(null);
                  setUpgradeModalOpen(true);
                }}
                className="studio-btn studio-btn-primary"
              >
                <Sparkles className="size-3.5" /> Unlock Instant Drops · {priceLabel}
              </button>
            )}
          </div>
        </div>

        {/* Honest Open-Core + 30-Day Early-Access Banner */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 max-w-2xl">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border bg-white text-[var(--text)]">
              <Layers className="size-4" strokeWidth={1.7} />
            </div>
            <div className="space-y-0.5">
              <div className="text-[13.5px] font-semibold text-[var(--text)]">
                100% Open-Source Core · 30-Day Early-Access Drops
              </div>
              <p className="text-[12.5px] leading-relaxed text-[var(--text-muted)]">
                ArkOS is free and open source forever. Subscribe to <strong>ArkOS Pro ({priceLabel})</strong> to install brand-new trending templates, skills, and styles the minute they drop — or wait 30 days and every drop unlocks automatically for free.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-[12px]">
            <div className="text-right">
              <div className="font-semibold text-[var(--text)]">{earlyCount} New Pro Drops</div>
              <div className="text-[11px] text-[var(--text-muted)]">{freeCount} Free Open-Source Drops</div>
            </div>
            {!isPro && (
              <button
                onClick={() => {
                  setUpgradeModalDrop(null);
                  setActivateErr(null);
                  setUpgradeModalOpen(true);
                }}
                className="studio-btn studio-btn-outline !bg-white"
              >
                <KeyRound className="size-3.5" /> Enter License Key
              </button>
            )}
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="segmented-track">
              {KIND_TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setKindTab(t.id)}
                  className={`segmented-item ${kindTab === t.id ? "segmented-item-active" : ""}`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search templates, skills..."
                className="studio-input w-full !pl-8 !py-1.5 !text-[12.5px]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {ACCESS_FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setAccessFilter(f.id)}
                className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition ${
                  accessFilter === f.id
                    ? "bg-[var(--text)] text-white"
                    : "text-[var(--text-muted)] hover:bg-[var(--secondary)] hover:text-[var(--text)]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Drops Grid — True Vertical Portrait Reel Framing */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredDrops.map((drop) => {
            const busy = installingId === drop.id;
            return (
              <div
                key={drop.id}
                className="studio-card flex flex-col overflow-hidden transition hover:border-[var(--text)]/30 hover:shadow-[0_8px_28px_rgba(0,0,0,0.06)]"
              >
                {/* Clean Status Strip ABOVE Artwork (never covers headlines or faces!) */}
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="rounded-md bg-[var(--secondary)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text)]">
                      {kindDisplayLabel(drop.kind)}
                    </span>
                    {drop.trending && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-[#111113] px-1.5 py-0.5 text-[10px] font-medium text-white">
                        <Flame className="size-2.5 text-amber-400" /> Hot
                      </span>
                    )}
                  </div>

                  {drop.installed ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                      <Check className="size-2.5 stroke-[2.5]" /> Installed
                    </span>
                  ) : drop.isFreeNow ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      <Unlock className="size-2.5" /> Free
                    </span>
                  ) : isPro ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#111113] px-2 py-0.5 text-[10px] font-semibold text-white">
                      <Crown className="size-2.5 text-amber-300" /> Pro
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50/70 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                      <Clock className="size-2.5 text-amber-600" /> Free in {drop.daysUntilFree}d
                    </span>
                  )}
                </div>

                {/* Natural Vertical 9:15 Portrait Reel Preview (plays live loop on hover!) */}
                <div
                  className="group/vid relative aspect-[9/15] w-full overflow-hidden border-b border-[var(--border)] bg-[#111113]"
                  onMouseEnter={(e) => {
                    const v = e.currentTarget.querySelector("video");
                    if (v) void v.play().catch(() => {});
                  }}
                  onMouseLeave={(e) => {
                    const v = e.currentTarget.querySelector("video");
                    if (v) {
                      v.pause();
                      v.currentTime = 0;
                    }
                  }}
                >
                  <img
                    src={drop.previewImage}
                    alt={drop.title}
                    className="h-full w-full object-cover object-top transition duration-300 group-hover/vid:scale-[1.02]"
                  />
                  {drop.previewVideo && (
                    <video
                      src={drop.previewVideo}
                      poster={drop.previewImage}
                      muted
                      loop
                      playsInline
                      preload="none"
                      className="absolute inset-0 h-full w-full object-cover object-top opacity-0 transition duration-200 group-hover/vid:opacity-100"
                    />
                  )}
                </div>

                {/* Body */}
                <div className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-[var(--text-muted)]">
                      <span className="truncate">{drop.category}</span>
                      <span className="shrink-0">
                        {drop.isFreeNow
                          ? `Free since ${formatShortDate(drop.freeUnlockAt)}`
                          : `Free ${formatShortDate(drop.freeUnlockAt)}`}
                      </span>
                    </div>
                    <h3 className="text-[14px] font-semibold leading-snug text-[var(--text)]">{drop.title}</h3>
                    <p className="line-clamp-2 text-[12px] leading-relaxed text-[var(--text-muted)]">{drop.tagline}</p>

                    {drop.includedItems.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {drop.includedItems.slice(0, 2).map((item) => (
                          <span
                            key={item}
                            className="rounded-md bg-[var(--secondary)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card Action */}
                  <div className="pt-0.5">
                    {drop.installed ? (
                      <button
                        onClick={() => void handleUseInChat(drop)}
                        className="studio-btn studio-btn-primary w-full !text-[12px]"
                      >
                        <span>Use in Chat</span>
                        <ArrowRight className="size-3.5" />
                      </button>
                    ) : drop.canInstallNow ? (
                      <button
                        disabled={busy}
                        onClick={() => void handleInstall(drop)}
                        className="studio-btn studio-btn-primary w-full !text-[12px]"
                      >
                        <Download className="size-3.5" />
                        <span>{busy ? "Installing…" : drop.isFreeNow ? "Install Free" : "Install Instantly"}</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => void handleInstall(drop)}
                        className="studio-btn studio-btn-outline w-full !text-[12px]"
                      >
                        <Lock className="size-3 text-[var(--text-muted)]" />
                        <span>Unlock with Pro</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {filteredDrops.length === 0 && !loading && (
          <div className="studio-card p-10 text-center text-xs text-[var(--text-muted)]">
            No drops match your filter. Try switching back to <strong>All Drops</strong>.
          </div>
        )}
      </div>

      {/* Upgrade to ArkOS Pro ($29/mo) & License Activation Modal */}
      {upgradeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[1px]"
          onClick={() => setUpgradeModalOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border bg-[var(--surface)] p-6 shadow-2xl space-y-5 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img src="/arkos-logo.png" alt="ArkOS" className="size-9 rounded-xl border bg-white object-contain p-1" />
                <div>
                  <h3 className="text-base font-semibold text-[var(--text)]">
                    {upgradeModalDrop ? `Unlock "${upgradeModalDrop.title}" Today` : "Upgrade to ArkOS Pro"}
                  </h3>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    {upgradeModalDrop
                      ? `Instant access with ArkOS Pro (${priceLabel}), or wait ${upgradeModalDrop.daysUntilFree} days when it unlocks free on ${formatShortDate(upgradeModalDrop.freeUnlockAt)}.`
                      : `Get instant Day-1 access to every new template, skill, and trending video style drop.`}
                  </p>
                </div>
              </div>
              <button onClick={() => setUpgradeModalOpen(false)} className="studio-btn studio-btn-ghost !p-1">
                <X className="size-4" />
              </button>
            </div>

            {/* Honest 2-Column Tier Comparison */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border bg-[var(--surface-raised)] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[13.5px]">Open Source</span>
                  <span className="font-semibold text-[13.5px]">$0</span>
                </div>
                <ul className="space-y-1.5 text-[11.5px] text-[var(--text-muted)]">
                  <li className="flex items-center gap-1.5"><Check className="size-3.5 text-emerald-600 shrink-0" /> Full ArkOS desktop app forever</li>
                  <li className="flex items-center gap-1.5"><Check className="size-3.5 text-emerald-600 shrink-0" /> Bring your own Claude, Codex, Ollama &amp; MCPs</li>
                  <li className="flex items-center gap-1.5"><Check className="size-3.5 text-emerald-600 shrink-0" /> Every drop unlocks free after 30 days</li>
                </ul>
              </div>

              <div className="rounded-xl border-2 border-[#111113] bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 font-semibold text-[13.5px]">
                    <Crown className="size-3.5" /> ArkOS Pro
                  </span>
                  <span className="font-bold text-[13.5px]">{priceLabel}</span>
                </div>
                <ul className="space-y-1.5 text-[11.5px] text-[var(--text)]">
                  <li className="flex items-center gap-1.5"><Check className="size-3.5 text-emerald-600 shrink-0" /> Everything in Open Source</li>
                  <li className="flex items-center gap-1.5"><Check className="size-3.5 text-emerald-600 shrink-0" /><span><strong>Instant Day-1 access</strong> to every new drop</span></li>
                  <li className="flex items-center gap-1.5"><Check className="size-3.5 text-emerald-600 shrink-0" /> Trending styles, workflows &amp; skills first</li>
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => openExternal(checkoutUrl)}
                className="studio-btn studio-btn-primary flex-1 !py-2.5 !text-[13px]"
              >
                <Sparkles className="size-3.5" /> Subscribe to ArkOS Pro — {priceLabel}
                <ExternalLink className="size-3.5" />
              </button>
            </div>

            {/* Activate Existing License Key */}
            <div className="border-t pt-4 space-y-2">
              <div className="font-semibold text-[var(--text)]">Already subscribed? Activate your License Key</div>
              <div className="flex gap-2">
                <input
                  value={licenseInput}
                  onChange={(e) => setLicenseInput(e.target.value)}
                  placeholder="Paste your Polar.sh or Lemon Squeezy license key..."
                  className="studio-input flex-1 font-mono-code"
                />
                <button
                  disabled={activating || !licenseInput.trim()}
                  onClick={() => void handleActivateLicense()}
                  className="studio-btn studio-btn-outline"
                >
                  <KeyRound className="size-3.5" /> {activating ? "Verifying…" : "Activate"}
                </button>
              </div>
              {activateErr && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900">
                  {activateErr}
                </div>
              )}
              <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--text-muted)]">
                <span>Cancel anytime · Installed templates stay yours.</span>
                <button
                  onClick={() => {
                    setUpgradeModalOpen(false);
                    onOpenPlanSettings();
                  }}
                  className="underline hover:text-[var(--text)]"
                >
                  Configure Vault URL
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
