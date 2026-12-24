import { ConversationHeader } from "./ConversationHeader";
import { ChatSurface } from "../open-webui/ChatSurface";
import {AccountPicker} from "./AccountPicker";
import {ChatMedia, messageFiles, type FileRef} from "./ChatMedia";
import {MessageText} from "./MessageText";
import {ProductionCard,type ProductionDraft} from "./ProductionCard";
import { AgentPicker, levelLabel, providerLabel, type AgentModels, type AgentMessage } from "./AgentPicker";
import { ConnectAI } from "./ConnectAI";
import { ToolsLine } from "./ToolsLine";
import { ReelPreview, styleNames, styleKey } from "./ReelPreview";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
  Copy,
  Eye,
  FileText,
  Folder,
  GitBranch,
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
  CliRuntimeInfo,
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
import { ProductionProgress, ProductionSheets, running, useProductionRun, type Run } from "./ProductionRun";
import { InChatWidget } from "./InChatWidgets";

// What a rough idea looks like. A click writes it into the box, nothing is sent.
const IDEAS=["A promo for my coffee shop, we open on Saturday","Why we keep putting things off","How Nokia lost everything","Something funny with a cat","A poster for our summer party"];

interface HomeAndChatViewProps {
  production?:ProductionDraft;
  preparing?:boolean;
  setProduction:(item?:ProductionDraft)=>void;
  profileEmail:string;
  mode: "home" | "thread";
  /** The first screen: examples and tasks under the message box. */
  gallery?:ReactNode;
  media?:boolean;
  exitMedia?:()=>void;
  thread: Thread | null;
  chats: Thread[];
  onSwitchChat: (id:string)=>void;
  messages: ChatMessage[];
  plans: ProposedPlan[];
  streamingMessageId: string | null;
  streamingText: string;
  composerValue: string;
  externalValue:string;
  openStudio:(kind:"ad"|"remake",brief?:string,files?:File[])=>void;
  editSetup:()=>void;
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
  runtimes: CliRuntimeInfo[];
  /** An assistant was installed and signed in on the first screen. */
  onConnected: (name: string) => Promise<void> | void;
  apps: AppConnectorItem[];
  skills: SkillRecord[];
  cast: CastMember[];
  filePaths: string[];
  inspirations: InspirationItem[];
  deliverables: Deliverable[];
  onReloadDeliverables: () => void;
  onOpenPanel: (kind: RightSurfaceKind) => void;
  onOpenBuiltInEngine: (kind: RightSurfaceKind, preset?: "vvideo" | "vdesign" | "vdaw") => void;
  onOpenAppsPage: (tab?: "providers" | "apps" | "models" | "mcp") => void;
  onOpenTour: () => void;
  onToggleTerminal: () => void;
  onStopTurn?: () => void;
  onForkFromMessage: (messageId: string) => void;
  onRevertToMessage: (messageId: string) => void;
  onImplementPlan: (plan: ProposedPlan) => void;
  onNotify: (msg: string, type?: "info" | "success" | "warning" | "error") => void;
}

function LocalVideo({file}:{file:File}){
  const [src,setSrc]=useState("");
  useEffect(()=>{
    const url=URL.createObjectURL(file);
    setSrc(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  return src?<video src={src} controls playsInline preload="metadata" aria-label={file.name}/>:null;
}

const InspirationVideoCard = memo(function InspirationVideoCard({
  item,
  onPick,
}: {
  item: InspirationItem;
  onPick: (item: InspirationItem) => void;
}) {
  return <button className="home-reel" onClick={()=>onPick(item)} title={"Use "+(styleNames[styleKey(item)]||item.title)+" for my video"}>
    <ReelPreview poster={item.poster} video={item.preview}/>
    <span className="reel-caption">{styleNames[styleKey(item)]||item.title}</span>
  </button>;
});

type ReplyActions = Pick<HomeAndChatViewProps,
  "onOpenUrlInBrowser" | "onForkFromMessage" | "onRevertToMessage" | "onNotify"
> & { sendPrompt: (prompt: string) => void; retryReply:(id:string)=>void };

// Re-parse only the reply being streamed. Completed replies keep their
// widgets, selection and expanded details when the composer changes.
const MessageRow = memo(function MessageRow({
  m, displayText, toolCallsMode, activeProjectId, root, folder, actions, latest, run,
}: {
  m: ChatMessage;
  run?:Run;
  latest:boolean;
  root?:string;folder?:string;
  displayText: string;
  toolCallsMode: "zen" | "detailed";
  activeProjectId: string | null;
  actions: { readonly current: ReplyActions };
}) {
  const isUser = m.role === "user";
  const made=!isUser&&!!folder&&displayText.includes("**Checked by ArkOS**");
  const scope={project:activeProjectId,root,folder};
  const attached:FileRef[] = (() => {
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
  const usageMeta: { state?:string; progressLength?:number; context?: {messages:number;total:number;compacted:boolean}; provider?: string; effort?: string; input?: number; output?: number } = (() => {
    try { return JSON.parse(m.token_usage_json || "{}"); } catch { return {}; }
  })();

  return (
    <div data-message={isUser?"user":"assistant"} className={`group flex flex-col ${isUser ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[92%] rounded-2xl px-4 py-3 text-[14px] leading-relaxed ${
          isUser
            ? "bg-[var(--message-surface)] text-[var(--message-foreground)]"
            : "w-full bg-transparent px-0 text-[var(--text)]"
        }`}
      >
        {!isUser && (m.reasoning || usageMeta.provider || toolCalls.length>0) && (
          <details className="reply-info" open={toolCallsMode==="detailed"&&toolCalls.length>0}>
            <summary>Reply details</summary>
            {usageMeta.provider&&<p>{providerLabel(usageMeta.provider)}{usageMeta.effort&&" · "+levelLabel(usageMeta.effort)}</p>}
            {usageMeta.context&&usageMeta.context.messages>0&&
              <p>{usageMeta.context.compacted
                ? "Used excerpts from "+usageMeta.context.messages+" of "+usageMeta.context.total+" messages. The full chat is saved locally."
                : "Used "+usageMeta.context.messages+(usageMeta.context.messages===1?" previous message.":" previous messages.")}</p>}
            {toolCalls.length>0&&<p>{toolCalls.map(t=>t.name?.replaceAll("_"," ")).filter(Boolean).join(" · ")}</p>}
            {m.reasoning&&<p className="whitespace-pre-wrap">{m.reasoning}</p>}
          </details>
        )}

        {isUser&&<ChatMedia files={messageFiles(scope,attached,"")}/>}
        {/* A finished film comes first, then what was measured. */}
        {!isUser&&made&&<ChatMedia files={messageFiles(scope,attached,displayText)}/>}
        {latest&&made&&run&&<ProductionSheets run={run} scope={scope} onTake={text=>actions.current.sendPrompt(text)}/>}
        <MessageText text={displayText} literal={isUser} scope={isUser?undefined:scope}
          onOpen={actions.current.onOpenUrlInBrowser}/>

        {!isUser&&!made&&<ChatMedia files={messageFiles(scope,attached,displayText)}/>}
        {!isUser && widgets.map((w, idx) => (
          <InChatWidget
            key={idx}
            widget={w}
            onSendAction={prompt => actions.current.sendPrompt(prompt)}
          />
        ))}
      </div>

      {latest&&!isUser&&<div className="turn-controls">
        {usageMeta.state&&<span role="status">{usageMeta.state==="stopped"?"Stopped":usageMeta.state==="incomplete"?"Not finished yet":
          usageMeta.state==="interrupted"?"Interrupted":"Could not finish"}</span>}
        <button className="desk-retry" title={folder&&!usageMeta.state?"Another review beside the reference, and another round of repairs":"Use this chat, its files and your current model and account"}
          onClick={()=>actions.current.retryReply(m.id)}><RotateCcw size={14}/>{usageMeta.state?
            usageMeta.progressLength||folder?"Resume":"Retry":folder?"Improve it":"Retry"}</button>
      </div>}
      {/* Hover Thread Checkpoint Actions */}
      <div className="response-actions mt-1 flex items-center gap-1 px-1 text-[12px] text-[var(--desk-muted)] opacity-0 group-hover:opacity-100 focus-within:opacity-100">
        <button title="Copy" aria-label="Copy" onClick={()=>void navigator.clipboard.writeText(displayText).then(()=>actions.current.onNotify("Copied","success"),()=>actions.current.onNotify("Select the text to copy it.","info"))}
          className="inline-flex items-center gap-1 hover:text-[var(--text)]"><Copy size={15}/></button>
        <button aria-label="Start a new chat from here" title="Start a new chat from here" onClick={() => actions.current.onForkFromMessage(m.id)} className="inline-flex items-center gap-1 hover:text-[var(--text)]">
          <GitBranch size={15} />
        </button>
        <button aria-label="Revert to this message" title="Revert to this message" onClick={() => actions.current.onRevertToMessage(m.id)} className="inline-flex items-center gap-1 hover:text-[var(--text)]">
          <RotateCcw size={15} />
        </button>
      </div>
    </div>
  );
});


export function HomeAndChatView({
  production,preparing,setProduction,profileEmail,
  mode,gallery,media,exitMedia,
  thread, chats, onSwitchChat,
  messages,
  plans,
  streamingMessageId,
  streamingText,
  composerValue, externalValue, openStudio, editSetup,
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
  runtimes,
  onConnected,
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
  onOpenTour,
  onToggleTerminal,
  onStopTurn,
  onForkFromMessage,
  onRevertToMessage,
  onImplementPlan,
  onNotify,
}: HomeAndChatViewProps) {
  const [homeTab, setHomeTab] = useState<"agent" | "quick-create">("agent");
  const [examples,showExamples]=useState(false);
  const [videos,setVideos]=useState<File[]>([]);
  const [attaching,setAttaching]=useState(false);
  // Local isolated composer draft — eliminates whole-app re-renders on every keystroke!
  const [draft, setDraft] = useState(composerValue);
  const lastExternalRef = useRef(insertionRevision);
  useLayoutEffect(() => {
    if (insertionRevision !== lastExternalRef.current) {
      lastExternalRef.current = insertionRevision;
      setDraft(externalValue);
      setHomeTab("agent");
      showExamples(false);
      setVideos([]);
      if(!externalValue&&mode==="home")setAttachments([]);
    }
  }, [externalValue, insertionRevision]);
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
  useLayoutEffect(()=>{
    if(production?.sources)setAttachments(production.sources);
    else if(production?.fromStudio)setAttachments([]);
  },[production?.sources,production?.fromStudio,insertionRevision]);
  const [openMenu, setOpenMenu] = useState<"project" | "options" | "stash" | null>(null);
  const [dictating, setDictating] = useState(false);


  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!(e.target instanceof Element && e.target.closest(".ow-input .arkos-popover, .composer-meta button, [data-ark=banner] button"))) {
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
    : ["claude-opus-5-6", "gpt-6.2-sol", "nano-banana-2-1", "kling-4-0"];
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
  const jump = useRef<(() => void) | null>(null);
  const jumpToLatest = () => jump.current?.();
  const recRef = useRef<unknown>(null);
  const visible = useMemo(()=>new Map(messages
    .filter(m=>m.role==="user" || m.content || m.tool_calls_json!=="[]" || m.id===streamingMessageId)
    .map(m=>[m.id,m])),[messages,streamingMessageId]);
  const previous = useMemo(()=>messages.findLast(m=>m.role==="user")?.content,[messages]);
  const messageIds = useMemo(()=>Array.from(visible.keys()),[visible]);

  // Event handlers always read the most recently committed model and project.
  const handlers: ReplyActions = {
    onOpenUrlInBrowser, onForkFromMessage, onRevertToMessage, onNotify,
    retryReply:id=>{
      if(sending||preparing||messages.at(-1)?.id!==id)return;
      if(agent.current.unavailable){onNotify("Choose an available model to retry.","info");return;}
      const last=[...messages].reverse().find(m=>m.role==="user");
      if(!last)return;
      jumpToLatest();
      void onSend({retryOf:id,content:last.content,...agent.selection,runtimeMode,privateChat,attachments:[]});
    },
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

  const productionFolder=useMemo(()=>{
    for(const m of messages){
      if(m.role!=="user")continue;
      try{
        const files=JSON.parse(m.attachments_json||"[]");
        const name=files.find((f:FileRef)=>f.kind==="production")?.name;
        const folder=name?.match(/Productions\/[\w-]+$/)?.[0];
        if(folder)return folder as string;
      }catch{ /* Ignore malformed receipts in older chats. */ }
    }
  },[messages]);
  const run=useProductionRun(productionFolder?thread?.id:undefined,sending);

  const renderMessage = useCallback((id: string) => {
    const m=visible.get(id);
    if(!m)return null;
    return <MessageRow key={m.id} m={m} latest={!sending&&messages.at(-1)?.id===m.id} run={!sending&&messages.at(-1)?.id===m.id?run:undefined} activeProjectId={activeProjectId} root={activeProject?.workspace_root} folder={productionFolder} toolCallsMode={toolCallsMode}
              actions={replyActions} displayText={streamingMessageId === m.id && streamingText.length >= m.content.length && streamingText.startsWith(m.content) ? streamingText : m.content} />;
  }, [visible, sending, messages, activeProjectId, activeProject?.workspace_root,
      productionFolder, run, toolCallsMode, streamingMessageId, streamingText]);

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
      return { prefix, items: cmds.filter((c) => c.label.startsWith("/"+q)) };
    }
    return null;
  }, [draft, skills, cast, filePaths]);

  const applyMention = (insert: string) => {
    setDraftValue(draft.replace(/([@$/][^\s]*)$/, insert));
  };

  const handleUploadFiles = async (files: FileList | File[] | null, attach=false) => {
    if (!files || !files.length) return;
    if (!activeProjectId) {
      onNotify("Select a project before attaching files.","info");
      return;
    }
    const incoming=Array.from(files);
    if (!attach && mode==="home" && !production && !attachments.length && incoming.every(f=>/\.(mp4|webm|mov|m4v)$/i.test(f.name)&&f.size<=512*1024*1024)) {
      setVideos(prev=>[...prev,...incoming]);
      return;
    }
    if(attach)setAttaching(true);
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append("files", f));
    try{
    const res = await api.upload<{ uploaded: Array<{ name: string; path: string; url: string; mime: string }> }>(
      `/api/projects/${activeProjectId}/files/upload`,
      fd
    );
    setAttachments((p) => [...p, ...res.uploaded]);
    if(attach)setVideos(prev=>prev.filter(f=>!incoming.includes(f)));
    onNotify(`Attached ${res.uploaded.length} file(s)`, "success");
    return res.uploaded;
    }catch{onNotify("Could not attach the files. Check the project folder and try again.","error");}
    finally {if(attach)setAttaching(false);}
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

  const submitMessage = async (forceBehavior?: "steer" | "queue") => {
    if(preparing || attaching)return;
    if(mode==="home" && agent.alone){
      onNotify("Connect ChatGPT or Claude first. Your idea stays in the box.","info");
      document.querySelector(".ow-setup")?.scrollIntoView({block:"center",behavior:"smooth"});
      return;
    }
    if(production && agent.selection.provider==="auto"){
      onNotify("Select Antigravity, Claude Code or Codex to build with project files.","info");
      return;
    }
    const text = draft.trim();
    const waiting = mode==="home" ? videos : [];
    if (!text && (waiting.length > 0 || attachments.length === 0)) return;
    if (agent.current.unavailable) {
      onNotify("Choose an available model before sending.", "info");
      return;
    }
    // Saying what to do with a dropped video is enough. The buttons under it are only shortcuts.
    let files = attachments;
    if (waiting.length) {
      const added = await handleUploadFiles(waiting, true);
      if (!added) return;
      files = [...attachments, ...added];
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
      content: text || `Analyze attached files: ${files.map((a) => a.name).join(", ")}`,
      ...agent.selection,
      runtimeMode,
      privateChat,
      attachments: files,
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

  const saveDraft = async () => {
    if(!draft.trim() || preparing)return;
    setOpenMenu(null);
    await onStashPrompt(draft.trim());
    setDraft(current => current===draft ? "" : current);
    onComposerChange("");
  };

  if(mode==="home" && (media||homeTab==="quick-create")) {
    return <div className="desk-home h-full overflow-y-auto bg-[var(--canvas)]">
      <div className="desk-start">
        <div className="home-heading">
          <h1>Generate media</h1>
          <button type="button" className="return-chat" onClick={()=>media?exitMedia?.():setHomeTab("agent")}>
            <ChevronLeft size={15}/> {media?"Back":"Back to chat"}
          </button>
        </div>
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

          {!activeQcModel&&models.length>0&&<div className="ow-connect">
            <span>Connect a model to generate {qcModality==="model3d"?"3D objects":qcModality==="voice"?"speech":qcModality==="music"?"music":qcModality+"s"}.</span>
            <button type="button" onClick={()=>onOpenAppsPage("providers")}>Open Apps &amp; Models</button>
          </div>}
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
      </div>
    </div>;
  }

  const home = mode === "home";
  const selectedStyle=production&&!production.fromStudio&&inspirations.find(item=>styleKey(item)===production.key);
  const choosing=home && videos.length>0;
  const canRemake=videos.length===1&&["video/mp4","video/webm"].includes(videos[0].type)&&videos[0].size<=80*1024*1024;
  const needsAgent=!!production && agent.selection.provider==="auto";
  const available=agent.options.filter(o=>o.provider!=="auto"&&!o.unavailable);
  const suggested=available.find(o=>o.id===agent.current.id) || available[0];
  function startAd(kind:"ad"|"remake"){
    openStudio(kind,draft,videos);
    setVideos([]);
  }
  function selectStyle(item:InspirationItem){
    const key=styleKey(item);
    setProduction({key,title:styleNames[key]||item.title,project:activeProjectId});
    requestAnimationFrame(()=>document.getElementById("chat-input")?.focus());
  }
  return <ChatSurface key={home?"start":thread?.id||"chat"} jump={jump} view={{
    home, gallery:Boolean(gallery), prompt:draft, title:choosing?(videos.length>1?"What should I do with these recordings?":"What should I do with this video?"):selectedStyle?"What is your video about?":production?.fromStudio?"Review your request":production?.title,
    configured:Boolean(production)||choosing, preparing:Boolean(preparing),
    placeholder: sending && !home
      ? followupBehavior==="steer" ? "Send a change while ArkOS works" : "Write the next message"
      : choosing ? "Write what you want, or choose below"
      : selectedStyle ? "Your topic, e.g. why the sky turns orange at sunset"
      : production ? "Describe what you want to change"
      : home ? "Describe your idea or drop a video here" : "Message ArkOS",
    previous, ids:messageIds, commands:mentionTrigger?.items||[], input:setDraftValue,
    upload:(files:FileList|File[]|null)=>void handleUploadFiles(files), save:saveDraft, submit:()=>void submitMessage(), mention:applyMention,
    quick:()=>{if(draft.trim())setQcPrompt(draft);setHomeTab("quick-create");},
    openStudio:()=>startAd("ad"), remake:()=>startAd("remake"),
  }} message={renderMessage} panels={{
    header: !home && <ConversationHeader
      thread={thread} chats={chats} onSwitchChat={onSwitchChat} onOpenPanel={onOpenPanel}
      onOpenBuiltInEngine={onOpenBuiltInEngine} engineering={interfaceLayout==="engineering"}
      lineage={threadDetails.lineage!==false} changes={Boolean(threadDetails.changes)}
    />,
    banner: <>
        {choosing && <section className="ow-file-choice">
          <LocalVideo file={videos[0]}/>
          <div><strong>{videos.length===1?videos[0].name:videos.length+" recordings"}</strong>
            <button type="button" aria-label="Remove video" disabled={attaching} onClick={()=>setVideos([])}><X size={16}/></button>
          </div>
          <div>
            <button type="button" disabled={attaching} onClick={()=>startAd("ad")}>Make a product ad</button>
            {canRemake&&<button type="button" disabled={attaching} onClick={()=>startAd("remake")}>Remake this ad</button>}
            <button type="button" disabled={attaching} onClick={()=>void handleUploadFiles(videos,true)}>{attaching?"Attaching...":"Attach to chat"}</button>
          </div>
        </section>}
        {home && agent.alone && <ConnectAI runtimes={runtimes} onReady={onConnected} onOther={()=>onOpenAppsPage("mcp")}/>}
        {home && <ToolsLine/>}
        {home && !choosing && !agent.loading && !agent.alone && (needsAgent||agent.current.unavailable) &&
          <div className="ow-connect">
            <span>{needsAgent?"Choose an AI that can work with project files.":"Your selected model is unavailable."}</span>
            {suggested?<button type="button" onClick={()=>agent.choose(suggested)}>Use {suggested.name}</button>:
              <button type="button" onClick={()=>onOpenAppsPage("mcp")}>Open Apps &amp; Models</button>}
          </div>}
        {home && production?.fromStudio && <div className="ow-connect">
          <button type="button" onClick={editSetup}><ChevronLeft size={15}/> Edit setup</button>
          <span>Start sends this request to your AI.</span>
        </div>}
        {(queuedPrompt || stashes.length > 0) && (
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
              {stashes.length > 0 && (
                <button
                  onClick={() => setStashOpen((o) => !o)}
                  className="inline-flex items-center gap-1 rounded-md border bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface-raised)]"
                >
                  <Bookmark className="size-3" /> Saved drafts ({stashes.length})
                </button>
              )}

              {stashOpen && stashes.length > 0 && (
                <div className="arkos-popover absolute bottom-7 right-0 z-50 w-80 rounded-xl border bg-[var(--surface-overlay)] p-2 space-y-1">
                  <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)]">
                    <span>Saved drafts ({stashes.length})</span>
                    <button onClick={() => setStashOpen(false)}><X className="size-3.5" /></button>
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1">
                    {stashes.map((s) => (
                      <div key={s.id} className="group flex items-start justify-between gap-2 rounded-lg p-2 hover:bg-[var(--surface-raised)]">
                        <button
                          onClick={() => {
                            setDraftValue(s.content);
                            document.getElementById("chat-input")?.focus();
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
    </>,
    attachments: <>
        {production&&<ProductionCard key={production.key} value={production} email={profileEmail} change={setProduction}/>}
        {preparing&&<div role="status" className="pb-2 text-sm text-[var(--text-muted)]">Preparing your production files…</div>}
        <ChatMedia compact files={attachments.map(file=>messageFiles({project:activeProjectId},[file],"")[0])}
          remove={idx=>setAttachments(items=>items.filter((_,i)=>i!==idx))}/>
    </>,
    toolbar: <>
        <div className="flex items-center gap-1">
          <input ref={fileInputRef} type="file" multiple className="hidden" disabled={attaching} onChange={(e) => {void handleUploadFiles(e.target.files);e.target.value="";}} />
          <button
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach files" disabled={attaching} title="Attach files, images, videos or audio"
            className="flex size-8 items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
          >
            <Plus className="size-5" strokeWidth={1.8} />
          </button>
          <AccountPicker provider={agent.selection.provider}/>
        </div>

        <div className="flex items-center gap-1.5">
          <AgentPicker agent={agent} favorites={favoriteModelIds} favorite={toggleFavoriteModel}
            browse={()=>onOpenAppsPage("models")} onOpen={()=>setOpenMenu(null)} />

          <button
            onClick={toggleDictation}
            aria-label={dictating ? "Stop dictation" : "Dictate"} title={dictating ? "Stop dictation" : "Dictate"}
            className={`flex size-8 items-center justify-center rounded-full transition ${
              dictating ? "bg-rose-100 text-rose-600" : "text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
            }`}
          >
            {dictating ? <MicOff className="size-4" /> : <Mic className="size-4" />}
          </button>

          <button
            onClick={() => void submitMessage()}
            data-create={production?"yes":undefined} data-pending={needsAgent||agent.current.unavailable?true:undefined}
            disabled={needsAgent || preparing || attaching || agent.current.unavailable || (!draft.trim() && (choosing || attachments.length === 0))}
            aria-label={production ? "Start" : sending ? (followupBehavior==="steer"?"Send now":"Send next") : "Send"}
            title={sending ? `${followupBehavior === "steer" ? "Steer live agent" : "Queue next message"} (Enter)` : "Send (Enter)"}
            className={`flex size-8 items-center justify-center rounded-xl transition-[background-color,transform,box-shadow] duration-150 active:scale-95 ${
              draft.trim() || attachments.length > 0
                ? "bg-[var(--accent)] text-[var(--accent-foreground)] hover:opacity-90 shadow-xs"
                : "bg-[#d4d4d8] text-white cursor-not-allowed"
            }`}
          >
            {production && <span>Start</span>}<ArrowUp className="size-4 stroke-[2]" />
          </button>
        </div>
    </>,
    meta: <>
        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              onClick={() => setProjectMenuOpen((o) => !o)}
              title="Choose where to save your files" aria-expanded={projectMenuOpen} className="ow-folder inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
            >
              <Folder size={14}/><span>{activeProject ? activeProject.title : "No project"}</span>
              <ChevronDown className="size-3" />
            </button>
            {projectMenuOpen && (
              <div className={`arkos-popover absolute left-0 z-40 w-60 rounded-xl border bg-[var(--surface-overlay)] p-1.5 text-xs bottom-full mb-2 max-h-[min(35vh,340px)] overflow-auto`}>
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

        </div>
        <div className="relative flex items-center gap-1">
          <button type="button" aria-expanded={optionsMenuOpen}
            onClick={() => setOptionsMenuOpen((o) => !o)}
            className="ow-options-trigger">
            <SlidersHorizontal size={14}/>{privateChat?"Private chat":"Chat options"}
          </button>
          {optionsMenuOpen && (
            <div className="arkos-popover ow-options absolute bottom-8 right-0 z-40 rounded-xl border bg-[var(--surface-overlay)]">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Allow the assistant to</span>
                <select value={runtimeMode} onChange={(e) => setRuntimeMode(e.target.value)} className="studio-input w-full !py-1.5 !text-xs">
                  <option value="full-access">Read and edit local files</option>
                  <option value="approval-required">{agent.selection.provider === "antigravity-cli" ? "Plan changes first" : "Ask before editing"}</option>
                  <option value="plan">Plan only</option>
                </select>
              </label>
              <div className="flex items-center justify-between pt-1">
                <span>Private chat</span>
                <button
                  type="button"
                  role="switch" aria-label="Private chat"
                  aria-checked={privateChat}
                  data-checked={privateChat}
                  onClick={() => setPrivateChat((v) => !v)}
                  className="arkos-switch"
                >
                  <span className="arkos-switch-thumb" />
                </button>
              </div>
              <hr/>
              {draft.trim()&&<button className="ow-link" onClick={saveDraft}><Bookmark size={15}/>Save draft<kbd>Ctrl+S</kbd></button>}
              <button className="ow-link" onClick={()=>{setOpenMenu(null);onOpenAppsPage("providers");}}><Cloud size={15}/>Connect an AI provider</button>
              {connectedApps.length>0&&<details>
                <summary className="ow-link"><Box size={15}/>Use a connected app<ChevronDown size={14}/></summary>
                {connectedApps.map(app=><button key={app.id} className="ow-link" onClick={()=>{
                  setOpenMenu(null);
                  if(app.skill){setDraftValue(`$${app.skill} ${draft}`.trim());document.getElementById("chat-input")?.focus();}
                  else onOpenAppsPage("apps");
                }}>{app.name}</button>)}
              </details>}
              <button className="ow-link" onClick={()=>{setOpenMenu(null);onToggleTerminal();}}><Terminal size={15}/>Open terminal</button>
            </div>
          )}
        </div>
    </>,
    progress: !home && <>
        {sending && (
          <div className="turn-progress flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-[var(--surface-raised)] px-3.5 py-2 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-emerald-500" />
              <span>{running(run) ? run!.tool || run!.label || "Working on your request…" : streamingText ? "Writing a reply…" : "Working on your request…"}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="segmented-track">
                <button
                  onClick={() => void onPatchSettings({ followupBehavior: "steer" })}
                  className={`segmented-item !py-0.5 !px-2 !text-[10.5px] ${followupBehavior === "steer" ? "segmented-item-active" : ""}`}
                >
                  <ArrowRightLeft className="inline size-2.5 mr-0.5" /> Send now
                </button>
                <button
                  onClick={() => void onPatchSettings({ followupBehavior: "queue" })}
                  className={`segmented-item !py-0.5 !px-2 !text-[10.5px] ${followupBehavior === "queue" ? "segmented-item-active" : ""}`}
                >
                  Send next
                </button>
              </div>
              {onStopTurn && (
                <button onClick={onStopTurn} className="studio-btn studio-btn-outline !py-1 !px-2.5 !text-[11px] text-rose-600">
                  Stop
                </button>
              )}
            </div>
            {running(run)&&<ProductionProgress run={run!} scope={{project:activeProjectId,root:activeProject?.workspace_root}}/>}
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
    </>,
    library: home && !production && !choosing && (gallery ? <>
        <div className="ow-ideas" role="group" aria-label="Rough ideas to start from">
          {IDEAS.map(idea=><button type="button" key={idea} onClick={()=>{setDraftValue(idea);requestAnimationFrame(()=>document.getElementById("chat-input")?.focus());}}>{idea}</button>)}
        </div>
        {gallery}
    </> : <>
        {inspirations.length>0&&<section className="ow-styles">
          <button type="button" className="chat-styles" aria-expanded={examples} onClick={()=>showExamples(!examples)}>
            {examples?"Hide styles":"Choose a video style"} <ChevronRight size={15}/>
          </button>
          {examples&&<div className="home-reels">
            {inspirations.map(item=><InspirationVideoCard key={item.id} item={item} onPick={selectStyle}/>)}
          </div>}
        </section>}
        {deliverables.length > 0 && (
        <details className="recent-outputs">
          <summary>Recent files</summary>
          <div className="flex items-center justify-end">
            <button
              onClick={()=>onOpenPanel("files")}
              className="text-[12.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              Open project files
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
                      <video src={d.url} muted preload="none" className="h-full w-full object-cover" />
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
        </details>
        )}
    </>),
  }}/>;
}
