import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import type {
  ActivationSummary,
  ActivityJob,
  AppConnectorItem,
  BrandKit,
  CastMember,
  ChatMessage,
  CliRuntimeInfo,
  Deliverable,
  FileTreeNode,
  InspirationItem,
  LineageThreadSummary,
  McpPreset,
  McpServerRecord,
  ModelItem,
  PageRoute,
  PetRecord,
  Project,
  PromptStash,
  ProposedPlan,
  ProStatusSummary,
  ProviderItem,
  RightPanelTab,
  RightSurfaceKind,
  SkillRecord,
  TechniqueItem,
  Thread,
  ToastItem,
  WhatsNewItem,
} from "./types";
import { api, createArkWebSocket } from "./api";
import { applyThemeToDocument } from "./themes";
import { WindowTitlebar } from "./components/WindowTitlebar";
import { ActivationGate } from "./components/ActivationGate";
import { Sidebar } from "./components/Sidebar";
import { HomeAndChatView } from "./components/HomeAndChatView";
import { RightPanelDock } from "./components/RightPanelDock";
import { TerminalDrawer } from "./components/TerminalDrawer";
import { CommandPalette, ShortcutsModal } from "./components/CommandPalette";
import { ThemeEditorModal } from "./components/ThemeEditorModal";
import { AppsAndModelsPage } from "./pages/AppsAndModelsPage";
import { DropsPage } from "./pages/DropsPage";
import { UsageAnalyticsPage } from "./pages/UsageAnalyticsPage";
import { MobileRemoteView } from "./components/MobileRemoteView";
import {
  ActivityPage,
  ExplorePage,
  ProjectsPage,
  PullRequestsPage,
  RoutinesPage,
  SkillsPage,
  TechniquesPage,
} from "./pages/StudioPages";
import { LibraryPage } from "./pages/LibraryAndConnectorsPages";
import { SettingsPage } from "./pages/SettingsPage";

function flattenFilePaths(nodes: FileTreeNode[]): string[] {
  const out: string[] = [];
  const walk = (arr: FileTreeNode[]) => {
    for (const n of arr) {
      if (n.isDir && n.children) walk(n.children);
      else if (!n.isDir) out.push(n.path);
    }
  };
  walk(nodes);
  return out;
}

export function App() {
  const [route, setRouteState] = useState<PageRoute>("home");
  const [navHistory, setNavHistory] = useState<PageRoute[]>(["home"]);
  const [navIdx, setNavIdx] = useState(0);
  const [connectorsTab, setConnectorsTab] = useState<"providers" | "apps" | "models" | "mcp">("providers");
  const [settingsSection, setSettingsSection] = useState("appearance");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [plans, setPlans] = useState<ProposedPlan[]>([]);
  const [childThreads, setChildThreads] = useState<LineageThreadSummary[]>([]);
  const [stashes, setStashes] = useState<PromptStash[]>([]);
  const [queuedPrompt, setQueuedPrompt] = useState<string | null>(null);
  const [updateAvailableVersion, setUpdateAvailableVersion] = useState<string | null>(null);
  const [proStatus, setProStatus] = useState<ProStatusSummary | null>(null);
  const [activation, setActivation] = useState<ActivationSummary | null>(null);
  const [activationLoaded, setActivationLoaded] = useState(false);
  const [mobileMode, setMobileMode] = useState(() => new URLSearchParams(window.location.search).get("mobile") === "1");
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState("");
  const [composerValue, setComposerValue] = useState("");
  const [sending, setSending] = useState(false);

  const [fileTree, setFileTree] = useState<FileTreeNode[]>([]);
  const [cast, setCast] = useState<CastMember[]>([]);
  const [brandKits, setBrandKits] = useState<BrandKit[]>([]);
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [skills, setSkills] = useState<SkillRecord[]>([]);
  const [jobs, setJobs] = useState<ActivityJob[]>([]);
  const [pet, setPet] = useState<PetRecord | null>(null);

  const [models, setModels] = useState<ModelItem[]>([]);
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [apps, setApps] = useState<AppConnectorItem[]>([]);
  const [cliRuntimes, setCliRuntimes] = useState<CliRuntimeInfo[]>([]);
  const [mcpPresets, setMcpPresets] = useState<McpPreset[]>([]);
  const [inspirations, setInspirations] = useState<InspirationItem[]>([]);
  const [techniques, setTechniques] = useState<TechniqueItem[]>([]);
  const [whatsNew, setWhatsNew] = useState<WhatsNewItem[]>([]);
  const [envStatus, setEnvStatus] = useState<Record<string, { configured: boolean; masked: string; isUrl: boolean }>>({});
  const [mcpServers, setMcpServers] = useState<McpServerRecord[]>([]);

  const [settings, setSettings] = useState<Record<string, unknown>>({
    themeId: "default-white",
    appearance: "light",
    defaultModel: "claude-opus-5-5",
  });
  const [customThemes, setCustomThemes] = useState<Array<{ id: string; label: string; appearance: string; colors_json: string }>>([]);
  const [selectedModel, setSelectedModel] = useState("claude-opus-5-5");

  // Right dock tabs (collapsed cleanly on initial Home launch to match Voyager screenshot 8)
  const [rightTabs, setRightTabs] = useState<RightPanelTab[]>([]);
  const [activeRightTabId, setActiveRightTabId] = useState<string | null>(null);
  const [rightMaximized, setRightMaximized] = useState(false);

  // Terminal & Modals & Toasts
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [terminalOutputs, setTerminalOutputs] = useState<Record<string, string>>({});
  const [pendingTermCmd, setPendingTermCmd] = useState<{ command: string; nonce: number } | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [themeEditorOpen, setThemeEditorOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const wsRef = useRef<WebSocket | null>(null);

  const setRoute = useCallback((next: PageRoute) => {
    setRouteState(next);
    setNavHistory((prev) => {
      const sliced = prev.slice(0, navIdx + 1);
      if (sliced[sliced.length - 1] === next) return sliced;
      const updated = [...sliced, next].slice(-30);
      setNavIdx(updated.length - 1);
      return updated;
    });
  }, [navIdx]);

  const goBack = () => {
    if (navIdx <= 0) return;
    const nextIdx = navIdx - 1;
    setNavIdx(nextIdx);
    setRouteState(navHistory[nextIdx]);
  };

  const goForward = () => {
    if (navIdx >= navHistory.length - 1) return;
    const nextIdx = navIdx + 1;
    setNavIdx(nextIdx);
    setRouteState(navHistory[nextIdx]);
  };

  const notify = useCallback((title: string, type: ToastItem["type"] = "info", description?: string) => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((p) => [...p.slice(-3), { id, type, title, description }]);
    setTimeout(() => setToasts((p) => p.filter((x) => x.id !== id)), 3500);
  }, []);

  const loadSettings = useCallback(async () => {
    const res = await api.get<{ settings: Record<string, unknown>; customThemes: typeof customThemes; envStatus: typeof envStatus }>("/api/settings");
    const userPicked = Boolean(res.settings._userPickedTheme);
    const themeId = !userPicked && res.settings.themeId === "voyager-chat" ? "default-white" : res.settings.themeId || "default-white";
    const appearance = !userPicked && res.settings.themeId === "voyager-chat" ? "light" : res.settings.appearance || "light";
    setSettings({ ...res.settings, themeId, appearance });
    setCustomThemes(res.customThemes);
    setEnvStatus(res.envStatus);
    if (typeof res.settings.defaultModel === "string") setSelectedModel(res.settings.defaultModel);
  }, []);

  const loadProjects = useCallback(async () => {
    const res = await api.get<{ projects: Project[] }>("/api/projects");
    setProjects(res.projects);
    setActiveProjectId((curr) => curr || res.projects[0]?.id || null);
  }, []);

  const loadThreads = useCallback(async () => {
    const res = await api.get<{ threads: Thread[] }>("/api/threads");
    setThreads(res.threads);
    setActiveThreadId((curr) => curr || res.threads[0]?.id || null);
  }, []);

  const loadCatalog = useCallback(async (forceProbe = false) => {
    const res = await api.get<{
      models: ModelItem[];
      providers: ProviderItem[];
      apps: AppConnectorItem[];
      cliRuntimes: CliRuntimeInfo[];
      mcpPresets: McpPreset[];
      inspirations: InspirationItem[];
      techniques: TechniqueItem[];
      whatsNew: WhatsNewItem[];
      envStatus: typeof envStatus;
      mcpServers: McpServerRecord[];
    }>(`/api/catalog${forceProbe ? "?refresh=1" : ""}`);
    setModels(res.models);
    setProviders(res.providers);
    setApps(res.apps);
    setCliRuntimes(res.cliRuntimes || []);
    setMcpPresets(res.mcpPresets || []);
    setInspirations(res.inspirations);
    setTechniques(res.techniques);
    setWhatsNew(res.whatsNew || []);
    setEnvStatus(res.envStatus);
    setMcpServers(res.mcpServers || []);
  }, []);

  const loadSkills = useCallback(async () => {
    const res = await api.get<{ skills: SkillRecord[] }>("/api/skills");
    setSkills(res.skills);
  }, []);

  const loadBrandKits = useCallback(async () => {
    const res = await api.get<{ brandKits: BrandKit[] }>("/api/brand-kits");
    setBrandKits(res.brandKits);
  }, []);

  const loadActivity = useCallback(async () => {
    const res = await api.get<{ jobs: ActivityJob[] }>("/api/activity");
    setJobs(res.jobs);
  }, []);

  const loadPet = useCallback(async () => {
    const res = await api.get<{ pets: PetRecord[] }>("/api/pets");
    setPet(res.pets[0] || null);
  }, []);

  const loadStashes = useCallback(async () => {
    try {
      const res = await api.get<{ stashes: PromptStash[] }>("/api/stashes");
      setStashes(res.stashes || []);
    } catch {}
  }, []);

  const loadProStatus = useCallback(async () => {
    try {
      const res = await api.get<ProStatusSummary>("/api/pro/status");
      setProStatus(res);
    } catch {}
  }, []);

  const loadActivation = useCallback(async () => {
    try {
      const res = await api.get<ActivationSummary>("/api/activation/status");
      setActivation(res);
    } catch {
      setActivation(null);
    } finally {
      setActivationLoaded(true);
    }
  }, []);

  const loadProjectContext = useCallback(async (pid: string | null) => {
    if (!pid) return;
    const [fRes, cRes, dRes] = await Promise.all([
      api.get<{ tree: FileTreeNode[] }>(`/api/projects/${pid}/files`),
      api.get<{ cast: CastMember[] }>(`/api/cast?projectId=${pid}`),
      api.get<{ deliverables: Deliverable[] }>(`/api/projects/${pid}/deliverables`),
    ]);
    setFileTree(fRes.tree);
    setCast(cRes.cast);
    setDeliverables(dRes.deliverables);
  }, []);

  const loadThreadDetail = useCallback(async (tid: string | null) => {
    if (!tid) return;
    const res = await api.get<{ thread: Thread; messages: ChatMessage[]; plans: ProposedPlan[]; childThreads?: LineageThreadSummary[] }>(`/api/threads/${tid}`);
    setMessages(res.messages);
    setPlans(res.plans);
    setChildThreads(res.childThreads || []);
    setActiveProjectId(res.thread.project_id);
  }, []);

  useEffect(() => {
    void loadActivation();
  }, [loadActivation]);

  useEffect(() => {
    if (!activation?.activated) return;
    void Promise.all([
      loadSettings(),
      loadProjects(),
      loadThreads(),
      loadCatalog(false),
      loadSkills(),
      loadBrandKits(),
      loadActivity(),
      loadPet(),
      loadStashes(),
      loadProStatus(),
    ]);
    const t = setTimeout(() => {
      void api
        .get<{ hasUpdate?: boolean; latestVersion?: string }>("/api/updates/check")
        .then((u) => {
          if (u?.hasUpdate && u.latestVersion) setUpdateAvailableVersion(u.latestVersion);
        })
        .catch(() => {});
    }, 3000);
    return () => clearTimeout(t);
  }, [activation?.activated, loadSettings, loadProjects, loadThreads, loadCatalog, loadSkills, loadBrandKits, loadActivity, loadPet, loadStashes, loadProStatus]);

  useEffect(() => {
    void loadProjectContext(activeProjectId);
  }, [activeProjectId, loadProjectContext]);

  useEffect(() => {
    void loadThreadDetail(activeThreadId);
  }, [activeThreadId, loadThreadDetail]);

  // Apply Voyager Theme (Pure Crisp White by default!)
  useEffect(() => {
    const themeId = String(settings.themeId || "default-white");
    const appearance = (settings.appearance as "light" | "dark" | "system") || "light";
    applyThemeToDocument(themeId, appearance, customThemes);
  }, [settings.themeId, settings.appearance, customThemes]);

  // Live WebSocket subscription
  useEffect(() => {
    const ws = createArkWebSocket((event, payload) => {
      const p = payload as Record<string, unknown>;
      if (event === "thread.message.delta") {
        setStreamingMessageId(String(p.messageId || ""));
        setStreamingText((prev) => prev + String(p.delta || ""));
      } else if (event === "thread.message.complete") {
        setStreamingMessageId(null);
        setStreamingText("");
        void loadThreads();
        void loadPet();
      } else if (event === "activity.upserted" || event === "activity.cleared") {
        void loadActivity();
      } else if (event === "terminal.data") {
        const termId = String(p.termId || "term-1");
        const chunk = String(p.data || "");
        setTerminalOutputs((prev) => ({ ...prev, [termId]: ((prev[termId] || "") + chunk).slice(-32000) }));
      } else if (event === "files.changed") {
        void loadProjectContext(activeProjectId);
      } else if (event === "lineage.updated") {
        void loadThreads();
        void loadThreadDetail(activeThreadId);
      } else if (event === "thread.handoff") {
        notify(`Auto-handoff: ${String(p.from || "")} → ${String(p.to || "")}`, "info", String(p.reason || "").slice(0, 90));
      }
    });
    wsRef.current = ws;
    return () => ws.close();
  }, [activeProjectId, activeThreadId, loadActivity, loadPet, loadProjectContext, loadThreadDetail, loadThreads, notify]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      } else if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarCollapsed((c) => !c);
      } else if (mod && e.key === "`") {
        e.preventDefault();
        setTerminalOpen((o) => !o);
      } else if (mod && e.key === "/") {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "t") {
        e.preventDefault();
        setThemeEditorOpen((o) => !o);
      } else if (mod && e.key.toLowerCase() === "n" && !e.shiftKey) {
        e.preventDefault();
        setRoute("home");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setRoute]);

  const patchSettings = async (patch: Record<string, unknown>) => {
    const enriched = patch.themeId ? { ...patch, _userPickedTheme: true } : patch;
    setSettings((prev) => ({ ...prev, ...enriched }));
    await api.patch("/api/settings", enriched);
  };

  const openPanel = (kind: RightSurfaceKind, extra?: { filePath?: string; title?: string }) => {
    const id = kind === "file" && extra?.filePath ? `file:${extra.filePath}` : kind;
    const title =
      extra?.title ||
      (kind === "file" && extra?.filePath
        ? extra.filePath.split("/").pop() || "File"
        : kind === "motion"
          ? "Motion Graphics"
          : kind.replace("-", " ").replace(/\b\w/g, (c) => c.toUpperCase()));
    setRightTabs((prev) => (prev.some((t) => t.id === id) ? prev : [...prev, { id, kind, title, filePath: extra?.filePath }]));
    setActiveRightTabId(id);
    if (route !== "home" && route !== "thread") setRoute("thread");
  };

  // Native Electron Folder Picker for "+ Add project"
  const handleAddProjectFolder = async () => {
    if (window.desktopBridge?.pickFolder) {
      const folder = await window.desktopBridge.pickFolder({ title: "Select Local Project Folder for ArkOS" });
      if (!folder) return;
      const folderName = folder.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || "New Project";
      const created = await api.post<{ project: Project }>("/api/projects", {
        title: folderName,
        workspace_root: folder,
        color: "#111113",
      });
      await loadProjects();
      setActiveProjectId(created.project.id);
      notify(`Linked folder "${folderName}"`, "success", folder);
      return;
    }
    setRoute("projects");
  };

  // Launch any of the 4 Built-in Sub-Applications (Motion, Video .vvideo, Design .vdesign, Music .vdaw)
  const handleOpenBuiltInEngine = async (kind: RightSurfaceKind, preset?: "vvideo" | "vdesign" | "vdaw") => {
    if (kind === "motion") {
      openPanel("motion", { title: "Motion Graphics" });
      return;
    }
    if (preset && activeProjectId) {
      const flat = flattenFilePaths(fileTree);
      const existing = flat.find((p) => p.endsWith(`.${preset}`));
      if (existing) {
        openPanel("file", { filePath: existing });
        return;
      }
      const targetPath =
        preset === "vvideo"
          ? "scenes/studio-cut.vvideo"
          : preset === "vdesign"
            ? "scenes/brand-card.vdesign"
            : "scenes/studio-beat.vdaw";
      const content =
        preset === "vvideo"
          ? JSON.stringify(
              {
                version: 1,
                title: "Studio Cut",
                fps: 24,
                width: 1080,
                height: 1920,
                duration: 12,
                tracks: [
                  {
                    id: "v1",
                    name: "Video 1",
                    type: "video",
                    muted: false,
                    clips: [
                      { id: "c1", label: "Hook Intro", start: 0, duration: 4, color: "#111113", text: "ARKOS CUT" },
                      { id: "c2", label: "Hero Reveal", start: 4, duration: 5, color: "#2563eb", text: "MAIN STORY" },
                    ],
                  },
                ],
              },
              null,
              2
            )
          : preset === "vdesign"
            ? JSON.stringify(
                {
                  version: 1,
                  title: "Brand Card",
                  width: 1080,
                  height: 1080,
                  background: "#ffffff",
                  layers: [
                    { id: "l1", type: "text", name: "Headline", x: 120, y: 420, w: 840, h: 120, fill: "#111113", text: "ARKOS", fontSize: 88, fontWeight: 700 },
                  ],
                },
                null,
                2
              )
            : JSON.stringify(
                {
                  version: 1,
                  title: "Studio Beat",
                  bpm: 120,
                  steps: 16,
                  tracks: [
                    { id: "kick", name: "Kick", instrument: "kick", volume: 0.85, muted: false, color: "#111113", pattern: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] },
                    { id: "snare", name: "Snare", instrument: "snare", volume: 0.7, muted: false, color: "#2563eb", pattern: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0] },
                  ],
                },
                null,
                2
              );
      await api.put(`/api/projects/${activeProjectId}/file`, { path: targetPath, content });
      await loadProjectContext(activeProjectId);
      openPanel("file", { filePath: targetPath });
      return;
    }
    openPanel(kind);
  };

  const handleSend = async (opts: {
    content: string;
    model: string;
    effort: string;
    runtimeMode: string;
    privateChat: boolean;
    steer?: boolean;
    attachments: Array<{ name: string; path?: string; url?: string; mime?: string }>;
  }) => {
    setSending(true);
    setComposerValue("");
    try {
      let targetThreadId = route === "thread" ? activeThreadId : null;
      if (!targetThreadId) {
        const created = await api.post<{ thread: Thread }>("/api/threads", {
          project_id: activeProjectId,
          title: opts.content.slice(0, 48),
          model: opts.model,
          effort: opts.effort,
          runtime_mode: opts.runtimeMode,
          private_chat: opts.privateChat,
        });
        targetThreadId = created.thread.id;
        setActiveThreadId(targetThreadId);
        setRoute("thread");
        await loadThreads();
      }
      setStreamingText("");
      await api.post(`/api/threads/${targetThreadId}/messages`, {
        content: opts.content,
        model: opts.model,
        effort: opts.effort,
        runtimeMode: opts.runtimeMode,
        steer: Boolean(opts.steer),
        attachments: opts.attachments,
      });
      await Promise.all([loadThreadDetail(targetThreadId), loadThreads(), loadProjectContext(activeProjectId)]);
    } catch (err) {
      notify("Failed to send message", "error", err instanceof Error ? err.message : undefined);
    } finally {
      setSending(false);
      setStreamingMessageId(null);
      setStreamingText("");
    }
  };

  // Auto-dispatch queued follow-up message immediately when active turn finishes
  useEffect(() => {
    if (!sending && queuedPrompt && route === "thread") {
      const next = queuedPrompt;
      setQueuedPrompt(null);
      void handleSend({
        content: next,
        model: selectedModel,
        effort: "high",
        runtimeMode: "full-access",
        privateChat: false,
        attachments: [],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sending, queuedPrompt]);

  const handleThreadAction = async (
    threadId: string,
    action: "pin" | "unpin" | "settle" | "unsettle" | "archive" | "delete" | "fork" | "rename"
  ) => {
    if (action === "pin") await api.patch(`/api/threads/${threadId}`, { pinned: true });
    else if (action === "unpin") await api.patch(`/api/threads/${threadId}`, { pinned: false });
    else if (action === "settle") await api.patch(`/api/threads/${threadId}`, { settled: true });
    else if (action === "unsettle") await api.patch(`/api/threads/${threadId}`, { settled: false });
    else if (action === "archive") {
      await api.patch(`/api/threads/${threadId}`, { archived: true });
      notify("Chat archived — restore anytime in Settings -> Archived Chats");
    } else if (action === "rename") {
      const next = window.prompt("Rename chat:");
      if (next) await api.patch(`/api/threads/${threadId}`, { title: next });
    } else if (action === "fork") {
      const res = await api.post<{ thread: Thread }>(`/api/threads/${threadId}/fork`, {});
      setActiveThreadId(res.thread.id);
      setRoute("thread");
      notify("Forked chat into new branch");
    } else if (action === "delete") {
      await api.del(`/api/threads/${threadId}`);
      if (activeThreadId === threadId) setRoute("home");
      notify("Chat deleted");
    }
    await loadThreads();
  };

  const runInTerminal = useCallback((command: string) => {
    setTerminalOpen(true);
    setPendingTermCmd({ command, nonce: Date.now() });
  }, []);

  const handleStopTurn = async () => {
    if (!activeThreadId) return;
    await api.post(`/api/threads/${activeThreadId}/stop`, {});
    setSending(false);
    setStreamingMessageId(null);
    notify("Stopped running CLI turn", "info");
  };

  const activeProject = useMemo(() => projects.find((p) => p.id === activeProjectId) || projects[0] || null, [projects, activeProjectId]);
  const activeThread = useMemo(() => threads.find((t) => t.id === activeThreadId) || null, [threads, activeThreadId]);
  const flatFiles = useMemo(() => flattenFilePaths(fileTree), [fileTree]);
  const runningJobs = jobs.filter((j) => j.status === "running");

  if (!activationLoaded) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[var(--canvas)] text-xs text-[var(--text-muted)]">
        <img src="/arkos-logo.png" alt="ArkOS" className="mb-3 size-10 rounded-xl border bg-white p-1" />
        <span>Loading ArkOS…</span>
      </div>
    );
  }

  if (!activation?.activated) {
    return (
      <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--canvas)] text-[var(--text)]">
        <WindowTitlebar
          sidebarCollapsed={true}
          onToggleSidebar={() => {}}
          canGoBack={false}
          canGoForward={false}
          onBack={() => {}}
          onForward={() => {}}
          onOpenPhone={() => {}}
          onOpenActivity={() => {}}
          onOpenSettings={() => {}}
          onToggleRightPanel={() => {}}
          runningJobsCount={0}
        />
        <ActivationGate
          activation={
            activation || {
              activated: false,
              tier: "none",
              email: "",
              name: "",
              maskedKey: "",
              marketingOptIn: true,
              provider: "vault",
              activatedAt: null,
              expiresAt: null,
              vaultConfigured: false,
              vaultUrl: "",
              checkoutUrl: "https://polar.sh",
              googleAuthUrl: null,
            }
          }
          onActivated={async (next) => {
            setActivation(next);
            notify(`Welcome to ArkOS${next.email ? ` (${next.email})` : ""}!`, "success");
          }}
          onRefreshActivation={loadActivation}
        />
      </div>
    );
  }

  if (mobileMode) {
    return (
      <MobileRemoteView
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={setActiveProjectId}
        threads={threads}
        activeThreadId={activeThreadId}
        messages={messages}
        streamingText={streamingText}
        sending={sending}
        models={models}
        selectedModel={selectedModel}
        onSelectModel={setSelectedModel}
        onSelectThread={(id) => {
          setActiveThreadId(id);
          setRoute("thread");
        }}
        onSend={(o) => void handleSend(o)}
        onExitMobile={() => setMobileMode(false)}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--canvas)] text-[var(--text)]">
      {/* Native Frameless Windows Desktop Titlebar (Exact Voyager Header) */}
      <WindowTitlebar
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
        canGoBack={navIdx > 0}
        canGoForward={navIdx < navHistory.length - 1}
        onBack={goBack}
        onForward={goForward}
        onOpenPhone={() => {
          setSettingsSection("phone");
          setRoute("settings");
        }}
        onOpenActivity={() => setRoute("activity")}
        onOpenSettings={() => {
          setSettingsSection("appearance");
          setRoute("settings");
        }}
        onToggleRightPanel={() => {
          if (rightTabs.length > 0) {
            setRightTabs([]);
            setActiveRightTabId(null);
            setRightMaximized(false);
          } else {
            openPanel("files");
          }
        }}
        runningJobsCount={runningJobs.length}
      />

      {/* Main Desktop Shell Body */}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          collapsed={sidebarCollapsed}
          route={route}
          onNavigate={setRoute}
          projects={projects}
          activeProjectId={activeProjectId}
          onSelectProject={setActiveProjectId}
          threads={threads}
          activeThreadId={activeThreadId}
          onSelectThread={(id) => {
            setActiveThreadId(id);
            setRoute("thread");
          }}
          onNewChat={(pid) => {
            if (pid) setActiveProjectId(pid);
            setRoute("home");
          }}
          onAddProjectFolder={() => void handleAddProjectFolder()}
          onThreadAction={(tid, act) => void handleThreadAction(tid, act)}
          onOpenCommandPalette={() => setCmdOpen(true)}
          onOpenWhatsNew={() => setWhatsNewOpen(true)}
          onOpenHelp={() => setShortcutsOpen(true)}
          jobs={jobs}
          pet={pet}
          boringSidebar={Boolean(settings.boringSidebar)}
          updateAvailableVersion={updateAvailableVersion}
          proStatus={proStatus}
          activation={activation}
          onOpenSettingsTab={(tab) => {
            setSettingsSection(tab);
            setRoute("settings");
          }}
        />

        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex flex-1 overflow-hidden">
            {!rightMaximized && (
              <main className="flex flex-1 flex-col overflow-hidden">
                {(route === "home" || route === "thread") && (
                  <HomeAndChatView
                    mode={route}
                    thread={activeThread}
                    messages={messages}
                    plans={plans}
                    streamingMessageId={streamingMessageId}
                    streamingText={streamingText}
                    composerValue={composerValue}
                    onComposerChange={setComposerValue}
                    onSend={(o) => void handleSend(o)}
                    sending={sending}
                    settings={settings}
                    onPatchSettings={patchSettings}
                    stashes={stashes}
                    onStashPrompt={async (content) => {
                      const res = await api.post<{ stashes: PromptStash[] }>("/api/stashes", { content, project_id: activeProjectId });
                      setStashes(res.stashes || []);
                      notify("Saved prompt to Stash (Ctrl+S)", "success");
                    }}
                    onDeleteStash={async (id) => {
                      const res = await api.del<{ stashes: PromptStash[] }>(`/api/stashes/${id}`);
                      setStashes(res.stashes || []);
                    }}
                    queuedPrompt={queuedPrompt}
                    onQueuePrompt={setQueuedPrompt}
                    childThreads={childThreads}
                    onOpenUrlInBrowser={(url) => openPanel("preview", { filePath: url, title: "Browser" })}
                    projects={projects}
                    activeProjectId={activeProjectId}
                    onSelectProject={setActiveProjectId}
                    onAddProjectFolder={() => void handleAddProjectFolder()}
                    models={models}
                    selectedModel={selectedModel}
                    onSelectModel={setSelectedModel}
                    apps={apps}
                    skills={skills}
                    cast={cast}
                    filePaths={flatFiles}
                    inspirations={inspirations}
                    deliverables={deliverables}
                    onReloadDeliverables={() => void loadProjectContext(activeProjectId)}
                    onOpenPanel={(k) => openPanel(k)}
                    onOpenBuiltInEngine={(k, preset) => void handleOpenBuiltInEngine(k, preset)}
                    onOpenAppsPage={(t) => {
                      if (t) setConnectorsTab(t);
                      setRoute("connectors");
                    }}
                    onOpenLibrary={() => setRoute("library-brand-kits")}
                    onOpenTour={() => setTourOpen(true)}
                    onToggleTerminal={() => setTerminalOpen((o) => !o)}
                    onStopTurn={() => void handleStopTurn()}
                    onForkFromMessage={async (mid) => {
                      if (!activeThreadId) return;
                      const res = await api.post<{ thread: Thread }>(`/api/threads/${activeThreadId}/fork`, { messageId: mid });
                      setActiveThreadId(res.thread.id);
                      await loadThreads();
                      notify("Forked thread from selected turn");
                    }}
                    onRevertToMessage={async (mid) => {
                      if (!activeThreadId) return;
                      await api.post(`/api/threads/${activeThreadId}/revert`, { messageId: mid });
                      await loadThreadDetail(activeThreadId);
                      notify("Reverted conversation checkpoint");
                    }}
                    onImplementPlan={async (pl) => {
                      await api.patch(`/api/plans/${pl.id}`, { status: "implemented" });
                      await loadThreadDetail(activeThreadId);
                      void handleSend({
                        content: `Implement approved plan: ${pl.title}`,
                        model: selectedModel,
                        effort: "high",
                        runtimeMode: "full-access",
                        privateChat: false,
                        attachments: [],
                      });
                    }}
                    onNotify={notify}
                  />
                )}

                {route === "connectors" && (
                  <AppsAndModelsPage
                    models={models}
                    providers={providers}
                    apps={apps}
                    cliRuntimes={cliRuntimes}
                    mcpPresets={mcpPresets}
                    envStatus={envStatus}
                    mcpServers={mcpServers}
                    activeProjectId={activeProjectId}
                    settings={settings}
                    onPatchSettings={patchSettings}
                    onRefreshCatalog={async (forceProbe) => {
                      await Promise.all([loadCatalog(forceProbe), loadSettings()]);
                    }}
                    onOpenBuiltInEngine={(k, preset) => void handleOpenBuiltInEngine(k, preset)}
                    onStartChatWithSkill={(sk, prompt) => {
                      setComposerValue(`$${sk} ${prompt || ""}`.trim());
                      setRoute("home");
                    }}
                    onOpenCreativeDefaults={() => {
                      setSettingsSection("creative");
                      setRoute("settings");
                    }}
                    onRunInTerminal={runInTerminal}
                    onNotify={notify}
                    initialTab={connectorsTab}
                  />
                )}

                {route === "drops" && (
                  <DropsPage
                    activeProjectId={activeProjectId}
                    proStatus={proStatus}
                    onRefreshProStatus={loadProStatus}
                    onReloadSkills={loadSkills}
                    onUsePromptInChat={(prompt) => {
                      setComposerValue(prompt);
                      setRoute("home");
                    }}
                    onOpenPlanSettings={() => {
                      setSettingsSection("plan");
                      setRoute("settings");
                    }}
                    onNotify={notify}
                  />
                )}

                {route === "projects" && (
                  <ProjectsPage
                    projects={projects}
                    brandKits={brandKits}
                    onReload={() => void loadProjects()}
                    onSelectProject={(pid) => {
                      setActiveProjectId(pid);
                      notify("Switched active project");
                    }}
                    onNewChatInProject={(pid) => {
                      setActiveProjectId(pid);
                      setRoute("home");
                    }}
                    onNotify={(m) => notify(m, "success")}
                  />
                )}

                {route === "explore" && (
                  <ExplorePage
                    inspirations={inspirations}
                    onUsePrompt={(prompt) => {
                      setComposerValue(prompt);
                      setRoute("home");
                    }}
                  />
                )}

                {route === "activity" && <ActivityPage jobs={jobs} onRefresh={() => void loadActivity()} />}

                {(route === "library-brand-kits" ||
                  route === "library-canvases" ||
                  route === "library-elements" ||
                  route === "library-voices" ||
                  route === "library-widgets") && (
                  <LibraryPage
                    subRoute={route}
                    onNavigate={setRoute}
                    brandKits={brandKits}
                    onReloadBrandKits={() => void loadBrandKits()}
                    onOpenCanvasDock={() => openPanel("canvas")}
                    onNotify={(m) => notify(m, "success")}
                  />
                )}

                {route === "routines" && <RoutinesPage projects={projects} onNotify={(m) => notify(m, "success")} />}

                {route === "skills" && (
                  <SkillsPage
                    skills={skills}
                    onReload={() => void loadSkills()}
                    onUseSkill={(name) => {
                      setComposerValue((prev) => `${prev}${prev ? " " : ""}$${name} `);
                      setRoute("home");
                    }}
                    onNotify={(m) => notify(m, "success")}
                  />
                )}

                {route === "techniques" && (
                  <TechniquesPage
                    techniques={techniques}
                    onUsePrompt={(p) => {
                      setComposerValue(p);
                      setRoute("home");
                    }}
                  />
                )}

                {route === "pull-requests" && <PullRequestsPage activeProjectId={activeProjectId} onOpenDiff={() => openPanel("diff")} />}

                {route === "usage" && <UsageAnalyticsPage />}

                {route === "settings" && (
                  <SettingsPage
                    initialSection={settingsSection}
                    settings={settings}
                    onPatchSettings={patchSettings}
                    onOpenThemeEditor={() => setThemeEditorOpen(true)}
                    onOpenConnectors={() => {
                      setConnectorsTab("mcp");
                      setRoute("connectors");
                    }}
                    onOpenSkills={() => setRoute("skills")}
                    onReloadThreads={() => void loadThreads()}
                    onReloadPet={() => void loadPet()}
                    onReloadProStatus={async () => {
                      await Promise.all([loadProStatus(), loadActivation()]);
                    }}
                    activation={activation}
                    onLockArkOS={async () => {
                      await api.post("/api/activation/deactivate", {});
                      await loadActivation();
                    }}
                    onNotify={(m) => notify(m, "success")}
                  />
                )}
              </main>
            )}

            {(route === "home" || route === "thread") && (
              <RightPanelDock
                tabs={rightTabs}
                activeTabId={activeRightTabId}
                maximized={rightMaximized}
                onSelectTab={setActiveRightTabId}
                onCloseTab={(id) => {
                  const next = rightTabs.filter((t) => t.id !== id);
                  setRightTabs(next);
                  if (activeRightTabId === id) setActiveRightTabId(next[next.length - 1]?.id || null);
                  if (next.length === 0) setRightMaximized(false);
                }}
                onToggleMaximize={() => setRightMaximized((m) => !m)}
                onCloseDock={() => {
                  setRightTabs([]);
                  setActiveRightTabId(null);
                  setRightMaximized(false);
                }}
                projectId={activeProjectId}
                threadId={activeThreadId}
                fileTree={fileTree}
                onRefreshFiles={() => void loadProjectContext(activeProjectId)}
                onOpenFile={(relPath) => openPanel("file", { filePath: relPath })}
                cast={cast}
                onReloadCast={() => void loadProjectContext(activeProjectId)}
                brandKits={brandKits}
                deliverables={deliverables}
                onReloadDeliverables={() => void loadProjectContext(activeProjectId)}
                plans={plans}
                onSelectThread={(id) => {
                  setActiveThreadId(id);
                  setRoute("thread");
                }}
                onReloadThreads={() => void loadThreads()}
                onInsertIntoComposer={(txt) => setComposerValue((p) => `${p}${p ? " " : ""}${txt}`)}
                onNotify={(m) => notify(m, "success")}
              />
            )}
          </div>

          <TerminalDrawer
            open={terminalOpen}
            onClose={() => setTerminalOpen(false)}
            cwd={activeProject?.workspace_root || ""}
            wsRef={wsRef}
            terminalOutputs={terminalOutputs}
            onClearOutput={(id) => setTerminalOutputs((p) => ({ ...p, [id]: "" }))}
            pendingCommand={pendingTermCmd}
          />
        </div>
      </div>

      {/* Floating Activity Tray */}
      {runningJobs.length > 0 && (
        <button
          onClick={() => setRoute("activity")}
          className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full border bg-[var(--surface-overlay)] px-3.5 py-2 text-xs shadow-lg"
        >
          <span className="size-2 rounded-full bg-emerald-500 animate-ping" />
          <span>{runningJobs[0].title} ({runningJobs[0].progress}%)</span>
        </button>
      )}

      {/* Toast Stack */}
      <div className="fixed bottom-4 left-4 z-50 space-y-2 pointer-events-none">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto flex items-center gap-3 rounded-xl border bg-[var(--surface-overlay)] px-3.5 py-2.5 text-xs shadow-lg">
            <span className={`size-2 rounded-full ${t.type === "error" ? "bg-rose-500" : t.type === "success" ? "bg-emerald-500" : "bg-[var(--accent)]"}`} />
            <div>
              <div className="font-semibold">{t.title}</div>
              {t.description && <div className="text-[11px] text-[var(--text-muted)]">{t.description}</div>}
            </div>
            <button onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))} className="text-[var(--text-muted)] hover:text-[var(--text)]">
              <X className="size-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* What's New Modal (with ArkOS showcase covers) */}
      {whatsNewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[1px]" onClick={() => setWhatsNewOpen(false)}>
          <div className="max-h-[84vh] w-full max-w-3xl overflow-hidden rounded-2xl border bg-[var(--surface)] shadow-2xl flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div className="flex items-center gap-2.5">
                <img src="/arkos-logo.png" alt="ArkOS" className="size-7 rounded-lg border bg-white object-contain" />
                <div>
                  <h3 className="text-base font-semibold">What&apos;s new in ArkOS (Beta)</h3>
                  <p className="text-xs text-[var(--text-muted)]">v1.1.0-beta.1 · Public Beta Build</p>
                </div>
              </div>
              <button onClick={() => setWhatsNewOpen(false)} className="studio-btn studio-btn-ghost !p-1.5"><X className="size-4" /></button>
            </div>
            <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              {whatsNew.map((w) => (
                <div key={w.id} className="flex gap-3.5 overflow-hidden rounded-xl border bg-[var(--surface)] p-3">
                  <img src={w.cover} alt={w.title} className="w-20 aspect-[9/15] shrink-0 rounded-lg object-cover object-top bg-[#111113]" />
                  <div className="min-w-0 flex-1 py-0.5 space-y-1">
                    <div className="text-[10.5px] font-medium text-[var(--text-muted)]">{w.date}</div>
                    <div className="text-[13.5px] font-semibold leading-snug">{w.title}</div>
                    <p className="text-xs leading-relaxed text-[var(--text-muted)]">{w.summary}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Take the Tour Modal */}
      {tourOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[1px]" onClick={() => setTourOpen(false)}>
          <div className="w-full max-w-xl rounded-2xl border bg-[var(--surface)] p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img src="/arkos-logo.png" alt="ArkOS" className="size-8 rounded-lg border bg-white object-contain" />
                <div>
                  <h3 className="text-base font-semibold">Welcome to ArkOS</h3>
                  <p className="text-xs text-[var(--text-muted)]">Your local-first desktop AI operating system — ready for your custom workflows.</p>
                </div>
              </div>
              <button onClick={() => setTourOpen(false)} className="studio-btn studio-btn-ghost !p-1.5"><X className="size-4" /></button>
            </div>
            <div className="grid gap-2.5 text-xs">
              {[
                { title: "1. Connect Providers & 264 Models", desc: "Open Apps & Models to connect OpenAI, Claude, Google, xAI, Hugging Face, fal, ElevenLabs, Runway, ComfyUI, or Colab GPU in your isolated .env." },
                { title: "2. Built-in Sub-Apps & Windows Bridges", desc: "Launch Motion Graphics, .vvideo Timeline, .vdesign Artboards, and .vdaw Music inside ArkOS — or detect & launch After Effects, Blender, Premiere, Resolve, and Figma directly." },
                { title: "3. Local Project Folders & Skills", desc: "Click + Add project to bind any folder on your Windows PC, use $skills and @cast mentions in chat, and run multi-step Mini-Flows." },
              ].map((s) => (
                <div key={s.title} className="rounded-xl border bg-[var(--surface-raised)] p-3.5">
                  <div className="font-semibold flex items-center gap-1.5"><Sparkles className="size-3.5" /> {s.title}</div>
                  <p className="mt-1 text-[var(--text-muted)] leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => { setTourOpen(false); setConnectorsTab("providers"); setRoute("connectors"); }} className="studio-btn studio-btn-outline">
                Open Apps &amp; Models
              </button>
              <button onClick={() => setTourOpen(false)} className="studio-btn studio-btn-primary">
                Start creating
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Command Palette, Shortcuts & Live Theme Editor */}
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        threads={threads}
        skills={skills}
        onNavigate={setRoute}
        onSelectThread={(id) => {
          setActiveThreadId(id);
          setRoute("thread");
        }}
        onOpenPanel={(k) => openPanel(k)}
        onNewChat={() => setRoute("home")}
        onApplyTheme={(tid) => void patchSettings({ themeId: tid })}
        onOpenThemeEditor={() => setThemeEditorOpen(true)}
        onToggleTerminal={() => setTerminalOpen((o) => !o)}
        onInsertSkill={(name) => {
          setComposerValue((p) => `${p}${p ? " " : ""}$${name} `);
          setRoute("home");
        }}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        keybindings={(settings.keybindings as Array<{ command: string; keys: string; category: string; label: string }>) || []}
      />

      <ThemeEditorModal
        open={themeEditorOpen}
        onClose={() => setThemeEditorOpen(false)}
        themeId={String(settings.themeId || "default-white")}
        appearance={(settings.appearance as "light" | "dark" | "system") || "light"}
        onSelectTheme={(tid, app) => void patchSettings({ themeId: tid, appearance: app })}
        onNotify={(m) => notify(m, "success")}
      />
    </div>
  );
}
