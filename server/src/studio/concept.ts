// The idea comes first, and somebody finds it who has read nothing about the tools. Whoever has read about them thinks of what is easy,
// and what comes out is a row of handsome pictures with a line on each.
import fs from "node:fs";
import path from "node:path";
import { conceptBrief } from "./guide.js";

type Scene = { from: number; to: number; see: string; words: string };
export type Concept = { output: number; ideas: string[]; idea: string; why: string; world: string; scenes: Scene[]; voice: string; sound: string; seconds: number };

export const DIRECTOR = "You find ideas for films and adverts: ideas that can belong to one subject only, and that anyone can retell in a sentence. You change no file and run no command. Your answer is one JSON object and nothing else.";
/** More outputs than this get their ideas from the maker, one after the other. */
export const MOST = 6;

/** Null where there is nothing to find: a remake, the creator's own recording, an overlay, a text, a still picture. */
export function conceptPrompt(dir: string, request: string, count: number, more: { files?: string; pictures?: number; paints?: boolean } = {}): string | null {
  const brief = conceptBrief(dir);
  if (!brief) return null;
  const n = Math.min(count, MOST);
  const jobs = count < 2 ? [] : Array.from({ length: n }, (_, i) => {
    try { return `Output ${i + 1}: ${fs.readFileSync(path.join(dir, "jobs", String(i + 1).padStart(3, "0") + ".json"), "utf8").trim().slice(0, 1600)}`; } catch { return ""; }
  }).filter(Boolean);
  return [
    ...brief.rules,
    "# This film",
    [...brief.facts, more.paints === false
      ? "- On this PC no picture can be generated. What carries the film is drawn, lettered or built in 3D by code, or it is a real photograph from a free archive."
      : "- Pictures of things and places can be generated, and cut out of their background."].join("\n"),
    more.files ? "The creator's own files, as ArkOS sees them:\n" + more.files.slice(0, 2500) + (more.pictures ? "\nYou see them in the pictures that come with this message. A product, a logo or a screen appears in the film exactly as it is there." : "") : "",
    "What the creator wrote:\n\"\"\"\n" + request.trim().slice(0, 6000) + "\n\"\"\"",
    jobs.length ? `${count} films are wanted. ${count > n ? `Find the ideas for the first ${n}. ` : ""}Are they versions of one film (the same film with another opening, name or occasion)? Then one idea serves all, and for each further one you say only what changes. Otherwise each has an idea of its own.\n\n` + jobs.join("\n\n") : "",
    `Everything you need is in this message. Open no other file.\n\nAnswer with only this JSON, ${n > 1 ? `one entry in "films" for each output` : "with one film in it"}:\n{"films":[{"output":1,"ideas":["the eight, one sentence each"],"idea":"the one that stays, in one sentence, as you would tell it to a friend","why":"why only this subject can have it, and what the last picture pays off","world":"the place, the material, the light, the colours as hex, the lettering","scenes":[{"from":0,"to":2,"see":"what one sees, what changes, what moves","words":"exactly the words that stand there"}],"voice":"everything the voice says, or empty","sound":"what one hears, and when","seconds":16}]}\nWrite it in the language of the creator's message, with short plain sentences.`,
  ].filter(Boolean).join("\n\n");
}

const text = (x: unknown, most = 1500): string => typeof x === "string" ? x.trim().slice(0, most) : "";
export function readConcepts(answer: string, count: number): Concept[] | null {
  const end = answer.lastIndexOf("}") + 1;
  for (let a = answer.indexOf("{"); a >= 0 && a < end; a = answer.indexOf("{", a + 1)) {
    try {
      const films = (JSON.parse(answer.slice(a, end)) as { films?: unknown }).films;
      if (!Array.isArray(films)) continue;
      const all = films.map((f: Record<string, unknown>, i): Concept => ({
        output: Number(f?.output) || i + 1, ideas: (Array.isArray(f?.ideas) ? f.ideas : []).map(x => text(x, 400)).filter(Boolean).slice(0, 12),
        idea: text(f?.idea, 600), why: text(f?.why), world: text(f?.world), voice: text(f?.voice, 4000), sound: text(f?.sound), seconds: Number(f?.seconds) || 0,
        scenes: (Array.isArray(f?.scenes) ? f.scenes : []).slice(0, 40).map((s: Record<string, unknown>) => ({ from: Number(s?.from) || 0, to: Number(s?.to) || 0, see: text(s?.see), words: text(s?.words, 400) })).filter(s => s.see),
      })).filter(c => c.idea && c.output >= 1 && c.output <= count);
      return all.length ? all : null;
    } catch { /* not the start of the JSON yet */ }
  }
  return null;
}

/** What the maker works from. It stays in film/idea.md, so that a later run or another assistant has it too. */
export function conceptText(all: Concept[], count: number): string {
  const one = (c: Concept) => [
    count > 1 ? `## Output ${c.output}` : "",
    `**The idea.** ${c.idea}`,
    c.why && `**Why this one.** ${c.why}`,
    c.world && `**The world.** ${c.world}`,
    c.scenes.length ? `**Scene by scene**${c.seconds ? `, about ${c.seconds} seconds` : ""}\n\n` + c.scenes.map((s, i) => `${i + 1}. ${s.from} to ${s.to} s: ${s.see}${s.words ? ` Words: "${s.words.replace(/^["“]|["”]$/g, "")}"` : ""}`).join("\n") : "",
    c.voice ? `**The voice says:** ${c.voice}` : "**No voice.**",
    c.sound && `**Sound.** ${c.sound}`,
  ].filter(Boolean).join("\n\n");
  return all.map(one).join("\n\n");
}
