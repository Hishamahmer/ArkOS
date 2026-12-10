import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Clock,
  Compass,
  Download,
  FolderKanban,
  GitBranch,
  GitPullRequest,
  Play,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  Zap,
} from "lucide-react";
import type { ActivityJob, BrandKit, InspirationItem, Project, RoutineRecord, SkillRecord, TechniqueItem } from "../types";
import { api } from "../api";

export function ProjectsPage({
  projects,
  brandKits,
  onReload,
  onSelectProject,
  onNewChatInProject,
  onNotify,
}: {
  projects: Project[];
  brandKits: BrandKit[];
  onReload: () => void;
  onSelectProject: (id: string) => void;
  onNewChatInProject: (id: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [workspaceRoot, setWorkspaceRoot] = useState("");
  const [color, setColor] = useState("#7c3aed");
  const [brief, setBrief] = useState("");
  const [editing, setEditing] = useState<Project | null>(null);

  const createProject = async () => {
    if (!title.trim()) return;
    await api.post("/api/projects", { title: title.trim(), workspace_root: workspaceRoot.trim() || undefined, color, brief });
    setTitle("");
    setWorkspaceRoot("");
    setBrief("");
    setCreating(false);
    onNotify("Created isolated project workspace");
    onReload();
  };

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif-display text-3xl">Projects</h1>
            <p className="text-xs text-[var(--text-muted)]">Isolated creative & engineering workspaces with custom briefs, Brand Kits, and Git checkpoints.</p>
          </div>
          <button onClick={() => setCreating((c) => !c)} className="studio-btn studio-btn-primary">
            <Plus className="size-4" /> New Project
          </button>
        </div>

        {creating && (
          <div className="studio-card p-4 space-y-3 text-xs">
            <div className="font-semibold">Create New Workspace</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Project Title (e.g. Client Ad Batch Q4)" className="studio-input" />
              <div className="flex gap-1.5">
                <input value={workspaceRoot} onChange={(e) => setWorkspaceRoot(e.target.value)} placeholder="Optional existing folder path (leave blank for isolated folder)" className="studio-input flex-1 font-mono-code" />
                {window.desktopBridge?.pickFolder && (
                  <button
                    onClick={async () => {
                      const picked = await window.desktopBridge?.pickFolder({ title: "Choose Project Folder" });
                      if (picked) {
                        setWorkspaceRoot(picked);
                        if (!title) setTitle(picked.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || "");
                      }
                    }}
                    className="studio-btn studio-btn-outline"
                  >
                    Browse…
                  </button>
                )}
              </div>
            </div>
            <textarea rows={2} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Creative brief, deliverables, aspect ratios, or coding constraints…" className="studio-input w-full" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span>Accent:</span>
                {["#111113", "#2563eb", "#7c3aed", "#0d9488", "#e0a458", "#e11d48"].map((c) => (
                  <button key={c} onClick={() => setColor(c)} className={`size-5 rounded-full ${color === c ? "ring-2 ring-[var(--text)] ring-offset-2" : ""}`} style={{ background: c }} />
                ))}
              </div>
              <button onClick={() => void createProject()} className="studio-btn studio-btn-primary">Create Workspace</button>
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {projects.map((p) => (
            <div key={p.id} className="studio-card p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-9 items-center justify-center rounded-xl text-white shadow" style={{ background: p.color }}>
                      <FolderKanban className="size-4" />
                    </span>
                    <div>
                      <div className="font-semibold text-sm">{p.title}</div>
                      <div className="font-mono-code text-[10.5px] text-[var(--text-muted)] truncate max-w-[260px]">{p.workspace_root}</div>
                    </div>
                  </div>
                  <button onClick={() => setEditing(p)} className="studio-btn studio-btn-ghost !text-[11px]">Settings</button>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)] line-clamp-3">{p.brief || "No project brief set yet."}</p>
              </div>
              <div className="flex items-center gap-2 border-t pt-3">
                <button onClick={() => onNewChatInProject(p.id)} className="studio-btn studio-btn-primary flex-1 !py-1.5">
                  <Sparkles className="size-3.5" /> New Chat Here
                </button>
                <button onClick={() => onSelectProject(p.id)} className="studio-btn studio-btn-outline !py-1.5">
                  Set Active
                </button>
              </div>
            </div>
          ))}
        </div>

        {editing && (
          <div className="studio-card p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">Project Settings · {editing.title}</div>
              <button onClick={() => setEditing(null)} className="studio-btn studio-btn-ghost">Close</button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span>Title</span>
                <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className="studio-input w-full" />
              </label>
              <label className="space-y-1">
                <span>Bound Brand Kit</span>
                <select value={editing.brand_kit_id || ""} onChange={(e) => setEditing({ ...editing, brand_kit_id: e.target.value || null })} className="studio-input w-full">
                  <option value="">None</option>
                  {brandKits.map((bk) => <option key={bk.id} value={bk.id}>{bk.name}</option>)}
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span>Project Brief (auto-injected into agent context)</span>
              <textarea rows={3} value={editing.brief} onChange={(e) => setEditing({ ...editing, brief: e.target.value })} className="studio-input w-full" />
            </label>
            <div className="flex justify-end gap-2">
              <button
                onClick={async () => {
                  await api.patch(`/api/projects/${editing.id}`, editing);
                  setEditing(null);
                  onNotify("Updated project settings");
                  onReload();
                }}
                className="studio-btn studio-btn-primary"
              >
                <Save className="size-3.5" /> Save Changes
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ExplorePage({ inspirations, onUsePrompt }: { inspirations: InspirationItem[]; onUsePrompt: (prompt: string) => void }) {
  const [cat, setCat] = useState("All");
  const categories = ["All", ...Array.from(new Set(inspirations.map((i) => i.category)))];
  const filtered = cat === "All" ? inspirations : inspirations.filter((i) => i.category === cat);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif-display text-3xl flex items-center gap-2"><Compass className="size-7 text-[var(--accent)]" /> Explore Inspirations</h1>
            <p className="text-xs text-[var(--text-muted)]">Proven creative workflows, video formats, 3D showcases, and interactive apps ready to launch in one click.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <button key={c} onClick={() => setCat(c)} className={`studio-btn !py-1 !text-xs ${cat === c ? "studio-btn-primary" : "studio-btn-outline"}`}>{c}</button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((item) => (
            <div key={item.id} className="studio-card overflow-hidden flex flex-col justify-between">
              <div>
                <div className={`flex h-36 flex-col justify-between bg-gradient-to-br ${item.accent} p-3 text-white`}>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium">{item.category}</span>
                    <span className="rounded bg-black/45 px-1.5 py-0.5 font-mono-code text-[10px]">{item.ratio} · {item.duration}</span>
                  </div>
                  <div className="text-base font-bold leading-tight drop-shadow">{item.title}</div>
                </div>
                <div className="p-3 space-y-2">
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">{item.summary}</p>
                  <div className="flex flex-wrap gap-1">
                    {item.skills.map((s) => (
                      <span key={s} className="rounded bg-[var(--secondary)] px-1.5 py-0.5 font-mono-code text-[10px] text-[var(--accent)]">${s}</span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="border-t p-2.5">
                <button onClick={() => onUsePrompt(item.prompt)} className="studio-btn studio-btn-primary w-full !py-1.5 !text-xs">
                  <Play className="size-3" /> Start This Production
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ActivityPage({ jobs, onRefresh }: { jobs: ActivityJob[]; onRefresh: () => void }) {
  const [filter, setFilter] = useState("all");
  const filtered = filter === "all" ? jobs : jobs.filter((j) => j.status === filter);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif-display text-3xl flex items-center gap-2"><Activity className="size-7 text-[var(--accent)]" /> Activity & Render Queue</h1>
            <p className="text-xs text-[var(--text-muted)]">Live monitor for Mini-Flow executions, FFmpeg timeline renders, Canvas generators, and scheduled routines.</p>
          </div>
          <div className="flex items-center gap-2">
            {(["all", "running", "completed", "failed"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`studio-btn capitalize !py-1 !text-xs ${filter === f ? "studio-btn-primary" : "studio-btn-outline"}`}>{f}</button>
            ))}
            <button onClick={async () => { await api.post("/api/activity/clear-finished", {}); onRefresh(); }} className="studio-btn studio-btn-ghost !text-xs">
              Clear Finished
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {filtered.length === 0 && <div className="studio-card p-10 text-center text-xs text-[var(--text-muted)]">No background jobs recorded yet. Run a Mini-Flow, Canvas Generator, or Video Export to track it live here.</div>}
          {filtered.map((j) => (
            <div key={j.id} className="studio-card p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold">{j.title}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{j.kind} · {j.detail}</div>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold capitalize ${
                  j.status === "completed" ? "bg-emerald-500/15 text-emerald-400" : j.status === "failed" ? "bg-rose-500/15 text-rose-400" : "bg-sky-500/15 text-sky-400"
                }`}>
                  {j.status} · {j.progress}%
                </span>
              </div>
              <div className="relative h-1.5 overflow-hidden rounded-full bg-[var(--secondary)]">
                <div className={`h-full rounded-full bg-[var(--accent)] transition-all ${j.status === "running" ? "progress-sheen" : ""}`} style={{ width: `${j.progress}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function RoutinesPage({ projects, onNotify }: { projects: Project[]; onNotify: (msg: string) => void }) {
  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [scheduleLabel, setScheduleLabel] = useState("Every day at 9:00 AM");
  const [cronExpr, setCronExpr] = useState("0 9 * * *");

  const load = async () => {
    const res = await api.get<{ routines: RoutineRecord[] }>("/api/routines");
    setRoutines(res.routines);
  };
  useEffect(() => { void load(); }, []);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-serif-display text-3xl flex items-center gap-2"><Clock className="size-7 text-[var(--accent)]" /> Routines</h1>
            <p className="text-xs text-[var(--text-muted)]">Recurring scheduled AI agent runs for audits, daily content batches, and asset monitoring.</p>
          </div>
          <button onClick={() => setCreating((c) => !c)} className="studio-btn studio-btn-primary"><Plus className="size-4" /> New Routine</button>
        </div>

        {creating && (
          <div className="studio-card p-4 space-y-3 text-xs">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Routine Title" className="studio-input w-full" />
            <textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Prompt instructions to run automatically…" className="studio-input w-full" />
            <div className="grid gap-2 sm:grid-cols-2">
              <input value={scheduleLabel} onChange={(e) => setScheduleLabel(e.target.value)} placeholder="Schedule description" className="studio-input" />
              <input value={cronExpr} onChange={(e) => setCronExpr(e.target.value)} placeholder="Cron (e.g. 0 9 * * *)" className="studio-input font-mono-code" />
            </div>
            <button
              onClick={async () => {
                if (!title.trim()) return;
                await api.post("/api/routines", { project_id: projects[0]?.id, title, prompt, schedule_label: scheduleLabel, cron_expr: cronExpr });
                setTitle(""); setPrompt(""); setCreating(false);
                onNotify("Scheduled routine created");
                void load();
              }}
              className="studio-btn studio-btn-primary"
            >
              Save Routine
            </button>
          </div>
        )}

        <div className="space-y-3">
          {routines.map((r) => {
            const runs = (() => { try { return JSON.parse(r.runs_json || "[]") as Array<{ id: string; ran_at: string; summary: string }>; } catch { return []; } })();
            return (
              <div key={r.id} className="studio-card p-4 text-xs space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold">{r.title}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{r.schedule_label} · <code className="font-mono-code">{r.cron_expr}</code> · {r.model}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={async () => { await api.patch(`/api/routines/${r.id}`, { enabled: !r.enabled }); void load(); }}
                      className={`studio-btn !py-1 !text-[11px] ${r.enabled ? "studio-btn-primary" : "studio-btn-outline"}`}
                    >
                      {r.enabled ? "Enabled" : "Paused"}
                    </button>
                    <button
                      onClick={async () => { await api.post(`/api/routines/${r.id}/run`, {}); onNotify(`Ran routine "${r.title}"`); void load(); }}
                      className="studio-btn studio-btn-outline !py-1 !text-[11px]"
                    >
                      <Play className="size-3" /> Run Now
                    </button>
                    <button onClick={async () => { await api.del(`/api/routines/${r.id}`); void load(); }} className="studio-btn studio-btn-ghost !p-1 text-rose-400">
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-[var(--text-muted)]">{r.prompt}</p>
                {runs.length > 0 && (
                  <div className="rounded-lg bg-[var(--surface-raised)] p-2 text-[11px] text-[var(--text-muted)]">
                    Last run: <span className="text-emerald-400 font-medium">{runs[0].summary}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SkillsPage({
  skills,
  onReload,
  onUseSkill,
  onNotify,
}: {
  skills: SkillRecord[];
  onReload: () => void;
  onUseSkill: (name: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [selected, setSelected] = useState<SkillRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");

  const categories = ["All", ...Array.from(new Set(skills.map((s) => s.category)))];
  const filtered = skills.filter((s) => (cat === "All" || s.category === cat) && (!query.trim() || s.name.toLowerCase().includes(query.toLowerCase()) || s.description.toLowerCase().includes(query.toLowerCase())));

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-5xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-serif-display text-3xl flex items-center gap-2"><Zap className="size-7 text-[var(--accent)]" /> Creative & Agent Skills ({skills.length})</h1>
              <p className="text-xs text-[var(--text-muted)]">All 66 Voyager creative skills + your custom workflow skills. Invoke any skill in chat using <code className="font-mono-code">$skill-name</code>.</p>
            </div>
            <button onClick={() => setCreating((c) => !c)} className="studio-btn studio-btn-primary"><Plus className="size-4" /> Create Custom Skill</button>
          </div>

          {creating && (
            <div className="studio-card p-4 space-y-2.5 text-xs">
              <div className="font-semibold">New Custom Skill (Phase 2 Workflow Ready)</div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="skill-slug (e.g. my-ad-template)" className="studio-input font-mono-code" />
                <input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Short description of when to use it" className="studio-input" />
              </div>
              <button
                onClick={async () => {
                  if (!newName.trim()) return;
                  await api.post("/api/skills", { name: newName, description: newDesc, category: "Custom" });
                  setNewName(""); setNewDesc(""); setCreating(false);
                  onNotify("Custom skill saved");
                  onReload();
                }}
                className="studio-btn studio-btn-primary"
              >
                Save Skill
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border bg-[var(--surface-raised)] px-2.5 py-1.5 w-64">
              <Search className="size-3.5 text-[var(--text-muted)]" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search 66 skills…" className="w-full bg-transparent text-xs outline-none" />
            </div>
            <div className="flex flex-wrap gap-1">
              {categories.map((c) => (
                <button key={c} onClick={() => setCat(c)} className={`studio-btn !py-1 !text-[11px] ${cat === c ? "studio-btn-primary" : "studio-btn-outline"}`}>{c}</button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((s) => (
              <div key={s.id} className="studio-card p-3.5 text-xs flex flex-col justify-between gap-2.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <button onClick={() => setSelected(s)} className="font-mono-code font-semibold text-[var(--accent)] hover:underline">${s.name}</button>
                    <input
                      type="checkbox"
                      checked={Boolean(s.enabled)}
                      onChange={async () => { await api.patch(`/api/skills/${s.id}`, { enabled: !s.enabled }); onReload(); }}
                      className="accent-[var(--accent)]"
                    />
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">{s.category} {s.bundled ? "· Bundled" : "· Custom"}</div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--text-muted)] line-clamp-2">{s.description}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => onUseSkill(s.name)} className="studio-btn studio-btn-outline flex-1 !py-1 !text-[11px]">Use in Chat</button>
                  <button onClick={() => setSelected(s)} className="studio-btn studio-btn-ghost !py-1 !text-[11px]">Edit SKILL.md</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {selected && (
        <div className="w-[400px] shrink-0 border-l bg-[var(--surface)] flex flex-col text-xs">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="font-mono-code font-semibold">${selected.name}/SKILL.md</span>
            <button onClick={() => setSelected(null)} className="studio-btn studio-btn-ghost !py-0.5">Close</button>
          </div>
          <textarea
            value={selected.content}
            onChange={(e) => setSelected({ ...selected, content: e.target.value })}
            className="flex-1 resize-none bg-[var(--code-bg)] p-3.5 font-mono-code text-[12px] text-[var(--code-fg)] outline-none"
          />
          <div className="flex items-center gap-2 border-t p-3">
            <button
              onClick={async () => {
                await api.patch(`/api/skills/${selected.id}`, { content: selected.content });
                onNotify(`Saved $${selected.name} instructions`);
                onReload();
              }}
              className="studio-btn studio-btn-primary flex-1"
            >
              <Save className="size-3.5" /> Save SKILL.md
            </button>
            <button
              onClick={() => {
                const blob = new Blob([selected.content], { type: "text/markdown" });
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = `${selected.name}-SKILL.md`;
                a.click();
              }}
              className="studio-btn studio-btn-outline"
            >
              <Download className="size-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function TechniquesPage({ techniques, onUsePrompt }: { techniques: TechniqueItem[]; onUsePrompt: (prompt: string) => void }) {
  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <div>
          <h1 className="font-serif-display text-3xl flex items-center gap-2"><Wand2 className="size-7 text-[var(--accent)]" /> Creative Techniques</h1>
          <p className="text-xs text-[var(--text-muted)]">Proven editing, review, and generation patterns built into Voyager & ArkOS.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {techniques.map((t) => (
            <div key={t.id} className="studio-card p-4 text-xs flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{t.title}</span>
                  <span className="rounded-full bg-[var(--accent)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">{t.badge}</span>
                </div>
                <div className="text-[10.5px] text-[var(--text-muted)] mt-0.5">{t.category}</div>
                <p className="mt-2 leading-relaxed text-[var(--text-muted)]">{t.description}</p>
              </div>
              <button onClick={() => onUsePrompt(t.prompt)} className="studio-btn studio-btn-outline w-full !py-1.5">
                Launch Technique in Composer
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PullRequestsPage({ activeProjectId, onOpenDiff }: { activeProjectId: string | null; onOpenDiff: () => void }) {
  const [git, setGit] = useState<{ isGitRepo: boolean; branch: string | null; files: Array<{ code: string; path: string }>; log: Array<{ hash: string; subject: string; author: string; relative: string }> } | null>(null);
  useEffect(() => {
    if (!activeProjectId) return;
    void api.get<typeof git>(`/api/projects/${activeProjectId}/git/status`).then(setGit).catch(() => {});
  }, [activeProjectId]);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-serif-display text-3xl flex items-center gap-2"><GitPullRequest className="size-7 text-[var(--accent)]" /> Pull Requests & Branches</h1>
            <p className="text-xs text-[var(--text-muted)]">Inspect active branch changes, review commits, and open unified diffs.</p>
          </div>
          <button onClick={onOpenDiff} className="studio-btn studio-btn-primary"><GitBranch className="size-3.5" /> Open Diff Dock</button>
        </div>

        <div className="studio-card p-5 text-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Active Branch: <code className="font-mono-code text-[var(--accent)]">{git?.branch || "Not a Git repo yet"}</code></span>
            <span className="text-[var(--text-muted)]">{git?.files.length || 0} uncommitted changes</span>
          </div>
          {git?.log && git.log.length > 0 ? (
            <div className="space-y-1.5">
              {git.log.map((c) => (
                <div key={c.hash} className="flex items-center justify-between rounded-lg border bg-[var(--surface-raised)] px-3 py-2">
                  <span><code className="font-mono-code text-[var(--accent)] mr-2">{c.hash}</code>{c.subject}</span>
                  <span className="text-[var(--text-muted)]">{c.author} · {c.relative}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[var(--text-muted)]">Open the Diff dock to initialize Git or link a GitHub/GitLab remote via `gh` CLI.</div>
          )}
        </div>
      </div>
    </div>
  );
}

export function UsagePage() {
  const [data, setData] = useState<{ totalCalls: number; totalCost: number; totalInput: number; totalOutput: number; byModel: Record<string, { calls: number; input: number; output: number; cost: number; modality: string }> } | null>(null);
  useEffect(() => {
    void api.get<typeof data>("/api/usage").then(setData);
  }, []);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div>
          <h1 className="font-serif-display text-3xl flex items-center gap-2"><BarChart3 className="size-7 text-[var(--accent)]" /> Usage & Spend Monitor</h1>
          <p className="text-xs text-[var(--text-muted)]">100% locally tracked token and media-generation estimates inside your isolated ArkOS database.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            { label: "Total Calls", value: data?.totalCalls ?? 0 },
            { label: "Input Tokens", value: (data?.totalInput ?? 0).toLocaleString() },
            { label: "Output Tokens", value: (data?.totalOutput ?? 0).toLocaleString() },
            { label: "Est. Spend", value: `$${(data?.totalCost ?? 0).toFixed(4)}` },
          ].map((c) => (
            <div key={c.label} className="studio-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">{c.label}</div>
              <div className="mt-1 font-mono-code text-xl font-bold">{c.value}</div>
            </div>
          ))}
        </div>

        <div className="studio-card p-4 text-xs space-y-2">
          <div className="font-semibold">Breakdown by Model</div>
          {Object.entries(data?.byModel || {}).map(([model, st]) => (
            <div key={model} className="flex items-center justify-between rounded-lg bg-[var(--surface-raised)] px-3 py-2">
              <span className="font-mono-code font-medium">{model} <span className="text-[var(--text-muted)]">({st.modality})</span></span>
              <span className="font-mono-code">{st.calls} calls · ${(st.cost).toFixed(4)}</span>
            </div>
          ))}
          {Object.keys(data?.byModel || {}).length === 0 && <div className="text-[var(--text-muted)] py-4">Send a chat message or run the Model Playground to log usage metrics.</div>}
        </div>
      </div>
    </div>
  );
}
