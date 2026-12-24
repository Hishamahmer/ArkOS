// An assistant's plan can be used up in the middle of a film: what it says then, and when it goes on.
export const ASSISTANTS: Record<string, string> = { "codex-cli": "Codex", "claude-cli": "Claude Code", "agy-cli": "Antigravity", "antigravity-cli": "Antigravity", "gemini-cli": "Gemini CLI" };
const LIMIT = /can't use your claude subscription|payment is past due|rate.?limit|(?:usage|session|daily|weekly|monthly|\d+-hour) limit|hit your [\w -]{0,24}limit|quota exceeded|insufficient_quota|out of credits|credit balance|\b429\b|limit reached|too many requests/i;
const EMPTY = /out of credits|credit balance|insufficient_quota|payment is past due/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const UNITS: Array<[RegExp, number]> = [[/(\d+)\s*d(?:ays?)?\b/i, 86_400_000], [/(\d+)\s*h(?:(?:ou)?rs?)?\b/i, 3_600_000], [/(\d+)\s*m(?:in(?:ute)?s?)?\b/i, 60_000], [/(\d+)\s*s(?:ec(?:ond)?s?)?\b/i, 1000]];

export const isLimit = (text: string) => LIMIT.test(text);
/** Nothing to wait for: it has to be paid or refilled. */
export const isEmpty = (text: string) => EMPTY.test(text);

/** When the limit is over, from the assistant's own sentence: "resets 3:50am", "try again in 2 hours 5 minutes", "resets Dec 27, 4:30pm". */
export function limitEnds(text: string, now = Date.now()): number | undefined {
  const stamp = text.match(/\|(\d{10})\b/);
  if (stamp) return Number(stamp[1]) * 1000;
  const span = text.match(/\b(?:resets?|again|available|retry)\s+(?:after|in)\s+((?:(?:about\s+)?\d+\s*[a-z]+[\s,]*(?:and\s+)?){1,4})/i)?.[1];
  const wait = span ? UNITS.reduce((sum, [unit, size]) => sum + Number(span.match(unit)?.[1] ?? 0) * size, 0) : 0;
  if (wait) return now + wait;
  const at = text.match(/\b(?:resets?|again|until|available)\s+(?:(?:on|at)\s+)?(?:([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(?:(\d{4}),?\s+)?(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*([ap]m)?\b/i);
  if (!at || !at[5] && !at[6]) return undefined;
  const d = new Date(now), month = at[1] ? MONTHS.indexOf(at[1].slice(0, 3).toLowerCase()) : -1;
  if (at[1]) {
    if (month < 0) return undefined;
    d.setFullYear(at[3] ? Number(at[3]) : d.getFullYear(), month, Number(at[2]));
  }
  d.setHours(at[6] ? Number(at[4]) % 12 + (/p/i.test(at[6]) ? 12 : 0) : Number(at[4]), Number(at[5] ?? 0), 0, 0);
  if (at[1]) { if (!at[3] && d.getTime() < now - 86_400_000) d.setFullYear(d.getFullYear() + 1); }
  else if (d.getTime() < now - 60_000) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** "at 3:50 AM", "tomorrow at 3:50 AM", "on Sunday, December 27 at 4:30 PM" */
export function whenText(at: number, now = Date.now()): string {
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  const time = new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return days <= 0 ? `at ${time}` : days === 1 ? `tomorrow at ${time}` : `on ${new Date(at).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })} at ${time}`;
}
