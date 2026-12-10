import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  FileCode2,
  Film,
  FolderOpen,
  GitBranch,
  GitPullRequest,
  Globe,
  Layers,
  LayoutGrid,
  ListChecks,
  MessageSquarePlus,
  Mic,
  Play,
  RotateCcw,
  Sparkles,
  Terminal,
  User,
  Users,
  Workflow,
  Wrench,
} from "lucide-react";
import type {
  CastMember,
  ChatMessage,
  InspirationItem,
  ModelItem,
  Project,
  ProposedPlan,
  RightSurfaceKind,
  SkillRecord,
  Thread,
} from "../types";
import { GalaxyCanvas } from "./GalaxyCanvas";
import { Composer } from "./Composer";
import { InChatWidget } from "./InChatWidgets";

interface ChatWorkspaceProps {
  mode: "home" | "thread";
  thread: Thread | null;
  messages: ChatMessage[];
  plans: ProposedPlan[];
  streamingMessageId: string | null;
  streamingText: string;
  composerValue: string;
  onComposerChange: (v: string) => void;
  onSend: (opts: { content: string; model: string; effort: string; runtimeMode: string; privateChat: boolean; attachments: Array<{ name: string; path?: string; url?: string; mime?: string }> }) => void;
  sending: boolean;
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  models: ModelItem[];
  selectedModel: string;
  onSelectModel: (id: string) => void;
  skills: SkillRecord[];
  cast: CastMember[];
  filePaths: string[];
  inspirations: InspirationItem[];
  onOpenPanel: (kind: RightSurfaceKind) => void;
  onToggleTerminal: () => void;
  onForkFromMessage: (messageId: string) => void;
  onRevertToMessage: (messageId: string) => void;
  onImplementPlan: (plan: ProposedPlan) => void;
  reducedMotion: boolean;
}

function renderFormattedText(text: string) {
  // Clean lightweight markdown renderer supporting fenced code blocks, headings, bullets, inline code & bold
  const segments = text.split(/(```[\s\S]*?```)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith("```")) {
      const lines = seg.slice(3, -3).split("\n");
      const lang = lines[0]?.trim() || "text";
      const code = lines.slice(1).join("\n");
      return (
        <div key={idx} className="my-2.5 overflow-hidden rounded-xl border bg-[var(--code-bg)]">
          <div className="flex items-center justify-between border-b px-3 py-1 text-[11px] text-[var(--text-muted)]">
            <span className="font-mono-code">{lang}</span>
            <button
              onClick={() => void navigator.clipboard?.writeText(code)}
              className="inline-flex items-center gap-1 hover:text-[var(--text)]"
            >
              <Copy className="size-3" /> Copy
            </button>
          </div>
          <pre className="overflow-x-auto p-3 font-mono-code text-[12px] leading-relaxed text-[var(--code-fg)]">
            <code>{code}</code>
          </pre>
        </div>
      );
    }

    return (
      <div key={idx} className="space-y-1.5">
        {seg.split("\n").map((line, lIdx) => {
          if (!line.trim()) return <div key={lIdx} className="h-1" />;
          const isBullet = /^\s*[-*]\s+/.test(line);
          const clean = isBullet ? line.replace(/^\s*[-*]\s+/, "") : line;
          const parts = clean.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, pIdx) => {
            if (p.startsWith("**") && p.endsWith("**")) {
              return <strong key={pIdx} className="font-semibold text-[var(--text)]">{p.slice(2, -2)}</strong>;
            }
            if (p.startsWith("`") && p.endsWith("`")) {
              return (
                <code key={pIdx} className="rounded bg-[var(--code-bg)] px-1.5 py-0.5 font-mono-code text-[12px] text-[var(--accent)]">
                  {p.slice(1, -1)}
                </code>
              );
            }
            return p;
          });
          if (isBullet) {
            return (
              <div key={lIdx} className="flex items-start gap-2 pl-1">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                <div className="flex-1 leading-relaxed">{parts}</div>
              </div>
            );
          }
          if (line.startsWith("### ")) return <h4 key={lIdx} className="pt-1 text-sm font-semibold">{line.slice(4)}</h4>;
          if (line.startsWith("## ")) return <h3 key={lIdx} className="pt-1.5 text-[15px] font-semibold">{line.slice(3)}</h3>;
          return <p key={lIdx} className="leading-relaxed">{parts}</p>;
        })}
      </div>
    );
  });
}

export function ChatWorkspace({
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
  projects,
  activeProjectId,
  onSelectProject,
  models,
  selectedModel,
  onSelectModel,
  skills,
  cast,
  filePaths,
  inspirations,
  onOpenPanel,
  onToggleTerminal,
  onForkFromMessage,
  onRevertToMessage,
  onImplementPlan,
  reducedMotion,
}: ChatWorkspaceProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [openReasonings, setOpenReasonings] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamingText]);

  const dockButtons: Array<{ kind: RightSurfaceKind; label: string; Icon: typeof FolderOpen }> = [
    { kind: "files", label: "Files", Icon: FolderOpen },
    { kind: "canvas", label: "Canvas", Icon: LayoutGrid },
    { kind: "flows", label: "Flows", Icon: Workflow },
    { kind: "voice", label: "Voice", Icon: Mic },
    { kind: "cast", label: "Cast", Icon: Users },
    { kind: "preview", label: "Preview", Icon: Globe },
    { kind: "diff", label: "Diff", Icon: GitBranch },
    { kind: "assets", label: "Assets", Icon: Film },
    { kind: "plan", label: "Plan", Icon: ListChecks },
    { kind: "side-chat", label: "Side Chat", Icon: MessageSquarePlus },
    { kind: "pull-requests", label: "PRs", Icon: GitPullRequest },
  ];

  // --- HOME / NEW CHAT SURFACE ---
  if (mode === "home" || !thread) {
    return (
      <div className="relative flex h-full flex-1 flex-col overflow-y-auto">
        <GalaxyCanvas reducedMotion={reducedMotion} />

        {/* Top quick studio toolbar */}
        <div className="relative z-10 flex items-center justify-between border-b px-4 py-2.5 bg-[var(--toolbar)]/75 backdrop-blur-md">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Sparkles className="size-3.5 text-[var(--accent)]" />
            <span className="font-medium text-[var(--text)]">New Studio Session</span>
            <span className="hidden sm:inline">· Isolated Local Runtime</span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {dockButtons.slice(0, 7).map((b) => (
              <button key={b.kind} onClick={() => onOpenPanel(b.kind)} className="studio-btn studio-btn-ghost !px-2 !py-1 !text-[11.5px]">
                <b.Icon className="size-3.5" />
                <span className="hidden md:inline">{b.label}</span>
              </button>
            ))}
            <button onClick={onToggleTerminal} className="studio-btn studio-btn-ghost !px-2 !py-1 !text-[11.5px]">
              <Terminal className="size-3.5" />
            </button>
          </div>
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-5 py-10">
          <div className="mb-6 text-center">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border bg-[var(--surface)]/80 px-3 py-1 text-[11px] font-medium text-[var(--text-muted)]">
              <Sparkles className="size-3 text-[var(--accent)]" />
              ArkOS · Video, Design, Audio, 3D, Code & Flows
            </div>
            <h1 className="font-serif-display text-4xl sm:text-5xl tracking-tight text-[var(--text)]">
              What are we creating today?
            </h1>
          </div>

          <Composer
            value={composerValue}
            onChange={onComposerChange}
            onSend={onSend}
            sending={sending}
            projects={projects}
            activeProjectId={activeProjectId}
            onSelectProject={onSelectProject}
            models={models}
            selectedModel={selectedModel}
            onSelectModel={onSelectModel}
            skills={skills}
            cast={cast}
            filePaths={filePaths}
          />

          {/* Quick studio starter chips */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {[
              { label: "Generate Hero Keyframe", prompt: "Generate an image of a sleek product commercial setup with warm rim light and minimalist geometry" },
              { label: "Render 9:16 Video Clip", prompt: "Generate a video clip of a bold launch reel opener with dynamic pacing" },
              { label: "Open Clip Review Card", prompt: "Show our latest video takes in a Clip Review widget so I can mark Keep, Refine, or Drop." },
              { label: "Draft Creative Brief", prompt: "Draft a structured Creative Brief for a 20-second performance ad campaign." },
              { label: "Before / After Grade", prompt: "Show a Before/After visual comparison of raw footage vs studio print grade." },
            ].map((chip) => (
              <button
                key={chip.label}
                onClick={() => onComposerChange(chip.prompt)}
                className="rounded-full border bg-[var(--surface)]/80 px-3 py-1.5 text-xs text-[var(--text-muted)] transition hover:border-[var(--accent)] hover:text-[var(--text)]"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Inspiration Strip (Voyager Start Examples) */}
          <div className="mt-10">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Start from an Inspiration</span>
              <span className="text-[11px] text-[var(--text-muted)]">Click any card to load its production prompt</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {inspirations.slice(0, 8).map((item) => (
                <button
                  key={item.id}
                  onClick={() => onComposerChange(item.prompt)}
                  className="group overflow-hidden rounded-xl border bg-[var(--surface)] text-left transition hover:-translate-y-0.5 hover:border-[var(--accent)]"
                >
                  <div className={`relative flex h-24 items-end justify-between bg-gradient-to-br ${item.accent} p-2.5`}>
                    <span className="rounded bg-black/50 px-1.5 py-0.5 font-mono-code text-[10px] text-white">{item.ratio}</span>
                    <span className="flex items-center gap-1 rounded bg-black/50 px-1.5 py-0.5 font-mono-code text-[10px] text-white">
                      <Play className="size-2.5 fill-current" /> {item.duration}
                    </span>
                  </div>
                  <div className="p-2.5">
                    <div className="text-xs font-semibold leading-snug group-hover:text-[var(--accent)]">{item.title}</div>
                    <div className="mt-1 line-clamp-2 text-[11px] text-[var(--text-muted)]">{item.summary}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- ACTIVE THREAD WORKSPACE ---
  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-[var(--canvas)]">
      {/* Thread Header + Right Dock Launchers */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-[var(--toolbar)] px-4 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`size-2 rounded-full ${thread.status === "working" ? "bg-sky-400 animate-pulse" : "bg-emerald-400"}`} />
          <h2 className="truncate text-[13.5px] font-semibold">{thread.title}</h2>
          <span className="rounded-md border bg-[var(--surface-raised)] px-1.5 py-0.5 font-mono-code text-[10.5px] text-[var(--text-muted)]">
            {thread.model}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {dockButtons.map((b) => (
            <button
              key={b.kind}
              title={`Open ${b.label}`}
              onClick={() => onOpenPanel(b.kind)}
              className="studio-btn studio-btn-ghost !px-2 !py-1 !text-[11.5px]"
            >
              <b.Icon className="size-3.5" />
              <span className="hidden xl:inline">{b.label}</span>
            </button>
          ))}
          <button title="Toggle Terminal (Ctrl+`)" onClick={onToggleTerminal} className="studio-btn studio-btn-outline !px-2 !py-1 !text-[11.5px]">
            <Terminal className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Transcript */}
      <div className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto max-w-3xl space-y-5">
          {messages.map((m) => {
            const isUser = m.role === "user";
            const tools = (() => {
              try { return JSON.parse(m.tool_calls_json || "[]") as Array<{ id: string; name: string; status: string; summary: string }>; } catch { return []; }
            })();
            const widgets = (() => {
              try { return JSON.parse(m.widgets_json || "[]") as Array<Record<string, unknown>>; } catch { return []; }
            })();
            const attachments = (() => {
              try { return JSON.parse(m.attachments_json || "[]") as Array<{ name: string; url?: string }>; } catch { return []; }
            })();
            const isStreamingHere = streamingMessageId === m.id;
            const displayText = isStreamingHere && streamingText ? streamingText : m.content;

            return (
              <div key={m.id} className={`group flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}>
                {!isUser && (
                  <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)]/15 text-[var(--accent)]">
                    <Bot className="size-4" />
                  </div>
                )}

                <div className={`min-w-0 ${isUser ? "max-w-[82%] rounded-2xl border bg-[var(--message-surface)] px-4 py-3 text-[var(--message-foreground)]" : "flex-1"}`}>
                  {attachments.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {attachments.map((a, idx) => (
                        <span key={idx} className="inline-flex items-center gap-1 rounded-md border bg-black/15 px-2 py-0.5 text-[11px]">
                          <FileCode2 className="size-3" /> {a.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Collapsible Reasoning Trace */}
                  {!isUser && m.reasoning && (
                    <div className="mb-2">
                      <button
                        onClick={() => setOpenReasonings((p) => ({ ...p, [m.id]: !p[m.id] }))}
                        className="inline-flex items-center gap-1 text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text)]"
                      >
                        {openReasonings[m.id] ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                        Reasoning & routing
                      </button>
                      {openReasonings[m.id] && (
                        <div className="mt-1 rounded-xl border bg-[var(--surface)]/70 p-2.5 text-xs text-[var(--text-muted)]">
                          {m.reasoning}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tool Activity Chips */}
                  {tools.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap gap-1.5">
                      {tools.map((tc) => (
                        <div key={tc.id} className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--surface)] px-2.5 py-1 text-[11px]">
                          <Wrench className="size-3 text-[var(--accent)]" />
                          <span className="font-mono-code font-medium">{tc.name}</span>
                          <span className="text-[var(--text-muted)]">· {tc.summary}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="text-[13.5px]">{renderFormattedText(displayText)}</div>

                  {/* Interactive In-Chat Widgets */}
                  {widgets.map((w, wIdx) => (
                    <InChatWidget
                      key={String(w.id || wIdx)}
                      widget={w}
                      onSendAction={(p) =>
                        onSend({ content: p, model: selectedModel, effort: "medium", runtimeMode: "full-access", privateChat: false, attachments: [] })
                      }
                    />
                  ))}

                  {/* Message Checkpoint / Fork / Copy Action Row */}
                  <div className="mt-2 flex items-center gap-2 opacity-0 transition group-hover:opacity-100">
                    <button
                      onClick={() => {
                        void navigator.clipboard?.writeText(m.content);
                        setCopiedId(m.id);
                        setTimeout(() => setCopiedId(null), 1500);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      {copiedId === m.id ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                      Copy
                    </button>
                    <button onClick={() => onForkFromMessage(m.id)} className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]">
                      <Layers className="size-3" /> Fork here
                    </button>
                    <button onClick={() => onRevertToMessage(m.id)} className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]">
                      <RotateCcw className="size-3" /> Revert here
                    </button>
                  </div>
                </div>

                {isUser && (
                  <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-[var(--secondary)] text-[var(--secondary-foreground)]">
                    <User className="size-4" />
                  </div>
                )}
              </div>
            );
          })}

          {/* Proposed Plan Cards */}
          {plans.slice(0, 1).map((plan) => {
            const steps = (() => {
              try { return JSON.parse(plan.steps_json || "[]") as Array<{ id: string; label: string; done: boolean }>; } catch { return []; }
            })();
            return (
              <div key={plan.id} className="studio-card overflow-hidden">
                <div className="flex items-center justify-between border-b bg-[var(--surface-raised)] px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Code2 className="size-4 text-[var(--accent)]" />
                    <span>Proposed Plan · {plan.title}</span>
                  </div>
                  <button
                    onClick={() => onImplementPlan(plan)}
                    className={`studio-btn !py-1 !text-[11px] ${plan.status === "implemented" ? "studio-btn-outline" : "studio-btn-primary"}`}
                  >
                    {plan.status === "implemented" ? "Implemented ✓" : "Implement Plan"}
                  </button>
                </div>
                <div className="p-4 text-xs space-y-2">
                  {steps.map((st) => (
                    <div key={st.id} className="flex items-center gap-2">
                      <span className={`flex size-4 items-center justify-center rounded border ${st.done ? "bg-emerald-500/20 border-emerald-500 text-emerald-400" : "border-[var(--border)]"}`}>
                        {st.done && <Check className="size-2.5" />}
                      </span>
                      <span className={st.done ? "line-through text-[var(--text-muted)]" : ""}>{st.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Thread Composer */}
      <div className="border-t bg-[var(--canvas)] px-4 py-3">
        <div className="mx-auto max-w-3xl">
          <Composer
            compact
            value={composerValue}
            onChange={onComposerChange}
            onSend={onSend}
            sending={sending}
            projects={projects}
            activeProjectId={activeProjectId}
            onSelectProject={onSelectProject}
            models={models}
            selectedModel={selectedModel}
            onSelectModel={onSelectModel}
            skills={skills}
            cast={cast}
            filePaths={filePaths}
          />
        </div>
      </div>
    </div>
  );
}
