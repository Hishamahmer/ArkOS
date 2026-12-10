import { useEffect, useRef, useState } from "react";
import { Check, MessageSquare, Pencil, Plus, RotateCcw, Save, Sparkles, StickyNote, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import type { CanvasBoard } from "../../types";
import { api } from "../../api";

interface CanvasNode {
  id: string;
  type: "note" | "card" | "generator";
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  body?: string;
  color?: string;
  kept?: boolean;
  modality?: "image" | "video" | "voice";
  model?: string;
  prompt?: string;
  status?: string;
  outputUrl?: string | null;
}

interface CanvasDoc {
  viewport: { x: number; y: number; zoom: number };
  nodes: CanvasNode[];
  strokes: Array<{ id: string; color: string; points: Array<[number, number]> }>;
  comments: Array<{ id: string; x: number; y: number; author: string; text: string; resolved: boolean }>;
}

export function CanvasBoardPanel({ projectId, onNotify }: { projectId: string | null; onNotify: (msg: string) => void }) {
  const [boards, setBoards] = useState<CanvasBoard[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [doc, setDoc] = useState<CanvasDoc>({ viewport: { x: 0, y: 0, zoom: 1 }, nodes: [], strokes: [], comments: [] });
  const [history, setHistory] = useState<CanvasDoc[]>([]);
  const [tool, setTool] = useState<"select" | "sketch" | "comment">("select");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [drawingStroke, setDrawingStroke] = useState<Array<[number, number]> | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);

  const loadBoards = async () => {
    const res = await api.get<{ canvases: CanvasBoard[] }>(projectId ? `/api/canvases?projectId=${projectId}` : "/api/canvases");
    setBoards(res.canvases);
    if (res.canvases.length > 0 && !activeId) {
      const first = res.canvases[0];
      setActiveId(first.id);
      try {
        setDoc(JSON.parse(first.document_json) as CanvasDoc);
      } catch {}
    }
  };

  useEffect(() => {
    void loadBoards();
  }, [projectId]);

  const selectBoard = (b: CanvasBoard) => {
    setActiveId(b.id);
    setHistory([]);
    try {
      setDoc(JSON.parse(b.document_json) as CanvasDoc);
    } catch {
      setDoc({ viewport: { x: 0, y: 0, zoom: 1 }, nodes: [], strokes: [], comments: [] });
    }
  };

  const pushDoc = (next: CanvasDoc) => {
    setHistory((h) => [...h.slice(-19), doc]);
    setDoc(next);
  };

  const undo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setDoc(prev);
  };

  const saveBoard = async (customDoc?: CanvasDoc) => {
    if (!activeId) return;
    await api.put(`/api/canvases/${activeId}`, { document: customDoc || doc });
    onNotify("Canvas board saved (.vcanvas)");
    void loadBoards();
  };

  const createBoard = async () => {
    const res = await api.post<{ canvas: CanvasBoard }>("/api/canvases", {
      project_id: projectId,
      title: `Board ${boards.length + 1}`,
    });
    setBoards((p) => [res.canvas, ...p]);
    selectBoard(res.canvas);
  };

  const addNode = (type: CanvasNode["type"]) => {
    const id = `n-${Date.now().toString(36)}`;
    const offset = (doc.nodes.length % 5) * 32;
    const node: CanvasNode =
      type === "generator"
        ? { id, type: "generator", x: 120 + offset, y: 90 + offset, w: 300, h: 230, title: "AI Generator Card", modality: "image", model: "nano-banana-2.1", prompt: "Cinematic studio shot, warm solar rim light", status: "idle", outputUrl: null }
        : { id, type, x: 80 + offset, y: 80 + offset, w: 250, h: 155, title: type === "note" ? "Creative Note" : "Shot Card", body: "Double-click or edit directly…", color: type === "note" ? "#3b1d7a" : "#1e3a5f", kept: false };
    pushDoc({ ...doc, nodes: [...doc.nodes, node] });
  };

  const runGeneratorNode = async (node: CanvasNode) => {
    if (!activeId) return;
    const runningNodes = doc.nodes.map((n) => (n.id === node.id ? { ...n, status: "running" } : n));
    setDoc({ ...doc, nodes: runningNodes });
    try {
      const res = await api.post<{ result: { url: string } }>(`/api/canvases/${activeId}/generate`, {
        modality: node.modality || "image",
        model: node.model || "nano-banana-2.1",
        prompt: node.prompt || node.title,
        project_id: projectId,
      });
      const updated: CanvasDoc = {
        ...doc,
        nodes: doc.nodes.map((n) => (n.id === node.id ? { ...n, status: "done", outputUrl: res.result.url } : n)),
      };
      setDoc(updated);
      await saveBoard(updated);
    } catch {
      setDoc({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? { ...n, status: "error" } : n)) });
    }
  };

  const handleBoardMouseDown = (e: React.MouseEvent) => {
    if (!boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / doc.viewport.zoom;
    const y = (e.clientY - rect.top) / doc.viewport.zoom;
    if (tool === "sketch") {
      setDrawingStroke([[x, y]]);
    } else if (tool === "comment") {
      const text = window.prompt("Pin comment on canvas:");
      if (text) {
        pushDoc({
          ...doc,
          comments: [...doc.comments, { id: `c-${Date.now()}`, x, y, author: "You", text, resolved: false }],
        });
      }
      setTool("select");
    }
  };

  const handleBoardMouseMove = (e: React.MouseEvent) => {
    if (!boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / doc.viewport.zoom;
    const y = (e.clientY - rect.top) / doc.viewport.zoom;
    if (draggingId) {
      setDoc((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === draggingId ? { ...n, x: Math.max(0, x - dragOffset.x), y: Math.max(0, y - dragOffset.y) } : n)),
      }));
    } else if (drawingStroke) {
      setDrawingStroke((pts) => (pts ? [...pts, [x, y]] : null));
    }
  };

  const handleBoardMouseUp = () => {
    setDraggingId(null);
    if (drawingStroke && drawingStroke.length > 2) {
      pushDoc({
        ...doc,
        strokes: [...doc.strokes, { id: `s-${Date.now()}`, color: "#e0a458", points: drawingStroke }],
      });
    }
    setDrawingStroke(null);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-[var(--surface)] px-3 py-2 text-xs">
        <div className="flex items-center gap-1.5">
          <select
            value={activeId || ""}
            onChange={(e) => {
              const b = boards.find((x) => x.id === e.target.value);
              if (b) selectBoard(b);
            }}
            className="studio-input !py-1 !text-xs max-w-[160px]"
          >
            {boards.map((b) => (
              <option key={b.id} value={b.id}>{b.title}</option>
            ))}
          </select>
          <button onClick={() => void createBoard()} title="New board" className="studio-btn studio-btn-outline !p-1.5">
            <Plus className="size-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button onClick={() => addNode("note")} className="studio-btn studio-btn-outline !py-1 !text-[11px]">
            <StickyNote className="size-3" /> Note
          </button>
          <button onClick={() => addNode("generator")} className="studio-btn studio-btn-primary !py-1 !text-[11px]">
            <Sparkles className="size-3" /> Generator Card
          </button>
          <button onClick={() => setTool(tool === "sketch" ? "select" : "sketch")} className={`studio-btn !py-1 !text-[11px] ${tool === "sketch" ? "studio-btn-primary" : "studio-btn-outline"}`}>
            <Pencil className="size-3" /> Sketch
          </button>
          <button onClick={() => setTool(tool === "comment" ? "select" : "comment")} className={`studio-btn !py-1 !text-[11px] ${tool === "comment" ? "studio-btn-primary" : "studio-btn-outline"}`}>
            <MessageSquare className="size-3" /> Pin
          </button>
          <button onClick={undo} disabled={history.length === 0} title="Undo" className="studio-btn studio-btn-ghost !p-1.5 disabled:opacity-30">
            <RotateCcw className="size-3.5" />
          </button>
          <button onClick={() => setDoc((d) => ({ ...d, viewport: { ...d.viewport, zoom: Math.max(0.5, +(d.viewport.zoom - 0.1).toFixed(2)) } }))} className="studio-btn studio-btn-ghost !p-1">
            <ZoomOut className="size-3.5" />
          </button>
          <span className="font-mono-code text-[11px] text-[var(--text-muted)]">{Math.round(doc.viewport.zoom * 100)}%</span>
          <button onClick={() => setDoc((d) => ({ ...d, viewport: { ...d.viewport, zoom: Math.min(1.6, +(d.viewport.zoom + 0.1).toFixed(2)) } }))} className="studio-btn studio-btn-ghost !p-1">
            <ZoomIn className="size-3.5" />
          </button>
          <button onClick={() => void saveBoard()} className="studio-btn studio-btn-outline !py-1 !text-[11px]">
            <Save className="size-3" /> Save
          </button>
        </div>
      </div>

      {/* Infinite Spatial Surface */}
      <div
        ref={boardRef}
        onMouseDown={handleBoardMouseDown}
        onMouseMove={handleBoardMouseMove}
        onMouseUp={handleBoardMouseUp}
        className={`relative flex-1 overflow-auto bg-[var(--canvas)] ${tool === "sketch" ? "cursor-crosshair" : tool === "comment" ? "cursor-cell" : ""}`}
        style={{
          backgroundImage: "radial-gradient(color-mix(in srgb, var(--text-muted) 22%, transparent) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
        }}
      >
        <div
          className="relative min-h-[900px] min-w-[1100px] origin-top-left"
          style={{ transform: `scale(${doc.viewport.zoom})` }}
        >
          {/* SVG Sketch Layer */}
          <svg className="pointer-events-none absolute inset-0 h-full w-full">
            {doc.strokes.map((st) => (
              <polyline key={st.id} fill="none" stroke={st.color} strokeWidth={2.5} strokeLinecap="round" points={st.points.map((p) => p.join(",")).join(" ")} />
            ))}
            {drawingStroke && (
              <polyline fill="none" stroke="#e0a458" strokeWidth={2.5} strokeLinecap="round" points={drawingStroke.map((p) => p.join(",")).join(" ")} />
            )}
          </svg>

          {/* Nodes */}
          {doc.nodes.map((node) => (
            <div
              key={node.id}
              style={{ left: node.x, top: node.y, width: node.w }}
              className="absolute rounded-2xl border bg-[var(--surface)] shadow-xl overflow-hidden"
            >
              <div
                onMouseDown={(e) => {
                  if (tool !== "select") return;
                  e.stopPropagation();
                  const rect = boardRef.current!.getBoundingClientRect();
                  const mx = (e.clientX - rect.left) / doc.viewport.zoom;
                  const my = (e.clientY - rect.top) / doc.viewport.zoom;
                  setDragOffset({ x: mx - node.x, y: my - node.y });
                  setDraggingId(node.id);
                }}
                className="flex cursor-grab items-center justify-between px-3 py-2 text-xs font-semibold text-white"
                style={{ background: node.color || "var(--accent)" }}
              >
                <span className="truncate">{node.title}</span>
                <div className="flex items-center gap-1">
                  <button
                    title="Mark Keep Take"
                    onClick={() => pushDoc({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? { ...n, kept: !n.kept } : n)) })}
                    className={`rounded p-0.5 ${node.kept ? "bg-emerald-500 text-white" : "bg-black/25 text-white/70 hover:text-white"}`}
                  >
                    <Check className="size-3" />
                  </button>
                  <button
                    title="Delete card"
                    onClick={() => pushDoc({ ...doc, nodes: doc.nodes.filter((n) => n.id !== node.id) })}
                    className="rounded bg-black/25 p-0.5 text-white/70 hover:text-rose-300"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              </div>

              {node.type === "generator" ? (
                <div className="p-3 space-y-2 text-xs">
                  <div className="flex gap-1.5">
                    <select
                      value={node.modality || "image"}
                      onChange={(e) => setDoc({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? { ...n, modality: e.target.value as "image" | "video" | "voice" } : n)) })}
                      className="studio-input !py-1 !text-[11px]"
                    >
                      <option value="image">Image</option>
                      <option value="video">Video</option>
                      <option value="voice">Voice</option>
                    </select>
                    <button
                      onClick={() => void runGeneratorNode(node)}
                      disabled={node.status === "running"}
                      className="studio-btn studio-btn-primary flex-1 !py-1 !text-[11px]"
                    >
                      <Sparkles className="size-3" /> {node.status === "running" ? "Generating…" : "Generate"}
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={node.prompt || ""}
                    onChange={(e) => setDoc({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? { ...n, prompt: e.target.value } : n)) })}
                    className="studio-input w-full resize-none !text-[11.5px]"
                  />
                  {node.outputUrl && (
                    <div className="overflow-hidden rounded-lg border bg-black/20">
                      {node.modality === "video" ? (
                        <video src={node.outputUrl} controls className="max-h-40 w-full" />
                      ) : node.modality === "voice" ? (
                        <audio src={node.outputUrl} controls className="w-full p-1" />
                      ) : (
                        <img src={node.outputUrl} alt={node.title} className="max-h-44 w-full object-cover" />
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3">
                  <textarea
                    rows={3}
                    value={node.body || ""}
                    onChange={(e) => setDoc({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? { ...n, body: e.target.value } : n)) })}
                    className="w-full resize-none bg-transparent text-xs leading-relaxed text-[var(--text)] outline-none"
                  />
                </div>
              )}
            </div>
          ))}

          {/* Spatial Comment Pins */}
          {doc.comments.map((cm) => (
            <div key={cm.id} style={{ left: cm.x, top: cm.y }} className="absolute z-20 max-w-[200px] rounded-xl border border-amber-400/50 bg-[var(--surface-overlay)] px-2.5 py-1.5 text-[11px] shadow-lg">
              <div className="flex items-center justify-between gap-2 font-semibold text-amber-400">
                <span>{cm.author}</span>
                <button onClick={() => pushDoc({ ...doc, comments: doc.comments.filter((c) => c.id !== cm.id) })} className="text-[var(--text-muted)] hover:text-rose-400">×</button>
              </div>
              <div className="mt-0.5">{cm.text}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
