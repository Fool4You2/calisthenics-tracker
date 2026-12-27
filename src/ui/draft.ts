// A workout while it's being done, and what of it gets saved at the end.
import type { WarmupPart } from "../data/coach";
import { toDay } from "../engine/dates";
import { noneWorked } from "../engine/progress";
import { painRules, type PainRules } from "../engine/session";
import type { Dose, Entry, Joint, Metric, PainFlag, SetRecord, Skill } from "../engine/types";

export interface DraftItem {
  key: string;
  stepId?: string;
  label: string;
  metric?: Metric;
  prescription?: string;
  /** How much to do today. */
  plan?: Dose;
  /** The harder step this one was swapped in for. */
  swappedFrom?: string;
  /** Why it's in the session, and how the amount compares with last time. */
  why?: string;
  change?: string;
  /** Moves to follow, for the warm-up and the stretches. */
  parts?: WarmupPart[];
  habitId?: string;
  sets: SetRecord[];
  pain: PainFlag[];
  done: boolean;
}
export interface Draft {
  id: string;
  startedAt: string;
  templateId?: string;
  deload: boolean;
  items: DraftItem[];
}

// Kept in localStorage, so a reload in the middle of a workout loses nothing.
export const DRAFT_KEY = "calis.workoutDraft";
export const loadDraft = (): Draft | null => {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
  } catch {
    return null;
  }
};

export const hurts = (i: DraftItem) => i.pain.some((p) => p.level > 0);
/** A try where not one second or rep worked. */
export const COULD_NOT: SetRecord = { value: 0, clean: false };
export const gaveUp = (i: DraftItem) => noneWorked(i.sets);
/** Joints to go easy on right now: the ones resting from earlier, and any that hurt during this workout. */
export const soreNow = (d: Draft, resting: Joint[]): Joint[] =>
  [...new Set([...resting, ...d.items.flatMap((i) => i.pain.filter((p) => p.level >= 2).map((p) => p.joint))])];
/** Exercises to save: those with sets, and those stopped before the first one because they hurt. */
export const toSave = (d: Draft) => d.items.filter((i) => i.stepId && (i.sets.length || hurts(i)));

export function entriesFrom(d: Draft, date: string): Entry[] {
  return toSave(d).map((i) => {
    const e: Entry = { stepId: i.stepId!, date, sets: i.sets, workoutId: d.id };
    if (hurts(i)) e.pain = i.pain.filter((p) => p.level > 0);
    if (i.plan) e.plan = i.plan;
    if (i.swappedFrom) e.swappedFrom = i.swappedFrom;
    if (d.deload) e.deload = true;
    if (i.stepId!.startsWith("free:") && i.metric) e.metric = i.metric;
    return e;
  });
}

/**
 * Put an easier exercise in the place of another. One that hurt stays above it, so the pain is saved too. If the easier one is
 * already in the workout, that one stays and no second copy is added.
 */
export function swapItem(items: DraftItem[], key: string, easier: DraftItem): DraftItem[] {
  const there = items.some((i) => i.key !== key && i.stepId === easier.stepId);
  return items.flatMap((i) => {
    if (i.key === key) return [...(hurts(i) ? [i] : []), ...(there ? [] : [easier])];
    return there && i.stepId === easier.stepId && easier.swappedFrom ? [{ ...i, swappedFrom: i.swappedFrom ?? easier.swappedFrom }] : [i];
  });
}

/** Add an exercise, or open the one that's already there: the same move twice would be counted as one anyway. */
export function addItem(items: DraftItem[], item: DraftItem): { items: DraftItem[]; open: string } {
  const there = item.stepId && items.find((i) => i.stepId === item.stepId);
  return there ? { items, open: there.key } : { items: [...items, item], open: item.key };
}

/** Switch a set between good form and form broke. A try that got nowhere stays one: there's no good set of 0. */
export const switchForm = (sets: SetRecord[], idx: number): SetRecord[] => sets.map((s, k) => (k === idx && s.value > 0 ? { ...s, clean: !s.clean } : s));

/** Sets done so far. Single goes are added up however they were typed in; a one-sided set needs both sides. */
export function setsDone(i: DraftItem, goes = false): number {
  if (goes) return i.sets.reduce((sum, s) => sum + s.value, 0);
  return i.metric?.endsWith("each_side") ? Math.min(i.sets.filter((s) => s.side !== "R").length, i.sets.filter((s) => s.side !== "L").length) : i.sets.length;
}
/** Everything asked for was done. */
export function isFinished(i: DraftItem, goes = false): boolean {
  if (gaveUp(i) || !i.sets.length) return false;
  return i.metric === "check" || (!!i.plan && setsDone(i, goes) >= i.plan.sets * (goes ? i.plan.value : 1));
}

/** What pain rules out right now: what's in the log, and what was marked during this workout. */
export const painNow = (d: Draft, skills: Skill[], entries: Entry[], today: string): PainRules =>
  painRules(skills, [...entries, ...entriesFrom({ ...d, items: d.items.filter(hurts) }, `${today}T23:59:59`)], today);

/** Close enough in time to be the same workout, even past midnight. */
const SAME_WORKOUT_HOURS = 6;

/**
 * What to do with an unfinished workout when someone opens the workout screen. `wantsNew`: they tapped a workout to start.
 * One from another day never quietly takes the place of today's.
 */
export function resume(d: Draft | null, now: Date, wantsNew: boolean): "new" | "continue" | "ask" {
  if (!d) return "new";
  const begun = new Date(d.startedAt);
  const recent = toDay(begun) === toDay(now) || (now.getTime() - begun.getTime() < SAME_WORKOUT_HOURS * 3600_000 && now >= begun);
  if (toSave(d).length) return recent ? "continue" : "ask";
  return recent && (!wantsNew || d.items.some((i) => i.done)) ? "continue" : "new";
}

/** When a workout counts as done: now, or when it was started if that was another day. */
export const savedAt = (d: Draft, now: Date): string => (toDay(new Date(d.startedAt)) === toDay(now) ? now.toISOString() : d.startedAt);
