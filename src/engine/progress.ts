// Rules E1-E3: achievement, availability, next up.
import type { Entry, Override, SetRecord, Skill, Status, Step, StepProgress } from "./types";

export interface ProgressContext {
  /** N in rule E1. */
  achieveAfterCleanSessions: number;
  /** Latest bodyweight, needed for weighted steps (E10). */
  bodyweightKg?: number;
}

export const isEachSide = (step: Pick<Step, "metric">) =>
  step.metric === "hold_s_each_side" || step.metric === "reps_each_side";

export const isHold = (step: Pick<Step, "metric">) =>
  step.metric === "hold_s" || step.metric === "hold_s_each_side";

function weightOk(step: Step, set: SetRecord, ctx: ProgressContext): boolean {
  if (!step.minAddedPctBW) return true;
  if (!ctx.bodyweightKg || !set.addedKg) return false;
  return (set.addedKg / ctx.bodyweightKg) * 100 >= step.minAddedPctBW;
}

/** A set that can count toward a pass: clean, unassisted, and loaded enough for weighted steps. */
function countable(step: Step, set: SetRecord, ctx: ProgressContext): boolean {
  return set.clean && !set.assisted && weightOk(step, set, ctx);
}

function countPerSide(step: Step, sets: SetRecord[]): number {
  if (!isEachSide(step)) return sets.length;
  const left = sets.filter((s) => s.side !== "R").length;
  const right = sets.filter((s) => s.side !== "L").length;
  return Math.min(left, right);
}

/** Moderate or sharp pain was logged with it. */
export const didHurt = (entry: Entry) => !!entry.pain?.some((p) => p.level >= 2);

/** Tried, but not one second or rep of it worked. */
export const noneWorked = (sets: SetRecord[]) => sets.length > 0 && sets.every((s) => !s.clean && s.value === 0);

/** Does one session (entry) meet the step's pass criterion with clean form, and without hurting? */
export function entryMeetsTarget(step: Step, entry: Entry, ctx: ProgressContext): boolean {
  if (didHurt(entry)) return false;
  const ok = entry.sets.filter((s) => countable(step, s, ctx));
  const needed = step.sets ?? 1;
  if (countPerSide(step, ok.filter((s) => s.value >= step.target)) >= needed) return true;
  if (step.altTarget !== undefined && countPerSide(step, ok.filter((s) => s.value >= step.altTarget!)) >= 1) return true;
  return false;
}

/** Best clean value logged for a step (assisted sets excluded). */
export function bestValue(entries: Entry[]): number {
  let best = 0;
  for (const e of entries) for (const s of e.sets) if (s.clean && !s.assisted && s.value > best) best = s.value;
  return best;
}

interface EntryDerived {
  achievedOn?: string;
  streak: number;
  best: number;
  count: number;
}

/** E1: achieved after N consecutive clean sessions at target. Deload sessions neither count nor break a streak (E6). */
export function deriveFromEntries(step: Step, entries: Entry[], ctx: ProgressContext): EntryDerived {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  let streak = 0;
  let achievedOn: string | undefined;
  for (const e of sorted) {
    if (e.deload) continue;
    if (entryMeetsTarget(step, e, ctx)) {
      streak++;
      if (!achievedOn && streak >= ctx.achieveAfterCleanSessions) achievedOn = e.date;
    } else {
      streak = 0;
    }
  }
  return { achievedOn, streak, best: bestValue(sorted), count: sorted.length };
}

const PASSED: Status[] = ["achieved", "maintenance"];

export function computeProgress(
  skills: Skill[],
  entries: Entry[],
  overrides: Override[],
  ctx: ProgressContext,
): Record<string, StepProgress> {
  const steps = skills.flatMap((s) => s.steps);
  const stepById = new Map(steps.map((s) => [s.id, s]));
  const byStep = new Map<string, Entry[]>();
  for (const e of entries) {
    if (!stepById.has(e.stepId)) continue;
    const list = byStep.get(e.stepId) ?? [];
    list.push(e);
    byStep.set(e.stepId, list);
  }
  const ovById = new Map(overrides.map((o) => [o.stepId, o]));

  // Pass 1: which steps count as passed (achieved, maintained, or skipped).
  const derived = new Map<string, EntryDerived>();
  const passed = new Set<string>();
  const earned: string[] = [];
  for (const step of steps) {
    const d = deriveFromEntries(step, byStep.get(step.id) ?? [], ctx);
    derived.set(step.id, d);
    const o = ovById.get(step.id);
    const done = !!d.achievedOn || (!!o?.status && PASSED.includes(o.status));
    if (done || o?.skipped) passed.add(step.id);
    if (done) earned.push(step.id);
  }

  // Smaller steps count as done once something that builds on them is done: nobody who can do 12 pull-ups
  // needs to be asked for their first one.
  // Except a skill to tick off that belongs to another ladder: holding a handstand at the wall doesn't show
  // that someone knows how to get out of one.
  const mustBeShown = (from: string, req: string) => stepById.get(req)!.metric === "check" && stepById.get(req)!.skillId !== stepById.get(from)?.skillId;
  const seen = new Set<string>();
  const walk = (id: string) => {
    for (const req of stepById.get(id)?.requires ?? []) {
      if (seen.has(req)) continue;
      seen.add(req);
      if (stepById.get(req)?.implied && !mustBeShown(id, req)) passed.add(req);
      if (passed.has(req)) walk(req); // a gap further down proves nothing below it
    }
  };
  for (const id of earned) walk(id); // skipping a step proves nothing about the ones below it

  // One good second or rep of a hard move is easily a slip of the finger, or luck, so that takes at least two.
  const basic = new Set(skills.filter((s) => s.basic).map((s) => s.id));
  const nearly = (step: Step) => derived.get(step.id)!.best >= Math.max(basic.has(step.skillId) ? 0 : 2, step.target / 2);

  // Already working on a step: don't send anyone back to the in-between steps under it in the same skill.
  for (const step of steps) {
    const working = nearly(step) || ovById.get(step.id)?.status === "in_progress";
    if (!working || basic.has(step.skillId)) continue;
    for (const req of step.requires) {
      const r = stepById.get(req);
      if (r?.implied && r.skillId === step.skillId) {
        passed.add(req);
        walk(req);
      }
    }
  }

  // Pass 2: status. E2: available when every non-optional requirement is passed.
  const result: Record<string, StepProgress> = {};
  for (const step of steps) {
    const d = derived.get(step.id)!;
    const o = ovById.get(step.id);
    const prereqsMet = step.requires.every((req) => {
      const r = stepById.get(req);
      if (!r || r.optional) return true; // optional steps never block; removed steps don't either
      return passed.has(req);
    });

    let status: Status;
    if (d.achievedOn) status = o?.status === "maintenance" ? "maintenance" : "achieved";
    else if (o?.status && PASSED.includes(o.status)) status = o.status;
    else if (step.implied && passed.has(step.id) && !o?.skipped) status = "achieved";
    // Trying a step that's still locked doesn't make it the one to train, unless they got at least halfway.
    else if (d.count > 0 && (prereqsMet || nearly(step))) status = "in_progress";
    else if (o?.status) status = o.status;
    else status = prereqsMet ? "available" : "locked";

    const p: StepProgress = {
      stepId: step.id,
      status,
      best: Math.max(d.best, o?.best ?? 0),
      cleanSessionsAtTarget: d.streak,
      prereqsMet,
    };
    if (d.achievedOn) p.achievedOn = d.achievedOn;
    if (o?.skipped) p.skipped = true;
    result[step.id] = p;
  }
  return result;
}

export const isPassed = (p?: StepProgress) => !!p && (PASSED.includes(p.status) || !!p.skipped);

/** E3: first non-achieved, non-optional step that is not locked. */
export function nextUp(skill: Skill, progress: Record<string, StepProgress>): Step | undefined {
  return [...skill.steps]
    .sort((a, b) => a.order - b.order)
    .find((s) => {
      const p = progress[s.id];
      return !s.optional && p && !isPassed(p) && p.status !== "locked";
    });
}

/** Share of non-optional steps passed, 0-1. */
export function skillCompletion(skill: Skill, progress: Record<string, StepProgress>): number {
  const req = skill.steps.filter((s) => !s.optional);
  if (!req.length) return 0;
  return req.filter((s) => isPassed(progress[s.id])).length / req.length;
}

/**
 * The easier step this one builds on, in the same skill (non-optional), used for regressions (E8).
 * Not simply the one listed above it: a skill can hold two separate ladders, like the crow and the elbow lever.
 */
export function previousStep(skill: Skill, step: Step): Step | undefined {
  return skill.steps
    .filter((s) => !s.optional && step.requires.includes(s.id))
    .sort((a, b) => b.order - a.order)[0];
}

/** Where to go back to when a step hurts or doesn't work: the one it names, or the one it builds on in its own skill. */
export const easierStep = (skills: Skill[], step: Step): Step | undefined =>
  step.easier ? skills.flatMap((s) => s.steps).find((s) => s.id === step.easier) : previousStep(skills.find((s) => s.id === step.skillId)!, step);
