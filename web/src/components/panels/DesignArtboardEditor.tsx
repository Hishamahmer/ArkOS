import { useState } from "react";
import { Circle, Download, Layers, Palette, Save, Square, Trash2, Type } from "lucide-react";

interface DesignLayer {
  id: string;
  type: "rect" | "circle" | "text";
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  radius?: number;
  opacity?: number;
  text?: string;
  fontSize?: number;
  fontWeight?: number;
}

interface VDesignDoc {
  version: number;
  title: string;
  width: number;
  height: number;
  background: string;
  layers: DesignLayer[];
}

export function DesignArtboardEditor({
  filePath,
  rawContent,
  brandColors,
  onSave,
}: {
  filePath: string;
  rawContent: string;
  brandColors: Array<{ name: string; hex: string }>;
  onSave: (content: string) => Promise<void>;
}) {
  const [doc, setDoc] = useState<VDesignDoc>(() => {
    try {
      return JSON.parse(rawContent) as VDesignDoc;
    } catch {
      return { version: 1, title: "Design Artboard", width: 1080, height: 1080, background: "#161124", layers: [] };
    }
  });
  const [selectedId, setSelectedId] = useState<string | null>(doc.layers[0]?.id || null);
  const selected = doc.layers.find((l) => l.id === selectedId) || null;

  const updateLayer = (patch: Partial<DesignLayer>) => {
    if (!selectedId) return;
    setDoc((p) => ({ ...p, layers: p.layers.map((l) => (l.id === selectedId ? { ...l, ...patch } : l)) }));
  };

  const addLayer = (type: DesignLayer["type"]) => {
    const id = `ly-${Date.now().toString(36)}`;
    const layer: DesignLayer =
      type === "text"
        ? { id, type: "text", name: "Text Layer", x: 180, y: 260, w: 680, h: 90, fill: "#ffffff", text: "NEW HEADLINE", fontSize: 64, fontWeight: 700, opacity: 1 }
        : { id, type, name: type === "circle" ? "Accent Orb" : "Shape Box", x: 240, y: 240, w: 280, h: 280, fill: brandColors[1]?.hex || "#e0a458", radius: 28, opacity: 0.9 };
    setDoc((p) => ({ ...p, layers: [...p.layers, layer] }));
    setSelectedId(id);
  };

  const exportSvg = () => {
    const svgEls = doc.layers
      .map((l) => {
        if (l.type === "rect") return `<rect x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" rx="${l.radius || 0}" fill="${l.fill}" opacity="${l.opacity ?? 1}" />`;
        if (l.type === "circle") return `<ellipse cx="${l.x + l.w / 2}" cy="${l.y + l.h / 2}" rx="${l.w / 2}" ry="${l.h / 2}" fill="${l.fill}" opacity="${l.opacity ?? 1}" />`;
        return `<text x="${l.x}" y="${l.y + (l.fontSize || 48)}" fill="${l.fill}" font-size="${l.fontSize || 48}" font-weight="${l.fontWeight || 700}" font-family="Inter,sans-serif">${l.text || ""}</text>`;
      })
      .join("\n");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}"><rect width="100%" height="100%" fill="${doc.background}"/>${svgEls}</svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${doc.title.toLowerCase().replace(/\s+/g, "-")}.svg`;
    a.click();
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--canvas)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-[var(--surface)] px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Palette className="size-4 text-[var(--accent)]" />
          <span className="font-semibold">{doc.title}</span>
          <span className="font-mono-code text-[10.5px] text-[var(--text-muted)]">{doc.width}×{doc.height}</span>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => addLayer("rect")} className="studio-btn studio-btn-outline !py-1 !text-[11px]"><Square className="size-3" /> Rect</button>
          <button onClick={() => addLayer("circle")} className="studio-btn studio-btn-outline !py-1 !text-[11px]"><Circle className="size-3" /> Circle</button>
          <button onClick={() => addLayer("text")} className="studio-btn studio-btn-outline !py-1 !text-[11px]"><Type className="size-3" /> Text</button>
          <button onClick={() => void onSave(JSON.stringify(doc, null, 2))} className="studio-btn studio-btn-outline !py-1 !text-[11px]"><Save className="size-3" /> Save</button>
          <button onClick={exportSvg} className="studio-btn studio-btn-primary !py-1 !text-[11px]"><Download className="size-3" /> SVG</button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Live Artboard Viewport */}
        <div className="flex flex-1 items-center justify-center overflow-auto bg-black/35 p-4">
          <svg
            viewBox={`0 0 ${doc.width} ${doc.height}`}
            className="max-h-[420px] max-w-full rounded-xl border border-white/15 shadow-2xl"
            style={{ background: doc.background }}
          >
            {doc.layers.map((l) => (
              <g key={l.id} onClick={() => setSelectedId(l.id)} className="cursor-pointer">
                {l.type === "rect" && <rect x={l.x} y={l.y} width={l.w} height={l.h} rx={l.radius || 0} fill={l.fill} opacity={l.opacity ?? 1} stroke={selectedId === l.id ? "#ffffff" : "none"} strokeWidth={6} />}
                {l.type === "circle" && <ellipse cx={l.x + l.w / 2} cy={l.y + l.h / 2} rx={l.w / 2} ry={l.h / 2} fill={l.fill} opacity={l.opacity ?? 1} stroke={selectedId === l.id ? "#ffffff" : "none"} strokeWidth={6} />}
                {l.type === "text" && (
                  <text x={l.x} y={l.y + (l.fontSize || 52)} fill={l.fill} fontSize={l.fontSize || 52} fontWeight={l.fontWeight || 700} fontFamily="Inter,sans-serif">
                    {l.text}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>

        {/* Layers + Brand Kit Inspector */}
        <div className="w-60 shrink-0 overflow-y-auto border-l bg-[var(--surface)] p-3 text-xs space-y-4">
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[var(--text-muted)]">
              <Layers className="size-3.5" /> Layers ({doc.layers.length})
            </div>
            <div className="space-y-1">
              {doc.layers.map((l) => (
                <button
                  key={l.id}
                  onClick={() => setSelectedId(l.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left ${
                    selectedId === l.id ? "bg-[var(--accent)]/20 text-[var(--text)] font-medium" : "hover:bg-[var(--secondary)]"
                  }`}
                >
                  <span className="truncate">{l.name}</span>
                  <span className="size-3 rounded-full border" style={{ background: l.fill }} />
                </button>
              ))}
            </div>
          </div>

          {selected && (
            <div className="border-t pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Properties</span>
                <button onClick={() => { setDoc((p) => ({ ...p, layers: p.layers.filter((l) => l.id !== selected.id) })); setSelectedId(null); }} className="text-rose-400">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
              <input value={selected.name} onChange={(e) => updateLayer({ name: e.target.value })} className="studio-input w-full !py-1 !text-xs" />
              {selected.type === "text" && (
                <input value={selected.text || ""} onChange={(e) => updateLayer({ text: e.target.value })} className="studio-input w-full !py-1 !text-xs" />
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <label>X <input type="number" value={selected.x} onChange={(e) => updateLayer({ x: Number(e.target.value) })} className="studio-input w-full !py-1 !text-xs" /></label>
                <label>Y <input type="number" value={selected.y} onChange={(e) => updateLayer({ y: Number(e.target.value) })} className="studio-input w-full !py-1 !text-xs" /></label>
                <label>W <input type="number" value={selected.w} onChange={(e) => updateLayer({ w: Number(e.target.value) })} className="studio-input w-full !py-1 !text-xs" /></label>
                <label>H <input type="number" value={selected.h} onChange={(e) => updateLayer({ h: Number(e.target.value) })} className="studio-input w-full !py-1 !text-xs" /></label>
              </div>
              <label className="flex items-center justify-between">
                Fill <input type="color" value={selected.fill} onChange={(e) => updateLayer({ fill: e.target.value })} className="h-6 w-12 rounded border bg-transparent" />
              </label>

              {brandColors.length > 0 && (
                <div>
                  <div className="mb-1 text-[10.5px] text-[var(--text-muted)]">Apply Brand Kit Swatch</div>
                  <div className="flex flex-wrap gap-1.5">
                    {brandColors.map((sw) => (
                      <button key={sw.hex} title={sw.name} onClick={() => updateLayer({ fill: sw.hex })} className="size-6 rounded-full border border-white/25" style={{ background: sw.hex }} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="border-t pt-3">
            <div className="text-[10.5px] text-[var(--text-muted)] mb-1">File</div>
            <div className="truncate font-mono-code text-[10.5px]">{filePath}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
