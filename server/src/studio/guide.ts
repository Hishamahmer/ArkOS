// STUDIO.md: the procedure an agent follows in one production. Written again before every turn, so an older production gets today's version.
import fs from "node:fs";
import path from "node:path";
import { STUDIO_DIR, studioConfig } from "./toolchain.js";

type Production = {
  recipe?: string; template?: string; sources?: string[]; outputs?: string[]; inputs?: string[]; references?: string[]; steps?: string[]; review?: string[]; projectSources?: string[];
  settings?: { ratio?: string; shape?: string; brand?: string; detail?: string; kit?: Record<string, unknown> | null };
};
const guideText = (name: string): string => { try { return fs.readFileSync(path.join(STUDIO_DIR, "guides", name + ".md"), "utf8").trim(); } catch { return ""; } };
const MOVIE = /\.(mp4|mov|m4v|webm|mkv|avi)$/i;
const SHAPES: Record<string, number[]> = { "9:16": [1080, 1920], "4:5": [1080, 1350], "1:1": [1080, 1080], "16:9": [1920, 1080] };
const readOrder = (dir: string): Production | null => { try { return JSON.parse(fs.readFileSync(path.join(dir, "production.json"), "utf8").replace(/^\uFEFF/, "")) as Production; } catch { return null; } };

/** The guides one production follows, in reading order: what holds for all, its look, what its material needs, and what this template is about. */
function guidesOf(p: Production): string[] {
  const own = studioConfig().recipes[p.recipe || ""] ?? {}, kind = path.extname(p.outputs?.[0] || ".mp4").slice(1);
  const names = [...(own.guides ?? (kind === "png" ? ["picture"] : kind === "md" ? ["research"] : ["all", "open"]))];
  if (names.includes("open") && !names.includes("footage") && (p.inputs ?? []).some(f => MOVIE.test(f) && !f.startsWith("reference-only."))) names.push("footage");
  return [...names, "templates/" + (p.recipe || "none")];
}
/** The frame a template makes by itself, and the ones it can also make. None for a style built for one shape, and for text. */
export function shapesOf(recipe: string, format: string): { own: string; choices: string[] } {
  const recipes = studioConfig().recipes, mine = recipes[recipe] ?? {}, size = (mine.size ?? recipes["*"]?.size ?? [1080, 1920]).join("x");
  const own = Object.keys(SHAPES).find(k => SHAPES[k].join("x") === size) ?? "9:16";
  return { own, choices: mine.fixed_size || format === "md" ? [] : Object.keys(SHAPES).filter(k => k !== own) };
}
/** What a reviewer looks for in this kind of film, the most particular first. */
export function reviewRules(dir: string): string[] {
  const p = readOrder(dir);
  return p ? guidesOf(p).reverse().map(name => guideText(name + ".review")).filter(Boolean) : [];
}

/** What whoever finds the idea has to know: how one is found, what the style allows, what this template is for. Null where there is none to find:
 *  a text, a still picture, a remake or an overlay (`"idea": false` in studio.json), and a film cut from the creator's own recording. */
export function conceptBrief(dir: string): { rules: string[]; facts: string[] } | null {
  const p = readOrder(dir), own = studioConfig().recipes[p?.recipe || ""] ?? {}, kind = path.extname(p?.outputs?.[0] || ".mp4");
  if (!p || own.idea === false || [".png", ".md"].includes(kind) || (p.inputs ?? []).some(f => MOVIE.test(f) && !f.startsWith("reference-only."))) return null;
  const names = guidesOf(p), style = [...names].reverse().map(name => guideText(name + ".concept")).find(Boolean), notes = guideText(names.at(-1)!), limits = own.seconds ?? studioConfig().recipes["*"]?.seconds;
  if (!style) return null;
  return {
    rules: [guideText("concept"), "# The style\n\n" + style, notes ? "# What this kind of film is for\n\nNotes for its maker. What they say about the viewer, the truth and the brand holds for you too. The order in them is a proven one, not a law.\n\n" + notes.replace(/^# .*\n+/, "") : ""].filter(Boolean),
    facts: [
      `- The frame: ${frameOf(p).join(" × ")}${limits ? `. It lasts between ${limits[0]} and ${limits[1]} seconds` : ""}.`,
      (p.inputs ?? []).some(f => f.startsWith("reference-only.")) ? "- The creator sent a film as the model for form and pace. The maker will study it. Its subject, words and pictures are not to be used." : "",
      p.settings?.kit ? "- The brand kit (empty fields are unknown: they stay out of the film): " + JSON.stringify(p.settings.kit).slice(0, 2500) : "- No brand kit. Don't make up a brand, a slogan or a web address.",
    ].filter(Boolean),
  };
}
function frameOf(p: Production): number[] {
  const recipes = studioConfig().recipes, own = recipes[p.recipe || ""] ?? {}, base = own.size ?? recipes["*"]?.size ?? [1080, 1920], ratio = p.settings?.ratio ?? "";
  return (own.fixed_size ? undefined : SHAPES[p.settings?.shape ?? ""]) ?? (own.fixed_size || ["", "9:16"].includes(ratio) ? base : SHAPES[ratio] ?? base);   // as size() in tools/common.py
}

export function writeGuide(dir: string): void {
  const p = readOrder(dir);
  if (!p) return;
  const recipes = studioConfig().recipes, own = recipes[p.recipe || ""] ?? {};
  const outputs = p.outputs ?? [], kind = path.extname(outputs[0] || ".mp4").slice(1);
  const names = guidesOf(p), notes = guideText(names.at(-1)!);
  const ratio = p.settings?.ratio ?? "", picked = own.fixed_size ? undefined : SHAPES[p.settings?.shape ?? ""], size = frameOf(p);
  const kit = p.settings?.kit, clip = (p.inputs ?? []).find(f => f.startsWith("reference-only.")), level = own.level ?? recipes["*"]?.level;
  const files = (p.inputs ?? []).filter(f => f !== clip);
  const shape = clip && p.recipe === "reference" && !picked && ["", "9:16"].includes(ratio) ? "in the original's own shape (./studio.cmd format says which one)" : size.join(" × ");
  const facts = [
    `- Output: ${outputs.length > 1 ? `${outputs.length} files, ${outputs[0]} to ${outputs.at(-1)}. Each has its own brief in jobs/, and its own folder: film/, film-002/, film-003/ …` : outputs[0]}${kind === "md" ? "" : `, ${shape}${own.fixed_size ? "" : ". The creator asks for another shape? Set it first: ./studio.cmd format 16:9, 4:5, 1:1 or 9:16"}`}${kind === "mp4" ? `${own.fps ? `, ${own.fps} frames a second` : ""}${own.seconds ? `. Usual length ${own.seconds[0]} to ${own.seconds[1]} s; a length the creator names comes first` : ""}` : ""}.`,
    p.references?.length ? `- Reference: ${p.references.join(", ")}.` : clip ? `- Reference: the creator's own clip, inputs/${clip}. Only its form may be used, never its pictures, words, sound or brand.`
      : kind === "mp4" && level && !own.builder && !own.base ? `- Reference: no film was supplied. The level to reach is that of "${level}", a finished film of this studio about something else: ./studio.cmd example ${level}` : "",
    files.length ? `- Supplied by the creator: ${files.map(f => "inputs/" + f).join(", ")}. Open every one.` : "- The creator supplied no files. That is normal: this page says what stands in for them.",
    p.projectSources?.length ? "- More of the creator's own material is in project/ (listed in production.json)." : "",
    kit ? "- The brand kit is in production.json › settings.kit: name, message, product, audience, proof, call to action, tone, colours. Fields that are empty are unknown: leave them out of the film." : "- No brand kit was chosen. Don't make up a brand, a slogan or a web address.",
  ];
  const text = [
    `# ${p.template || "Production"}: how to make it`,
    "Written by ArkOS for this production, and kept up to date. Changes you make here are lost.",
    "## This production", facts.filter(Boolean).join("\n"),
    ...names.map(guideText),
    !notes && p.steps?.length ? "## What this template is for\n\n" + p.steps.map(s => "- " + s).join("\n") : "",
    p.review?.length ? "Check before you stop:\n\n" + p.review.map(s => "- " + s).join("\n") : "",
  ];
  fs.writeFileSync(path.join(dir, "STUDIO.md"), text.filter(Boolean).join("\n\n") + "\n");
}
