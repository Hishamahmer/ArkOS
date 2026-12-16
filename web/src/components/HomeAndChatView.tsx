import {CompareView} from "./CompareView";
import {ProductionCard,type ProductionDraft} from "./ProductionCard";
import { AgentPicker, levelLabel, providerLabel, type AgentModels, type AgentMessage } from "./AgentPicker";
import { ReelPreview } from "./ReelPreview";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRightLeft,
  AudioLines,
  Box,
  Image as ImageIcon,
  Music2,
  Video,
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
  Send,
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
  production?:ProductionDraft;
  preparing?:boolean;
  setProduction:(item?:ProductionDraft)=>void;
  profileEmail:string;
  mode: "home" | "thread";
  thread: Thread | null;
  chats: Thread[];
  onSwitchChat: (id:string)=>void;
  messages: ChatMessage[];
  plans: ProposedPlan[];
  streamingMessageId: string | null;
  streamingText: string;
  composerValue: string;
  insertionRevision: number;
  onDraftChange: (value: string) => void;
  onComposerChange: (val: string) => void;
  onSend: (opts: AgentMessage) => void | Promise<boolean>;
  sending: boolean;
  settings: Record<string, unknown>;
  onPatchSettings: (patch: Record<string, unknown>) => Promise<void>;
  stashes: PromptStash[];
  onStashPrompt: (content: string) => Promise<void>;
  onDeleteStash: (id: string) => Promise<void>;
  queuedPrompt: string | null;
  onQueuePrompt: (content: AgentMessage | null) => void;
  childThreads: LineageThreadSummary[];
  onOpenUrlInBrowser: (url: string) => void;
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onAddProjectFolder: () => void;
  models: ModelItem[];
  agent: AgentModels;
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

const InspirationVideoCard = memo(function InspirationVideoCard({
  item,
  onPick,
}: {
  item: InspirationItem;
  onPick: (item: InspirationItem) => void;
}) {
  return <button className="home-reel" onClick={()=>onPick(item)} title={"Use "+item.title+" as a starting point"}>
    <ReelPreview poster={item.poster} video={item.preview}/>
    <span className="reel-caption">{item.title}</span>
  </button>;
});

type ReplyActions = Pick<HomeAndChatViewProps,
  "onOpenUrlInBrowser" | "onForkFromMessage" | "onRevertToMessage" | "onNotify"
> & { sendPrompt: (prompt: string) => void };

// Re-parse only the reply being streamed. Completed replies keep their
// widgets, selection and expanded details when the composer changes.
const MessageRow = memo(function MessageRow({
  m, displayText, toolCallsMode, activeProjectId, actions,
}: {
  m: ChatMessage;
  displayText: string;
  toolCallsMode: "zen" | "detailed";
  activeProjectId: string | null;
  actions: { readonly current: ReplyActions };
}) {
  const [expanded, setExpanded] = useState(false);
  const isUser = m.role === "user";
  const attached: {name:string;kind?:string}[] = (() => {
    if (!isUser) return [];
    try {
      const list=JSON.parse(m.attachments_json||"[]");
      return Array.isArray(list)?list.filter(a=>typeof a?.name==="string"):[];
    } catch { return []; }
  })();
  const widgets: Array<Record<string, unknown>> = (() => {
    try { return JSON.parse(m.widgets_json || "[]"); } catch { return []; }
  })();
  const toolCalls: Array<{ name: string; status: string; summary?: string; detail?: string }> = (() => {
    try { return JSON.parse(m.tool_calls_json || "[]"); } catch { return []; }
  })();
  if (!isUser && /^\(Antigravity finished without text\.?\)$/i.test(displayText.trim())) {
    displayText = toolCalls.length
      ? "Antigravity used tools but returned no written reply for this turn."
      : "Antigravity returned no written reply for this turn.";
  }
  const usageMeta: { context?: {messages:number;total:number;compacted:boolean}; provider?: string; effort?: string; input?: number; output?: number } = (() => {
    try { return JSON.parse(m.token_usage_json || "{}"); } catch { return {}; }
  })();

  return (
    <div className={`group flex flex-col ${isUser ? "items-end" : "items-start"}`}>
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
                {providerLabel(usageMeta.provider)}{usageMeta.effort && " · " + levelLabel(usageMeta.effort)}
              </span>
            )}
            {usageMeta.context && usageMeta.context.messages>0 && usageMeta.provider!=="error" && usageMeta.provider!=="unconfigured" && (
              <span className="text-xs text-[var(--desk-muted)]" title={usageMeta.context.compacted
                ?"Selected excerpts were sent to fit this request. Your full conversation is saved locally."
                :"Earlier messages in this chat accompanied this request."}>
                {usageMeta.context.compacted
                  ?"Context · excerpts from "+usageMeta.context.messages+" of "+usageMeta.context.total+" messages"
                  :"Context · "+usageMeta.context.messages+(usageMeta.context.messages===1?" earlier message":" earlier messages")}
              </span>
            )}
            {m.reasoning && (
              <button
                onClick={() => setExpanded(open => !open)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <Cpu className="size-3" />
                <span>Execution details</span>
                <ChevronDown className={`size-3 transition ${expanded ? "rotate-180" : ""}`} />
              </button>
            )}
            {expanded && m.reasoning && (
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
                <span>{toolCalls.length} tool {toolCalls.length===1?"step":"steps"} · {toolCalls.at(-1)?.name.replaceAll("_"," ")}</span>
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

        {attached.length>0 && <div className="mb-2 flex flex-wrap gap-1.5">
          {attached.map((a,i)=><span key={i} className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text-muted)]" title={a.name}>
            {a.kind==="production"?<FolderOpen className="size-3.5 shrink-0"/>:<Paperclip className="size-3.5 shrink-0"/>}
            <span className="truncate">{a.name}</span>
          </span>)}
        </div>}
        <div className="space-y-1.5 [overflow-wrap:anywhere]">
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
                          onClick={() => actions.current.onOpenUrlInBrowser(seg)}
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
            onSendAction={prompt => actions.current.sendPrompt(prompt)}
          />
        ))}
      </div>

      {/* Hover Thread Checkpoint Actions */}
      <div className="mt-1 flex items-center gap-2.5 px-1 text-[11px] text-[var(--text-muted)] opacity-0 transition group-hover:opacity-100">
        <button onClick={() => actions.current.onForkFromMessage(m.id)} className="inline-flex items-center gap-1 hover:text-[var(--text)]">
          <GitBranch className="size-3" /> Fork from here
        </button>
        <button onClick={() => actions.current.onRevertToMessage(m.id)} className="inline-flex items-center gap-1 hover:text-[var(--text)]">
          <RotateCcw className="size-3" /> Revert
        </button>
        {!isUser && activeProjectId && (
          <button
            onClick={async () => {
              try {
                await api.post("/api/slack/send", {
                  project_id: activeProjectId,
                  text: displayText,
                });
                actions.current.onNotify("Posted reply straight to this project's Slack channel!", "success");
              } catch (err) {
                actions.current.onNotify(err instanceof Error ? err.message : "Connect Slack in Settings → Slack Channels first", "info");
              }
            }}
            className="inline-flex items-center gap-1 hover:text-[var(--text)]"
          >
            <Send className="size-3" /> Post to Slack
          </button>
        )}
      </div>
    </div>
  );
});

export function HomeAndChatView({
  production,preparing,setProduction,profileEmail,
  mode,
  thread, chats, onSwitchChat,
  messages,
  plans,
  streamingMessageId,
  streamingText,
  composerValue,
  insertionRevision,
  onDraftChange,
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
  agent,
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
  const [homeTab, setHomeTab] = useState<"agent" | "quick-create" | "compare">("agent");
  const [carouselIdx, setCarouselIdx] = useState(0);
  // Local isolated composer draft — eliminates whole-app re-renders on every keystroke!
  const [draft, setDraft] = useState(composerValue);
  const lastExternalRef = useRef(insertionRevision);
  useLayoutEffect(() => {
    if (insertionRevision !== lastExternalRef.current) {
      lastExternalRef.current = insertionRevision;
      setDraft(composerValue);
      if (composerValue) setHomeTab("agent");
    }
  }, [composerValue, insertionRevision]);
  useLayoutEffect(() => { onDraftChange(draft); }, [draft, onDraftChange]);

  const setDraftValue = (val: string) => {
    setDraft(val);
  };
  const syncAndClearDraft = () => {
    setDraft("");
    onComposerChange("");
  };

  // Composer controls (single mutually-exclusive openMenu + click-outside / Escape dismiss)
  const [runtimeMode, setRuntimeMode] = useState(mode === "thread" && thread ? thread.runtime_mode : "full-access");
  const [privateChat, setPrivateChat] = useState(false);
  const [attachments, setAttachments] = useState<Array<{ name: string; path?: string; url?: string; mime?: string }>>([]);
  const [openMenu, setOpenMenu] = useState<"project" | "options" | "stash" | null>(null);
  const [dictating, setDictating] = useState(false);
  const composerRootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (composerRootRef.current && !composerRootRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  const projectMenuOpen = openMenu === "project";
  const optionsMenuOpen = openMenu === "options";
  const stashOpen = openMenu === "stash";
  const setProjectMenuOpen = (v: boolean | ((p: boolean) => boolean)) =>
    setOpenMenu((curr) => ((typeof v === "function" ? v(curr === "project") : v) ? "project" : curr === "project" ? null : curr));
  const setOptionsMenuOpen = (v: boolean | ((p: boolean) => boolean)) =>
    setOpenMenu((curr) => ((typeof v === "function" ? v(curr === "options") : v) ? "options" : curr === "options" ? null : curr));
  const setStashOpen = (v: boolean | ((p: boolean) => boolean)) =>
    setOpenMenu((curr) => ((typeof v === "function" ? v(curr === "stash") : v) ? "stash" : curr === "stash" ? null : curr));

  const favoriteModelIds = Array.isArray(settings.favoriteModels)
    ? (settings.favoriteModels as string[])
    : ["claude-opus-5-5", "gpt-6.2-sol", "nano-banana-2-1", "kling-4-0"];
  const followupBehavior = (settings.followupBehavior as "steer" | "queue") || "steer";
  const interfaceLayout = (settings.interfaceLayout as "creative" | "engineering") || "creative";
  const toolCallsMode = (settings.toolCallsMode as "zen" | "detailed") || "zen";
  const threadDetails = (settings.threadDetails as Record<string, boolean> | undefined) || {
    lineage: true,
    changes: false,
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
  const stream = useRef<HTMLDivElement>(null);
  const messagesEl = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const lastTop = useRef(0);
  const [showLatest, setShowLatest] = useState(false);
  const jumpToLatest = () => {
    followLatest.current = true;
    setShowLatest(false);
    const view = stream.current;
    if (view) {
      view.scrollTop = view.scrollHeight;
      lastTop.current = view.scrollTop;
    }
  };
  const recRef = useRef<unknown>(null);

  // Follow new lines, not individual tokens. Reading an earlier reply
  // suspends following until the user scrolls back down or sends a message.
  useLayoutEffect(() => {
    const view = stream.current;
    const content = messagesEl.current;
    if (mode !== "thread" || !view || !content) return;
    const follow = () => {
      if (followLatest.current && view.clientHeight) {
        view.scrollTop = view.scrollHeight;
        lastTop.current = view.scrollTop;
      }
    };
    const track = () => {
      if (!view.clientHeight) return;
      const atEnd = view.scrollHeight - view.scrollTop - view.clientHeight < 32;
      // A delayed scroll event from our own jump can coincide with the
      // next line arriving. Only upward motion should pause following.
      const movedUp = view.scrollTop < lastTop.current;
      lastTop.current = view.scrollTop;
      if ((atEnd || movedUp) && atEnd !== followLatest.current) {
        followLatest.current = atEnd;
        setShowLatest(!atEnd);
      }
    };
    follow();
    const resize = new ResizeObserver(follow);
    resize.observe(content, {box:"border-box"});
    resize.observe(view);
    view.addEventListener("scroll", track, {passive: true});
    return () => {
      resize.disconnect();
      view.removeEventListener("scroll", track);
    };
  }, [mode]);

  // Event handlers always read the most recently committed model and project.
  const handlers: ReplyActions = {
    onOpenUrlInBrowser, onForkFromMessage, onRevertToMessage, onNotify,
    sendPrompt: content => {
      jumpToLatest();
      onSend({ content, ...agent.selection, runtimeMode, privateChat, attachments: [] });
    },
  };
  const replyActions = useRef(handlers);
  useLayoutEffect(() => { replyActions.current = handlers; });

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
    const m = draft.match(/(?:^|\s)([@$/])([^\s]*)$/);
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
  }, [draft, skills, cast, filePaths]);

  const applyMention = (insert: string) => {
    setDraftValue(draft.replace(/([@$/][^\s]*)$/, insert));
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    if (!activeProjectId) {
      onNotify("Select a project before attaching files.","info");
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
      if (last) setDraft((prev) => `${prev}${prev ? " " : ""}${last}`);
    };
    rec.onend = () => setDictating(false);
    recRef.current = rec;
    setDictating(true);
    rec.start();
  };

  const submitMessage = (forceBehavior?: "steer" | "queue") => {
    if(preparing)return;
    if(production && agent.selection.provider==="auto"){
      onNotify("Select Antigravity, Claude Code or Codex to build with project files.","info");
      return;
    }
    const text = draft.trim();
    if (!text && attachments.length === 0) return;
    if (agent.current.unavailable) {
      onNotify("Choose an available model before sending.", "info");
      return;
    }

    // Mid-turn Steer vs Queue behavior (exact T3 Code flow!)
    if (sending && mode === "thread") {
      const behavior = forceBehavior || followupBehavior;
      if (behavior === "queue") {
        onQueuePrompt({content: text, ...agent.selection, runtimeMode, privateChat, attachments});
        setAttachments([]);
        syncAndClearDraft();
        onNotify("Queued follow-up — will run automatically when this turn finishes", "info");
        return;
      }
      jumpToLatest();
      onSend({
        content: text,
        ...agent.selection,
        runtimeMode,
        privateChat,
        steer: true,
        attachments,
      });
      syncAndClearDraft();
      setAttachments([]);
      return;
    }

    jumpToLatest();
    const posted = onSend({
      production,
      content: text || `Analyze attached files: ${attachments.map((a) => a.name).join(", ")}`,
      ...agent.selection,
      runtimeMode,
      privateChat,
      attachments,
    });
    if (production) {
      // Keep the brief and file selections if setup fails before a chat opens.
      void posted?.then(ok => { if (ok) setAttachments([]); });
    } else {
      syncAndClearDraft();
      setAttachments([]);
    }
  };

  const runQuickCreate = async () => {
    if (qcRunning || !activeQcModel || !qcPrompt.trim()) return;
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
    <div ref={composerRootRef} className="relative w-full">
      {/* Queued Follow-Up Strip + Prompt Stash Pill (Above Composer — exact T3 Code UX!) */}
      {(queuedPrompt || stashes.length > 0 || draft.trim().length > 0) && (
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11.5px]">
          <div className="flex items-center gap-2 min-w-0">
            {queuedPrompt && (
              <div className="inline-flex max-w-[420px] items-center gap-2 rounded-full border bg-amber-50 px-3 py-0.5 text-amber-900">
                <span className="font-semibold">Queued:</span>
                <span className="truncate">{queuedPrompt}</span>
                <button
                  onClick={() => {
                    setDraftValue(queuedPrompt);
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
            {draft.trim().length > 0 && (
              <button
                onClick={async () => {
                  await onStashPrompt(draft.trim());
                  syncAndClearDraft();
                }}
                title="Save draft to Stash (Ctrl+S)"
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
              >
                <Bookmark className="size-3" /> Stash draft
              </button>
            )}
            {stashes.length > 0 && (
              <button
                onClick={() => setStashOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-md border bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface-raised)]"
              >
                <Bookmark className="size-3" /> Stash ({stashes.length})
              </button>
            )}

            {stashOpen && stashes.length > 0 && (
              <div className="arkos-popover absolute bottom-7 right-0 z-50 w-80 rounded-xl border bg-[var(--surface-overlay)] p-2 space-y-1">
                <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)]">
                  <span>Prompt Stash ({stashes.length})</span>
                  <button onClick={() => setStashOpen(false)}><X className="size-3.5" /></button>
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1">
                  {stashes.map((s) => (
                    <div key={s.id} className="group flex items-start justify-between gap-2 rounded-lg p-2 hover:bg-[var(--surface-raised)]">
                      <button
                        onClick={() => {
                          setDraftValue(s.content);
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
        {production&&<ProductionCard key={production.key} value={production} email={profileEmail} change={setProduction}/>}
        {preparing&&<div role="status" className="pb-2 text-sm text-[var(--text-muted)]">Preparing your production files…</div>}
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
          value={draft}
          readOnly={preparing} onChange={(e) => setDraftValue(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
              e.preventDefault();
              if (draft.trim()) {
                void onStashPrompt(draft.trim()).then(() => syncAndClearDraft());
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

        <div className="composer-tools mt-2 flex items-center justify-between gap-2">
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
            <AgentPicker agent={agent} favorites={favoriteModelIds} favorite={toggleFavoriteModel}
              browse={()=>onOpenAppsPage("models")} onOpen={()=>setOpenMenu(null)} />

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
              disabled={preparing || agent.current.unavailable || (!draft.trim() && attachments.length === 0)}
              title={sending ? `${followupBehavior === "steer" ? "Steer live agent" : "Queue next message"} (Enter)` : "Send (Enter)"}
              className={`flex size-8 items-center justify-center rounded-xl transition-[background-color,transform,box-shadow] duration-150 active:scale-95 ${
                draft.trim() || attachments.length > 0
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
      <div className="composer-meta mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-[var(--text-muted)]">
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
              <div className={`arkos-popover absolute left-0 z-40 w-60 rounded-xl border bg-[var(--surface-overlay)] p-1.5 text-xs ${compact ? "bottom-full mb-2" : "top-full mt-2"}`}>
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
            title="Workspace access and privacy"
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
            <div className="arkos-popover absolute bottom-8 right-0 z-40 w-60 rounded-xl border bg-[var(--surface-overlay)] p-3 text-xs space-y-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Workspace Access</span>
                <select value={runtimeMode} onChange={(e) => setRuntimeMode(e.target.value)} className="studio-input w-full !py-1.5 !text-xs">
                  <option value="full-access">Full Local Access</option>
                  <option value="approval-required">{agent.selection.provider === "antigravity-cli" ? "Plan before edits" : "Ask Before Edits"}</option>
                  <option value="plan">Plan Only</option>
                </select>
              </label>
              <div className="flex items-center justify-between pt-1">
                <span>Private chat</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={privateChat}
                  data-checked={privateChat}
                  onClick={() => setPrivateChat((v) => !v)}
                  className="arkos-switch"
                >
                  <span className="arkos-switch-thumb" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // ==================== EXACT SCREENSHOT 8 HOME VIEW ====================
  if (mode === "home") {
    if (homeTab === "compare") return <CompareView key={profileEmail+"-"+activeProjectId}
      email={profileEmail} project={activeProjectId} runtimeMode={runtimeMode}
      initial={production} draft={draft} change={setDraftValue} leave={()=>setHomeTab("agent")}
      agent={agent} favorites={favoriteModelIds} favorite={toggleFavoriteModel}
      browse={()=>onOpenAppsPage("models")} onOpen={()=>setOpenMenu(null)}
      attachments={attachments} upload={handleUploadFiles}
      remove={i=>setAttachments(prev=>prev.filter((_,index)=>index!==i))}/>;
    const visibleCount = 5;
    const maxOffset = Math.max(0, inspirations.length - visibleCount);
    const slice = inspirations.slice(carouselIdx, carouselIdx + visibleCount);

    return (
      <div className="desk-home h-full overflow-y-auto bg-[var(--canvas)]">
        <div className="desk-start">
          {/* Heading + Agent | Quick create Segmented Switch */}
          <div className="home-heading">
            <h1 className="text-[28px] font-semibold tracking-tight text-[var(--text)]">
              What would you like to create?
            </h1>
            <div className="segmented-track">
              <button
                aria-pressed={homeTab === "agent"}
                onClick={() => setHomeTab("agent")}
                className={`segmented-item ${homeTab === "agent" ? "segmented-item-active" : ""}`}
              >
                Agent
              </button>
              <button
                aria-pressed={homeTab === "quick-create"}
                onClick={() => setHomeTab("quick-create")}
                className={`segmented-item ${homeTab === "quick-create" ? "segmented-item-active" : ""}`}
              >
                Quick create
              </button>
              <button className="segmented-item" title="Run a template and a prompt-only session side by side"
                onClick={() => setHomeTab("compare")}>Compare</button>
            </div>
          </div>

          {/* AGENT MODE */}
          {homeTab === "agent" && (
            <div key="tab-agent" className="home-agent arkos-view-enter">
              <div className="mx-auto max-w-[680px]">{renderVoyagerComposer(false)}</div>

              {/* Apps Quick Strip (Exact Screenshot 8) */}
              <div className="mx-auto max-w-[680px] space-y-2.5">
                <div className="text-[12.5px] font-medium text-[var(--text-muted)]">Apps</div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {!apps.length && Array.from({ length: 5 }, (_, i) =>
                    <span key={i} aria-hidden className="home-placeholder size-10" />)}
                  {connectedApps.map((app) => (
                    <button
                      key={app.id}
                      title={`${app.name}${app.detectedPath ? " (Installed — click to use)" : ""}`}
                      onClick={() => {
                        if (app.skill) setDraftValue(`$${app.skill} ${draft}`.trim());
                        else onOpenAppsPage("apps");
                      }}
                      className="group relative flex size-10 items-center justify-center rounded-xl border border-[var(--border)] bg-white p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:border-black/15 hover:shadow-sm active:scale-95"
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
                  <h2 className="text-[13px] font-medium text-[var(--text-muted)]">Explore styles</h2>
                  <div className="flex items-center gap-1">
                    <button
                      aria-label="Previous examples" disabled={carouselIdx === 0}
                      onClick={() => setCarouselIdx((i) => Math.max(0, i - 1))}
                      className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)] disabled:opacity-30"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <button
                      aria-label="Next examples" disabled={carouselIdx >= maxOffset}
                      onClick={() => setCarouselIdx((i) => Math.min(maxOffset, i + 1))}
                      className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)] disabled:opacity-30"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>
                </div>

                <div className="home-reels" aria-busy={!inspirations.length}>
                  {!inspirations.length && Array.from({ length: visibleCount }, (_, i) =>
                    <span key={i} aria-hidden className="home-placeholder" />)}
                  {slice.map((item) => (
                    <InspirationVideoCard
                      key={item.id}
                      item={item}
                      onPick={(picked) => {
                        setHomeTab("agent");
                        const key=picked.preview?.match(/\/showcase\/([\w-]+)\//)?.[1]||picked.id;
                        setProduction({key,title:picked.title,project:activeProjectId});
                        setDraftValue(key==="cut-the-rest"?"Create a Cut The Rest reel at 1080 × 1920, 30 fps. Topic or script — ":picked.prompt);
                      }}
                    />
                  ))}
                </div>
              </section>

              {deliverables.length > 0 && (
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
              </section>
              )}
            </div>
          )}

          {/* QUICK CREATE MODE (Real Working Multi-Model Studio Generator) */}
          {homeTab === "quick-create" && (
            <div key="tab-quick" className="quick-create arkos-view-enter">
              <div className="voyager-composer quick-panel">
                <div className="quick-modes" role="group" aria-label="What to generate">
                  {([
                    { id: "image", label: "Images", icon: ImageIcon },
                    { id: "video", label: "Video", icon: Video },
                    { id: "voice", label: "Voice", icon: AudioLines },
                    { id: "music", label: "Music", icon: Music2 },
                    { id: "model3d", label: "3D", icon: Box },
                  ] as const).map(({id, label, icon: Icon}) => (
                    <button key={id} aria-pressed={qcModality === id} disabled={qcRunning}
                      onClick={() => {
                        if (id === qcModality) return;
                        setQcModality(id);
                        setQcModelId("");
                        setQcResult(null);
                      }}>
                      <Icon aria-hidden size={18} strokeWidth={1.8}/>{label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={4}
                  aria-label="Creation prompt"
                  value={qcPrompt}
                  onChange={(e) => setQcPrompt(e.target.value)}
                  onKeyDown={event => {
                    if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      void runQuickCreate();
                    }
                  }}
                  placeholder={{
                    image: "Describe your image, the composition and the lighting…",
                    video: "Describe the scene, camera movement and action…",
                    voice: "Enter the words you want spoken…",
                    music: "Describe the mood, tempo and instruments…",
                    model3d: "Describe the shape, materials and details of your 3D object…",
                  }[qcModality]}
                  className="quick-prompt"
                />
                <div className="quick-footer">
                  <div className="quick-options">
                    <label className="quick-model">
                      Model
                      <select className="studio-input" aria-label="Generation model"
                        disabled={qcRunning || !activeQcModel} value={activeQcModel?.id || ""}
                        title={activeQcModel ? activeQcModel.name + " (" + activeQcModel.vendor + ")" : undefined}
                        onChange={e => setQcModelId(e.target.value)}>
                        {!activeQcModel && <option value="">{models.length ? "No model available" : "Loading models…"}</option>}
                        {qcModelsForModality.map(m => <option key={m.id} value={m.id}>{m.name} ({m.vendor})</option>)}
                      </select>
                    </label>
                    {(qcModality === "image" || qcModality === "video") &&
                      <label>Aspect ratio
                        <select value={qcAspect} onChange={e => setQcAspect(e.target.value)} className="studio-input">
                          {["16:9", "9:16", "1:1", "3:4"].map(ratio => <option key={ratio}>{ratio}</option>)}
                        </select>
                      </label>}
                    {qcModality === "video" &&
                      <label>Duration
                        <select value={qcDuration} onChange={e => setQcDuration(e.target.value)} className="studio-input">
                          {["4","5","8"].map(time => <option key={time} value={time}>{time}s</option>)}
                        </select>
                      </label>}
                  </div>
                  <button className="studio-btn studio-btn-primary" title="Generate (Ctrl+Enter)"
                    aria-keyshortcuts="Control+Enter" onClick={() => void runQuickCreate()}
                    disabled={qcRunning || !qcPrompt.trim() || !activeQcModel}>
                    <Sparkles aria-hidden size={16}/>{qcRunning ? "Generating…" : "Generate"}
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
                    <video src={qcResult.url} controls autoPlay={!settings.reducedMotion && !matchMedia("(prefers-reduced-motion: reduce)").matches} className="max-h-[380px] w-full rounded-xl bg-black" />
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
      <div className="thread-head flex items-center justify-between gap-2 border-b bg-[var(--surface)] px-3.5 py-2">
        <label className="chat-picker" title={thread?.title}>
          <span>Chats</span>
          <select aria-label="Switch chat" value={thread?.id || ""} onChange={e=>onSwitchChat(e.target.value)}>
            {!thread && <option value="">Choose a chat</option>}
            {chats.filter(t=>t.id===thread?.id||!t.archived_at).map(t=>
              <option key={t.id} value={t.id}>{t.title || "New chat"}{t.status==="working"?" · Working":""}</option>)}
          </select>
        </label>

        <div className="chat-actions" role="group" aria-label="Chat tools">
          <button type="button" onClick={()=>onOpenPanel("files")}><FolderOpen size={16}/> Files</button>
          <select aria-label="Open a workspace tool" value="" onChange={e=>{
            const kind=e.target.value;
            if(kind==="vvideo"||kind==="vdesign"||kind==="vdaw")onOpenBuiltInEngine("files",kind);
            else if(kind)onOpenPanel(kind as RightSurfaceKind);
          }}>
            <option value="" disabled>Tools</option>
            <optgroup label="Create">
              <option value="motion">Motion graphics</option><option value="vvideo">Video timeline</option>
              <option value="vdesign">Design artboard</option><option value="vdaw">Music studio</option>
              <option value="voice">Voice recording</option><option value="canvas">Canvas</option>
            </optgroup>
            <optgroup label="Project">
              <option value="assets">Media library</option><option value="preview">Preview</option>
              <option value="cast">Cast</option><option value="flows">Workflows</option>
              {threadDetails.lineage!==false && <option value="lineage">Related chats</option>}
              {(interfaceLayout==="engineering"||threadDetails.changes)&&<option value="diff">File changes</option>}
            </optgroup>
          </select>
        </div>
      </div>

      {/* Scrollable Clean White Message Stream */}
      <div ref={stream} role="log" aria-label="Conversation" className="desk-stream flex-1 overflow-y-auto px-6 py-6">
        <div ref={messagesEl} className="mx-auto max-w-[740px] space-y-6">
          {messages.filter(m=>m.role==="user"||m.content||m.tool_calls_json!=="[]"||m.id===streamingMessageId).map(m => (
            <MessageRow key={m.id} m={m} activeProjectId={activeProjectId} toolCallsMode={toolCallsMode}
              actions={replyActions} displayText={streamingMessageId === m.id && streamingText.length >= m.content.length && streamingText.startsWith(m.content) ? streamingText : m.content} />
          ))}

          {sending && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-[var(--surface-raised)] px-3.5 py-2 text-xs text-[var(--text-muted)]">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-emerald-500 animate-ping" />
                <span>{streamingText ? "Writing a reply…" : "Working on your request…"}</span>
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

        </div>
      </div>

      {/* Bottom Docked White Composer */}
      <div className="relative border-t bg-[var(--canvas)] px-6 py-3">
        {showLatest && <button className="desk-latest" onClick={jumpToLatest}>
          <ChevronDown size={15}/> Jump to latest
        </button>}
        <div className="mx-auto max-w-[740px]">{renderVoyagerComposer(true)}</div>
      </div>
    </div>
  );
}
