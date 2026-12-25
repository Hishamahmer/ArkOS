// Who does the work, and who looks at it.
import { detectCliRuntimes, discoverCodex } from "../providers/cliRuntime.js";
import { isPinned, type CliModelOption } from "../providers/cliModels.js";

/** The small, quick models: fine for a question or a still picture. In a film they are weak at lettering and movement, and they judge their own work too mildly. */
export const isLight = (model: string) => /luna|haiku|\b(?:mini|nano|lite)\b/i.test(model);

/** Codex's model for everyday work, the newest first: enough for whole films without using a plan up in one evening. */
export const everydayOne = <T extends { id: string }>(options: T[]): T | undefined =>
  options.filter(o => /-sol$/i.test(o.id)).sort((a, b) => b.id.localeCompare(a.id, "en", { numeric: true }))[0];

/** "Codex default" means that Codex hadn't named its models when the message was sent. It would take its largest one, so give it the everyday one by name. */
export async function namedCodex(effort: string): Promise<{ model: string; effort: string }> {
  const o = everydayOne((await discoverCodex().catch(() => undefined))?.modelOptions ?? []);
  return o ? { model: o.id, effort: o.levels.includes(effort) ? effort : o.defaultLevel || "medium" } : { model: "codex-default", effort };
}

/** Who does the work: the assistant that was chosen, or with "Automatic" one that is signed in. `quick` is its level for a short look. */
export async function makerFor(provider: string, model: string, effort: string): Promise<{ provider: string; model: string; effort: string; quick: string } | undefined> {
  // Not every model has the same levels, and a fresh Codex profile names none at all.
  const quick = (o?: { levels: string[]; defaultLevel?: string }) => !o ? effort : o.levels.includes("low") ? "low" : o.defaultLevel || o.levels[0] || "default";
  if (isPinned(provider)) {
    const own = (await detectCliRuntimes()).find(r => r.id + "-cli" === provider);
    return { provider, model, effort, quick: quick(own?.modelOptions?.find(o => o.id === model)) };
  }
  const family = /claude/i.test(model) ? "claude" : /^(gpt|codex|o\d)/i.test(model) ? "codex" : /gemini/i.test(model) ? "antigravity" : "";
  const ready = (await detectCliRuntimes()).filter(r => r.installed && r.authenticated && r.modelOptions?.length && isPinned(r.id + "-cli"));
  const own = [family, "claude", "codex", "antigravity"].map(id => ready.find(r => r.id === id)).find(Boolean);
  if (!own) return undefined;
  const option = own.modelOptions!.find(o => o.id === model) ?? own.modelOptions![0];
  return { provider: own.id + "-cli", model: option.id, effort: option.levels.includes(effort) ? effort : option.defaultLevel || option.levels[0] || "default", quick: quick(option) };
}

export type Reviewer = { model: string; effort: string; name: string };
/** A light model's work is looked at by the everyday model of the same account. Anyone else can judge for themselves. */
export function strongerOne(model: string, options: CliModelOption[]): Reviewer | undefined {
  if (!isLight(model)) return undefined;
  const others = options.filter(o => !isLight(o.id) && o.id !== "codex-default"), best = others.find(o => /sonnet/i.test(o.id)) ?? everydayOne(others) ?? others[0];
  return best && { model: best.id, name: best.name, effort: best.levels.includes("medium") ? "medium" : best.defaultLevel || best.levels[0] || "default" };
}
export async function reviewerFor(provider: string, model: string): Promise<Reviewer | undefined> {
  return isLight(model) ? strongerOne(model, (await detectCliRuntimes()).find(r => r.id + "-cli" === provider)?.modelOptions ?? []) : undefined;
}
