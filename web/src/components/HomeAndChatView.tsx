import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRightLeft,
  ArrowUp,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Code2,
  Cpu,
  Eye,
  FileText,
  Film,
  Folder,
  FolderOpen,
  GitBranch,
  GitCompare,
  Globe,
  Layers,
  MessageSquarePlus,
  Mic,
  MicOff,
  Music,
  Palette,
  Paperclip,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Terminal,
  Trash2,
  UserCheck,
  Workflow,
  X,
} from "lucide-react";
import type {
  AppConnectorItem,
  CastMember,
  ChatMessage,
  Deliverable,
  InspirationItem,
  LineageThreadSummary,
  ModelItem,
  Project,
  PromptStash,
  ProposedPlan,
  RightSurfaceKind,
  SkillRecord,
  Thread,
} from "../types";
import { api } from "../api";
import { InChatWidget } from "./InChatWidgets";

interface HomeAndChatViewProps {
  mode: "home" | "thread";
  thread: Thread | null;
  messages: ChatMessage[];
  plans: ProposedPlan[];
  streamingMessageId: string | null;
  streamingText: string;
  composerValue: string;
  onComposerChange: (val: string) => void;
  onSend: (opts: {
    content: string;
    model: string;
    effort: string;
    runtimeMode: string;
    privateChat: boolean;
    steer?: boolean;
    attachments: Array<{ name: string; path?: string; url?: string; mime?: string }>;
  }) => void;
  sending: boolean;
  settings: Record<string, unknown>;
  onPatchSettings: (patch: Record<string, unknown>) => Promise<void>;
  stashes: PromptStash[];
  onStashPrompt: (content: string) => Promise<void>;
  onDeleteStash: (id: string) => Promise<void>;
  queuedPrompt: string | null;
  onQueuePrompt: (content: string | null) => void;
  childThreads: LineageThreadSummary[];
  onOpenUrlInBrowser: (url: string) => void;
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onAddProjectFolder: () => void;
  models: ModelItem[];
  selectedModel: string;
  onSelectModel: (id: string) => void;
  apps: AppConnectorItem[];
  skills: SkillRecord[];
  cast: CastMember[];
  filePaths: string[];
  inspirations: InspirationItem[];
  deliverables: Deliverable[];
  onReloadDeliverables: () => void;
  onOpenPanel: (kind: RightSurfaceKind) => void;
  onOpenBuiltInEngine: (kind: RightSurfaceKind, preset?: "vvideo" | "vdesign" | "vdaw") => void;
  onOpenAppsPage: (tab?: "providers" | "apps" | "models") => void;
  onOpenLibrary: () => void;
  onOpenTour: () => void;
  onToggleTerminal: () => void;
  onStopTurn?: () => void;
  onForkFromMessage: (messageId: string) => void;
  onRevertToMessage: (messageId: string) => void;
  onImplementPlan: (plan: ProposedPlan) => void;
  onNotify: (msg: string, type?: "info" | "success" | "warning" | "error") => void;
}

const LEARN_GUIDES = [
  {
    id: "guide-resolve",
    title: "Connect DaVinci Resolve",
    duration: "2 min",
    poster: "/inspirations/color-grade-log-footage/poster.webp",
    prompt: "Help me connect DaVinci Resolve and set up my project color-grade workflow.",
  },
  {
    id: "guide-blender",
    title: "Connect After Effects & Blender",
    duration: "2 min",
    poster: "/inspirations/mountain-chase/poster.webp",
    prompt: "Set up my After Effects and Blender pipeline inside this ArkOS project.",
  },
  {
    id: "guide-start",
    title: "Get started with ArkOS",
    duration: "Watched",
    watchedDefault: true,
    poster: "/inspirations/real-ui-product-video/poster.webp",
    prompt: "Walk me through building my first studio video project in ArkOS.",
  },
];

function InspirationVideoCard({ item, onPick }: { item: InspirationItem; onPick: (item: InspirationItem) => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hovered, setHovered] = useState(false);

  return (
    <button
      onClick={() => onPick(item)}
      onMouseEnter={() => {
        setHovered(true);
        const v = videoRef.current;
        if (v) {
          v.currentTime = 0;
          void v.play().catch(() => {});
        }
      }}
      onMouseLeave={() => {
        setHovered(false);
        const v = videoRef.current;
        if (v) v.pause();
      }}
      className="group relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-[var(--border)] bg-zinc-900 text-left shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
    >
      {item.poster && (
        <img
          src={item.poster}
          alt={item.title}
          className={`absolute inset-0 h-full w-full object-cover transition duration-300 ${hovered && item.preview ? "opacity-0" : "opacity-100 group-hover:scale-105"}`}
        />
      )}
      {item.preview && (
        <video
          ref={videoRef}
          src={item.preview}
          muted
          loop
          playsInline
          preload="none"
          className={`absolute inset-0 h-full w-full object-cover transition duration-300 ${hovered ? "opacity-100" : "opacity-0"}`}
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/25" />

      {item.badge && (
        <span className="absolute left-2.5 top-2.5 rounded-md bg-black/55 px-2 py-0.5 text-[10.5px] font-medium text-white backdrop-blur-md">
          {item.badge}
        </span>
      )}

      <div className="absolute inset-x-3 bottom-3">
        <div className="text-[13px] font-semibold leading-snug text-white drop-shadow-xs">
          {item.title}
        </div>
      </div>
    </button>
  );
}

export function HomeAndChatView({
  mode,
  thread,
  messages,
  plans,
  streamingMessageId,
  streamingText,
  composerValue,
  onComposerChange,
  onSend,
  sending,
  settings,
  onPatchSettings,
  stashes,
  onStashPrompt,
  onDeleteStash,
  queuedPrompt,
  onQueuePrompt,
  childThreads,
  onOpenUrlInBrowser,
  projects,
  activeProjectId,
  onSelectProject,
  onAddProjectFolder,
  models,
  selectedModel,
  onSelectModel,
  apps,
  skills,
  cast,
  filePaths,
  inspirations,
  deliverables,
  onReloadDeliverables,
  onOpenPanel,
  onOpenBuiltInEngine,
  onOpenAppsPage,
  onOpenLibrary,
  onOpenTour,
  onToggleTerminal,
  onStopTurn,
  onForkFromMessage,
  onRevertToMessage,
  onImplementPlan,
  onNotify,
}: HomeAndChatViewProps) {
  const [homeTab, setHomeTab] = useState<"agent" | "quick-create">("agent");
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [learnOpen, setLearnOpen] = useState(true);
  const [watchedGuides, setWatchedGuides] = useState<Record<string, boolean>>({ "guide-start": true });

  // Composer controls
  const [effort, setEffort] = useState("high");
  const [runtimeMode, setRuntimeMode] = useState("full-access");
  const [privateChat, setPrivateChat] = useState(false);
  const [attachments, setAttachments] = useState<Array<{ name: string; path?: string; url?: string; mime?: string }>>([]);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [optionsMenuOpen, setOptionsMenuOpen] = useState(false);
  const [stashOpen, setStashOpen] = useState(false);
  const [dictating, setDictating] = useState(false);

  const favoriteModelIds = Array.isArray(settings.favoriteModels)
    ? (settings.favoriteModels as string[])
    : ["claude-opus-5-5", "gpt-6-2-sol", "nano-banana-2-1", "kling-4-0"];
  const followupBehavior = (settings.followupBehavior as "steer" | "queue") || "steer";
  const interfaceLayout = (settings.interfaceLayout as "creative" | "engineering") || "creative";
  const toolCallsMode = (settings.toolCallsMode as "zen" | "detailed") || "zen";
  const threadDetails = (settings.threadDetails as Record<string, boolean> | undefined) || {
    lineage: true,
    usageLimits: true,
    contextWindow: true,
    changes: false,
    projectScripts: false,
    sideChats: false,
  };

  const toggleFavoriteModel = async (id: string) => {
    const next = favoriteModelIds.includes(id)
      ? favoriteModelIds.filter((x) => x !== id)
      : [id, ...favoriteModelIds];
    await onPatchSettings({ favoriteModels: next });
  };

  // Quick Create Studio state
  const [qcModality, setQcModality] = useState<"image" | "video" | "voice" | "music" | "model3d">("image");
  const [qcModelId, setQcModelId] = useState("");
  const [qcPrompt, setQcPrompt] = useState("");
  const [qcAspect, setQcAspect] = useState("16:9");
  const [qcDuration, setQcDuration] = useState("5");
  const [qcRunning, setQcRunning] = useState(false);
  const [qcResult, setQcResult] = useState<{ url: string; mime: string; providerUsed?: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const recRef = useRef<unknown>(null);
  const [openReasoning, setOpenReasoning] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (mode === "thread") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [mode, messages.length, streamingText]);

  const chatModels = useMemo(() => models.filter((m) => m.modality === "chat"), [models]);
  const activeChatModel = useMemo(
    () => chatModels.find((m) => m.id === selectedModel) || chatModels[0] || models[0],
    [chatModels, models, selectedModel]
  );

  const qcModelsForModality = useMemo(
    () => models.filter((m) => m.modality === qcModality),
    [models, qcModality]
  );
  const activeQcModel = useMemo(
    () => qcModelsForModality.find((m) => m.id === qcModelId) || qcModelsForModality[0],
    [qcModelsForModality, qcModelId]
  );

  const connectedApps = useMemo(
    () => apps.filter((a) => a.installed || a.connected).slice(0, 8),
    [apps]
  );
  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  // @ / $ / / autocomplete inside composer
  const mentionTrigger = useMemo(() => {
    const m = composerValue.match(/(?:^|\s)([@$/])([^\s]*)$/);
    if (!m) return null;
    const prefix = m[1];
    const q = m[2].toLowerCase();
    if (prefix === "$") {
      return {
        prefix,
        items: skills.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 6).map((s) => ({ insert: `$${s.name} `, label: `$${s.name}`, sub: s.description })),
      };
    }
    if (prefix === "@") {
      const castItems = cast.filter((c) => c.handle.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)).map((c) => ({ insert: `@${c.handle} `, label: `@${c.handle}`, sub: c.role }));
      const fItems = filePaths.filter((p) => p.toLowerCase().includes(q)).slice(0, 5).map((p) => ({ insert: `@${p} `, label: `@${p}`, sub: "Project file" }));
      return { prefix, items: [...castItems, ...fItems].slice(0, 6) };
    }
    if (prefix === "/") {
      const cmds = [
        { insert: "/plan ", label: "/plan", sub: "Draft a structured execution plan" },
        { insert: "/review ", label: "/review", sub: "Run interactive Clip Review widget" },
        { insert: "/image ", label: "/image", sub: "Generate a studio image asset" },
        { insert: "/video ", label: "/video", sub: "Generate a video clip" },
        { insert: "/voice ", label: "/voice", sub: "Generate narrated voiceover" },
      ];
      return { prefix, items: cmds.filter((c) => c.label.includes(q)) };
    }
    return null;
  }, [composerValue, skills, cast, filePaths]);

  const applyMention = (insert: string) => {
    onComposerChange(composerValue.replace(/([@$/][^\s]*)$/, insert));
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    if (!activeProjectId) {
      Array.from(files).forEach((f) => setAttachments((p) => [...p, { name: f.name, mime: f.type }]));
      return;
    }
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append("files", f));
    const res = await api.upload<{ uploaded: Array<{ name: string; path: string; url: string; mime: string }> }>(
      `/api/projects/${activeProjectId}/files/upload`,
      fd
    );
    setAttachments((p) => [...p, ...res.uploaded]);
    onNotify(`Attached ${res.uploaded.length} file(s)`, "success");
  };

  const toggleDictation = () => {
    const SpeechRec = (window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      onNotify("Browser dictation unavailable in this runtime", "info");
      return;
    }
    if (dictating && recRef.current) {
      (recRef.current as { stop: () => void }).stop();
      setDictating(false);
      return;
    }
    const rec = new (SpeechRec as new () => { continuous: boolean; interimResults: boolean; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void })();
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1]?.[0]?.transcript || "";
      if (last) onComposerChange(`${composerValue}${composerValue ? " " : ""}${last}`);
    };
    rec.onend = () => setDictating(false);
    recRef.current = rec;
    setDictating(true);
    rec.start();
  };

  const submitMessage = (forceBehavior?: "steer" | "queue") => {
    const text = composerValue.trim();
    if (!text && attachments.length === 0) return;

    // Mid-turn Steer vs Queue behavior (exact T3 Code flow!)
    if (sending && mode === "thread") {
      const behavior = forceBehavior || followupBehavior;
      if (behavior === "queue") {
        onQueuePrompt(text);
        onComposerChange("");
        onNotify("Queued follow-up — will run automatically when this turn finishes", "info");
        return;
      }
      // Steer: interrupt current CLI turn and redirect immediately!
      onSend({
        content: text,
        model: activeChatModel?.id || selectedModel,
        effort,
        runtimeMode,
        privateChat,
        steer: true,
        attachments,
      });
      setAttachments([]);
      return;
    }

    onSend({
      content: text || `Analyze attached files: ${attachments.map((a) => a.name).join(", ")}`,
      model: activeChatModel?.id || selectedModel,
      effort,
      runtimeMode,
      privateChat,
      attachments,
    });
    setAttachments([]);
  };

  const runQuickCreate = async () => {
    if (!activeQcModel || !qcPrompt.trim()) return;
    setQcRunning(true);
    setQcResult(null);
    try {
      const res = await api.post<{ result?: { url: string; mime: string; providerUsed?: string } }>("/api/models/run", {
        modelId: activeQcModel.id,
        prompt: qcPrompt.trim(),
        project_id: activeProjectId,
        options: { aspectRatio: qcAspect, duration: Number(qcDuration) },
      });
      if (res.result) {
        setQcResult(res.result);
        onReloadDeliverables();
        onNotify(`Created with ${activeQcModel.name}`, "success");
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Quick create failed", "error");
    } finally {
      setQcRunning(false);
    }
  };

  const renderVoyagerComposer = (compact: boolean) => (
    <div className="relative w-full">
      {/* Queued Follow-Up Strip + Prompt Stash Pill (Above Composer — exact T3 Code UX!) */}
      {(queuedPrompt || stashes.length > 0 || composerValue.trim().length > 0) && (
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11.5px]">
          <div className="flex items-center gap-2 min-w-0">
            {queuedPrompt && (
              <div className="inline-flex max-w-[420px] items-center gap-2 rounded-full border bg-amber-50 px-3 py-0.5 text-amber-900">
                <span className="font-semibold">Queued:</span>
                <span className="truncate">{queuedPrompt}</span>
                <button
                  onClick={() => {
                    onComposerChange(queuedPrompt);
                    onQueuePrompt(null);
                  }}
                  className="text-amber-700 hover:underline shrink-0"
                >
                  Edit
                </button>
                <button onClick={() => onQueuePrompt(null)} className="text-amber-700 hover:text-rose-600">
                  <X className="size-3" />
                </button>
              </div>
            )}
          </div>

          <div className="relative flex items-center gap-1.5 ml-auto">
            {composerValue.trim().length > 0 && (
              <button
                onClick={async () => {
                  await onStashPrompt(composerValue.trim());
                  onComposerChange("");
                }}
                title="Save draft to Stash (Ctrl+S)"
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
              >
                <Bookmark className="size-3" /> Stash draft
              </button>
            )}
            {stashes.length > 0 && (
              <button
                onClick={() => setStashOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-md border bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--surface-raised)]"
              >
                <Bookmark className="size-3" /> Stash ({stashes.length})
              </button>
            )}

            {stashOpen && stashes.length > 0 && (
              <div className="absolute bottom-7 right-0 z-50 w-80 rounded-xl border bg-[var(--surface-overlay)] p-2 shadow-xl space-y-1">
                <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)]">
                  <span>Prompt Stash ({stashes.length})</span>
                  <button onClick={() => setStashOpen(false)}><X className="size-3.5" /></button>
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1">
                  {stashes.map((s) => (
                    <div key={s.id} className="group flex items-start justify-between gap-2 rounded-lg p-2 hover:bg-[var(--surface-raised)]">
                      <button
                        onClick={() => {
                          onComposerChange(s.content);
                          setStashOpen(false);
                        }}
                        className="flex-1 text-left"
                      >
                        <div className="line-clamp-2 text-xs text-[var(--text)]">{s.content}</div>
                      </button>
                      <button
                        onClick={() => void onDeleteStash(s.id)}
                        className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-rose-600 p-0.5"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Autocomplete Popup */}
      {mentionTrigger && mentionTrigger.items.length > 0 && (
        <div className="absolute bottom-full left-0 z-40 mb-2 w-80 overflow-hidden rounded-xl border bg-[var(--surface-overlay)] p-1 shadow-xl">
          {mentionTrigger.items.map((it) => (
            <button
              key={it.label}
              onClick={() => applyMention(it.insert)}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--surface-raised)]"
            >
              <span className="font-mono-code font-medium">{it.label}</span>
              <span className="truncate text-[11px] text-[var(--text-muted)]">{it.sub}</span>
            </button>
          ))}
        </div>
      )}

      <div className="voyager-composer px-4 pb-3 pt-3.5">
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attachments.map((a, idx) => (
              <span key={idx} className="inline-flex items-center gap-1.5 rounded-full border bg-[var(--surface-raised)] px-2.5 py-0.5 text-[11px]">
                <Paperclip className="size-3 text-[var(--text-muted)]" />
                <span className="max-w-[140px] truncate">{a.name}</span>
                <button onClick={() => setAttachments((p) => p.filter((_, i) => i !== idx))} className="text-[var(--text-muted)] hover:text-rose-600">
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <textarea
          rows={compact ? 2 : 3}
          value={composerValue}
          onChange={(e) => onComposerChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
              e.preventDefault();
              if (composerValue.trim()) {
                void onStashPrompt(composerValue.trim()).then(() => onComposerChange(""));
              }
              return;
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submitMessage();
            }
          }}
          placeholder={
            sending && mode === "thread"
              ? followupBehavior === "steer"
                ? "Type to steer the running agent immediately (Enter) or switch to Queue…"
                : "Type to queue your next prompt (Enter)…"
              : compact
                ? "Reply, switch model mid-chat, or press Ctrl+S to stash…"
                : "Describe what you want to make"
          }
          className="w-full resize-none bg-transparent text-[14.5px] leading-relaxed text-[var(--text)] placeholder:text-[var(--text-muted)]/80 outline-none"
        />

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(e) => void handleUploadFiles(e.target.files)} />
            <button
              onClick={() => fileInputRef.current?.click()}
              title="Attach files, images, videos, or audio"
              className="flex size-8 items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
            >
              <Paperclip className="size-4" strokeWidth={1.65} />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Model Picker Pill (Matches Screenshot 8 "Claude Fable 5.2 ⌄") */}
            <div className="relative">
              <button
                onClick={() => setModelMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] text-[var(--text-muted)] transition hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
              >
                {activeChatModel && (
                  <img src={activeChatModel.icon} alt="" className="size-4 rounded object-contain" />
                )}
                <span className="max-w-[155px] truncate font-medium">{activeChatModel?.name || "Claude Opus 5.5"}</span>
                <ChevronDown className="size-3.5 opacity-70" />
              </button>

              {modelMenuOpen && (
                <div className={`absolute right-0 z-40 max-h-80 w-72 overflow-y-auto rounded-xl border bg-[var(--surface-overlay)] p-1.5 shadow-xl ${compact ? "bottom-full mb-2" : "top-full mt-2"}`}>
                  {chatModels.some((m) => favoriteModelIds.includes(m.id)) && (
                    <>
                      <div className="px-2 py-1 text-[10.5px] font-medium text-[var(--text-muted)]">★ Favorites</div>
                      {chatModels
                        .filter((m) => favoriteModelIds.includes(m.id))
                        .map((m) => (
                          <div key={`fav-${m.id}`} className="flex items-center gap-1 rounded-lg px-1 hover:bg-[var(--surface-raised)]">
                            <button
                              onClick={() => {
                                onSelectModel(m.id);
                                setModelMenuOpen(false);
                              }}
                              className={`flex flex-1 items-center gap-2 py-1.5 pl-1 text-left text-xs ${
                                activeChatModel?.id === m.id ? "font-semibold" : ""
                              }`}
                            >
                              <img src={m.icon} alt="" className="size-4 shrink-0 rounded bg-white object-contain" />
                              <span className="flex-1 truncate">{m.name}</span>
                              {activeChatModel?.id === m.id && <Check className="size-3.5" />}
                            </button>
                            <button
                              onClick={() => void toggleFavoriteModel(m.id)}
                              title="Unstar model"
                              className="p-1 text-amber-500 hover:opacity-75"
                            >
                              <Star className="size-3 fill-current" />
                            </button>
                          </div>
                        ))}
                      <div className="my-1 border-t" />
                    </>
                  )}
                  <div className="px-2 py-1 text-[10.5px] font-medium text-[var(--text-muted)]">Chat &amp; Agent Models (Mid-chat switch supported)</div>
                  {chatModels.slice(0, 22).map((m) => {
                    const isFav = favoriteModelIds.includes(m.id);
                    return (
                      <div key={m.id} className="flex items-center gap-1 rounded-lg px-1 hover:bg-[var(--surface-raised)]">
                        <button
                          onClick={() => {
                            onSelectModel(m.id);
                            setModelMenuOpen(false);
                          }}
                          className={`flex flex-1 items-center gap-2 py-1.5 pl-1 text-left text-xs ${
                            activeChatModel?.id === m.id ? "font-semibold" : ""
                          }`}
                        >
                          <img src={m.icon} alt="" className="size-4 shrink-0 rounded bg-white object-contain" />
                          <span className="flex-1 truncate">{m.name}</span>
                          {activeChatModel?.id === m.id && <Check className="size-3.5" />}
                        </button>
                        <button
                          onClick={() => void toggleFavoriteModel(m.id)}
                          title={isFav ? "Unstar" : "Star favorite"}
                          className={`p-1 ${isFav ? "text-amber-500" : "text-[var(--text-muted)]/40 hover:text-amber-500"}`}
                        >
                          <Star className={`size-3 ${isFav ? "fill-current" : ""}`} />
                        </button>
                      </div>
                    );
                  })}
                  <div className="mt-1 border-t pt-1">
                    <button
                      onClick={() => {
                        setModelMenuOpen(false);
                        onOpenAppsPage("models");
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
                    >
                      <span>Browse all {models.length} models</span>
                      <ChevronRight className="size-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={toggleDictation}
              title="Voice Dictation"
              className={`flex size-8 items-center justify-center rounded-full transition ${
                dictating ? "bg-rose-100 text-rose-600" : "text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
              }`}
            >
              {dictating ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </button>

            <button
              onClick={() => submitMessage()}
              disabled={!composerValue.trim() && attachments.length === 0}
              title={sending ? `${followupBehavior === "steer" ? "Steer live agent" : "Queue next message"} (Enter)` : "Send (Enter)"}
              className={`flex size-8 items-center justify-center rounded-xl transition ${
                composerValue.trim() || attachments.length > 0
                  ? "bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90 shadow-xs"
                  : "bg-[#d4d4d8] text-white cursor-not-allowed"
              }`}
            >
              <ArrowUp className="size-4 stroke-[2]" />
            </button>
          </div>
        </div>
      </div>

      {/* Subtle Bottom Control Bar (Matches Screenshot 8: "No project ⌄  Add cloud computer" ... icons right) */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-[var(--text-muted)]">
        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              onClick={() => setProjectMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
            >
              <span>{activeProject ? activeProject.title : "No project"}</span>
              <ChevronDown className="size-3" />
            </button>
            {projectMenuOpen && (
              <div className="absolute left-0 top-7 z-40 w-60 rounded-xl border bg-[var(--surface-overlay)] p-1.5 text-xs shadow-xl">
                {projects.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      onSelectProject(p.id);
                      setProjectMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--surface-raised)] ${
                      p.id === activeProjectId ? "font-semibold text-[var(--text)]" : ""
                    }`}
                  >
                    <Folder className="size-3.5 shrink-0" style={{ color: p.color }} />
                    <span className="truncate">{p.title}</span>
                  </button>
                ))}
                <div className="my-1 border-t" />
                <button
                  onClick={() => {
                    setProjectMenuOpen(false);
                    onAddProjectFolder();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left font-medium text-[var(--text)] hover:bg-[var(--surface-raised)]"
                >
                  <Plus className="size-3.5" /> Add local folder…
                </button>
              </div>
            )}
          </div>

          <button
            onClick={() => onOpenAppsPage("providers")}
            className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
          >
            <Cloud className="size-3.5" />
            <span>Add cloud computer</span>
          </button>
        </div>

        <div className="relative flex items-center gap-1">
          <button
            onClick={() => setOptionsMenuOpen((o) => !o)}
            title="Reasoning effort & access permissions"
            className="flex size-7 items-center justify-center rounded-md hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
          >
            <SlidersHorizontal className="size-3.5" />
          </button>
          <button
            onClick={onToggleTerminal}
            title="Toggle Workspace Terminal (Ctrl+`)"
            className="flex size-7 items-center justify-center rounded-md hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
          >
            <Terminal className="size-3.5" />
          </button>

          {optionsMenuOpen && (
            <div className="absolute bottom-8 right-0 z-40 w-56 rounded-xl border bg-[var(--surface-overlay)] p-3 text-xs shadow-xl space-y-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Reasoning Effort</span>
                <select value={effort} onChange={(e) => setEffort(e.target.value)} className="studio-input w-full !py-1 !text-xs">
                  <option value="low">Low (Fast)</option>
                  <option value="medium">Medium</option>
                  <option value="high">High (Deep)</option>
                  <option value="xhigh">Max</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Workspace Access</span>
                <select value={runtimeMode} onChange={(e) => setRuntimeMode(e.target.value)} className="studio-input w-full !py-1 !text-xs">
                  <option value="full-access">Full Local Access</option>
                  <option value="approval-required">Ask Before Edits</option>
                  <option value="plan">Plan Only</option>
                </select>
              </label>
              <label className="flex items-center justify-between pt-1">
                <span>Private chat</span>
                <input type="checkbox" checked={privateChat} onChange={(e) => setPrivateChat(e.target.checked)} className="accent-[var(--text)]" />
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // ==================== EXACT SCREENSHOT 8 HOME VIEW ====================
  if (mode === "home") {
    const visibleCount = 5;
    const maxOffset = Math.max(0, inspirations.length - visibleCount);
    const slice = inspirations.slice(carouselIdx, carouselIdx + visibleCount);

    return (
      <div className="h-full overflow-y-auto bg-[var(--canvas)]">
        <div className="mx-auto max-w-[840px] px-6 pb-16 pt-12 space-y-9">
          {/* Heading + Agent | Quick create Segmented Switch */}
          <div className="flex flex-col items-center space-y-4 text-center">
            <h1 className="text-[28px] font-semibold tracking-tight text-[var(--text)]">
              What would you like to create?
            </h1>
            <div className="segmented-track">
              <button
                onClick={() => setHomeTab("agent")}
                className={`segmented-item ${homeTab === "agent" ? "segmented-item-active" : ""}`}
              >
                Agent
              </button>
              <button
                onClick={() => setHomeTab("quick-create")}
                className={`segmented-item ${homeTab === "quick-create" ? "segmented-item-active" : ""}`}
              >
                Quick create
              </button>
            </div>
          </div>

          {/* AGENT MODE */}
          {homeTab === "agent" && (
            <div className="space-y-8">
              <div className="mx-auto max-w-[680px]">{renderVoyagerComposer(false)}</div>

              {/* Apps Quick Strip (Exact Screenshot 8) */}
              <div className="mx-auto max-w-[680px] space-y-2.5">
                <div className="text-[12.5px] font-medium text-[var(--text-muted)]">Apps</div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {connectedApps.map((app) => (
                    <button
                      key={app.id}
                      title={`${app.name}${app.detectedPath ? " (Installed — click to use)" : ""}`}
                      onClick={() => {
                        if (app.skill) onComposerChange(`$${app.skill} ${composerValue}`.trim());
                        else onOpenAppsPage("apps");
                      }}
                      className="group relative flex size-10 items-center justify-center rounded-xl border border-[var(--border)] bg-white p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:-translate-y-0.5 hover:shadow-sm"
                    >
                      <img src={app.icon} alt={app.name} className="size-full object-contain" />
                    </button>
                  ))}
                  <button
                    onClick={() => onOpenAppsPage("apps")}
                    title="Connect more creative apps"
                    className="flex size-10 items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] transition hover:border-[var(--text)]/40 hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>

              {/* See what you can make — 5-Card Real Video Carousel (Exact Screenshot 8) */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[13px] font-medium text-[var(--text-muted)]">See what you can make</h2>
                  <div className="flex items-center gap-1">
                    <button
                      disabled={carouselIdx === 0}
                      onClick={() => setCarouselIdx((i) => Math.max(0, i - 1))}
                      className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)] disabled:opacity-30"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <button
                      disabled={carouselIdx >= maxOffset}
                      onClick={() => setCarouselIdx((i) => Math.min(maxOffset, i + 1))}
                      className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)] disabled:opacity-30"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                  {slice.map((item) => (
                    <InspirationVideoCard
                      key={item.id}
                      item={item}
                      onPick={(picked) => {
                        onComposerChange(picked.prompt);
                      }}
                    />
                  ))}
                </div>
              </section>

              {/* Learn ArkOS Collapsible Card (Exact Screenshot 8) */}
              <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => setLearnOpen((o) => !o)}
                    className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    <span>Learn ArkOS</span>
                    <ChevronDown className={`size-3.5 transition ${learnOpen ? "" : "-rotate-90"}`} />
                  </button>
                  <button
                    onClick={onOpenTour}
                    className="text-[12.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    Take the tour
                  </button>
                </div>

                {learnOpen && (
                  <div className="mt-3.5 grid gap-3 sm:grid-cols-3">
                    {LEARN_GUIDES.map((g) => {
                      const watched = Boolean(watchedGuides[g.id]);
                      return (
                        <button
                          key={g.id}
                          onClick={() => {
                            setWatchedGuides((w) => ({ ...w, [g.id]: true }));
                            onComposerChange(g.prompt);
                          }}
                          className="flex items-center gap-3 rounded-xl p-1.5 text-left transition hover:bg-[var(--surface-raised)]"
                        >
                          <div className="relative h-10 w-14 shrink-0 overflow-hidden rounded-lg border bg-zinc-900">
                            <img src={g.poster} alt={g.title} className="h-full w-full object-cover opacity-85" />
                            <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                              <Play className="size-3 fill-current" />
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[12.5px] font-medium text-[var(--text)]">{g.title}</div>
                            <div className="text-[11.5px] text-[var(--text-muted)]">
                              {watched ? "✓ Watched" : g.duration}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Recent Creations Strip (Exact Screenshot 8 Bottom) */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[13px] font-medium text-[var(--text-muted)]">Recent</h2>
                  <button
                    onClick={onOpenLibrary}
                    className="text-[12.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    See all
                  </button>
                </div>

                {deliverables.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {deliverables.slice(0, 4).map((d) => (
                      <a
                        key={d.id}
                        href={d.url}
                        target="_blank"
                        rel="noreferrer"
                        className="group overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]"
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-zinc-100">
                          {d.mime.startsWith("video/") ? (
                            <video src={d.url} muted className="h-full w-full object-cover" />
                          ) : d.mime.startsWith("image/") ? (
                            <img src={d.url} alt={d.name} className="h-full w-full object-cover transition group-hover:scale-105" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-[var(--text-muted)]">
                              <Music className="size-6" />
                            </div>
                          )}
                        </div>
                        <div className="px-2.5 py-2">
                          <div className="truncate text-[12px] font-medium text-[var(--text)]">{d.name}</div>
                          <div className="text-[10.5px] text-[var(--text-muted)] capitalize">{d.kind} · v{d.version}</div>
                        </div>
                      </a>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: "Motion Graphics", sub: "Titles & promos", onClick: () => onOpenBuiltInEngine("motion"), poster: "/inspirations/cinematic-title-sequence/poster.webp" },
                      { label: "Video Timeline", sub: "Open .vvideo", onClick: () => onOpenBuiltInEngine("files", "vvideo"), poster: "/inspirations/coast-road-montage/poster.webp" },
                      { label: "Design Artboard", sub: "Open .vdesign", onClick: () => onOpenBuiltInEngine("files", "vdesign"), poster: "/inspirations/animate-a-poster/poster.webp" },
                      { label: "Music Studio", sub: "Open .vdaw", onClick: () => onOpenBuiltInEngine("files", "vdaw"), poster: "/inspirations/miniature-world-reveal/poster.webp" },
                    ].map((card) => (
                      <button
                        key={card.label}
                        onClick={card.onClick}
                        className="group overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] text-left transition hover:shadow-sm"
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-zinc-900">
                          <img src={card.poster} alt={card.label} className="h-full w-full object-cover opacity-90 transition group-hover:scale-105" />
                        </div>
                        <div className="px-2.5 py-2">
                          <div className="text-[12px] font-medium text-[var(--text)]">{card.label}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{card.sub}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* QUICK CREATE MODE (Real Working Multi-Model Studio Generator) */}
          {homeTab === "quick-create" && (
            <div className="mx-auto max-w-[700px] space-y-5">
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {([
                  { id: "image", label: "Images" },
                  { id: "video", label: "Video" },
                  { id: "voice", label: "Voice" },
                  { id: "music", label: "Music" },
                  { id: "model3d", label: "3D" },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      setQcModality(m.id);
                      setQcModelId("");
                      setQcResult(null);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-[13px] transition ${
                      qcModality === m.id
                        ? "bg-[var(--text)] font-medium text-white"
                        : "bg-[var(--secondary)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="voyager-composer p-4 space-y-3">
                <textarea
                  rows={3}
                  value={qcPrompt}
                  onChange={(e) => setQcPrompt(e.target.value)}
                  placeholder={`Describe the ${qcModality === "model3d" ? "3D asset" : qcModality} you want to generate…`}
                  className="w-full resize-none bg-transparent text-[14.5px] leading-relaxed outline-none placeholder:text-[var(--text-muted)]/80"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={activeQcModel?.id || ""}
                      onChange={(e) => setQcModelId(e.target.value)}
                      className="studio-input !py-1.5 !text-xs max-w-[230px]"
                    >
                      {qcModelsForModality.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.vendor})
                        </option>
                      ))}
                    </select>

                    {(qcModality === "image" || qcModality === "video") && (
                      <select value={qcAspect} onChange={(e) => setQcAspect(e.target.value)} className="studio-input !py-1.5 !text-xs">
                        <option value="16:9">16:9</option>
                        <option value="9:16">9:16</option>
                        <option value="1:1">1:1</option>
                        <option value="3:4">3:4</option>
                      </select>
                    )}

                    {qcModality === "video" && (
                      <select value={qcDuration} onChange={(e) => setQcDuration(e.target.value)} className="studio-input !py-1.5 !text-xs">
                        <option value="4">4s</option>
                        <option value="5">5s</option>
                        <option value="8">8s</option>
                      </select>
                    )}
                  </div>

                  <button
                    onClick={() => void runQuickCreate()}
                    disabled={qcRunning || !qcPrompt.trim()}
                    className="studio-btn studio-btn-primary !px-4 !py-2"
                  >
                    <Sparkles className="size-3.5" /> {qcRunning ? "Generating…" : "Generate"}
                  </button>
                </div>
              </div>

              {qcResult && (
                <div className="studio-card overflow-hidden p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span>Generated by <strong className="text-[var(--text)]">{activeQcModel?.name}</strong> ({qcResult.providerUsed || "studio"})</span>
                    <a href={qcResult.url} download className="studio-btn studio-btn-outline !py-1 !text-[11px]">Download</a>
                  </div>
                  {qcResult.mime.startsWith("video/") ? (
                    <video src={qcResult.url} controls autoPlay loop className="max-h-[380px] w-full rounded-xl bg-black" />
                  ) : qcResult.mime.startsWith("audio/") ? (
                    <audio src={qcResult.url} controls className="w-full" />
                  ) : (
                    <img src={qcResult.url} alt="Quick create output" className="max-h-[420px] w-full rounded-xl object-contain bg-[var(--surface-raised)]" />
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== ACTIVE THREAD WORKSPACE ====================
  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--canvas)]">
      {/* Clean White Thread Sub-Header */}
      <div className="flex items-center justify-between gap-2 border-b bg-[var(--surface)] px-3.5 py-2">
        <div className="flex min-w-[110px] max-w-[42%] items-center gap-2">
          <h2 className="truncate text-[13.5px] font-semibold text-[var(--text)]">{thread?.title || "Active Chat"}</h2>
          {thread?.model && (
            <span className="hidden 2xl:inline-flex shrink-0 whitespace-nowrap rounded-md bg-[var(--secondary)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
              {thread.model}
            </span>
          )}
        </div>

        {/* Studio Dock Quick Launch Strip (Respects Creative vs Engineering Simplification + Thread Details HUD!) */}
        <div className="flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {threadDetails.lineage !== false && (
            <button
              onClick={() => onOpenPanel("lineage")}
              title="Agent Lineage & Cross-Agent Delegation"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border bg-[var(--surface-raised)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--secondary)]"
            >
              <GitBranch className="size-3" />
              <span>Lineage{childThreads.length > 0 ? ` (${childThreads.length})` : ""}</span>
            </button>
          )}
          {threadDetails.contextWindow !== false && (
            <span
              title="Approximate thread context window"
              className="hidden lg:inline-flex shrink-0 items-center rounded-lg bg-[var(--surface-raised)] px-2 py-1 font-mono-code text-[10.5px] text-[var(--text-muted)]"
            >
              {Math.max(1, Math.round(messages.reduce((s, m) => s + m.content.length, 0) / 4000))}k ctx
            </span>
          )}
          {([
            { kind: "files" as RightSurfaceKind, label: "Files", Icon: FolderOpen, devOnly: false },
            { kind: "motion" as RightSurfaceKind, label: "Motion", Icon: Sparkles, devOnly: false },
            { kind: "preview" as RightSurfaceKind, label: "V2 Review", Icon: Eye, devOnly: false },
            { kind: "canvas" as RightSurfaceKind, label: "Canvas", Icon: Layers, devOnly: false },
            { kind: "flows" as RightSurfaceKind, label: "Flows", Icon: Workflow, devOnly: false },
            { kind: "voice" as RightSurfaceKind, label: "Voice", Icon: Mic, devOnly: false },
            { kind: "cast" as RightSurfaceKind, label: "Cast", Icon: UserCheck, devOnly: false },
            { kind: "diff" as RightSurfaceKind, label: "Diff", Icon: GitCompare, devOnly: true },
            { kind: "assets" as RightSurfaceKind, label: "Assets", Icon: Film, devOnly: false },
            { kind: "side-chat" as RightSurfaceKind, label: "Side", Icon: MessageSquarePlus, devOnly: false },
          ])
            .filter((b) => !b.devOnly || interfaceLayout === "engineering" || threadDetails.changes)
            .map((btn) => (
              <button
                key={btn.kind}
                onClick={() => onOpenPanel(btn.kind)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] text-[var(--text-muted)] transition hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
              >
                <btn.Icon className="size-3.5" />
                <span className="hidden xl:inline">{btn.label}</span>
              </button>
            ))}
          <button
            onClick={() => onOpenBuiltInEngine("files", "vvideo")}
            title="New Video Timeline (.vvideo)"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
          >
            <Film className="size-3.5" />
          </button>
          <button
            onClick={() => onOpenBuiltInEngine("files", "vdesign")}
            title="New Design Artboard (.vdesign)"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
          >
            <Palette className="size-3.5" />
          </button>
          <button
            onClick={() => onOpenBuiltInEngine("files", "vdaw")}
            title="New Music Sequencer (.vdaw)"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
          >
            <Music className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Clean White Message Stream */}
      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto max-w-[740px] space-y-6">
          {messages.map((m) => {
            const isUser = m.role === "user";
            const widgets: Array<Record<string, unknown>> = (() => {
              try { return JSON.parse(m.widgets_json || "[]"); } catch { return []; }
            })();
            const toolCalls: Array<{ name: string; status: string; summary?: string; detail?: string }> = (() => {
              try { return JSON.parse(m.tool_calls_json || "[]"); } catch { return []; }
            })();
            const usageMeta: { provider?: string; input?: number; output?: number } = (() => {
              try { return JSON.parse(m.token_usage_json || "{}"); } catch { return {}; }
            })();
            const displayText = streamingMessageId === m.id && streamingText ? streamingText : m.content;

            return (
              <div key={m.id} className={`group flex flex-col ${isUser ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[92%] rounded-2xl px-4 py-3 text-[14px] leading-relaxed ${
                    isUser
                      ? "bg-[var(--message-surface)] text-[var(--message-foreground)]"
                      : "w-full bg-transparent px-0 text-[var(--text)]"
                  }`}
                >
                  {!isUser && (m.reasoning || usageMeta.provider) && (
                    <div className="mb-2.5 flex flex-wrap items-center gap-2">
                      {usageMeta.provider && (
                        <span className="inline-flex items-center gap-1 rounded-md border bg-[var(--surface)] px-2 py-0.5 font-mono-code text-[10.5px] font-medium text-[var(--text-muted)]">
                          <span className={`size-1.5 rounded-full ${usageMeta.provider === "error" || usageMeta.provider === "unconfigured" ? "bg-amber-500" : "bg-emerald-500"}`} />
                          {usageMeta.provider}
                        </span>
                      )}
                      {m.reasoning && (
                        <button
                          onClick={() => setOpenReasoning((p) => ({ ...p, [m.id]: !p[m.id] }))}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                        >
                          <Cpu className="size-3" />
                          <span>Execution details</span>
                          <ChevronDown className={`size-3 transition ${openReasoning[m.id] ? "rotate-180" : ""}`} />
                        </button>
                      )}
                      {openReasoning[m.id] && m.reasoning && (
                        <div className="mt-1 w-full rounded-xl border bg-[var(--surface-raised)] p-3 text-xs text-[var(--text-muted)] whitespace-pre-wrap">
                          {m.reasoning}
                        </div>
                      )}
                    </div>
                  )}

                  {!isUser && toolCalls.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap gap-1.5">
                      {toolCallsMode === "zen" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                          <Code2 className="size-3" />
                          <span>Used {toolCalls.length} tool{toolCalls.length === 1 ? "" : "s"} ({toolCalls.slice(0, 2).map((t) => t.name).join(", ")}{toolCalls.length > 2 ? "…" : ""})</span>
                        </span>
                      ) : (
                        toolCalls.map((tc, i) => (
                          <span key={i} className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--surface-raised)] px-2 py-0.5 font-mono-code text-[11px] text-[var(--text-muted)]">
                            <Code2 className="size-3" />
                            <span>{tc.name}</span>
                          </span>
                        ))
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {displayText.split("\n").map((line, lineIdx) => {
                      const trimmed = line.trim();
                      if (!trimmed) return <div key={lineIdx} className="h-1.5" />;
                      const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)]+)/g);
                      return (
                        <p key={lineIdx} className="leading-relaxed">
                          {parts.map((seg, segIdx) => {
                            if (seg.startsWith("**") && seg.endsWith("**")) {
                              return <strong key={segIdx} className="font-semibold text-[var(--text)]">{seg.slice(2, -2)}</strong>;
                            }
                            if (seg.startsWith("`") && seg.endsWith("`")) {
                              return (
                                <code key={segIdx} className="rounded bg-[var(--code-bg)] px-1.5 py-0.5 font-mono-code text-[12px] text-[var(--code-fg)]">
                                  {seg.slice(1, -1)}
                                </code>
                              );
                            }
                            if (/^https?:\/\//i.test(seg)) {
                              return (
                                <span key={segIdx} className="inline-flex items-center gap-1">
                                  <button
                                    onClick={() => onOpenUrlInBrowser(seg)}
                                    title="Open directly inside ArkOS Integrated Browser"
                                    className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 text-[12px] font-medium text-blue-700 hover:underline"
                                  >
                                    <Globe className="size-3" /> {seg}
                                  </button>
                                </span>
                              );
                            }
                            return <span key={segIdx}>{seg}</span>;
                          })}
                        </p>
                      );
                    })}
                  </div>

                  {!isUser && widgets.map((w, idx) => (
                    <InChatWidget
                      key={idx}
                      widget={w}
                      onSendAction={(prompt) =>
                        onSend({
                          content: prompt,
                          model: activeChatModel?.id || selectedModel,
                          effort,
                          runtimeMode,
                          privateChat,
                          attachments: [],
                        })
                      }
                    />
                  ))}
                </div>

                {/* Hover Thread Checkpoint Actions */}
                <div className="mt-1 flex items-center gap-2 px-1 text-[11px] text-[var(--text-muted)] opacity-0 transition group-hover:opacity-100">
                  <button onClick={() => onForkFromMessage(m.id)} className="inline-flex items-center gap-1 hover:text-[var(--text)]">
                    <GitBranch className="size-3" /> Fork from here
                  </button>
                  <button onClick={() => onRevertToMessage(m.id)} className="inline-flex items-center gap-1 hover:text-[var(--text)]">
                    <RotateCcw className="size-3" /> Revert
                  </button>
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-[var(--surface-raised)] px-3.5 py-2 text-xs text-[var(--text-muted)]">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-emerald-500 animate-ping" />
                <span>Running live CLI stream…</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="segmented-track">
                  <button
                    onClick={() => void onPatchSettings({ followupBehavior: "steer" })}
                    className={`segmented-item !py-0.5 !px-2 !text-[10.5px] ${followupBehavior === "steer" ? "segmented-item-active" : ""}`}
                  >
                    <ArrowRightLeft className="inline size-2.5 mr-0.5" /> Steer
                  </button>
                  <button
                    onClick={() => void onPatchSettings({ followupBehavior: "queue" })}
                    className={`segmented-item !py-0.5 !px-2 !text-[10.5px] ${followupBehavior === "queue" ? "segmented-item-active" : ""}`}
                  >
                    Queue
                  </button>
                </div>
                {onStopTurn && (
                  <button onClick={onStopTurn} className="studio-btn studio-btn-outline !py-1 !px-2.5 !text-[11px] text-rose-600">
                    Stop
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Proposed Plans */}
          {plans.map((pl) => {
            const steps: Array<{ id: string; label: string; done: boolean }> = (() => {
              try { return JSON.parse(pl.steps_json || "[]"); } catch { return []; }
            })();
            return (
              <div key={pl.id} className="studio-card p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <FileText className="size-4" />
                    <span>{pl.title}</span>
                  </div>
                  {pl.status !== "implemented" ? (
                    <button onClick={() => onImplementPlan(pl)} className="studio-btn studio-btn-primary !py-1.5">
                      <CheckCircle2 className="size-3.5" /> Approve &amp; Implement
                    </button>
                  ) : (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">Implemented</span>
                  )}
                </div>
                <div className="space-y-1.5">
                  {steps.map((s) => (
                    <div key={s.id} className="flex items-center gap-2 text-[var(--text-muted)]">
                      <Check className={`size-3.5 ${s.done ? "text-emerald-600" : "opacity-30"}`} />
                      <span>{s.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Docked White Composer */}
      <div className="border-t bg-[var(--canvas)] px-6 py-3">
        <div className="mx-auto max-w-[740px]">{renderVoyagerComposer(true)}</div>
      </div>
    </div>
  );
}
