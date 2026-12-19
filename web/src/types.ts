export type PageRoute =
  | "home"
  | "thread"
  | "projects"
  | "explore"
  | "activity"
  | "library-brand-kits"
  | "library-canvases"
  | "library-elements"
  | "library-voices"
  | "library-widgets"
  | "connectors"
  | "drops"
  | "create"
  | "create-ads"
  | "create-video"
  | "create-edit"
  | "create-graphics"
  | "capture"
  | "screens"
  | "brands"
  | "saved"
  | "media"
  | `work:${string}`
  | "routines"
  | "skills"
  | "techniques"
  | "pull-requests"
  | "usage"
  | "welcome"
  | "settings";

export type RightSurfaceKind =
  | "files"
  | "file"
  | "diff"
  | "pull-requests"
  | "preview"
  | "canvas"
  | "voice"
  | "cast"
  | "flows"
  | "motion"
  | "lineage"
  | "widget"
  | "assets"
  | "plan"
  | "agent";

export interface RightPanelTab {
  id: string;
  kind: RightSurfaceKind;
  title: string;
  filePath?: string;
  canvasId?: string;
  widgetId?: string;
}

export interface Project {
  id: string;
  title: string;
  slug: string;
  workspace_root: string;
  icon: string;
  color: string;
  default_model: string;
  brief: string;
  brand_kit_id: string | null;
  scripts_json: string;
  auto_pull: number;
  pinned: number;
  created_at: string;
  updated_at: string;
}

export interface Thread {
  id: string;
  project_id: string;
  title: string;
  model: string;
  provider: string;
  runtime_mode: string;
  effort: string;
  branch: string | null;
  status: string;
  pinned_at: string | null;
  settled_at: string | null;
  snoozed_until: string | null;
  archived_at: string | null;
  unread: number;
  private_chat: number;
  side_chat_of: string | null;
  forked_from: string | null;
  parent_thread_id?: string | null;
  cli_provider?: string | null;
  handoff_history_json?: string;
  latest_excerpt: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  thread_id: string;
  turn_id: string | null;
  role: "user" | "assistant";
  content: string;
  reasoning: string;
  attachments_json: string;
  tool_calls_json: string;
  widgets_json: string;
  model: string | null;
  token_usage_json: string;
  created_at: string;
  updated_at: string;
}

export interface ProposedPlan {
  id: string;
  thread_id: string;
  title: string;
  markdown: string;
  steps_json: string;
  status: string;
  implemented_at: string | null;
  created_at: string;
}

export interface FileTreeNode {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  mtimeMs: number;
  ext: string;
  children?: FileTreeNode[];
}

export interface ActivityJob {
  id: string;
  project_id: string | null;
  thread_id: string | null;
  kind: string;
  title: string;
  detail: string;
  status: string;
  progress: number;
  result_json: string;
  created_at: string;
  updated_at: string;
}

export interface CanvasBoard {
  id: string;
  project_id: string | null;
  title: string;
  document_json: string;
  revision: number;
  created_at: string;
  updated_at: string;
}

export interface CastMember {
  id: string;
  project_id: string | null;
  name: string;
  handle: string;
  role: string;
  description: string;
  prompt_traits: string;
  voice_id: string | null;
  refs_json: string;
  accent: string;
}

export interface BrandKit {
  id: string;
  name: string;
  tagline: string;
  website: string;
  colors_json: string;
  fonts_json: string;
  logos_json: string;
  motion_notes: string;
  mascot_notes: string;
  voice_tone: string;
  selected: number;
}

export interface VoiceProduction {
  id: string;
  project_id: string | null;
  title: string;
  voice_id: string;
  style_preset: string;
  script_json: string;
  lexicon_json: string;
  takes_json: string;
}

export interface VoiceClone {
  id: string;
  name: string;
  accent: string;
  style: string;
  provider: string;
  favorite: number;
}

export interface MiniFlow {
  id: string;
  project_id: string | null;
  thread_id: string | null;
  title: string;
  description: string;
  template_category: string;
  steps_json: string;
  revision: number;
}

export interface MiniFlowRun {
  id: string;
  flow_id: string;
  status: string;
  steps_state_json: string;
  started_at: string;
  finished_at: string | null;
}

export interface SkillRecord {
  id: string;
  name: string;
  category: string;
  description: string;
  content: string;
  bundled: number;
  enabled: number;
}

export interface RoutineRecord {
  id: string;
  project_id: string;
  title: string;
  prompt: string;
  cron_expr: string;
  schedule_label: string;
  model: string;
  enabled: number;
  last_run_at: string | null;
  last_status: string | null;
  runs_json: string;
}

export interface Deliverable {
  id: string;
  project_id: string;
  thread_id: string | null;
  name: string;
  kind: string;
  path: string;
  url: string;
  mime: string;
  version: number;
  picked: number;
  promoted: number;
  verdict: string;
  notes: string;
  created_at: string;
}

export interface ModelItem {
  id: string;
  name: string;
  vendor: string;
  types: string[];
  modality: "chat" | "image" | "video" | "voice" | "music" | "sound" | "model3d";
  modalityLabel: string;
  description: string;
  summary: string;
  releaseDate: string;
  tier: string;
  rank: number;
  popularity: number;
  featured: boolean;
  isNew: boolean;
  badges: string[];
  providers: string[];
  local: { use: string; size: string } | null;
  hfRepo: string | null;
  traits: string[];
  promptGuide: string;
  icon: string;
}

export interface ProviderItem {
  id: string;
  name: string;
  envKey: string;
  kinds: string[];
  description: string;
  connectedSubtitle: string;
  keyPage: string;
  icon: string;
  modelCount: number;
  connected: boolean;
  priority: number;
  group: "connected" | "more";
}

export interface AppConnectorItem {
  id: string;
  name: string;
  description: string;
  category: "Video" | "Motion" | "Design" | "3D" | "Audio" | "Games" | "Libraries & files";
  categories: string[];
  desktop: boolean;
  icon: string;
  skill?: string;
  website?: string;
  example?: string;
  envKey?: string;
  installed: boolean;
  connected: boolean;
  detectedPath: string | null;
}

export interface InspirationItem {
  id: string;
  badge?: string;
  title: string;
  category: string;
  duration: string;
  ratio: string;
  poster?: string;
  preview?: string;
  accent?: string;
  skills: string[];
  prompt: string;
  summary: string;
}

export interface WhatsNewItem {
  id: string;
  title: string;
  date: string;
  cover: string;
  summary: string;
}

export interface CliRuntimeInfo {
  id: "claude" | "codex" | "gemini" | "antigravity" | "cursor" | "opencode" | "ollama";
  name: string;
  command: string;
  installed: boolean;
  path: string | null;
  version: string;
  authenticated: boolean;
  authSummary: string;
  loginCommand: string;
  installHint: string;
  modelOptions?: Array<{id: string; name: string; levels: string[]; defaultLevel?: string}>;
  models: string[];
}

export interface PromptStash {
  id: string;
  title: string;
  content: string;
  project_id: string | null;
  created_at: string;
}

export interface CliProfileRecord {
  id: string;
  provider_id: string;
  label: string;
  binary_path: string;
  home_dir: string;
  launch_args: string;
  env: Record<string, string>;
  is_default: boolean;
  enabled: boolean;
  created_at: string;
}

export interface LineageThreadSummary {
  id: string;
  title: string;
  model: string;
  provider?: string;
  cli_provider?: string | null;
  status: string;
  latest_excerpt?: string;
  created_at?: string;
  updated_at?: string;
}

export interface UsageAnalyticsReport {
  rangeDays: number;
  totalApiEquivalentUsd: number;
  totalCacheSavingsUsd: number;
  processedTokens: number;
  cachedInputTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
  totalSessions: number;
  byProvider: Array<{
    provider: string;
    label: string;
    color: string;
    sessions: number;
    tokens: number;
    costUsd: number;
    sharePct: number;
  }>;
  dailySeries: Array<{
    date: string;
    totalUsd: number;
    byProvider: Record<string, number>;
  }>;
  byModel: Array<{
    model: string;
    provider: string;
    calls: number;
    tokens: number;
    costUsd: number;
    sharePct: number;
  }>;
}

export interface McpToolDef {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpServerRecord {
  id: string;
  name: string;
  transport: "stdio" | "http";
  command: string;
  args: string[];
  url: string;
  env: Record<string, string>;
  headers: Record<string, string>;
  cwd: string;
  source: string;
  enabled: boolean;
  status: string;
  tools: McpToolDef[];
  lastError: string;
  lastCheckedAt: string | null;
  createdAt: string;
}

export interface McpPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  transport: "stdio" | "http";
  command: string;
  args: string[];
  url: string;
  envKeys: string[];
}

export interface TechniqueItem {
  id: string;
  title: string;
  category: string;
  badge: string;
  description: string;
  prompt: string;
}

export interface PetRecord {
  id: string;
  name: string;
  species_id: string;
  stage: string;
  xp: number;
  mood: string;
  active: number;
}

export interface ToastItem {
  id: string;
  type: "info" | "success" | "warning" | "error";
  title: string;
  description?: string;
}

export interface DropCatalogItem {
  id: string;
  title: string;
  kind: "template" | "skill" | "style" | "workflow";
  category: string;
  tagline: string;
  description: string;
  publishedAt: string;
  freeUnlockAt: string;
  daysUntilFree: number;
  isFreeNow: boolean;
  canInstallNow: boolean;
  requiresPro: boolean;
  installed: boolean;
  installedAt: string | null;
  version: string;
  trending: boolean;
  previewImage: string;
  previewVideo?: string;
  durationSeconds?: number;
  landscape?: boolean;
  tags: string[];
  includedItems: string[];
  source: "vault" | "open-source";
}

export interface ProStatusSummary {
  openTesting: boolean;
  planName: string;
  tier: "free" | "pro";
  isPro: boolean;
  priceMonthlyUsd: number;
  priceLabel: string;
  freeUnlockDelayDays: number;
  license: {
    active: boolean;
    status: string;
    provider: string;
    maskedKey: string;
    customerName: string;
    customerEmail: string;
    expiresAt: string | null;
    activatedAt: string | null;
    lastVerifiedAt: string | null;
  };
  config: {
    vaultUrl: string;
    checkoutUrl: string;
    billingProvider: "polar" | "lemonsqueezy";
    polarOrganizationId: string;
  };
  vaultConnected: boolean;
  counts: {
    total: number;
    earlyAccess: number;
    freeNow: number;
    installed: number;
  };
}

export interface ActivationSummary {
  activated: boolean;
  tier: "none" | "community" | "pro";
  email: string;
  name: string;
  maskedKey: string;
  marketingOptIn: boolean;
  provider: string;
  activatedAt: string | null;
  expiresAt: string | null;
  vaultConfigured: boolean;
  vaultUrl: string;
  checkoutUrl: string;
  googleAuthUrl: string | null;
}

declare global {
  interface Window {
    desktopBridge?: {
      isElectron: boolean;
      getClientPlatform: () => string;
      getAppBranding: () => Promise<{ appName: string; version: string; isElectron: boolean; isPackaged: boolean; dataDir: string; envPath: string }>;
      pickFolder: (options?: { title?: string }) => Promise<string | null>;
      pickExecutable: (options?: { title?: string }) => Promise<string | null>;
      openExternal: (url: string) => Promise<boolean>;
      openPath: (targetPath: string) => Promise<boolean>;
      revealPath: (targetPath: string) => Promise<boolean>;
      restartApp?: () => Promise<boolean>;
      windowControls: {
        minimize: () => Promise<void>;
        maximize: () => Promise<boolean>;
        isMaximized: () => Promise<boolean>;
        close: () => Promise<void>;
        startDrag?: () => Promise<void>;
        startResize?: (edge: "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se") => Promise<void>;
        onMaximizedChange: (cb: (val: boolean) => void) => () => void;
      };
    };
  }
}
