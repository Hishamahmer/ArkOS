import { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, MicOff, Paperclip, Shield, Sparkles, Square, Lock, Folder, Cpu, X, Bookmark } from "lucide-react";
import type { CastMember, ModelItem, Project, SkillRecord } from "../types";
import { api } from "../api";

interface ComposerProps {
  value: string;
  onChange: (v: string) => void;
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
  compact?: boolean;
}

export function Composer({
  value,
  onChange,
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
  compact = false,
}: ComposerProps) {
  const [effort, setEffort] = useState("medium");
  const [runtimeMode, setRuntimeMode] = useState("full-access");
  const [privateChat, setPrivateChat] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [attachments, setAttachments] = useState<Array<{ name: string; path?: string; url?: string; mime?: string }>>([]);
  const [stashed, setStashed] = useState<string | null>(null);
  const [mentionTrigger, setMentionTrigger] = useState<{ char: "@" | "$" | "/"; query: string } | null>(null);

  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);

  const chatModels = models.filter((m) => m.modality === "chat");

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, compact ? 160 : 220)}px`;
  }, [value, compact]);

  // Detect @file/@cast, $skill, or /command trigger at cursor end
  useEffect(() => {
    const m = value.match(/(?:^|\s)([@$/])([a-zA-Z0-9._/-]*)$/);
    if (m) {
      setMentionTrigger({ char: m[1] as "@" | "$" | "/", query: m[2].toLowerCase() });
    } else {
      setMentionTrigger(null);
    }
  }, [value]);

  const mentionItems = (() => {
    if (!mentionTrigger) return [];
    const q = mentionTrigger.query;
    if (mentionTrigger.char === "$") {
      return skills
        .filter((s) => s.enabled && (s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)))
        .slice(0, 8)
        .map((s) => ({ label: `$${s.name}`, sub: s.description.slice(0, 58), insert: `$${s.name} ` }));
    }
    if (mentionTrigger.char === "@") {
      const castHits = cast
        .filter((c) => c.handle.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
        .map((c) => ({ label: `@${c.handle}`, sub: `Cast · ${c.name} (${c.role})`, insert: `@${c.handle} ` }));
      const fileHits = filePaths
        .filter((f) => f.toLowerCase().includes(q))
        .slice(0, 6)
        .map((f) => ({ label: `@${f}`, sub: "Workspace file", insert: `@${f} ` }));
      return [...castHits, ...fileHits].slice(0, 8);
    }
    const cmds = [
      { label: "/plan", sub: "Propose a structured step-by-step execution plan", insert: "Create a structured plan for " },
      { label: "/clip-review", sub: "Open an interactive Clip Review card in chat", insert: "Show our takes in a Clip Review widget for " },
      { label: "/before-after", sub: "Open a Before / After split comparison widget", insert: "Show a Before/After visual comparison for " },
      { label: "/shot-selector", sub: "Generate storyboard framing choices", insert: "Open a Shot Selector storyboard for " },
      { label: "/brief", sub: "Draft a structured Creative Brief card", insert: "Draft a Creative Brief for " },
      { label: "/generate-image", sub: "Generate a studio visual asset", insert: "Generate an image of " },
      { label: "/generate-video", sub: "Render a vertical or widescreen video clip", insert: "Generate a video clip of " },
    ];
    return cmds.filter((c) => c.label.toLowerCase().includes(q));
  })();

  const applyMention = (insert: string) => {
    const replaced = value.replace(/([@$/])([a-zA-Z0-9._/-]*)$/, insert);
    onChange(replaced);
    setMentionTrigger(null);
    textRef.current?.focus();
  };

  const toggleDictation = () => {
    if (dictating) {
      recRef.current?.stop();
      setDictating(false);
      return;
    }
    const win = window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      onChange(`${value}${value ? " " : ""}[Voice dictation ready — requires Chromium SpeechRecognition or local Whisper]`);
      return;
    }
    const rec = new SR() as {
      continuous: boolean;
      interimResults: boolean;
      onresult: (ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      if (last?.[0]?.transcript) {
        onChange(`${value}${value ? " " : ""}${last[0].transcript.trim()}`);
      }
    };
    rec.onend = () => setDictating(false);
    rec.start();
    recRef.current = rec;
    setDictating(true);
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !activeProjectId) return;
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append("files", f));
    try {
      const res = await api.upload<{ uploaded: Array<{ name: string; path: string; url: string; mime: string }> }>(`/api/projects/${activeProjectId}/files/upload`, fd);
      setAttachments((prev) => [...prev, ...res.uploaded]);
    } catch {
      Array.from(files).forEach((f) => setAttachments((prev) => [...prev, { name: f.name, mime: f.type }]));
    }
  };

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || sending) return;
    onSend({ content: trimmed, model: selectedModel, effort, runtimeMode, privateChat, attachments });
    setAttachments([]);
  };

  return (
    <div className="relative w-full">
      {mentionTrigger && mentionItems.length > 0 && (
        <div className="absolute bottom-full left-0 right-0 z-30 mb-2 overflow-hidden rounded-xl border bg-[var(--surface-overlay)] shadow-2xl">
          <div className="border-b px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            {mentionTrigger.char === "$" ? "Skills (66 bundled + custom)" : mentionTrigger.char === "@" ? "Cast & Workspace Files" : "Studio Slash Commands"}
          </div>
          <div className="max-h-56 overflow-y-auto p-1">
            {mentionItems.map((it) => (
              <button
                key={it.label}
                type="button"
                onClick={() => applyMention(it.insert)}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--sidebar-row-hover)]"
              >
                <span className="font-mono-code font-medium text-[var(--accent)]">{it.label}</span>
                <span className="ml-3 truncate text-[11px] text-[var(--text-muted)]">{it.sub}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="composer-glass rounded-2xl border p-3 transition focus-within:border-[var(--focus)]">
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attachments.map((att, idx) => (
              <span key={`${att.name}-${idx}`} className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--surface-raised)] px-2 py-1 text-[11px]">
                <Paperclip className="size-3 text-[var(--accent)]" />
                <span className="max-w-[160px] truncate">{att.name}</span>
                <button onClick={() => setAttachments((p) => p.filter((_, i) => i !== idx))} className="text-[var(--text-muted)] hover:text-[var(--text)]">
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <textarea
          ref={textRef}
          rows={compact ? 2 : 3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Ask ArkOS to create video, design, code, flows, or voiceover…  Type @ for files/cast, $ for skills, / for commands"
          className="w-full resize-none bg-transparent text-[13.5px] leading-relaxed text-[var(--text)] placeholder:text-[var(--text-muted)]/70 outline-none"
        />

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(e) => void handleUpload(e.target.files)} />
            <button type="button" title="Attach files or media" onClick={() => fileInputRef.current?.click()} className="studio-btn studio-btn-ghost !px-2 !py-1">
              <Paperclip className="size-3.5" />
            </button>

            <button
              type="button"
              title="Voice dictation"
              onClick={toggleDictation}
              className={`studio-btn !px-2 !py-1 ${dictating ? "studio-btn-primary animate-pulse" : "studio-btn-ghost"}`}
            >
              {dictating ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
            </button>

            {/* Project Picker */}
            <div className="inline-flex items-center gap-1 rounded-lg border bg-[var(--surface-raised)] px-2 py-1 text-[11.5px]">
              <Folder className="size-3 text-[var(--accent)]" />
              <select
                value={activeProjectId || ""}
                onChange={(e) => onSelectProject(e.target.value)}
                aria-label="Select project"
                className="max-w-[130px] bg-transparent text-[var(--text)] outline-none"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#1b1624] text-white">
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Model Picker */}
            <div className="inline-flex items-center gap-1 rounded-lg border bg-[var(--surface-raised)] px-2 py-1 text-[11.5px]">
              <Sparkles className="size-3 text-[var(--accent)]" />
              <select
                value={selectedModel}
                onChange={(e) => onSelectModel(e.target.value)}
                aria-label="Select AI model"
                className="max-w-[140px] bg-transparent text-[var(--text)] outline-none"
              >
                {chatModels.map((m) => (
                  <option key={m.id} value={m.id} className="bg-[#1b1624] text-white">
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Effort */}
            <div className="inline-flex items-center gap-1 rounded-lg border bg-[var(--surface-raised)] px-2 py-1 text-[11.5px]">
              <Cpu className="size-3 text-[var(--text-muted)]" />
              <select value={effort} onChange={(e) => setEffort(e.target.value)} aria-label="Reasoning effort" className="bg-transparent text-[var(--text)] outline-none">
                <option value="low" className="bg-[#1b1624] text-white">Low</option>
                <option value="medium" className="bg-[#1b1624] text-white">Medium</option>
                <option value="high" className="bg-[#1b1624] text-white">High</option>
              </select>
            </div>

            {/* Runtime Mode */}
            <div className="hidden sm:inline-flex items-center gap-1 rounded-lg border bg-[var(--surface-raised)] px-2 py-1 text-[11.5px]">
              <Shield className="size-3 text-[var(--text-muted)]" />
              <select value={runtimeMode} onChange={(e) => setRuntimeMode(e.target.value)} aria-label="Runtime mode" className="bg-transparent text-[var(--text)] outline-none">
                <option value="full-access" className="bg-[#1b1624] text-white">Full Access</option>
                <option value="supervised" className="bg-[#1b1624] text-white">Supervised</option>
                <option value="plan" className="bg-[#1b1624] text-white">Plan Only</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {stashed ? (
              <button
                type="button"
                title="Restore stashed draft"
                onClick={() => {
                  onChange(stashed);
                  setStashed(null);
                }}
                className="studio-btn studio-btn-outline !py-1 !text-[11px]"
              >
                Restore Draft
              </button>
            ) : value.trim().length > 0 ? (
              <button
                type="button"
                title="Stash draft"
                onClick={() => {
                  setStashed(value);
                  onChange("");
                }}
                className="studio-btn studio-btn-ghost !px-2 !py-1"
              >
                <Bookmark className="size-3.5" />
              </button>
            ) : null}

            <button
              type="button"
              title="Toggle Private Chat"
              onClick={() => setPrivateChat((p) => !p)}
              className={`studio-btn !px-2 !py-1 ${privateChat ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" : "studio-btn-ghost"}`}
            >
              <Lock className="size-3.5" />
            </button>

            <button
              type="button"
              disabled={!value.trim() && !sending}
              onClick={submit}
              className="studio-btn studio-btn-primary !rounded-xl !px-3 !py-1.5 disabled:opacity-40"
            >
              {sending ? <Square className="size-3.5 fill-current" /> : <ArrowUp className="size-3.5" />}
              <span className="text-xs font-semibold">{sending ? "Running" : "Send"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
