// How much to do on one step today: starts below the target, then goes up or down with what gets logged.
// Everything is worked out from the log each time, so deleting or fixing an entry corrects the plan too.
import { daysBetween, toDay } from "./dates";
import { didHurt, entryMeetsTarget, isEachSide, isHold } from "./progress";
import type { Dose, Entry, Intensity, Step } from "./types";

export const BREAK_DAYS = 14;

/** Share of the target (or of the person's best) that a first session asks for. */
const START: Record<Intensity, number> = { easy: 0.5, medium: 0.7, hard: 0.85 };
const SETS: Record<Intensity, number> = { easy: 2, medium: 3, hard: 4 };

const floorOf = (step: Step) => (isHold(step) ? Math.min(5, step.target) : 1);

/** The value reached in at least `sets` good sets (on both sides, for one-sided moves), or 0. */
export function reached(step: Step, entry: Entry, sets: number): number {
  const good = entry.sets.filter((s) => s.clean && !s.assisted);
  const nth = (list: typeof good) => list.map((s) => s.value).sort((a, b) => b - a)[sets - 1] ?? 0;
  return isEachSide(step) ? Math.min(nth(good.filter((s) => s.side !== "R")), nth(good.filter((s) => s.side !== "L"))) : nth(good);
}

export type Change = "first" | "up" | "same" | "down" | "break" | "easyWeek";

export interface Workload extends Dose {
  change: Change;
  /** What was asked (or done) last time. */
  last?: number;
}

export interface WorkloadOptions {
  intensity: Intensity;
  today: string;
  /** Best known value, from setup or the log. */
  best?: number;
  easyWeek?: boolean;
  bodyweightKg?: number;
  /** The step is done and only being kept up, so it may go past its target. */
  keepUp?: boolean;
}

export function workload(step: Step, entries: Entry[], o: WorkloadOptions): Workload {
  if (step.metric === "check") return { sets: 1, value: 1, change: "first" };
  const cap = o.keepUp ? Math.round(step.target * 1.5) : step.target;
  const clamp = (n: number) => Math.max(floorOf(step), Math.min(cap, Math.round(n)));
  const up = (n: number) => clamp(n + Math.max(1, Math.round(n * 0.12)));
  const down = (n: number) => clamp(n - Math.max(1, Math.round(n * 0.15)));
  const log = entries.filter((e) => e.stepId === step.id && !e.deload && (e.sets.length || didHurt(e))).sort((a, b) => a.date.localeCompare(b.date));
  const ctx = { achieveAfterCleanSessions: 1, bodyweightKg: o.bodyweightKg };

  // Small targets (1 to 3 reps) can't sensibly be cut down.
  const first = clamp((o.best ? Math.min(o.best, step.target) : step.target) * START[o.intensity]);
  let v = log.length ? log[0].plan?.value ?? (log[0].sets.length ? Math.max(1, reached(step, log[0], step.sets ?? 1)) : first) : first;
  v = clamp(v);
  let change: Change = "first";
  let misses = 0;
  let last: number | undefined;
  for (const e of log) {
    const before = v;
    const sets = e.plan?.sets ?? step.sets ?? 1;
    const did = reached(step, e, sets);
    if (didHurt(e)) {
      v = down(v);
      misses = 0;
    } else if (did >= (e.plan?.value ?? v) || entryMeetsTarget(step, e, ctx)) {
      misses = 0;
      if (e.feel !== "hard") v = Math.max(up(v), clamp(did));
      if (e.feel === "easy") v = up(v);
    } else if (e.feel === "hard" || ++misses >= 2) {
      v = down(v);
      misses = 0;
    }
    last = e.plan?.value ?? before;
    change = v > last ? "up" : v < last ? "down" : "same";
  }

  if (log.length && daysBetween(toDay(log.at(-1)!.date), o.today) > BREAK_DAYS) {
    v = clamp(v * 0.8);
    change = "break";
  }

  // At the target, always ask for enough sets to move up. Below it, the chosen level sets the amount.
  const atTarget = v >= step.target;
  let sets = SETS[o.intensity];
  if (atTarget) sets = Math.max(step.sets ?? 1, o.intensity === "easy" ? 1 : SETS[o.intensity] - 1);
  if (o.easyWeek) return { sets: 2, value: isHold(step) ? Math.max(1, Math.ceil(v / 2)) : v, change: "easyWeek", ...(last !== undefined && { last }) };
  return { sets, value: v, change, ...(last !== undefined && { last }) };
}
