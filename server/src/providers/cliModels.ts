import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type CliModelOption = {
  id: string;
  name: string;
  levels: string[];
  defaultLevel?: string;
  variants?: Record<string, string>;
};
const order = ["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra", "persistent"];
const standard = ["low", "medium", "high"];
const validId = /^[a-z0-9][a-z0-9._-]{0,95}$/i;
const sorted = (items: string[]) => order.filter(level => items.includes(level));

// agy models prints one tab-separated ID and label per *variant*, not per model.
// Keep the exact ID, including exceptional entries such as Orchestrator (Neon).
export function parseAgyModels(output: string): CliModelOption[] {
  const result = new Map<string, CliModelOption>();
  for (const line of output.split(/\r?\n/)) {
    const [slug, title] = line.trim().split(/\s{2,}|\t+/);
    if (!slug || !title || !validId.test(slug) || !/^(gemini|claude)-/.test(slug)) continue;
    const suffix = slug.match(/-(low|medium|high|xhigh|max)$/)?.[1];
    const id = suffix ? slug.slice(0, -suffix.length - 1) : slug;
    const name = title.replace(/\s+\((low|medium|high|xhigh|max)\)$/i, "").trim();
    const model = result.get(id) ?? { id, name, levels: [], variants: {} } as CliModelOption;
    if (suffix) {
      model.variants![suffix] = slug;
      model.levels = sorted(Object.keys(model.variants!));
    }
    result.set(id, model);
  }
  return [...result.values()];
}

/** Codex's own list, from its cache file or as "codex debug models" prints it. Empty when there is none. */
export function parseCodexModels(text: string): CliModelOption[] {
  try {
    const json = JSON.parse(text.slice(Math.max(0, text.indexOf("{")))) as {models: Array<{
      slug: string; display_name: string; visibility: string; default_reasoning_level?: string;
      supported_reasoning_levels?: {effort: string}[];
    }>};
    return json.models.filter(m => m.visibility === "list" && validId.test(m.slug)).map(m => ({
      id: m.slug, name: m.display_name || m.slug, defaultLevel: m.default_reasoning_level,
      levels: sorted((m.supported_reasoning_levels || []).map(r => r.effort)),
    }));
  } catch { return []; }
}

export function codexModels(home?: string): CliModelOption[] {
  // Use the CLI profile's cache, not Codex desktop's separate model list.
  try {
    const file = path.join(home || process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), "models_cache.json");
    const models = parseCodexModels(fs.readFileSync(file, "utf8"));
    if (models.length) return models;
  } catch { /* Fresh CLI profiles may not have a cache yet. */ }
  return [{id: "codex-default", name: "Codex default", levels: []}];
}
/** Codex has not said yet which models it has. */
export const unnamed = (options?: CliModelOption[]) => !options?.some(o => o.id !== "codex-default");

export function claudeModels(): CliModelOption[] {
  const catalog = JSON.parse(fs.readFileSync(new URL("../extractedModels.json", import.meta.url), "utf8")) as {id: string; name: string}[];
  return catalog.filter(m => /^claude-(opus|sonnet|haiku|fable)-/.test(m.id)).map(({id, name}) => {
    const full = /^claude-(?:fable-|(?:opus|sonnet|haiku)-5(?:-|$)|opus-4-[78])/.test(id);
    const levels = full ? [...standard, "xhigh", "max"]
      : /^claude-(opus|sonnet)-4-6/.test(id) ? [...standard, "max"]
      : id.startsWith("claude-opus-4-5") ? standard : [];
    return {id, name, levels};
  });
}

export function checkedLevel(model: CliModelOption, effort: string): string | undefined {
  if (!model.levels.length) return undefined; // nothing to choose from: the assistant uses its own setting
  if (!model.levels.includes(effort)) {
    throw new Error("Choose an available reasoning level for " + model.name + " (" + (model.levels.join(", ") || "provider default") + ").");
  }
  return effort;
}

export function isPinned(provider: string) {
  return ["claude-cli", "codex-cli", "antigravity-cli"].includes(provider);
}

// Initial local choices from agy 1.5.20. Replace these with the signed-in
// catalog as soon as it arrives, without blocking unrelated models at startup.
export function initialAgyModels(): CliModelOption[] {
  const entries: [string, string, string[]][] = [
    ["gemini-4-neon", "Gemini 4 Neon", [...standard, "xhigh"]],
    ["gemini-4-carbon", "Gemini 4 Carbon", standard],
    ["gemini-4-hydrogen", "Gemini 4 Hydrogen", [...standard, "xhigh"]],
    ["claude-opus-5-5", "Claude Opus 5.5", standard],
    ["claude-sonnet-5-5", "Claude Sonnet 5.5", standard],
  ];
  return entries.map(([id, name, levels]) => ({
    id, name, levels, variants: Object.fromEntries(levels.map(level => [level, id + "-" + level])),
  }));
}
