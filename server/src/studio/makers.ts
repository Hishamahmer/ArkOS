// Who does the work, and who looks at it.
import { detectCliRuntimes } from "../providers/cliRuntime.js";
import { isPinned, type CliModelOption } from "../providers/cliModels.js";

/** The small, quick models: fine for a question or a still picture. In a film they are weak at lettering and movement, and they judge their own work too mildly. */
export const isLight = (model: string) => /luna|haiku|\b(?:mini|nano|lite)\b/i.test(model);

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
  const others = options.filter(o => !isLight(o.id) && o.id !== "codex-default"), best = others.find(o => /-sol$|sonnet/i.test(o.id)) ?? others[0];
  return best && { model: best.id, name: best.name, effort: best.levels.includes("medium") ? "medium" : best.defaultLevel || best.levels[0] || "default" };
}
export async function reviewerFor(provider: string, model: string): Promise<Reviewer | undefined> {
  return isLight(model) ? strongerOne(model, (await detectCliRuntimes()).find(r => r.id + "-cli" === provider)?.modelOptions ?? []) : undefined;
}
