import { useState } from "react";
import { Palette, Save, X, Download } from "lucide-react";
import { applyThemeToDocument, BUILTIN_THEME_LIST, resolveThemeColors } from "../themes";
import { api } from "../api";

interface ThemeEditorModalProps {
  open: boolean;
  onClose: () => void;
  themeId: string;
  appearance: "light" | "dark" | "system";
  onSelectTheme: (themeId: string, appearance: "light" | "dark" | "system") => void;
  onNotify: (msg: string) => void;
}

const EDITABLE_KEYS = [
  { key: "canvas", label: "Canvas Background" },
  { key: "sidebar", label: "Sidebar Surface" },
  { key: "surface", label: "Card Surface" },
  { key: "accent", label: "Primary Accent" },
  { key: "text", label: "Primary Text" },
  { key: "border", label: "Border Hairline" },
];

export function ThemeEditorModal({ open, onClose, themeId, appearance, onSelectTheme, onNotify }: ThemeEditorModalProps) {
  const resolved = resolveThemeColors(themeId, appearance);
  const [draftName, setDraftName] = useState("My Custom Studio Theme");
  const [overrides, setOverrides] = useState<Record<string, string>>({});

  if (!open) return null;

  const currentColors = { ...resolved.colors, ...overrides };

  const updateColor = (k: string, val: string) => {
    const next = { ...overrides, [k]: val };
    setOverrides(next);
    applyThemeToDocument(themeId, appearance, [], next);
  };

  const saveCustom = async () => {
    const id = `custom-${draftName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "theme"}`;
    await api.post("/api/themes", {
      id,
      label: draftName,
      appearance: resolved.effectiveAppearance,
      colors: currentColors,
    });
    onNotify(`Saved custom theme "${draftName}"`);
  };

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-end bg-black/40 backdrop-blur-xs">
      <div onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-md flex-col border-l bg-[var(--surface-overlay)] shadow-2xl">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Palette className="size-4 text-[var(--accent)]" /> Live Theme Editor (9 Voyager Themes)
          </div>
          <button onClick={onClose} className="studio-btn studio-btn-ghost !p-1">
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          <div>
            <div className="mb-2 text-xs font-semibold text-[var(--text-muted)]">Appearance</div>
            <div className="grid grid-cols-3 gap-2">
              {(["light", "dark", "system"] as const).map((a) => (
                <button
                  key={a}
                  onClick={() => {
                    setOverrides({});
                    onSelectTheme(themeId, a);
                  }}
                  className={`studio-btn capitalize ${appearance === a ? "studio-btn-primary" : "studio-btn-outline"}`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold text-[var(--text-muted)]">Voyager OKLCH Presets</div>
            <div className="grid grid-cols-3 gap-2">
              {BUILTIN_THEME_LIST.map((t) => {
                const sw = resolveThemeColors(t.id, appearance).colors;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      setOverrides({});
                      onSelectTheme(t.id, appearance);
                    }}
                    className={`rounded-xl border p-2 text-left transition ${
                      themeId === t.id ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/30" : "hover:bg-[var(--secondary)]"
                    }`}
                  >
                    <div className="mb-1.5 flex gap-1">
                      <span className="h-4 flex-1 rounded" style={{ background: sw.canvas }} />
                      <span className="h-4 flex-1 rounded" style={{ background: sw.sidebar }} />
                      <span className="h-4 w-4 rounded" style={{ background: sw.accent }} />
                    </div>
                    <div className="truncate text-[11px] font-medium">{t.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold text-[var(--text-muted)]">Live Token Overrides (OKLCH / Hex)</div>
            <div className="space-y-2.5">
              {EDITABLE_KEYS.map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-2">
                  <span className="text-xs">{item.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="size-5 rounded border" style={{ background: currentColors[item.key] }} />
                    <input
                      value={currentColors[item.key] || ""}
                      onChange={(e) => updateColor(item.key, e.target.value)}
                      className="studio-input w-44 !py-1 font-mono-code !text-[11px]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t pt-4 space-y-2">
            <div className="text-xs font-semibold text-[var(--text-muted)]">Save Custom Preset</div>
            <input value={draftName} onChange={(e) => setDraftName(e.target.value)} className="studio-input w-full" />
            <div className="flex gap-2">
              <button onClick={() => void saveCustom()} className="studio-btn studio-btn-primary flex-1">
                <Save className="size-3.5" /> Save Theme
              </button>
              <button
                onClick={() => {
                  const blob = new Blob([JSON.stringify({ label: draftName, colors: currentColors }, null, 2)], { type: "application/json" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = `${draftName.toLowerCase().replace(/\s+/g, "-")}.json`;
                  a.click();
                }}
                className="studio-btn studio-btn-outline"
              >
                <Download className="size-3.5" /> Export
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
