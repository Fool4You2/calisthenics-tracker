// Finding skills by typing, and how each step connects to easier and harder ones. Pure functions.
import { SKILL_PLAIN, STEP_PLAIN } from "../data/plain";
import { isPassed, nextUp } from "./progress";
import type { Skill, Step, StepProgress } from "./types";

// ---------- search ----------

/** Words people type that aren't in the names. */
const ALIASES: Record<string, string> = {
  hspu: "handstand push up",
  hsp: "handstand push up",
  pullup: "pull up",
  pushup: "push up",
  muscleup: "muscle up",
  chinup: "chin up",
  situp: "sit up",
  planch: "planche",
  oahs: "one arm handstand",
};

/** Lower case, accents and punctuation gone: "Push-ups!" becomes "push ups". */
export const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** The words of a search, with common short forms spelled out and plurals trimmed. A lone letter joins the word after it ("l sit" is "lsit"). */
export function tokensOf(query: string): string[] {
  const raws: string[] = [];
  const parts = normalise(query).split(" ").filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    if (parts[i].length === 1 && i + 1 < parts.length) raws.push(parts[i] + parts[++i]);
    else raws.push(parts[i]);
  }
  const out: string[] = [];
  const trim = (t: string) => ((t.length > 3 || t === "ups") && t.endsWith("s") ? t.slice(0, -1) : t);
  for (const raw of raws) {
    const spelled = ALIASES[raw] ?? ALIASES[trim(raw)] ?? raw;
    for (const t of spelled.split(" ")) out.push(trim(t));
  }
  return out;
}

/** The text with a lone letter joined to the word after it, so "l sit" can also be found as "lsit". */
const joined = (text: string) => text.replace(/\b([a-z]) (?=[a-z0-9])/g, "$1");

/** True if `word` is in the text, or in its joined form. */
function has(text: string, compact: string, word: string) {
  return text.includes(word) || compact.includes(word);
}

const skillText = (s: Skill) => normalise(`${s.name} ${s.id} ${SKILL_PLAIN[s.id] ?? ""}`);
const stepText = (t: Step) => normalise(`${t.name} ${STEP_PLAIN[t.id]?.look ?? ""}`);

export interface SearchHit {
  skill: Skill;
  score: number;
  /** Steps that matched, when the words point at particular steps rather than the whole skill. */
  steps: Step[];
}

/** Skills that match every word typed, best first. */
export function searchSkills(skills: Skill[], query: string): SearchHit[] {
  const words = tokensOf(query);
  if (!words.length) return [];
  const hits: SearchHit[] = [];
  for (const skill of skills) {
    const st = skillText(skill);
    const sc = joined(st);
    const nameOnly = normalise(skill.name);
    const nameC = joined(nameOnly);
    const steps = skill.steps.map((step) => ({ step, text: stepText(step) }));
    // Every word must be somewhere in this skill: its own words or one of its steps'.
    const inSkill = (w: string) => has(st, sc, w);
    const inStep = (w: string, t: string) => has(t, joined(t), w);
    const covered = words.every((w) => inSkill(w) || steps.some((x) => inStep(w, x.text)));
    if (!covered) continue;
    const skillAll = words.every(inSkill);
    // Steps to point at: those whose own words account for the ones the skill doesn't.
    const missing = skillAll ? [] : words.filter((w) => !inSkill(w));
    const picked = skillAll
      ? []
      : steps.filter((x) => missing.every((w) => inStep(w, x.text)) || (missing.some((w) => inStep(w, x.text)) && words.every((w) => inSkill(w) || inStep(w, x.text))));
    let score = 0;
    for (const w of words) {
      if (has(nameOnly, nameC, w)) score += 10;
      else if (skill.id.toLowerCase() === w) score += 10;
      else if (inSkill(w)) score += 3;
      else score += 5;
    }
    if (skillAll) score += 4;
    // Steps with the words in their name come before ones that only mention them in passing.
    const named = (t: Step) => (missing.length ? missing.every((w) => has(normalise(t.name), joined(normalise(t.name)), w)) : false);
    picked.sort((x, y) => Number(named(y.step)) - Number(named(x.step)) || x.step.order - y.step.order);
    hits.push({ skill, score, steps: picked.map((x) => x.step) });
  }
  return hits.sort((a, b) => b.score - a.score || a.skill.name.localeCompare(b.skill.name));
}

// ---------- easier and harder ----------

export interface Neighbours {
  /** What to be able to do first: the steps this one asks for. */
  easier: Step[];
  /** What this one opens up. */
  harder: Step[];
}

/** The steps just below and just above `step`, following the "needs" links, across skills. A step nothing needs points at the next one in its ladder. */
export function neighboursOf(step: Step, skills: Skill[]): Neighbours {
  const all = skills.flatMap((s) => s.steps);
  const byId = new Map(all.map((t) => [t.id, t]));
  const easier = step.requires.map((id) => byId.get(id)).filter((t): t is Step => !!t);
  const harder = all
    .filter((t) => t.requires.includes(step.id))
    .sort((a, b) => Number(b.skillId === step.skillId) - Number(a.skillId === step.skillId) || a.order - b.order);
  if (!harder.length) {
    // Nothing is gated on this step (a side step, or a lead-in), so point at the next one in the ladder.
    const own = skills.find((s) => s.id === step.skillId);
    const next = own?.steps.filter((t) => !t.optional && t.order > step.order).sort((a, b) => a.order - b.order)[0];
    if (next) harder.push(next);
  }
  return { easier, harder };
}

/** The step to show as "you are here": the next one to work on, else the last one once everything is done. */
export function currentStep(skill: Skill, progress: Record<string, StepProgress>): { step: Step; finished: boolean } {
  const next = nextUp(skill, progress);
  if (next) return { step: next, finished: false };
  const required = [...skill.steps].filter((s) => !s.optional).sort((a, b) => a.order - b.order);
  const first = required[0] ?? skill.steps[0];
  const everyStep = required.length > 0 && required.every((s) => isPassed(progress[s.id]));
  return { step: everyStep ? required[required.length - 1] : first, finished: everyStep };
}
