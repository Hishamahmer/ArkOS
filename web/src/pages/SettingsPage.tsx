import { useEffect, useState } from "react";
import {
  Archive,
  CheckCircle2,
  Cpu,
  Crown,
  DownloadCloud,
  ExternalLink,
  FlaskConical,
  FolderKanban,
  GitBranch,
  KeyRound,
  Keyboard,
  Lock,
  MessageSquare,
  Palette,
  Plug,
  RefreshCw,
  RotateCcw,
  Scale,
  Settings,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Wrench,
  Zap,
} from "lucide-react";
import type { ActivationSummary, PetRecord, ProStatusSummary, Thread } from "../types";
import { BUILTIN_THEME_LIST, resolveThemeColors } from "../themes";
import { api } from "../api";

const SETTINGS_SECTIONS = [
  { id: "general", label: "General", Icon: Settings },
  { id: "updates", label: "Updates", Icon: DownloadCloud },
  { id: "appearance", label: "Appearance & Themes", Icon: Palette },
  { id: "chats", label: "Chats & Engine", Icon: MessageSquare },
  { id: "projects", label: "Projects", Icon: FolderKanban },
  { id: "connections", label: "Connections (.env)", Icon: Plug },
  { id: "creative", label: "Creative Defaults", Icon: Sliders },
  { id: "skills", label: "Skills", Icon: Zap },
  { id: "keybindings", label: "Keybindings", Icon: Keyboard },
  { id: "permissions", label: "Permissions", Icon: Shield },
  { id: "source-control", label: "Source Control", Icon: GitBranch },
  { id: "phone", label: "Phone Remote", Icon: Smartphone },
  { id: "pets", label: "Studio Spark", Icon: Sparkles },
  { id: "plan", label: "Plan & Pro Drops", Icon: Crown },
  { id: "privacy", label: "Privacy", Icon: Lock },
  { id: "archived", label: "Archived Chats", Icon: Archive },
  { id: "labs", label: "Labs", Icon: FlaskConical },
  { id: "diagnostics", label: "Diagnostics", Icon: Cpu },
  { id: "troubleshooting", label: "Troubleshooting", Icon: Wrench },
  { id: "open-source-licenses", label: "Licenses", Icon: Scale },
];

export function SettingsPage({
  initialSection = "appearance",
  settings,
  onPatchSettings,
  onOpenThemeEditor,
  onOpenConnectors,
  onOpenSkills,
  onReloadThreads,
  onReloadPet,
  onReloadProStatus,
  activation,
  onLockArkOS,
  onNotify,
}: {
  initialSection?: string;
  settings: Record<string, unknown>;
  onPatchSettings: (patch: Record<string, unknown>) => Promise<void>;
  onOpenThemeEditor: () => void;
  onOpenConnectors: () => void;
  onOpenSkills: () => void;
  onReloadThreads: () => void;
  onReloadPet: () => void;
  onReloadProStatus?: () => Promise<void>;
  activation?: ActivationSummary | null;
  onLockArkOS?: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [section, setSection] = useState(initialSection);
  const [pairing, setPairing] = useState<{ pairUrl: string; qrDataUrl: string; lanIp: string; port: number; token?: string; externalAgentPrompt?: string } | null>(null);
  const [diag, setDiag] = useState<Record<string, unknown> | null>(null);
  const [petsData, setPetsData] = useState<{ pets: PetRecord[]; species: Array<{ id: string; name: string; style: string; accent: string; personality: string }> } | null>(null);
  const [archived, setArchived] = useState<Thread[]>([]);
  const [updateInfo, setUpdateInfo] = useState<{
    ok: boolean;
    repo: string;
    currentVersion: string;
    latestVersion: string;
    hasUpdate: boolean;
    status: string;
    releaseName: string;
    releaseNotes: string;
    publishedAt: string | null;
    releaseUrl: string;
    otaAsset: { name: string; size: number; downloadUrl: string } | null;
    installerAsset: { name: string; size: number; downloadUrl: string } | null;
    checkedAt: string;
    error?: string;
  } | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [restartReady, setRestartReady] = useState<string | null>(null);
  const [updateRepoInput, setUpdateRepoInput] = useState("Hishamahmer/ArkOS");
  const [proStatus, setProStatus] = useState<ProStatusSummary | null>(null);
  const [proKeyDraft, setProKeyDraft] = useState("");
  const [proBusy, setProBusy] = useState(false);
  const [proErr, setProErr] = useState<string | null>(null);
  const [vaultUrlDraft, setVaultUrlDraft] = useState("");
  const [checkoutUrlDraft, setCheckoutUrlDraft] = useState("https://polar.sh");
  const [billingProviderDraft, setBillingProviderDraft] = useState<"polar" | "lemonsqueezy">("polar");
  const [polarOrgDraft, setPolarOrgDraft] = useState("");

  const loadProSection = async () => {
    try {
      const res = await api.get<ProStatusSummary>("/api/pro/status");
      setProStatus(res);
      setVaultUrlDraft(res.config.vaultUrl || "");
      setCheckoutUrlDraft(res.config.checkoutUrl || "https://polar.sh");
      setBillingProviderDraft(res.config.billingProvider || "polar");
      setPolarOrgDraft(res.config.polarOrganizationId || "");
    } catch {}
  };

  const runUpdateCheck = async () => {
    setCheckingUpdate(true);
    try {
      const res = await api.get<typeof updateInfo>("/api/updates/check");
      setUpdateInfo(res);
      if (res?.repo) setUpdateRepoInput(res.repo);
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (section === "phone") void api.get<typeof pairing>("/api/pairing").then(setPairing);
    if (section === "diagnostics" || section === "troubleshooting") void api.get<Record<string, unknown>>("/api/diagnostics").then(setDiag);
    if (section === "pets") void api.get<typeof petsData>("/api/pets").then(setPetsData);
    if (section === "updates") void runUpdateCheck();
    if (section === "plan") void loadProSection();
    if (section === "archived") {
      void api.get<{ threads: Thread[] }>("/api/threads?archived=1").then((r) => setArchived(r.threads.filter((t) => Boolean(t.archived_at))));
    }
  }, [section]);

  const themeId = String(settings.themeId || "default-white");
  const appearance = (settings.appearance as "light" | "dark" | "system") || "light";

  const toggleRow = (key: string, label: string, desc: string) => (
    <div key={key} className="flex items-center justify-between gap-4 rounded-xl border bg-[var(--surface)] p-3.5">
      <div>
        <div className="text-xs font-semibold">{label}</div>
        <div className="text-[11px] text-[var(--text-muted)]">{desc}</div>
      </div>
      <input
        type="checkbox"
        checked={Boolean(settings[key])}
        onChange={(e) => void onPatchSettings({ [key]: e.target.checked })}
        className="size-4 accent-[var(--accent)]"
      />
    </div>
  );

  const primaryPet = petsData?.pets[0] || null;

  return (
    <div className="flex h-full overflow-hidden">
      {/* Settings 20-Section Rail */}
      <div className="w-56 shrink-0 overflow-y-auto border-r bg-[var(--surface)]/50 p-3 space-y-0.5">
        <div className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Settings (20)</div>
        {SETTINGS_SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => setSection(s.id)}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
              section === s.id ? "bg-[var(--accent)]/15 text-[var(--accent)] font-semibold" : "text-[var(--text-muted)] hover:bg-[var(--sidebar-row-hover)] hover:text-[var(--text)]"
            }`}
          >
            <s.Icon className="size-3.5 shrink-0" />
            <span className="truncate">{s.label}</span>
          </button>
        ))}
      </div>

      {/* Section Content */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {section === "appearance" && (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif-display text-2xl">Appearance &amp; Themes</h2>
                  <p className="text-xs text-[var(--text-muted)]">Pure white ArkOS desktop default plus 9 curated OKLCH themes &amp; live custom token editor.</p>
                </div>
                <button onClick={onOpenThemeEditor} className="studio-btn studio-btn-primary">
                  <Palette className="size-3.5" /> Open Live Theme Editor
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(["light", "dark", "system"] as const).map((a) => (
                  <button key={a} onClick={() => void onPatchSettings({ appearance: a })} className={`studio-btn capitalize ${appearance === a ? "studio-btn-primary" : "studio-btn-outline"}`}>{a}</button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {BUILTIN_THEME_LIST.map((t) => {
                  const sw = resolveThemeColors(t.id, appearance).colors;
                  return (
                    <button
                      key={t.id}
                      onClick={() => void onPatchSettings({ themeId: t.id })}
                      className={`studio-card p-3 text-left transition ${themeId === t.id ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/30" : ""}`}
                    >
                      <div className="mb-2 flex gap-1.5">
                        <span className="h-7 flex-1 rounded-md border" style={{ background: sw.canvas }} />
                        <span className="h-7 flex-1 rounded-md border" style={{ background: sw.sidebar }} />
                        <span className="h-7 w-7 rounded-md" style={{ background: sw.accent }} />
                      </div>
                      <div className="text-xs font-semibold">{t.label}</div>
                      <div className="font-mono-code text-[10px] text-[var(--text-muted)]">{t.id}</div>
                    </button>
                  );
                })}
              </div>
              {toggleRow("reducedMotion", "Reduced Motion", "Disable cosmos starfield animations and floating transitions.")}

              {/* UI Simplification Controls (Exact T3 Code Simplification Panel!) */}
              <div className="space-y-3 border-t pt-4">
                <div className="text-sm font-semibold">Interface Simplification &amp; Thread Details</div>
                <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                  {([
                    { id: "creative", label: "Creative / Knowledge Work", desc: "Clean studio canvas focused on video, design, research, and writing — hides Git/code clutter." },
                    { id: "engineering", label: "Software Engineering", desc: "Full developer dock with Git Diff, Pull Requests, Worktrees, and code diagnostics." },
                  ] as const).map((mode) => (
                    <button
                      key={mode.id}
                      onClick={() => void onPatchSettings({ interfaceLayout: mode.id })}
                      className={`studio-card p-3.5 text-left transition ${
                        (settings.interfaceLayout || "creative") === mode.id ? "border-[var(--text)] ring-1 ring-[var(--text)]" : ""
                      }`}
                    >
                      <div className="font-semibold">{mode.label}</div>
                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">{mode.desc}</p>
                    </button>
                  ))}
                </div>

                {toggleRow("boringSidebar", "Compact Sidebar (Group by Project)", "Group threads compactly underneath each project folder in the left sidebar.")}

                <div className="rounded-xl border bg-[var(--surface)] p-3.5 space-y-2 text-xs">
                  <div className="font-semibold">Show in Thread Header / Details</div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {([
                      { k: "lineage", label: "Agent Lineage" },
                      { k: "usageLimits", label: "Usage Limits" },
                      { k: "contextWindow", label: "Context Window" },
                      { k: "changes", label: "Git Changes / Diff" },
                      { k: "projectScripts", label: "Project Scripts" },
                      { k: "sideChats", label: "Side Chats" },
                    ] as const).map((item) => {
                      const td = (settings.threadDetails as Record<string, boolean> | undefined) || {
                        lineage: true,
                        usageLimits: true,
                        contextWindow: true,
                        changes: false,
                        projectScripts: false,
                        sideChats: false,
                      };
                      const checked = Boolean(td[item.k]);
                      return (
                        <label key={item.k} className="flex items-center gap-2 rounded-lg bg-[var(--surface-raised)] px-2.5 py-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => void onPatchSettings({ threadDetails: { ...td, [item.k]: e.target.checked } })}
                            className="accent-[var(--text)]"
                          />
                          <span>{item.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          {section === "general" && (
            <div className="space-y-3">
              <h2 className="font-serif-display text-2xl">General</h2>
              {toggleRow("soundNotifications", "Completion Sound Notifications", "Play subtle studio chime when long renders or chats finish.")}
              {toggleRow("learningEnabled", "Workspace Learning & Memory", "Remember project conventions, brand palettes, and recurring preferences locally.")}
            </div>
          )}

          {section === "updates" && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif-display text-2xl">Software Updates</h2>
                  <p className="text-[var(--text-muted)]">
                    ArkOS checks GitHub Releases automatically so everyone who installs ArkOS gets new features in one click — without losing keys, projects, or chats.
                  </p>
                </div>
                <button
                  onClick={() => void runUpdateCheck()}
                  disabled={checkingUpdate}
                  className="studio-btn studio-btn-outline"
                >
                  <RefreshCw className={`size-3.5 ${checkingUpdate ? "animate-spin" : ""}`} />
                  {checkingUpdate ? "Checking GitHub…" : "Check for Updates"}
                </button>
              </div>

              <div className="studio-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <img src="/arkos-logo.png" alt="ArkOS" className="size-11 rounded-xl border bg-white object-contain p-1" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">ArkOS</span>
                        <span className="rounded-md border border-[var(--border)] bg-[var(--surface-raised)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Public Beta
                        </span>
                        <span className="rounded-md bg-[var(--secondary)] px-2 py-0.5 font-mono-code text-[11px]">
                          v{updateInfo?.currentVersion || "1.1.0-beta.1"}
                        </span>
                        {updateInfo?.hasUpdate ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            v{updateInfo.latestVersion} available
                          </span>
                        ) : (
                          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-700">
                            {updateInfo?.status === "error" ? "Offline / Retry" : "Up to date"}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                        Release channel: <code className="font-mono-code">github.com/{updateInfo?.repo || updateRepoInput}</code>
                        {updateInfo?.publishedAt ? ` · Latest release ${new Date(updateInfo.publishedAt).toLocaleDateString()}` : ""}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {restartReady ? (
                      <button
                        onClick={async () => {
                          if (window.desktopBridge?.restartApp) {
                            await window.desktopBridge.restartApp();
                          } else {
                            window.location.reload();
                          }
                        }}
                        className="studio-btn studio-btn-primary"
                      >
                        <RotateCcw className="size-3.5" /> Restart to Launch v{restartReady}
                      </button>
                    ) : (
                      <>
                        {updateInfo?.hasUpdate && updateInfo.otaAsset && (
                          <button
                            disabled={applyingUpdate}
                            onClick={async () => {
                              setApplyingUpdate(true);
                              try {
                                const res = await api.post<{ ok: boolean; updatedTo: string; message: string }>("/api/updates/apply", {});
                                setRestartReady(res.updatedTo);
                                onNotify(res.message);
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : "Update failed");
                              } finally {
                                setApplyingUpdate(false);
                              }
                            }}
                            className="studio-btn studio-btn-primary"
                          >
                            <DownloadCloud className="size-3.5" />
                            {applyingUpdate ? "Downloading & Verifying…" : `Install Update v${updateInfo.latestVersion}`}
                          </button>
                        )}
                        {updateInfo?.installerAsset && (
                          <a
                            href={updateInfo.installerAsset.downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="studio-btn studio-btn-outline"
                          >
                            <DownloadCloud className="size-3.5" /> Download Installer (.exe)
                          </a>
                        )}
                        <a
                          href={updateInfo?.releaseUrl || `https://github.com/${updateRepoInput}/releases`}
                          target="_blank"
                          rel="noreferrer"
                          className="studio-btn studio-btn-outline"
                        >
                          <ExternalLink className="size-3.5" /> View Releases
                        </a>
                      </>
                    )}
                  </div>
                </div>

                {updateInfo?.error && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-800">
                    Could not reach GitHub right now: {updateInfo.error}
                  </div>
                )}

                {updateInfo?.releaseNotes && (
                  <div className="rounded-xl border bg-[var(--surface-raised)] p-3.5 space-y-1.5">
                    <div className="font-semibold text-[var(--text)]">{updateInfo.releaseName}</div>
                    <pre className="whitespace-pre-wrap font-sans text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                      {updateInfo.releaseNotes}
                    </pre>
                  </div>
                )}

                <div className="border-t pt-3.5 flex flex-wrap items-end gap-2">
                  <label className="flex-1 min-w-[220px] space-y-1">
                    <span className="font-medium text-[var(--text-muted)]">GitHub Releases Repository (owner/repo)</span>
                    <input
                      value={updateRepoInput}
                      onChange={(e) => setUpdateRepoInput(e.target.value)}
                      placeholder="Hishamahmer/ArkOS"
                      className="studio-input w-full font-mono-code"
                    />
                  </label>
                  <button
                    onClick={async () => {
                      await api.patch("/api/updates/config", { repo: updateRepoInput });
                      onNotify(`Saved update channel: ${updateRepoInput}`);
                      await runUpdateCheck();
                    }}
                    className="studio-btn studio-btn-outline"
                  >
                    Save Channel
                  </button>
                </div>
              </div>
            </div>
          )}

          {section === "chats" && (
            <div className="space-y-4">
              <h2 className="font-serif-display text-2xl">Chats &amp; Engine</h2>
              <div className="rounded-xl border bg-[var(--surface)] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold">Follow-Up Behavior While Agent Runs</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Steer interrupts and redirects immediately; Queue waits for the current turn to finish.</div>
                </div>
                <div className="segmented-track">
                  {(["steer", "queue"] as const).map((b) => (
                    <button
                      key={b}
                      onClick={() => void onPatchSettings({ followupBehavior: b })}
                      className={`segmented-item capitalize ${((settings.followupBehavior as string) || "steer") === b ? "segmented-item-active" : ""}`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border bg-[var(--surface)] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold">Tool Calls in Chat</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Zen summarizes tool calls cleanly into a single pill; Detailed lists every command/tool separately.</div>
                </div>
                <div className="segmented-track">
                  {(["zen", "detailed"] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => void onPatchSettings({ toolCallsMode: m })}
                      className={`segmented-item capitalize ${((settings.toolCallsMode as string) || "zen") === m ? "segmented-item-active" : ""}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              {toggleRow("autoHandoffEnabled", "Auto-Handoff on Rate / Billing Limits", "Automatically hand off a running thread from Claude → Codex → Gemini → Ollama if a subscription hits its quota.")}
              {toggleRow("conversationCollaboration", "Multi-Chat Collaboration & Orchestrator MCP", "Allow CLI agents to spawn parallel sub-agents across your other connected CLI subscriptions.")}
              {toggleRow("autoSettleThreads", "Auto-Settle Completed Threads", "Move settled conversations cleanly into the Settled group.")}
            </div>
          )}

          {section === "creative" && (
            <div className="space-y-4 text-xs">
              <h2 className="font-serif-display text-2xl">Creative Tool Defaults</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { key: "creativeMotionTool", label: "Motion Graphics", opts: ["hyperframes", "remotion", "manim", "after-effects", "arkos-design"] },
                  { key: "creativeEditingTool", label: "Video Editing", opts: ["arkos-video", "davinci-resolve", "ffmpeg", "premiere", "capcut"] },
                  { key: "creative3dTool", label: "3D & VFX", opts: ["blender", "cinema-4d", "houdini", "unreal", "none"] },
                  { key: "creativeDesignTool", label: "Graphic Design", opts: ["arkos-design", "figma", "photoshop", "illustrator"] },
                  { key: "creativeAudioTool", label: "Music & DAW", opts: ["arkos-daw", "ableton", "reaper", "logic-pro"] },
                  { key: "creativeGamingTool", label: "Game Engine", opts: ["threejs", "godot", "unity", "phaser", "roblox"] },
                ].map((f) => (
                  <label key={f.key} className="studio-card p-3 space-y-1.5">
                    <span className="font-semibold">{f.label}</span>
                    <select value={String(settings[f.key] || f.opts[0])} onChange={(e) => void onPatchSettings({ [f.key]: e.target.value })} className="studio-input w-full">
                      {f.opts.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </label>
                ))}
              </div>
              {toggleRow("voiceFixDenoise", "Voice-Fix Broadcast Mastering", "Apply automatic -16 LUFS loudness normalization and denoise on rendered voice takes.")}
            </div>
          )}

          {section === "phone" && (
            <div className="space-y-4 text-xs">
              <h2 className="font-serif-display text-2xl">Phone Remote &amp; External Agent Control</h2>
              <p className="text-[var(--text-muted)]">
                Scan with your phone on the same Wi-Fi (or via Tailscale) to monitor threads and launch Claude / Codex / Ollama sessions remotely from your mobile browser — or connect external agents like Hermes, Dots, or Duet.
              </p>
              {pairing && (
                <>
                  <div className="studio-card p-5 flex flex-wrap items-center gap-6">
                    <img src={pairing.qrDataUrl} alt="Phone pairing QR" className="size-44 rounded-xl border bg-white p-2" />
                    <div className="space-y-2.5 flex-1 min-w-[200px]">
                      <div className="font-semibold">Mobile Remote App URL</div>
                      <code className="block rounded-lg bg-[var(--code-bg)] p-2 font-mono-code text-[11px] break-all">{pairing.pairUrl}</code>
                      <div className="flex flex-wrap gap-2">
                        <a href="/?mobile=1" target="_blank" rel="noreferrer" className="studio-btn studio-btn-primary">
                          Preview Mobile UI →
                        </a>
                        <button
                          onClick={async () => {
                            await api.post("/api/pairing/rotate", {});
                            const next = await api.get<typeof pairing>("/api/pairing");
                            setPairing(next);
                            onNotify("Rotated pairing token & QR code");
                          }}
                          className="studio-btn studio-btn-outline"
                        >
                          <RefreshCw className="size-3.5" /> Rotate Token
                        </button>
                      </div>
                    </div>
                  </div>

                  {pairing.externalAgentPrompt && (
                    <div className="studio-card p-5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold">Connect Hermes / Dots / GrokBot / Duet to ArkOS</div>
                        <button
                          onClick={() => {
                            void navigator.clipboard.writeText(pairing.externalAgentPrompt || "");
                            onNotify("Copied External Agent Connect Prompt to clipboard!");
                          }}
                          className="studio-btn studio-btn-outline !py-1"
                        >
                          Copy Connect Prompt
                        </button>
                      </div>
                      <pre className="rounded-xl bg-[var(--code-bg)] p-3 font-mono-code text-[11px] leading-relaxed whitespace-pre-wrap break-all">
                        {pairing.externalAgentPrompt}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {section === "pets" && (
            <div className="space-y-4 text-xs">
              <h2 className="font-serif-display text-2xl">Studio Spark</h2>
              <p className="text-[var(--text-muted)]">Your signature ArkOS Spark levels up every time you ship chats, flows, and renders.</p>
              {primaryPet && (
                <div className="studio-card p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex size-20 items-center justify-center rounded-2xl border bg-gradient-to-br from-zinc-900 via-slate-800 to-blue-950 shadow-sm animate-pet-float">
                      <svg viewBox="0 0 64 64" className="size-11" fill="none">
                        <path
                          d="M32 6L38.5 25.5L58 32L38.5 38.5L32 58L25.5 38.5L6 32L25.5 25.5L32 6Z"
                          fill={primaryPet.stage === "egg" ? "#e2e8f0" : "#60a5fa"}
                          stroke="#ffffff"
                          strokeWidth="2"
                          strokeLinejoin="round"
                        />
                        <circle cx="32" cy="32" r="5" fill="#111113" />
                      </svg>
                    </div>
                    <div>
                      <div className="text-lg font-bold">{primaryPet.name}</div>
                      <div className="text-[var(--text-muted)]">
                        State: <strong className="capitalize">{primaryPet.stage === "egg" ? "Dormant Spark" : "Ignited Nova"}</strong> · {primaryPet.xp} XP · Vibe: {primaryPet.mood}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {primaryPet.stage === "egg" && (
                      <button
                        onClick={async () => {
                          await api.post("/api/pets/action", { action: "hatch", petId: primaryPet.id });
                          setPetsData(await api.get<typeof petsData>("/api/pets"));
                          onReloadPet();
                          onNotify(`${primaryPet.name} spark ignited!`);
                        }}
                        className="studio-btn studio-btn-primary"
                      >
                        <Sparkles className="size-3.5" /> Ignite Spark
                      </button>
                    )}
                    <button
                      onClick={async () => {
                        await api.post("/api/pets/action", { action: "feed", petId: primaryPet.id });
                        setPetsData(await api.get<typeof petsData>("/api/pets"));
                        onReloadPet();
                      }}
                      className="studio-btn studio-btn-outline"
                    >
                      <Zap className="size-3.5 text-amber-500" /> Charge Spark (+15 XP)
                    </button>
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                {petsData?.species.map((sp) => (
                  <button
                    key={sp.id}
                    onClick={async () => {
                      await api.post("/api/pets/action", { action: "switch", petId: "pet-primary", species_id: sp.id });
                      setPetsData(await api.get<typeof petsData>("/api/pets"));
                      onReloadPet();
                    }}
                    className={`studio-card p-3 text-left transition hover:bg-[var(--surface-raised)] ${primaryPet?.species_id === sp.id ? "border-[var(--text)] ring-1 ring-[var(--text)]" : ""}`}
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      <Sparkles className="size-3.5 text-[var(--text)]" strokeWidth={1.65} />
                      <span>{sp.name}</span>
                      <span className="text-[10px] font-normal text-[var(--text-muted)]">· {sp.style}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">{sp.personality}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {section === "diagnostics" && (
            <div className="space-y-4 text-xs">
              <h2 className="font-serif-display text-2xl">Diagnostics & Isolation Proof</h2>
              <pre className="studio-card whitespace-pre-wrap break-all bg-[var(--code-bg)] p-4 font-mono-code text-[11.5px] leading-relaxed text-[var(--code-fg)]">
                {JSON.stringify(diag, null, 2)}
              </pre>
            </div>
          )}

          {section === "archived" && (
            <div className="space-y-3 text-xs">
              <h2 className="font-serif-display text-2xl">Archived Chats ({archived.length})</h2>
              {archived.length === 0 && <div className="studio-card p-8 text-center text-[var(--text-muted)]">No archived chats.</div>}
              {archived.map((t) => (
                <div key={t.id} className="studio-card flex items-center justify-between p-3">
                  <div>
                    <div className="font-semibold">{t.title}</div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">{t.model}</div>
                  </div>
                  <button
                    onClick={async () => {
                      await api.patch(`/api/threads/${t.id}`, { archived: false });
                      setArchived((p) => p.filter((x) => x.id !== t.id));
                      onReloadThreads();
                      onNotify(`Restored "${t.title}"`);
                    }}
                    className="studio-btn studio-btn-primary !py-1"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}

          {section === "keybindings" && (
            <div className="space-y-3 text-xs">
              <h2 className="font-serif-display text-2xl">Keybindings</h2>
              {((settings.keybindings as Array<{ command: string; keys: string; category: string; label: string }>) || []).map((kb) => (
                <div key={kb.command} className="studio-card flex items-center justify-between px-3.5 py-2.5">
                  <div>
                    <div className="font-medium">{kb.label}</div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">{kb.category} · {kb.command}</div>
                  </div>
                  <kbd className="rounded border bg-[var(--surface-raised)] px-2 py-0.5 font-mono-code">{kb.keys}</kbd>
                </div>
              ))}
            </div>
          )}

          {section === "labs" && (
            <div className="space-y-3">
              <h2 className="font-serif-display text-2xl">Labs & Experimental Features</h2>
              {toggleRow("labsMiniFlowsGraph", "Mini-Flows Node Graph Editor", "Enable visual DAG view and multi-step execution in Flows.")}
              {toggleRow("labsCompanionPet", "Companion Pet Dock", "Show animated studio pet badge in the sidebar.")}
              {toggleRow("labsCanvasGenerators", "Live Canvas AI Generator Cards", "Generate images, videos, and audio directly inside .vcanvas cards.")}
              {toggleRow("labsLivePreviewPicker", "Live Preview DOM Element Picker", "Pick UI regions in Live Preview to send directly to the composer.")}
              {toggleRow("labsMultiChatCollab", "Multi-Chat Delegation", "Spawn parallel collaborating sub-threads.")}
              {toggleRow("labsPhoneRemote", "Phone Remote LAN Pairing", "Enable local Wi-Fi QR pairing endpoint.")}
            </div>
          )}

          {section === "permissions" && (
            <div className="space-y-3">
              <h2 className="font-serif-display text-2xl">Permissions & Guardrails</h2>
              {toggleRow("permissionsAutoApproveRead", "Auto-approve Read-Only Tools", "Allow agents to inspect project files without interrupting.")}
              {toggleRow("permissionsConfirmDestructive", "Require Explicit Confirmation for Destructive Ops", "Block irreversible file deletions or git force pushes automatically.")}
              {toggleRow("permissionsAllowShell", "Allow Integrated Workspace Terminal", "Enable PowerShell / bash sessions scoped to the active project folder.")}
            </div>
          )}

          {section === "privacy" && (
            <div className="space-y-3">
              <h2 className="font-serif-display text-2xl">Privacy & Strict Isolation</h2>
              {toggleRow("privacyLocalOnlyHistory", "100% Local SQLite Storage", "Keep every thread, asset, canvas, flow, and key inside .arkos-data.")}
              {toggleRow("privacyTelemetry", "Usage Telemetry (Off by Default)", "Zero external analytics or crash uploads leave your machine.")}
            </div>
          )}

          {section === "source-control" && (
            <div className="space-y-3">
              <h2 className="font-serif-display text-2xl">Source Control</h2>
              {toggleRow("sourceControlAutoFetch", "Auto-Refresh Git Status", "Inspect working-tree changes when opening the Diff panel.")}
            </div>
          )}

          {(section === "connections" || section === "skills" || section === "projects" || section === "plan" || section === "troubleshooting" || section === "open-source-licenses") && (
            <div className="studio-card p-5 text-xs space-y-3">
              <h2 className="font-serif-display text-2xl capitalize">{section.replace(/-/g, " ")}</h2>
              {section === "connections" && (
                <>
                  <p className="text-[var(--text-muted)]">
                    Connect real local CLI subscriptions (Claude Code, OpenAI Codex, Gemini CLI, Ollama), manage stdio &amp; HTTP MCP tool servers, or configure isolated API keys in <code>.env</code>.
                  </p>
                  {toggleRow("preferApiOverCli", "Prefer API Keys (.env) Over Local CLI Subscriptions", "When unchecked (default), Claude and ChatGPT/Codex models execute live through your authenticated local Claude Code & Codex CLIs.")}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button onClick={onOpenConnectors} className="studio-btn studio-btn-primary">Open MCP &amp; CLI Connector Hub →</button>
                  </div>
                </>
              )}
              {section === "skills" && (
                <>
                  <p className="text-[var(--text-muted)]">Browse, edit, toggle, or create any of your 66 bundled + custom skills.</p>
                  <button onClick={onOpenSkills} className="studio-btn studio-btn-primary">Open Skills Manager →</button>
                </>
              )}
              {section === "plan" && (
                <div className="space-y-5">
                  <p className="text-[var(--text-muted)]">
                    ArkOS is free and open source. <strong>ArkOS Pro ({proStatus?.priceLabel || "$29/month"})</strong> gives instant Day-1 access to every new template, skill, and trending style drop instead of waiting 30 days.
                  </p>

                  {/* Current Tier & License Activation */}
                  <div className="rounded-xl border bg-[var(--surface-raised)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Crown className="size-4 text-[var(--text)]" />
                        <div>
                          <div className="font-semibold text-[13.5px]">
                            {proStatus?.isPro ? "ArkOS Pro — Active" : "ArkOS Community (Free License)"}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {proStatus?.isPro
                              ? `${proStatus.license.customerName || activation?.email || "Member"} · Key ${proStatus.license.maskedKey}${proStatus.license.expiresAt ? ` · Renews ${new Date(proStatus.license.expiresAt).toLocaleDateString()}` : ""}`
                              : `${activation?.email ? `Activated for ${activation.email} · ` : ""}${activation?.maskedKey ? `Key ${activation.maskedKey} · ` : ""}Every drop unlocks free 30 days after release.`}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {onLockArkOS && (
                          <button
                            onClick={() => void onLockArkOS()}
                            className="studio-btn studio-btn-outline !py-1"
                          >
                            <Lock className="size-3" /> Sign Out &amp; Lock
                          </button>
                        )}
                        {proStatus?.isPro ? (
                          <button
                            onClick={async () => {
                              await api.post("/api/pro/deactivate", {});
                              await loadProSection();
                              if (onReloadProStatus) await onReloadProStatus();
                              onNotify("Deactivated ArkOS Pro license on this PC");
                            }}
                            className="studio-btn studio-btn-outline !py-1"
                          >
                            Deactivate Key
                          </button>
                        ) : (
                          <a
                            href={checkoutUrlDraft || "https://polar.sh"}
                            target="_blank"
                            rel="noreferrer"
                            className="studio-btn studio-btn-primary !py-1.5"
                          >
                            Subscribe · {proStatus?.priceLabel || "$29/month"} <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    {!proStatus?.isPro && (
                      <div className="space-y-2 border-t pt-3">
                        <div className="font-medium">Activate ArkOS Pro License Key</div>
                        <div className="flex gap-2">
                          <input
                            value={proKeyDraft}
                            onChange={(e) => setProKeyDraft(e.target.value)}
                            placeholder="Paste your Polar.sh or Lemon Squeezy license key..."
                            className="studio-input flex-1 font-mono-code"
                          />
                          <button
                            disabled={proBusy || !proKeyDraft.trim()}
                            onClick={async () => {
                              setProBusy(true);
                              setProErr(null);
                              try {
                                const res = await api.post<{ message: string }>("/api/pro/activate", { licenseKey: proKeyDraft.trim() });
                                setProKeyDraft("");
                                await loadProSection();
                                if (onReloadProStatus) await onReloadProStatus();
                                onNotify(res.message);
                              } catch (err) {
                                setProErr(err instanceof Error ? err.message : "Activation failed");
                              } finally {
                                setProBusy(false);
                              }
                            }}
                            className="studio-btn studio-btn-primary"
                          >
                            <KeyRound className="size-3.5" /> {proBusy ? "Verifying…" : "Activate"}
                          </button>
                        </div>
                        {proErr && <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-amber-900">{proErr}</div>}
                      </div>
                    )}
                  </div>

                  {/* Creator Vault & Billing Configuration */}
                  <div className="rounded-xl border bg-[var(--surface)] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold">Drops Vault &amp; Billing Endpoint</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          Connect your Cloudflare Worker Vault (serving your private <code>ArkOS-Pro-Drops</code> repo) and Polar.sh or Lemon Squeezy checkout URL.
                        </div>
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${proStatus?.vaultConnected ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-600"}`}>
                        {proStatus?.vaultConnected ? "Vault Live" : "Starter Catalog"}
                      </span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1">
                        <span className="text-[var(--text-muted)]">Cloudflare Vault Worker URL</span>
                        <input
                          value={vaultUrlDraft}
                          onChange={(e) => setVaultUrlDraft(e.target.value)}
                          placeholder="https://arkos-vault.your-subdomain.workers.dev"
                          className="studio-input w-full font-mono-code"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[var(--text-muted)]">ArkOS Pro ($29/mo) Checkout URL</span>
                        <input
                          value={checkoutUrlDraft}
                          onChange={(e) => setCheckoutUrlDraft(e.target.value)}
                          placeholder="https://buy.polar.sh/..."
                          className="studio-input w-full font-mono-code"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[var(--text-muted)]">Billing Provider</span>
                        <select
                          value={billingProviderDraft}
                          onChange={(e) => setBillingProviderDraft(e.target.value as "polar" | "lemonsqueezy")}
                          className="studio-input w-full"
                        >
                          <option value="polar">Polar.sh (Open-Source MoR)</option>
                          <option value="lemonsqueezy">Lemon Squeezy (MoR)</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[var(--text-muted)]">Polar Organization ID (optional for direct verify)</span>
                        <input
                          value={polarOrgDraft}
                          onChange={(e) => setPolarOrgDraft(e.target.value)}
                          placeholder="org_..."
                          className="studio-input w-full font-mono-code"
                        />
                      </label>
                    </div>

                    <div className="flex justify-end">
                      <button
                        onClick={async () => {
                          await api.patch("/api/pro/config", {
                            vaultUrl: vaultUrlDraft,
                            checkoutUrl: checkoutUrlDraft,
                            billingProvider: billingProviderDraft,
                            polarOrganizationId: polarOrgDraft,
                          });
                          await loadProSection();
                          if (onReloadProStatus) await onReloadProStatus();
                          onNotify("Saved Drops Vault & Billing configuration");
                        }}
                        className="studio-btn studio-btn-outline"
                      >
                        Save Vault Config
                      </button>
                    </div>
                  </div>

                  {/* Soft Render & Media Spend Budgets */}
                  <div className="grid gap-3 sm:grid-cols-2 border-t pt-4">
                    <label className="space-y-1">
                      <span>Render Time Limit (minutes)</span>
                      <input type="number" value={Number(settings.creativeRenderMinutesLimit || 30)} onChange={(e) => void onPatchSettings({ creativeRenderMinutesLimit: Number(e.target.value) })} className="studio-input w-full" />
                    </label>
                    <label className="space-y-1">
                      <span>Soft Media Spend Alert ($)</span>
                      <input type="number" value={Number(settings.creativeGenerationCreditLimit || 50)} onChange={(e) => void onPatchSettings({ creativeGenerationCreditLimit: Number(e.target.value) })} className="studio-input w-full" />
                    </label>
                  </div>
                </div>
              )}
              {section === "projects" && <p className="text-[var(--text-muted)]">Default workspace root: <code className="font-mono-code">.arkos-data/workspaces</code>. Manage individual project briefs and Brand Kits on the Projects page.</p>}
              {section === "troubleshooting" && <p className="text-[var(--text-muted)]">ArkOS runs cleanly on port 4780 with its own SQLite WAL database and zero shared state with other tools or repos. Use Diagnostics to inspect memory and table counts.</p>}
              {section === "open-source-licenses" && <p className="text-[var(--text-muted)]">ArkOS is a clean-room TypeScript implementation built on React, Vite, Tailwind CSS, Express, Lucide Icons, and Node.js SQLite.</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
