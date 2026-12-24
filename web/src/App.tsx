import {accountReady} from "./components/AccountPicker";
import { version as appVersion } from "../../package.json";
import {prepare,type ProductionDraft,type Prepared} from "./components/ProductionCard";
import { useAgentModels, type AgentMessage } from "./components/AgentPicker";
import { assistants } from "./components/ConnectAI";
import { requestName } from "./components/requestName";
import "./desktop.css";
import { lazy, Suspense, Activity, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { TerminalDrawer } from "./components/TerminalDrawer";
import { CommandPalette, ShortcutsModal } from "./components/CommandPalette";
const RightPanelDock=lazy(()=>import("./components/RightPanelDock").then(m=>({default:m.RightPanelDock})));
const AppsAndModelsPage=lazy(()=>import("./pages/AppsAndModelsPage").then(m=>({default:m.AppsAndModelsPage})));
const SettingsPage=lazy(()=>import("./pages/SettingsPage").then(m=>({default:m.SettingsPage})));
import { styleNames, styleKey } from "./components/ReelPreview";
import { CreatePage } from "./pages/CreatePage";
const inStudio=(page:PageRoute)=>page.startsWith("work:")||["capture","screens","brands","saved"].includes(page);
const TemplateStudio=lazy(()=>import("./pages/TemplateStudio").then(m=>({default:m.TemplateStudio})));
const LibraryPage=lazy(()=>import("./pages/LibraryAndConnectorsPages").then(m=>({default:m.LibraryPage})));
const DropsPage=lazy(()=>import("./pages/DropsPage").then(m=>({default:m.DropsPage})));
const UsageAnalyticsPage=lazy(()=>import("./pages/UsageAnalyticsPage").then(m=>({default:m.UsageAnalyticsPage})));
const MobileRemoteView=lazy(()=>import("./components/MobileRemoteView").then(m=>({default:m.MobileRemoteView})));
const ThemeEditorModal=lazy(()=>import("./components/ThemeEditorModal").then(m=>({default:m.ThemeEditorModal})));
const ActivityPage=lazy(()=>import("./pages/StudioPages").then(m=>({default:m.ActivityPage})));
const ExplorePage=lazy(()=>import("./pages/StudioPages").then(m=>({default:m.ExplorePage})));
const ProjectsPage=lazy(()=>import("./pages/StudioPages").then(m=>({default:m.ProjectsPage})));
const PullRequestsPage=lazy(()=>import("./pages/StudioPages").then(m=>({default:m.PullRequestsPage})));
const RoutinesPage=lazy(()=>import("./pages/StudioPages").then(m=>({default:m.RoutinesPage})));
const SkillsPage=lazy(()=>import("./pages/StudioPages").then(m=>({default:m.SkillsPage})));
const TechniquesPage=lazy(()=>import("./pages/StudioPages").then(m=>({default:m.TechniquesPage})));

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
  const [{history:navHistory,index:navIdx,studioOpened},setNavigation]=useState({
    history:["create"] as PageRoute[],index:0,studioOpened:false,
  });
  const route=navHistory[navIdx];
  // The first screen is the message box with the examples under it.
  const chatRoute=route==="create"||route==="media"||route==="home"||route==="thread";
  const chatMode=route==="media"||route==="create"?"home":navHistory.slice(0,navIdx+1).reverse().find(p=>p==="home"||p==="thread") || "home";
  const studioVisible=inStudio(route);
  const studioPane=useRef<HTMLDivElement>(null);
  const chatPane=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    for(const view of [studioPane.current,chatPane.current]){
      if(view?.hidden)view.querySelectorAll<HTMLMediaElement>("video,audio").forEach(el=>el.pause());
    }
  },[route]);
  const [connectorsTab, setConnectorsTab] = useState<"providers" | "apps" | "models" | "mcp">("mcp");
  const [settingsSection, setSettingsSection] = useState("appearance");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(()=>window.innerWidth<860);
  useEffect(()=>{
    const narrow=matchMedia("(max-width:859px)");
    const adjust=()=>setSidebarCollapsed(narrow.matches);
    narrow.addEventListener("change",adjust);
    return ()=>narrow.removeEventListener("change",adjust);
  },[]);

  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [production,setProduction]=useState<ProductionDraft>();
  const [metaRequest,setMetaRequest]=useState(0);
  const [saasRequest,openSaaS]=useState(0);
  const [studioBrief, setStudioBrief] = useState("");
  const [recordings, setRecordings] = useState<File[]>([]);
  useEffect(()=>{if(window.innerWidth<860)setSidebarCollapsed(true);},[route]);
  const openWorkflow=(kind:"ad"|"remake", brief="", files:File[]=[])=>{
    setStudioBrief(brief);
    setRecordings(files);
    if (kind==="ad") openSaaS(n=>n+1);
    else setMetaRequest(n=>n+1);
    setRoute(kind==="ad"?"work:saas":"work:reference");
  };
  const [preparing,setPreparing]=useState(false);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [plans, setPlans] = useState<ProposedPlan[]>([]);
  const [childThreads, setChildThreads] = useState<LineageThreadSummary[]>([]);
  const [stashes, setStashes] = useState<PromptStash[]>([]);
  const [queuedPrompt, setQueuedPrompt] = useState<(AgentMessage & {threadId: string}) | null>(null);
  const [updateAvailableVersion, setUpdateAvailableVersion] = useState<string | null>(null);
  const [proStatus, setProStatus] = useState<ProStatusSummary | null>(null);
  const [activation, setActivation] = useState<ActivationSummary | null>(null);
  const [activationLoaded, setActivationLoaded] = useState(false);
  const [mobileMode, setMobileMode] = useState(() => new URLSearchParams(window.location.search).get("mobile") === "1");
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [streamTail, setStreamingText] = useState("");
  const [streamBase,setStreamBase]=useState(0);
  // After a reconnect the first event may start midway through the reply.
  // Splice at that exact offset even if the snapshot overlaps the live tail.
  const prefix=streamBase&&streamingMessageId?messages.find(m=>m.id===streamingMessageId)?.content||"":"";
  const missingPrefix=!!streamingMessageId&&prefix.length<streamBase;
  const streamingText=missingPrefix?"":prefix.slice(0,streamBase)+streamTail;
  // A local keystroke must not re-render the shell. A deliberate re-insert of
  // the same prompt still has to replace the last edited text.
  const draftText = useRef("");
  const [{ value: composerValue, revision }, setInsertion] = useState({ value: "", revision: 0 });
  // Unsent thread drafts stay in this window. Switching providers never moves text between chats.
  const draftCache=useRef(new Map<string,string>());
  const draftId=chatMode==="thread"&&activeThreadId ? activation?.email+"|"+activeThreadId : "";
  const rememberDraft = useCallback((value:string)=>{
    draftText.current=value;
    if(draftId){
      if(value)draftCache.current.set(draftId,value);
      else draftCache.current.delete(draftId);
    }
  },[draftId]);
  const setComposerValue = useCallback((next: string | ((prev: string) => string)) => {
    const value = typeof next === "function" ? next(draftText.current) : next;
    draftText.current = value;
    setInsertion(prev => ({ value, revision: prev.revision + 1 }));
  }, []);
  const [sendingIds, setSendingIds] = useState<Set<string>>(new Set());
  const sending = route === "thread" && !!activeThreadId && (sendingIds.has(activeThreadId) || threads.some(t => t.id === activeThreadId && t.status === "working"));
  const markSending = useCallback((id:string, busy:boolean) => {
    setSendingIds(prior => {const next=new Set(prior); if(busy)next.add(id);else next.delete(id);return next;});
  },[]);
  const turns = useRef(new Map<string,number>());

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
    defaultModel: "claude-opus-5-6",
  });
  const [customThemes, setCustomThemes] = useState<Array<{ id: string; label: string; appearance: string; colors_json: string }>>([]);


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

  const routeRef = useRef(route);
  routeRef.current = route;
  const threadListRequest = useRef(0);
  const wsRef = useRef<WebSocket | null>(null);
  const activeProjectIdRef = useRef<string | null>(activeProjectId);
  const activeThreadIdRef = useRef<string | null>(activeThreadId);
  useEffect(() => { activeProjectIdRef.current = activeProjectId; }, [activeProjectId]);
  useEffect(() => { activeThreadIdRef.current = activeThreadId; }, [activeThreadId]);

  // Keep navigation atomic. A repeated click must not clear forward history.
  const setRoute = useCallback((next:PageRoute)=>{
    if (next === "home" || next === "thread") setRightMaximized(false);
    setNavigation(prev=>{
      if(prev.history[prev.index]===next)return prev;
      const history=[...prev.history.slice(0,prev.index+1),next].slice(-40);
      return {history,index:history.length-1,studioOpened:prev.studioOpened||inStudio(next)};
    });
  },[]);
  const step = useCallback((delta:number)=>{
    setNavigation(prev=>{
      const index=prev.index+delta;
      return index<0||index>=prev.history.length?prev:{...prev,index};
    });
  },[]);
  const goBack=()=>step(-1),goForward=()=>step(1);
  useEffect(()=>{
    if(!chatRoute)setRightMaximized(false);
  },[chatRoute]);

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
  }, []);

  const loadProjects = useCallback(async () => {
    const res = await api.get<{ projects: Project[] }>("/api/projects");
    setProjects(res.projects);
    setActiveProjectId((curr) => curr || res.projects[0]?.id || null);
  }, []);

  const loadThreads = useCallback(async () => {
    const request=++threadListRequest.current;
    const res = await api.get<{ threads: Thread[] }>("/api/threads");
    if(request!==threadListRequest.current)return;
    setThreads(res.threads);
    setActiveThreadId((curr) => res.threads.some(t => t.id === curr) ? curr : res.threads[0]?.id || null);
  }, []);

  const catalogRequest=useRef(0);
  const loadCatalog = useCallback(async (forceProbe = false) => {
    const request=++catalogRequest.current;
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
    if(request!==catalogRequest.current)return;
    setModels(res.models);
    setProviders(res.providers);
    setApps(res.apps);
    setCliRuntimes(res.cliRuntimes || []);
    const agy = res.cliRuntimes?.find(r => r.id === "antigravity");
    if (agy?.installed) {
      void api.get<{runtime?:CliRuntimeInfo}>("/api/cli/antigravity/models" + (forceProbe ? "?refresh=1" : ""))
        .then(({runtime}) => {
          if (request===catalogRequest.current&&runtime) setCliRuntimes(list => list.map(r => r === agy ? runtime : r));
        }).catch(() => { /* Offline users can still use the initial choices. */ });
    }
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

  useEffect(()=>{
    const refresh=()=>{void loadCatalog(true).catch(()=>notify("Account switched. Could not refresh models.","warning"));};
    window.addEventListener("arkos:cli-profile",refresh);
    return ()=>window.removeEventListener("arkos:cli-profile",refresh);
  },[loadCatalog,notify]);
  const lastProgress=useRef({id:"",at:0});
  const projectLoad=useRef(0),threadLoad=useRef(0);
  const loadProjectContext = useCallback(async (pid: string | null) => {
    const request=++projectLoad.current;
    if (!pid) return;
    const [fRes, cRes, dRes] = await Promise.all([
      api.get<{ tree: FileTreeNode[] }>(`/api/projects/${pid}/files`),
      api.get<{ cast: CastMember[] }>(`/api/cast?projectId=${pid}`),
      api.get<{ deliverables: Deliverable[] }>(`/api/projects/${pid}/deliverables`),
    ]);
    if(request!==projectLoad.current)return;
    setFileTree(fRes.tree);
    setCast(cRes.cast);
    setDeliverables(dRes.deliverables);
  }, []);

  const loadThreadDetail = useCallback(async (tid: string | null) => {
    const request=++threadLoad.current;
    if (!tid) return;
    const res = await api.get<{ thread: Thread; messages: ChatMessage[]; plans: ProposedPlan[]; childThreads?: LineageThreadSummary[] }>(`/api/threads/${tid}`);
    if(request!==threadLoad.current || activeThreadIdRef.current!==tid)return;
    setThreads(old => old.map(t => t.id===tid ? res.thread : t));
    setMessages(old=>{
      const prior=new Map(old.map(row=>[row.id,row]));
      const rows=res.messages.map(row=>{
        const prev=prior.get(row.id);
        return prev&&prev.updated_at===row.updated_at&&prev.content===row.content&&
          prev.tool_calls_json===row.tool_calls_json&&prev.token_usage_json===row.token_usage_json&&
          prev.attachments_json===row.attachments_json&&prev.turn_id===row.turn_id&&
          prev.widgets_json===row.widgets_json&&prev.reasoning===row.reasoning?prev:row;
      });
      return rows.length===old.length&&rows.every((r,i)=>r===old[i])?old:rows;
    });
    setPlans(res.plans);
    setChildThreads(res.childThreads || []);
    if(routeRef.current==="thread")setActiveProjectId(res.thread.project_id);
  }, []);

  useEffect(() => {
    void loadActivation();
  }, [loadActivation]);

  useEffect(() => {
    if (!activation?.activated) return;
    // Preserve compatibility with older shells. The full catalog also
    // returns these entries if the optional early response is unavailable.
    let disposed = false;
    void api.get<{ inspirations: InspirationItem[]; techniques: TechniqueItem[] }>("/api/showcase")
      .then(data => {
        if (disposed) return;
        if (Array.isArray(data.inspirations)) setInspirations(prev => prev.length ? prev : data.inspirations);
        if (Array.isArray(data.techniques)) setTechniques(prev => prev.length ? prev : data.techniques);
      }).catch(() => {});
    void Promise.allSettled([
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
    ]).then(results=>{
      if(results.some(r=>r.status==="rejected"))notify("Some workspace data could not load.","warning","Check your connections and refresh.");
    });
    const t = setTimeout(() => {
      void api
        .get<{ hasUpdate?: boolean; latestVersion?: string }>("/api/updates/check")
        .then((u) => {
          if (u?.hasUpdate && u.latestVersion) setUpdateAvailableVersion(u.latestVersion);
        })
        .catch(() => {});
    }, 3000);
    return () => { disposed = true; clearTimeout(t); };
  }, [activation?.activated, loadSettings, loadProjects, loadThreads, loadCatalog, loadSkills, loadBrandKits, loadActivity, loadPet, loadStashes, loadProStatus]);

  useEffect(() => {
    void loadProjectContext(activeProjectId);
  }, [activeProjectId, loadProjectContext]);

  useEffect(() => {
    setStreamingText("");
    setStreamingMessageId(null);
    setMessages(old=>old.filter(m=>m.thread_id===activeThreadId));
    if (route==="thread") void loadThreadDetail(activeThreadId).catch(()=>notify("Could not reopen this chat","error"));
  }, [activeThreadId,route,loadThreadDetail,notify]);
  useEffect(()=>{
    if(!activeThreadId||route!=="thread")return;
    const refresh=()=>{void loadThreadDetail(activeThreadId).catch(()=>{});};
    const timer=sending ? window.setInterval(()=>{
      if(document.hidden)return;
      const ws=lastProgress.current;
      if(!missingPrefix && ws.id===activeThreadId&&Date.now()-ws.at<8000&&wsRef.current?.readyState===WebSocket.OPEN)return;
      refresh();
    },2500) : undefined;
    window.addEventListener("focus",refresh);
    return ()=>{window.clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[activeThreadId,route,sending,loadThreadDetail,missingPrefix]);

  // Apply Voyager Theme (Pure Crisp White by default!)
  useEffect(() => {
    const themeId = String(settings.themeId || "default-white");
    const appearance = (settings.appearance as "light" | "dark" | "system") || "light";
    const refresh = () => applyThemeToDocument(themeId, appearance, customThemes);
    refresh();
    if (appearance !== "system") return;
    const osTheme = matchMedia("(prefers-color-scheme: dark)");
    osTheme.addEventListener("change", refresh);
    return () => osTheme.removeEventListener("change", refresh);
  }, [settings.themeId, settings.appearance, customThemes]);

  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute("data-reduce-motion", Boolean(settings.reducedMotion));
    return () => root.removeAttribute("data-reduce-motion");
  }, [settings.reducedMotion]);

  // Live WebSocket subscription (single persistent socket + 60fps rAF streaming batch)
  useEffect(() => {
    let filesTimer:number|undefined;
    let pendingDelta = "";
    let pendingThread = "";
    let fullText = "";
    let baseOffset = 0;
    let pendingMsgId: string | null = null;
    let rafId = 0;

    const flushDelta = () => {
      rafId = 0;
      if (pendingThread !== activeThreadIdRef.current) {pendingDelta="";return;}
      if (pendingMsgId !== null) {
        const msgId = pendingMsgId;
        const chunk = pendingDelta;
        pendingDelta = "";
        setStreamingMessageId(msgId);
        setStreamBase(baseOffset);
        fullText += chunk;
        setStreamingText(fullText);
      }
    };

    const receive = (event:string, payload:unknown) => {
      const p = payload as Record<string, unknown>;
      const tid=String(p.threadId||"");
      const current=tid===activeThreadIdRef.current;
      if(current&&(event==="thread.message.delta"||event==="thread.tool.progress"))
        lastProgress.current={id:tid,at:Date.now()};
      if(event==="thread.message.started"){
        void loadThreads();
        if (!current) return;
        ++threadLoad.current;
        const pair = (p.retry?[p.assistant]:[p.user,p.assistant]) as ChatMessage[];
        const ids = new Set(pair.map(m=>m.id));
        setMessages(old=>[...old.filter(m=>m.thread_id===tid&&!ids.has(m.id)),...pair]);
        setStreamingText("");setStreamingMessageId(null);
      } else if(event==="thread.state.changed"){
        setThreads(old=>old.map(t=>t.id===tid?{...t,status:String(p.status) as Thread["status"]}:t));
        if(p.status==="ready"){
          markSending(tid,false);
          if(current)void loadThreadDetail(tid).catch(()=>{});
        }
      } else if(event==="thread.tool.progress"){
        if(!current)return;
        const tool=p.tool as {id:string;name:string;status:string};
        setMessages(old=>old.map(m=>{
          if(m.id!==p.messageId)return m;
          const calls=JSON.parse(m.tool_calls_json || "[]");
          return {...m,tool_calls_json:JSON.stringify([...calls.filter((t:{id:string})=>t.id!==tool.id),tool])};
        }));
      } else if (event === "thread.message.delta") {
        if(!current)return;
        const next=baseOffset+fullText.length+pendingDelta.length;
        const offset=typeof p.offset==="number"?p.offset:pendingMsgId===p.messageId?next:0;
        if(pendingMsgId!==p.messageId||offset!==next) {
          pendingDelta=""; fullText=""; baseOffset=offset;
          if(offset>0)void loadThreadDetail(tid).catch(()=>{lastProgress.current={id:"",at:0};});
        }
        pendingThread=tid;
        pendingMsgId = String(p.messageId || "");
        pendingDelta += String(p.delta || "");
        if (!rafId) rafId = window.requestAnimationFrame(flushDelta);
      } else if (event === "thread.message.complete") {
        if(!current){void loadThreads();return;}
        const m=p.message as ChatMessage;
        if (m) setMessages(old=>old.map(row=>row.id===m.id?m:row));
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        pendingDelta = "";
        pendingMsgId = null;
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
        if(p.projectId&&p.projectId!==activeProjectIdRef.current)return;
        window.clearTimeout(filesTimer);
        filesTimer=window.setTimeout(()=>void loadProjectContext(activeProjectIdRef.current),140);
      } else if (event === "thread.deleted") {
        if (activeThreadIdRef.current === p.id) {
          setMessages([]);
          setPlans([]);
          setChildThreads([]);
          setStreamingText("");
          setStreamingMessageId(null);
        }
        void loadThreads();
      } else if (event === "lineage.updated" || event === "thread.created") {
        void loadThreads();
        if (activeThreadIdRef.current) void loadThreadDetail(activeThreadIdRef.current);
      } else if (event === "production.progress") {
        window.dispatchEvent(new CustomEvent("arkos:production", {detail: payload}));
      } else if (event === "thread.handoff") {
        notify(`Auto-handoff: ${String(p.from || "")} → ${String(p.to || "")}`, "info", String(p.reason || "").slice(0, 90));
      }
    };
    let disposed=false,retry=500,timer:number|undefined;
    const connect=()=>{
      if(disposed)return;
      const ws=createArkWebSocket(receive);
      wsRef.current=ws;
      ws.onopen=()=>{
        if(disposed)return;
        retry=500;
        if(!activeThreadIdRef.current)return;
        void loadThreads().catch(()=>{});
        if(routeRef.current==="thread")void loadThreadDetail(activeThreadIdRef.current).catch(()=>{});
      };
      ws.onclose=()=>{
        if(disposed)return;
        wsRef.current=null;
        timer=window.setTimeout(connect,retry);
        retry=Math.min(10000,retry*2);
      };
    };
    connect();
    return () => {
      window.clearTimeout(filesTimer);
      disposed=true;
      window.clearTimeout(timer);
      if (rafId) window.cancelAnimationFrame(rafId);
      wsRef.current?.close();
      wsRef.current=null;
    };
  }, [loadActivity, loadPet, loadProjectContext, loadThreadDetail, loadThreads, notify]);

  const newChat=useCallback((project?:string)=>{
    setProduction(undefined);
    if(project)setActiveProjectId(project);
    setComposerValue("");
    setRoute("home");
  },[setComposerValue,setRoute]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (e.defaultPrevented || e.isComposing) return;
      if (document.querySelector("dialog[open]")) {
        if ((mod && ["k","b","n","`","/"].includes(e.key.toLowerCase())) ||
            (e.altKey && ["ArrowLeft","ArrowRight"].includes(e.key))) e.preventDefault();
        return;
      }
      if (e.altKey && !mod && (e.key==="ArrowLeft"||e.key==="ArrowRight")) {
        e.preventDefault();
        step(e.key==="ArrowLeft"?-1:1);
      } else if (mod && e.key.toLowerCase() === "k") {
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
        newChat();
      } else if (e.key === "Escape") {
        setWhatsNewOpen(false);
        setTourOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newChat,step]);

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
    setRightTabs(prev => prev.some(t=>t.id===id) ? prev :
      [...prev.filter(t=>t.kind==="file"||kind==="file"), {id,kind,title,filePath:extra?.filePath}]);
    setActiveRightTabId(id);
    if (route !== "home" && route !== "thread") setRoute(chatMode);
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
                    clips: [],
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
                  layers: [],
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
                    { id: "kick", name: "Kick", instrument: "kick", volume: 0.85, muted: false, color: "#111113", pattern: Array(16).fill(0) },
                    { id: "snare", name: "Snare", instrument: "snare", volume: 0.7, muted: false, color: "#2563eb", pattern: Array(16).fill(0) },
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

  const startStyle=(item:InspirationItem)=>{
    const key=styleKey(item);
    setProduction({key,title:styleNames[key]||item.title,project:activeProjectId});
    setComposerValue(chatMode==="home"?draftText.current:"");
    setRoute("home");
  };
  const handleSend = async (opts: AgentMessage) => {
    if(opts.retryOf&&(route!=="thread"||!activeThreadId))return false;
    let targetThreadId = route === "thread" ? activeThreadId : null;
    let seq=0;
    const messageId=globalThis.crypto.randomUUID?.() || "pending-"+Date.now();
    let prepared:Prepared|undefined;
    try {
      await accountReady();
      if(opts.production){
        if(!activeProjectId||!activation?.email)throw Error("Select a project first.");
        setPreparing(true);
        try{
          prepared=await prepare(activation.email,opts.production,activeProjectId,opts.content,opts.attachments);
        }finally{setPreparing(false);}
        if(activeProjectIdRef.current!==activeProjectId)throw Error("Project changed. The folder is available in the original project.");

        notify(prepared.title+" · "+prepared.folder,"success");
        void loadProjectContext(activeProjectId);
      }
      if (!targetThreadId) {
        const created = await api.post<{ thread: Thread }>("/api/threads", {
          project_id: activeProjectId,
          title: opts.content.slice(0, 48),
          model: opts.model,
          provider: opts.provider,
          effort: opts.effort,
          runtime_mode: opts.runtimeMode,
          private_chat: opts.privateChat,
        });
        targetThreadId = created.thread.id;
        activeThreadIdRef.current = targetThreadId;
        ++threadListRequest.current;
        setThreads(old=>[created.thread,...old.filter(t=>t.id!==created.thread.id)]);
        setActiveThreadId(targetThreadId);
        setRoute("thread");
        if(prepared)setProduction(undefined);
      }
      seq=(turns.current.get(targetThreadId)||0)+1;
      turns.current.set(targetThreadId,seq);
      markSending(targetThreadId,true);
      if(!opts.retryOf&&!draftText.current)setComposerValue("");
      if(prepared)setComposerValue("");
      setStreamingText("");
      const now=new Date().toISOString();
      const optimistic:ChatMessage={
        id:messageId,role:"user",thread_id:targetThreadId,turn_id:null,
        content:opts.content,model:opts.model,reasoning:"",created_at:now,updated_at:now,
        tool_calls_json:"[]",attachments_json:JSON.stringify(opts.attachments),widgets_json:"[]",token_usage_json:"{}"
      };
      ++threadLoad.current;
      if(!opts.retryOf)setMessages(old=>[...old.filter(m=>m.thread_id===targetThreadId&&m.id!==messageId),optimistic]);
      await api.post(`/api/threads/${targetThreadId}/messages`, {
        content: opts.content,
        messageId,productionId:prepared?.id,retryOf:opts.retryOf,
        // Without a template, ArkOS finds the right one from the message.
        desk:!prepared,
        model: opts.model,
        provider: opts.provider,
        effort: opts.effort,
        runtimeMode: opts.runtimeMode,
        steer: Boolean(opts.steer),
        attachments: opts.attachments,
      });
      await Promise.allSettled([activeThreadIdRef.current===targetThreadId && loadThreadDetail(targetThreadId),loadThreads(),loadProjectContext(activeProjectIdRef.current)]);
      return true;
    } catch (err) {
      setMessages(old=>old.filter(m=>m.id!==messageId||m.turn_id!==null));
      if(!targetThreadId||targetThreadId===activeThreadIdRef.current){
        if(!opts.retryOf&&!draftText.current)setComposerValue(opts.content);
        if(targetThreadId)void loadThreadDetail(targetThreadId).catch(()=>{});
      }
      notify("Failed to send message", "error", err instanceof Error ? err.message : undefined);
      return false;
    } finally {
      if(targetThreadId && turns.current.get(targetThreadId)===seq){
        markSending(targetThreadId,false);
        if(activeThreadIdRef.current===targetThreadId){setStreamingMessageId(null);setStreamingText("");}
      }
    }
  };

  // Auto-dispatch queued follow-up message immediately when active turn finishes
  useEffect(() => {
    if (!sending && queuedPrompt && route === "thread" && queuedPrompt.threadId === activeThreadId) {
      setQueuedPrompt(null);
      void handleSend(queuedPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sending, queuedPrompt, activeThreadId, route]);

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
      const next = await requestName("Rename chat",threads.find(t=>t.id===threadId)?.title);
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
    markSending(activeThreadId,false);
    await loadThreadDetail(activeThreadId);
    setStreamingMessageId(null);
    notify("Stopped running CLI turn", "info");
  };

  const activeProject = useMemo(() => projects.find((p) => p.id === activeProjectId) || projects[0] || null, [projects, activeProjectId]);
  const activeThread = useMemo(() => threads.find((t) => t.id === activeThreadId) || null, [threads, activeThreadId]);
  const activeMessages=useMemo(()=>messages.filter(m=>m.thread_id===activeThreadId),[messages,activeThreadId]);
  // Nobody to do the work: no assistant is signed in and no key was added. The first screen then helps with that before anything else.
  const hasKey = ["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", "OPENROUTER_API_KEY", "XAI_API_KEY", "HUGGINGFACE_API_KEY"].some(k => envStatus[k]?.configured);
  const alone = models.length > 0 && !hasKey && assistants(cliRuntimes) === "none";
  const agent = useAgentModels(models, cliRuntimes, settings, chatMode === "thread" ? activeThread : null, alone);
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
          onOpenActivity={() => {}}
          onOpenSettings={() => {}}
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
        agent={agent}
        onSelectThread={(id) => {
          setActiveThreadId(id);
          setRoute("thread");
        }}
        onSend={(o) => void handleSend(o)}
        onExitMobile={() => setMobileMode(false)}
      />
    );
  }

  const routeTitle =
    route === "home"
      ? activeProject?.title || ""
      : route === "thread"
        ? activeThread?.title || activeProject?.title || ""
        : route === "connectors"
          ? "Apps & Models"
          : route.startsWith("create")||studioVisible
            ? "Create"
          : route === "drops"
            ? "Style library"
            : route === "settings"
              ? "Settings"
              : route === "projects"
                ? "Projects"
                : route === "techniques"
                  ? "Techniques"
                  : route === "skills"
                    ? "Skills"
                    : route === "routines"
                      ? "Saved tasks"
                      : route === "usage"
                        ? "Usage"
                        : route === "activity"
                          ? "Activity"
                          : route.startsWith("library-")
                            ? "Library"
                            : "";

  return (
    <div className="desktop-shell flex h-screen w-screen flex-col overflow-hidden bg-[var(--canvas)] text-[var(--text)]">
      {/* Native Frameless Windows Desktop Titlebar */}
      <WindowTitlebar
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
        canGoBack={navIdx > 0}
        canGoForward={navIdx < navHistory.length - 1}
        onBack={goBack}
        onForward={goForward}
        onOpenActivity={() => setRoute("activity")}
        onOpenSettings={() => {
          setSettingsSection("appearance");
          setRoute("settings");
        }}
        onToggleRightPanel={route!=="home"?undefined:() => {
          if (rightTabs.length > 0) {
            setRightTabs([]);
            setActiveRightTabId(null);
            setRightMaximized(false);
          } else {
            openPanel("files");
          }
        }}
        runningJobsCount={runningJobs.length}
        workingChats={threads.filter(t => t.status === "working" || sendingIds.has(t.id)).length}
        pageTitle={route==="thread"?activeProject?.title:undefined}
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
          onNewChat={newChat}
          onAddProjectFolder={() => void handleAddProjectFolder()}
          onThreadAction={(tid, act) => void handleThreadAction(tid, act)}
          onOpenCommandPalette={() => setCmdOpen(true)}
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
              <main className="desk-main" data-view={route} hidden={rightMaximized&&chatRoute}>
                {proStatus && proStatus.openTesting === undefined && (
                  <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-2 text-[13px]">
                    <span>Save your work, then reopen ArkOS to finish updating the desktop app.</span>
                    {window.desktopBridge?.restartApp && <button className="studio-btn studio-btn-outline"
                      onClick={() => void window.desktopBridge?.restartApp?.()}>Restart ArkOS</button>}
                  </div>
                )}
                <div className="desk-pane desk-chat" hidden={!chatRoute} ref={chatPane}>
                  <Activity mode={chatRoute?"visible":"hidden"}>
                  <HomeAndChatView
                    key={draftId||"home-"+activation.email}
                    gallery={route==="create"&&<CreatePage page={route} go={setRoute} inspirations={inspirations} style={startStyle}/>}
                    mode={chatMode} media={route==="media"} exitMedia={()=>navIdx>0?step(-1):setRoute("create")}
                    production={chatMode==="home"?production:undefined}
                    preparing={preparing}
                    setProduction={setProduction}
                    profileEmail={activation.email}
                    thread={activeThread}
                    chats={threads}
                    onSwitchChat={setActiveThreadId}
                    messages={activeMessages}
                    plans={plans}
                    streamingMessageId={streamingMessageId}
                    streamingText={streamingText}
                    composerValue={draftId?(draftCache.current.get(draftId)??""):composerValue}
                    externalValue={composerValue}
                    insertionRevision={revision}
                    onDraftChange={rememberDraft}
                    onComposerChange={setComposerValue}
                    onSend={handleSend}
                    sending={sending}
                    settings={settings}
                    onPatchSettings={patchSettings}
                    stashes={stashes}
                    onStashPrompt={async (content) => {
                      const res = await api.post<{ stashes: PromptStash[] }>("/api/stashes", { content, project_id: activeProjectId });
                      setStashes(res.stashes || []);
                      notify("Draft saved", "success");
                    }}
                    onDeleteStash={async (id) => {
                      const res = await api.del<{ stashes: PromptStash[] }>(`/api/stashes/${id}`);
                      setStashes(res.stashes || []);
                    }}
                    queuedPrompt={queuedPrompt?.threadId === activeThreadId ? queuedPrompt.content : null}
                    onQueuePrompt={msg => setQueuedPrompt(msg && activeThreadId ? {...msg, threadId: activeThreadId} : null)}
                    childThreads={childThreads}
                    onOpenUrlInBrowser={(url) => openPanel("preview", { filePath: url, title: "Browser" })}
                    projects={projects}
                    activeProjectId={activeProjectId}
                    onSelectProject={setActiveProjectId}
                    onAddProjectFolder={() => void handleAddProjectFolder()}
                    models={models}
                    agent={agent}
                    runtimes={cliRuntimes}
                    onConnected={async (name) => {
                      await loadCatalog(true);
                      notify(`${name} is connected. Type your idea and press send.`, "success");
                    }}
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
                    openStudio={openWorkflow}
                    editSetup={()=>setRoute(production?.key ? ("work:"+production.key) as PageRoute : "create")}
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
                        ...agent.selection,
                        runtimeMode: "full-access",
                        privateChat: false,
                        attachments: [],
                      });
                    }}
                    onNotify={notify}
                  />
                  </Activity>
                </div>

                {studioOpened&&<div className="desk-pane" ref={studioPane} hidden={!studioVisible}>
                  <Suspense fallback={<div className="desk-empty" role="status">Opening studio...</div>}>
                  <TemplateStudio
                    metaRequest={metaRequest} saasRequest={saasRequest}
                    page={route} navigate={setRoute} brief={studioBrief} recordings={recordings}
                    consumed={()=>setRecordings([])} closeStudio={()=>navIdx>0?step(-1):setRoute("create")}
                    onProduce={(job,content)=>{setProduction({...job,fromStudio:true});setComposerValue(content.trim());setRoute("home");}}
                    manageConnections={() => { setConnectorsTab("providers"); setRoute("connectors"); }}
                    key={activation.email}
                    brandKits={brandKits}
                    project={activeProject}
                    projects={projects}
                    selectProject={setActiveProjectId}
                    email={activation.email}
                  /></Suspense>
                </div>}

                <div className="desk-pane desk-route" hidden={chatRoute||studioVisible}
                  key={route.startsWith("library-")?"library":route}>
                <Suspense fallback={<div className="desk-empty" role="status">Opening {routeTitle}...</div>}>
                {route!=="create"&&route.startsWith("create")&&<CreatePage page={route} go={setRoute} inspirations={inspirations} style={startStyle}/>}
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
                      setProduction(undefined);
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
                    onRefreshProStatus={loadProStatus}
                    onReloadSkills={loadSkills}
                    onUsePromptInChat={(prompt,item) => {
                    const key=item.previewVideo?.match(/\/showcase\/([\w-]+)\//)?.[1];
                    setProduction(key?{key,title:item.title,project:activeProjectId}:undefined);
                      setComposerValue(prompt);
                      setRoute("home");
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
                    onNewChatInProject={newChat}
                    onNotify={(m) => notify(m, "success")}
                  />
                )}

                {route === "explore" && (
                  <ExplorePage
                    inspirations={inspirations}
                    onUsePrompt={(_prompt,item) => {
                      const key=item.preview?.match(/\/showcase\/([\w-]+)\//)?.[1] || item.id;
                      setProduction({key,title:item.title,project:activeProjectId});
                      setComposerValue(chatMode==="home"?draftText.current:"");
                      setRoute("home");
                    }}
                  />
                )}

                {(route==="activity"||route==="routines")&&<div className="task-head">
                  <h1>Tasks</h1><nav aria-label="Tasks">
                    <button aria-pressed={route==="activity"} onClick={()=>setRoute("activity")}>Activity</button>
                    <button aria-pressed={route==="routines"} onClick={()=>setRoute("routines")}>Saved tasks</button>
                  </nav>
                </div>}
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

                {route === "routines" && <RoutinesPage projects={projects} activeId={activeProjectId}
                  onReview={(project,prompt)=>{
                    setProduction(undefined);setActiveProjectId(project);
                    setComposerValue(prompt);setRoute("home");
                  }}/>}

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
                      setProduction(undefined);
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
                    onUsage={()=>setRoute("usage")} onWhatsNew={()=>setWhatsNewOpen(true)}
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
                </Suspense>
                </div>
              </main>

            {chatRoute&&rightTabs.length>0&&<Suspense fallback={null}>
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
            </Suspense>}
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
          <div key={t.id} className="arkos-toast-enter pointer-events-auto flex items-center gap-3 rounded-xl border bg-[var(--surface-overlay)] px-3.5 py-2.5 text-xs shadow-lg">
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
        <div className="arkos-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/28 p-4 backdrop-blur-[2px]" onClick={() => setWhatsNewOpen(false)}>
          <div className="arkos-modal-panel max-h-[84vh] w-full max-w-3xl overflow-hidden rounded-2xl border bg-[var(--surface)] shadow-2xl flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div className="flex items-center gap-2.5">
                <img src="/arkos-logo.png" alt="ArkOS" className="size-7 rounded-lg border bg-white object-contain" />
                <div>
                  <h3 className="text-base font-semibold">What&apos;s new in ArkOS (Beta)</h3>
                  <p className="text-xs text-[var(--text-muted)]">v{appVersion} · Public Beta Build</p>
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
        <div className="arkos-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/28 p-4 backdrop-blur-[2px]" onClick={() => setTourOpen(false)}>
          <div className="arkos-modal-panel w-full max-w-xl rounded-2xl border bg-[var(--surface)] p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img src="/arkos-logo.png" alt="ArkOS" className="size-8 rounded-lg border bg-white object-contain" />
                <div>
                  <h3 className="text-base font-semibold">Welcome to ArkOS</h3>
                  <p className="text-xs text-[var(--text-muted)]">Start with a message, a file or a template.</p>
                </div>
              </div>
              <button aria-label="Close guide" onClick={() => setTourOpen(false)} className="studio-btn studio-btn-ghost !p-1.5"><X className="size-4" /></button>
            </div>
            <div className="grid gap-2.5 text-xs">
              {[
                { title: "Write a brief", desc: "In New chat, describe the result you want. Drop in a video, image or document to give the assistant a reference." },
                { title: "Make a product ad", desc: "Choose Make a product ad and add a screen recording. Pick the screens to show and try different openings for the same ad." },
                { title: "Find your work", desc: "Open a recent chat to keep editing. Choose Files to see what was saved in the project folder." },
              ].map((s) => (
                <div key={s.title} className="rounded-xl border bg-[var(--surface-raised)] p-3.5">
                  <div className="font-semibold">{s.title}</div>
                  <p className="mt-1 text-[var(--text-muted)] leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => { setTourOpen(false); setConnectorsTab("mcp"); setRoute("connectors"); }} className="studio-btn studio-btn-outline">
                Open Apps &amp; Models
              </button>
              <button onClick={() => setTourOpen(false)} className="studio-btn studio-btn-primary">
                Got it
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
        onNewChat={() => newChat()}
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

      {themeEditorOpen&&<Suspense fallback={null}><ThemeEditorModal
        open={themeEditorOpen}
        onClose={() => setThemeEditorOpen(false)}
        themeId={String(settings.themeId || "default-white")}
        appearance={(settings.appearance as "light" | "dark" | "system") || "light"}
        onSelectTheme={(tid, app) => void patchSettings({ themeId: tid, appearance: app })}
        onNotify={(m) => notify(m, "success")}
      /></Suspense>}
    </div>
  );
}
