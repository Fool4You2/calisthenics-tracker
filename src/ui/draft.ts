// A workout while it's being done, and what of it gets saved at the end.
import type { WarmupPart } from "../data/coach";
import { noneWorked } from "../engine/progress";
import type { Dose, Entry, Joint, Metric, PainFlag, SetRecord } from "../engine/types";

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

/** Put an easier exercise in the place of another. One that hurt stays above it, so the pain is saved too. */
export const swapItem = (items: DraftItem[], key: string, easier: DraftItem): DraftItem[] =>
  items.flatMap((i) => (i.key !== key ? [i] : hurts(i) ? [i, easier] : [easier]));
