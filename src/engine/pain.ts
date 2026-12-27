// What pain in the log means for the days after it: which joints rest, for how long, and which moves are off for now.
import { daysBetween, toDay } from "./dates";
import { didHurt } from "./progress";
import type { Entry, Joint } from "./types";

export const JOINTS: Joint[] = ["wrist", "elbow", "shoulder", "other"];
/** How long a sore joint, or a move that hurt, is left alone after the last time it hurt. */
export const PAIN_WINDOW_DAYS = 14;
/** Pain on this many days within the window counts as lasting. */
const LASTING_DAYS = 3;

export interface Rest {
  joint: Joint;
  /** Sharp pain, rather than pain that keeps coming back. */
  sharp: boolean;
  /** The moves that hurt it. */
  stepIds: string[];
}

/** Whether a joint is resting: from sharp or lasting pain, until two weeks have gone by without any. */
export function restOf(joint: Joint, entries: Entry[], today: string): Rest | undefined {
  const hits = entries
    .flatMap((e) => (e.pain ?? []).filter((p) => p.joint === joint && p.level >= 2).map((p) => ({ day: toDay(e.date), level: p.level, stepId: e.stepId })))
    .filter((h) => h.day <= today)
    .sort((a, b) => a.day.localeCompare(b.day));
  let spell: typeof hits = [];
  let resting = false;
  for (const h of hits) {
    if (spell.length && daysBetween(spell.at(-1)!.day, h.day) >= PAIN_WINDOW_DAYS) [spell, resting] = [[], false];
    spell.push(h);
    const days = new Set(spell.filter((x) => daysBetween(x.day, h.day) < PAIN_WINDOW_DAYS).map((x) => x.day));
    if (h.level === 3 || days.size >= LASTING_DAYS) resting = true;
  }
  if (!resting || daysBetween(spell.at(-1)!.day, today) >= PAIN_WINDOW_DAYS) return undefined;
  return { joint, sharp: spell.some((h) => h.level === 3), stepIds: [...new Set(spell.map((h) => h.stepId))] };
}

/** Moves that hurt the last time they were done, in the last two weeks, with that entry. */
export function hurtLately(entries: Entry[], today: string): Map<string, Entry> {
  const latest = new Map<string, Entry>();
  for (const e of entries) {
    const age = daysBetween(toDay(e.date), today);
    if (age >= 0 && age < PAIN_WINDOW_DAYS && e.date >= (latest.get(e.stepId)?.date ?? "")) latest.set(e.stepId, e);
  }
  return new Map([...latest].filter(([, e]) => didHurt(e)));
}
