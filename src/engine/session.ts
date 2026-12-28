// Builds a session for one person: from their goal, level, equipment, log, pain and chosen level of effort.
import { fullBodyWarmUp, minutesOf, stretchesFor, wristWarmUp } from "../data/coach";
import type { Around } from "./dayChoice";
import { addDays, daysBetween, toDay } from "./dates";
import { hurtLately, JOINTS, PAIN_WINDOW_DAYS, restOf } from "./pain";
import { easierStep, isPassed, nextUp } from "./progress";
import type { DayKey, Dose, EndGoal, Entry, Equipment, Intensity, Joint, Settings, Skill, Step, StepProgress } from "./types";
import { doneInFull, regressionSuggestions } from "./warnings";
import { inGoes, isEachSide, isHold } from "./progress";
import { workload, type Workload } from "./workload";

/** Schedule value for a day whose session the app builds. */
export const AUTO = "auto";

export type Slot = "balance" | "push" | "pull" | "legs" | "core";
export const SLOTS: Slot[] = ["balance", "push", "pull", "legs", "core"];

const SLOT_SKILLS: Record<Slot, string[]> = {
  balance: ["HS", "AB", "PR", "OA"],
  push: ["PU", "DP", "HSU", "OPU", "PL"],
  pull: ["PB", "MU", "FL", "BL", "OAP"],
  legs: ["SQ", "PS"],
  core: ["CO", "CP", "HFL"],
};
export const slotOf = (skillId: string): Slot => SLOTS.find((s) => SLOT_SKILLS[s].includes(skillId)) ?? "core";
/** What fills a slot when the person's own skills don't. Nobody gets handstands they didn't ask for. */
const FALLBACK: Record<Slot, string[]> = {
  balance: [], push: ["PU"], pull: ["PB"], legs: ["SQ"], core: ["CO"],
};
const STRENGTH: Slot[] = ["push", "pull", "legs"];
/** Slots, and skills or steps in other slots, that load a joint. They're left out while it has had sharp or lasting pain. */
const PAIN_LOADS: Record<Exclude<Joint, "other">, { slots: Slot[]; also: string[] }> = {
  // Muscle-ups and dips end with the body pushed up on the hands.
  wrist: { slots: ["balance", "push"], also: ["CP", "HFL", "MU"] },
  // Planks rest on the forearms.
  elbow: { slots: ["balance", "push", "pull"], also: ["CP", "HFL", "CO1", "CO2"] },
  shoulder: { slots: ["balance", "push", "pull"], also: ["CP", "HFL", "CO1", "CO2"] },
};
/**
 * Moves that are hard on a joint for how easy they look: slow lowering, dips, and big or awkward pulls. They never stand in for
 * a move that hurt that joint.
 */
const ARMS = ["PB4", "PB7", "DP1", "DP3", "DP4", "DP5", "OAP1", "OAP2", "OAP3", "OAP4", "OAP5", "MU1", "MU2", "MU3", "MU4", "MU5", "MU6", "MU7", "MU8", "HSU3", "PL2", "BL0b", "BL1", "BL2"];
const ROUGH: Record<Exclude<Joint, "other">, string[]> = { wrist: ["PL2"], elbow: ARMS, shoulder: ARMS };
const loadsJoint = (s: Step, j: Joint) =>
  j !== "other" && (PAIN_LOADS[j].slots.includes(slotOf(s.skillId)) || PAIN_LOADS[j].also.includes(s.skillId) || PAIN_LOADS[j].also.includes(s.id));
/** Head down, body weight above it: what a sore neck, a sore back or dizziness in one of these says about the others. */
const isUpsideDown = (s: Step) => ["HS", "PR", "OA", "HSU"].includes(s.skillId) || s.id === "AB3";

export interface SessionInput {
  skills: Skill[];
  progress: Record<string, StepProgress>;
  entries: Entry[];
  settings: Pick<Settings, "endGoal" | "focusSkillId" | "equipment" | "restTimerSec">;
  intensity: Intensity;
  today: string;
  easyWeek?: boolean;
  bodyweightKg?: number;
  /** The other workouts around today, for people who also train another way. */
  around?: Around;
}

export type Why = "goal" | "focus" | "training" | "balance" | "stepBack" | "swap" | "noEquipment" | "makesUp";

export interface SessionItem extends Workload {
  slot: Slot;
  step: Step;
  why: Why;
  /** The step they can't do yet for lack of equipment. */
  waitingFor?: Step;
  /** One set less, because another workout trains these muscles the day before or after. */
  eased?: "yesterday" | "tomorrow";
}

/** Where the minutes of a session go. They add up to its total. */
export interface SessionTime {
  fullBody: number;
  wrists: number;
  exercises: number;
  stretches: number;
}

export interface Session {
  items: SessionItem[];
  minutes: number;
  time: SessionTime;
  /** Trained hard yesterday, so push, pull and legs rest today. */
  lightDay: boolean;
  /** Joints with sharp or lasting pain that this session keeps the load off. */
  resting: Joint[];
  /** Moves that hurt and have nothing easier to go back to, so they wait until two weeks after that. */
  leftOut: Step[];
  /** Muscle groups left out because another workout trained them yesterday. */
  spared: Slot[];
}

/** The level for today: the one picked for the day, or the usual one. */
export const intensityFor = (s: Pick<Settings, "intensity" | "dayIntensity">, today: string): Intensity =>
  (s.dayIntensity?.day === today ? s.dayIntensity.level : s.intensity) ?? "medium";

type Eq = Settings["equipment"];
/** A wall is everywhere, so it counts unless the person said no. Everything else only counts once they've said yes. */
const has = (eq: Eq, k: Equipment) => (k === "W" ? eq[k] !== false : eq[k] === true);
export function canDo(step: Step, skill: Skill, eq: Eq): boolean {
  const needs = step.needs ?? (step.skillId === "HFL" ? undefined : skill.requiresEquipment);
  return !needs?.length || needs.some((k) => has(eq, k));
}

/** The steps to work on now to reach `stepId`: itself once it's unlocked, or whatever has to come first. */
export function pathTo(stepId: string, stepById: Map<string, Step>, progress: Record<string, StepProgress>): Step[] {
  const out: Step[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const step = stepById.get(id);
    const p = progress[id];
    if (!step || !p || isPassed(p)) return;
    const missing = step.requires.filter((r) => stepById.get(r) && !stepById.get(r)!.optional && !isPassed(progress[r]));
    if (!missing.length || p.status === "in_progress") out.push(step);
    else missing.forEach(visit);
  };
  visit(stepId);
  return out;
}

/** Every skill on the way to a goal that still has something to do. */
export function skillsOnTheWay(goal: EndGoal | undefined, skills: Skill[], progress: Record<string, StepProgress>): string[] {
  if (!goal || !("stepId" in goal)) return [];
  const stepById = new Map(skills.flatMap((s) => s.steps).map((s) => [s.id, s]));
  const found = new Set<string>();
  const seen = new Set<string>();
  const visit = (id: string) => {
    const step = stepById.get(id);
    if (!step || seen.has(id) || isPassed(progress[id])) return;
    seen.add(id);
    found.add(step.skillId);
    step.requires.forEach(visit);
  };
  visit(goal.stepId);
  return [...found];
}

export interface PainRules {
  /** Joints with sharp or lasting pain that nothing should load for now. */
  resting: Joint[];
  /** Loads a resting joint, or is the kind of move that hurt badly: not today, in any form. */
  barred: (step: Step) => boolean;
  /**
   * The moves that hurt lately and say something about this one: itself, what it builds on for the same muscles or joint, and
   * for moves that are rough on a joint, anything that hurt that joint. Any of them means: something easier.
   */
  hurt: (step: Step) => Step[];
}

/** What the pain in the log rules out today. */
export function painRules(skills: Skill[], entries: Entry[], today: string): PainRules {
  const stepById = new Map(skills.flatMap((s) => s.steps).map((s) => [s.id, s]));
  const lately = hurtLately(entries, today);

  const rests = JOINTS.map((j) => restOf(j, entries, today)).filter((r) => !!r);
  // "Other" could be a knee or a back, so leave out every move of the kinds that hurt.
  const elsewhere = (rests.find((r) => r.joint === "other")?.stepIds ?? []).map((id) => stepById.get(id)).filter((s) => !!s);
  const resting = rests.map((r) => r.joint).filter((j) => j !== "other" || elsewhere.length);
  const loads = resting.map((j) => (j === "other" ? { slots: elsewhere.map((s) => slotOf(s.skillId)), also: [] } : PAIN_LOADS[j]));

  const sharp = new Set(entries
    .filter((e) => { const age = daysBetween(toDay(e.date), today); return age >= 0 && age < PAIN_WINDOW_DAYS && e.pain?.some((p) => p.level === 3); })
    .map((e) => stepById.get(e.stepId)?.skillId));
  /** Skills with an upside-down move that hurt somewhere other than the arms. */
  const headDown = new Set([
    ...elsewhere,
    ...[...lately].filter(([, e]) => e.pain?.some((p) => p.joint === "other" && p.level >= 2)).map(([id]) => stepById.get(id)),
  ].filter((s) => s && isUpsideDown(s)).map((s) => s!.skillId));

  const barred = (s: Step) => sharp.has(s.skillId)
    || loads.some((l) => l.slots.includes(slotOf(s.skillId)) || l.also.includes(s.skillId) || l.also.includes(s.id))
    || (isUpsideDown(s) && headDown.size > 0 && (headDown.size > 1 || !headDown.has(s.skillId) || elsewhere.some(isUpsideDown)));

  const hurt = (step: Step) => {
    const seen = new Set<string>();
    const visit = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      stepById.get(id)?.requires.forEach(visit);
    };
    visit(step.id);
    const joints = (id: string) => lately.get(id)!.pain!.filter((p) => p.level >= 2).map((p) => p.joint);
    return [...lately.keys()].map((id) => stepById.get(id)).filter((h): h is Step => {
      if (!h) return false;
      if (slotOf(h.skillId) === slotOf(step.skillId)) {
        if (seen.has(h.id)) return true;
        // A stomach exercise that hurt says nothing about a handstand, even though the handstand builds on it.
      } else if (slotOf(h.skillId) === "core") return false;
      return joints(h.id).some((j) => j !== "other" && loadsJoint(h, j) && ((seen.has(h.id) && loadsJoint(step, j)) || ROUGH[j].includes(step.id)));
    });
  };
  return { resting, barred, hurt };
}

/** Getting into position and noting the set down, and going over to the next exercise and reading what to do. */
const PER_SET = 10, PER_EXERCISE = 60;
/** How long one exercise takes. The rest timer runs after every set, on each side. */
const seconds = (step: Step, d: Dose, rest: number) =>
  PER_EXERCISE + d.sets * (isEachSide(step) ? 2 : 1) * ((step.metric === "check" ? 60 : isHold(step) ? d.value : d.value * 3.5) + PER_SET + rest);

/** The whole session in minutes, rounded to five, and what that's made of. */
function timeFor(items: SessionItem[], rest: number, bar: boolean, sore: Joint[]): { minutes: number; time: SessionTime } {
  if (!items.length) return { minutes: 0, time: { fullBody: 0, wrists: 0, exercises: 0, stretches: 0 } };
  const fullBody = minutesOf(fullBodyWarmUp({ bar, sore }));
  const wrists = onHands(items) ? wristWarmUp(sore)?.minutes ?? 0 : 0;
  const stretches = stretchesFor(sore).minutes;
  const around = fullBody + wrists + stretches;
  const minutes = Math.round((around + items.reduce((sum, i) => sum + seconds(i.step, i, rest), 0) / 60) / 5) * 5;
  return { minutes, time: { fullBody, wrists, exercises: minutes - around, stretches } };
}

/** Does anything in it put weight on the hands? Then the wrists need warming up too. */
export const onHands = (items: Pick<SessionItem, "step">[]) => items.some((i) => loadsJoint(i.step, "wrist"));

export function buildSession(input: SessionInput): Session {
  const { skills, progress, entries, settings, intensity, today } = input;
  const eq = settings.equipment;
  const skillById = new Map(skills.map((s) => [s.id, s]));
  const stepById = new Map(skills.flatMap((s) => s.steps).map((s) => [s.id, s]));
  const doable = (s: Step) => canDo(s, skillById.get(s.skillId)!, eq);

  const { resting, barred, hurt } = painRules(skills, entries, today);
  const struggling = new Set(regressionSuggestions(skills, entries, input.bodyweightKg).map((r) => r.stepId));

  const yesterday = new Set(
    entries.filter((e) => toDay(e.date) === addDays(today, -1)).map((e) => stepById.get(e.stepId)?.skillId).filter((id): id is string => !!id).map(slotOf),
  );
  const lightDay = STRENGTH.some((s) => yesterday.has(s));
  const restsToday = (slot: Slot) => lightDay && yesterday.has(slot) && STRENGTH.includes(slot);

  /** The easier step the person swapped to last time, until they finish it in full or go back to the harder one themselves. */
  const swappedTo = (step: Step): Step | undefined => {
    const log = [...entries].sort((a, b) => a.date.localeCompare(b.date));
    const at = log.map((e) => e.swappedFrom).lastIndexOf(step.id);
    const easier = at >= 0 ? stepById.get(log[at].stepId) : undefined;
    if (!easier || !doable(easier)) return;
    const since = log.slice(at);
    const over = since.some((e) => e.stepId === step.id) || doneInFull(easier, since, input.bodyweightKg);
    return over ? undefined : easier;
  };

  let picks: { step: Step; why: Why; slot: Slot; waitingFor?: Step }[] = [];
  const leftOut = new Set<Step>();
  const add = (found: Step, why: Why) => {
    let step = found;
    const skill = skillById.get(step.skillId)!;
    if (barred(step) || restsToday(slotOf(skill.id))) return;
    if (!doable(step)) {
      // Can't go further without the equipment: keep the hardest step they can do ticking over.
      const keep = skill.steps.filter((s) => isPassed(progress[s.id]) && !progress[s.id].skipped && s.metric !== "check" && doable(s)).at(-1);
      if (!keep) return;
      step = keep;
      why = "noEquipment";
    } else {
      const swap = swappedTo(step);
      if (swap) [step, why] = [swap, "swap"];
    }
    // Go down until nothing hurts and it's within reach. Something too hard with nothing easier below it stays, with less of it;
    // something that hurts doesn't.
    let fits: Step | undefined;
    for (let at: Step | undefined = step; at; at = easierStep(skills, at)) {
      if (!doable(at) || barred(at) || hurt(at).length) continue;
      fits = at;
      if (!struggling.has(at.id)) break;
    }
    if (!fits) {
      hurt(step).forEach((s) => leftOut.add(s));
      return;
    }
    if (fits !== step) [step, why] = [fits, "stepBack"];
    const slot = slotOf(step.skillId);
    if (!restsToday(slot) && !picks.some((p) => p.step.id === step.id)) picks.push({ step, why, slot, ...(why === "noEquipment" && { waitingFor: found }) });
  };

  /** What to do next on a skill, or on whatever it's waiting for. */
  const nextOn = (skill: Skill): Step[] => {
    const next = nextUp(skill, progress);
    if (next) return [next];
    const locked = skill.steps.find((s) => !s.optional && !isPassed(progress[s.id]));
    return locked ? pathTo(locked.id, stepById, progress) : [];
  };

  if (settings.endGoal && "stepId" in settings.endGoal) pathTo(settings.endGoal.stepId, stepById, progress).forEach((s) => add(s, "goal"));
  const focus = skillById.get(settings.focusSkillId);
  if (focus?.active) nextOn(focus).forEach((s) => add(s, "focus"));
  // While the main skill waits for something else, like stronger stomach muscles, keep practising it on the hardest step they've done.
  if (focus?.active && !nextOn(focus).some((s) => s.skillId === focus.id)) {
    const keep = focus.steps.filter((s) => isPassed(progress[s.id]) && progress[s.id].prereqsMet && !progress[s.id].skipped && s.metric !== "check" && doable(s)).at(-1);
    if (keep) add(keep, "focus");
  }
  // Rotate the rest, so several skills of one kind take turns between sessions.
  const done = new Set(entries.filter((e) => toDay(e.date) < today).map((e) => toDay(e.date))).size;
  const others = skills.filter((s) => s.active && s.id !== focus?.id && s.priority !== "maintenance");
  others.map((_, i) => others[(i + done) % others.length]).forEach((s) => nextOn(s).forEach((st) => add(st, "training")));
  for (const slot of SLOTS) {
    for (const id of FALLBACK[slot]) {
      if (picks.some((p) => p.slot === slot)) break;
      const skill = skillById.get(id);
      const next = skill && nextOn(skill);
      if (next?.length) next.filter((s) => slotOf(s.skillId) === slot).forEach((s) => add(s, "balance"));
    }
    // The basic ladder is finished: keep its last step going.
    if (!picks.some((p) => p.slot === slot)) {
      const top = FALLBACK[slot].flatMap((id) => skillById.get(id)?.steps ?? []).filter((s) => isPassed(progress[s.id]) && s.metric !== "check" && doable(s)).at(-1);
      if (top) add(top, "balance");
    }
  }

  // With other workouts in the week: leave out what they trained yesterday or already cover, unless it's for the goal,
  // and make sure the muscles of the workout this day replaced still get theirs.
  const around = input.around;
  const spared: typeof picks = [];
  if (around) {
    const wanted = (p: (typeof picks)[number]) => p.why === "goal" || p.why === "focus";
    for (const p of picks) if (around.replaced.includes(p.slot) && (p.why === "training" || p.why === "balance")) p.why = "makesUp";
    const skip = (p: (typeof picks)[number]) => !wanted(p) && (around.yesterday.includes(p.slot) || (around.covered.includes(p.slot) && p.why === "balance"));
    spared.push(...picks.filter(skip));
    picks = picks.filter((p) => !skip(p));
  }

  // One move per slot first, goal moves first in each; then extras while there's room.
  const size = { easy: 4, medium: 6, hard: 7 }[input.easyWeek ? "easy" : intensity];
  const chosen: typeof picks = [];
  const firsts = SLOTS.flatMap((slot) => picks.filter((p) => p.slot === slot).slice(0, 1));
  const rank: Record<Why, number> = { goal: 0, stepBack: 1, swap: 1, makesUp: 1, focus: 1, training: 2, noEquipment: 2, balance: 2 };
  // When there isn't room for everything, the muscles that have waited longest go first.
  const lastDay = new Map<Slot, string>();
  for (const e of entries) {
    const [skill, day] = [stepById.get(e.stepId)?.skillId, toDay(e.date)];
    if (skill && day < today && day > (lastDay.get(slotOf(skill)) ?? "")) lastDay.set(slotOf(skill), day);
  }
  const waited = (p: (typeof picks)[number]) => lastDay.get(p.slot) ?? "";
  const turn = (p: (typeof picks)[number]) => (SLOTS.indexOf(p.slot) + done) % SLOTS.length;
  for (const p of [...firsts].sort((a, b) => rank[a.why] - rank[b.why] || waited(a).localeCompare(waited(b)) || turn(a) - turn(b))) if (chosen.length < size) chosen.push(p);
  const perSlot = (slot: Slot) => chosen.filter((c) => c.slot === slot).length;
  for (const p of picks) if (chosen.length < size && !chosen.includes(p) && perSlot(p.slot) < 2) chosen.push(p);
  // Hard days without other skills to add get chair dips and the like.
  if (intensity === "hard" && !input.easyWeek) {
    for (const id of ["DP", "CP"]) {
      if (chosen.length >= size) break;
      const next = skillById.get(id) && nextOn(skillById.get(id)!)[0];
      if (!next || around?.yesterday.includes(slotOf(next.skillId))) continue;
      const before = picks.length;
      add(next, "balance");
      if (picks.length > before && perSlot(picks.at(-1)!.slot) < 2) chosen.push(picks.at(-1)!);
    }
  }

  // The day after a hard session: a short one, with the muscles that worked yesterday left alone.
  if (lightDay) {
    for (const id of ["CO", "CP"]) {
      const next = skillById.get(id) && nextOn(skillById.get(id)!).find((s) => slotOf(s.skillId) === "core");
      if (!next || chosen.length >= 4) continue;
      const before = picks.length;
      add(next, "balance");
      if (picks.length > before) chosen.push(picks.at(-1)!);
    }
  }

  // Never less than three exercises, even if that means working something a second day, with less of it.
  for (const p of spared) if (chosen.length < 3) chosen.push(p);

  const items = chosen
    .sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || rank[a.why] - rank[b.why])
    .map((p): SessionItem => {
      const w = workload(p.step, entries, { intensity, today, best: progress[p.step.id]?.best, easyWeek: input.easyWeek, bodyweightKg: input.bodyweightKg, keepUp: isPassed(progress[p.step.id]) });
      const near = around?.yesterday.includes(p.slot) ? "yesterday" : around?.tomorrow.includes(p.slot) ? "tomorrow" : undefined;
      // One set less, but never below what it takes to finish the step.
      const least = inGoes(p.step) ? (w.sets >= p.step.target ? w.sets : 2) : w.value >= p.step.target ? Math.max(2, p.step.sets ?? 1) : 2;
      if (!near || input.easyWeek || w.sets <= least) return { ...p, ...w };
      return { ...p, ...w, sets: w.sets - 1, eased: near };
    });
  return { items, ...timeFor(items, settings.restTimerSec, eq.B === true, resting), lightDay, resting, leftOut: [...leftOut], spared: [...new Set(spared.filter((p) => around?.yesterday.includes(p.slot) && !chosen.includes(p)).map((p) => p.slot))] };
}

/** Where the time goes, in a few words. */
export function timeText({ fullBody, wrists, exercises, stretches }: SessionTime): string {
  return [`${fullBody} min full-body warm-up`, wrists && `${wrists} min wrists`, `${exercises} min exercises and rest`, `${stretches} min stretches`].filter(Boolean).join(", ");
}

/** What's being left out because of pain, and until when. */
export function restingText(resting: Joint[]): string | undefined {
  const joints = resting.filter((j) => j !== "other");
  const parts = [
    joints.length && `Nothing here puts weight on your ${joints.join(" or ")} until the pain has been gone for two weeks.`,
    resting.includes("other") && `Moves like the ones that hurt are left out until ${joints.length ? "then" : "the pain has been gone for two weeks"}.`,
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : undefined;
}

/** What each small extra loads, by a move that loads the same. */
const HABIT_LIKE: Record<string, string> = { PREP1: "HS0", PREP2: "HS3", PREP3: "BL1" };

/** Whether a small extra should wait, because of what hurt. Loosening up the wrists is fine until they need real rest. */
export function habitWaits(habitId: string, rules: PainRules, skills: Skill[]): boolean {
  const like = skills.flatMap((s) => s.steps).find((s) => s.id === HABIT_LIKE[habitId]);
  return !!like && (rules.barred(like) || (habitId !== "PREP1" && rules.hurt(like).length > 0));
}

/** Moves with nothing easier to go back to, and when they return. */
export const leftOutText = (leftOut: Step[]): string | undefined =>
  leftOut.length ? `Left out until two weeks after it hurt: ${leftOut.map((s) => s.name).join(", ")}.` : undefined;

/** Steps someone can already do, going by a few numbers they know. */
export function levelsFrom(n: { pushUps?: number; pullUps?: number; dips?: number; squats?: number; plankS?: number; wallHandstandS?: number; leanS?: number }): string[] {
  const out: string[] = [];
  const top = (value: number | undefined, table: [number, string][]) => {
    const hit = table.filter(([min]) => (value ?? 0) >= min).at(-1);
    if (hit) out.push(...table.slice(0, table.indexOf(hit) + 1).map(([, id]) => id));
  };
  // Lower steps are listed too, so each ladder has no gaps.
  top(n.pushUps, [[1, "PU1"], [1, "PU2"], [1, "PU3"], [3, "PU4"], [8, "PU5"], [16, "PU6"]]);
  top(n.pullUps, [[1, "PB1"], [1, "PB2"], [1, "PB3"], [1, "PB4"], [1, "PB5"], [5, "PB6"], [10, "PB7"], [12, "OAP1"]]);
  top(n.dips, [[1, "DP1"], [1, "DP2"], [1, "DP3"], [3, "DP4"], [12, "DP5"]]);
  top(n.squats, [[10, "SQ1"], [20, "SQ2"]]);
  top(n.plankS, [[30, "CO1"], [45, "CO2"]]);
  top(n.wallHandstandS, [[20, "HS0"], [20, "HS0b"], [30, "HS1"], [30, "HSU2"], [60, "HS2"]]);
  top(n.leanS, [[20, "PL1"]]);
  if ((n.pullUps ?? 0) >= 10 && (n.dips ?? 0) >= 10) out.push("MU1");
  return out;
}

/** Which skills to train for a goal: the goal itself as the focus, what leads to it, and the basics. */
export function trainingFor(goal: EndGoal | undefined, skills: Skill[], progress: Record<string, StepProgress>): { focus: string; training: string[] } {
  const way = skillsOnTheWay(goal, skills, progress);
  const focus = goal && "skillId" in goal ? goal.skillId : "";
  const training = new Set([...way, "PU", "PB", "SQ", "CO"].filter((id) => id !== focus));
  if (!focus) training.add("HS");
  return { focus, training: [...training] };
}

/** Training days spread over the week, with rest between them where there's room. */
export const DAY_SPREAD: Record<number, DayKey[]> = {
  1: ["Wed"], 2: ["Mon", "Thu"], 3: ["Mon", "Wed", "Fri"], 4: ["Mon", "Tue", "Thu", "Sat"], 5: ["Mon", "Tue", "Wed", "Fri", "Sat"], 6: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], 7: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
};

/** Why a move is in the session, in a few words. */
export function whyText(item: Pick<SessionItem, "why" | "waitingFor" | "slot">, goal: string | undefined, equipment: Record<Equipment, string>): string {
  switch (item.why) {
    case "goal": return goal ? `On the way to your goal: ${goal}` : "On the way to your goal";
    case "focus": return "Part of your main skill";
    case "training": return "A skill you're training";
    case "makesUp": return "Makes up for the workout this day replaced";
    case "stepBack": return "Something easier for now, because the harder one hurt or was too much";
    case "swap": return "The easier one you picked. Finish it in full and the harder one comes back";
    case "noEquipment": return `Keeps you strong until you have ${(item.waitingFor?.needs ?? []).map((e) => equipment[e].toLowerCase()).join(" or ") || "the equipment for the next step"}`;
    case "balance": return { balance: "Keeps your balance sharp", push: "Keeps your pushing strong", pull: "Keeps your pulling strong", legs: "Keeps your legs strong", core: "Keeps your middle strong" }[item.slot];
  }
}

export const SLOT_WORDS: Record<Slot, string> = { balance: "balance", push: "pushing muscles", pull: "pulling muscles", legs: "legs", core: "middle" };

/** Why there's one set less, if there is. */
export const easedText = (item: Pick<SessionItem, "eased" | "slot">): string | undefined =>
  item.eased && `One set less, as your own workout ${item.eased === "yesterday" ? "trained" : "trains"} your ${SLOT_WORDS[item.slot]} ${item.eased}`;

/** How today's amount compares with last time, or nothing on a first go. */
export function changeText(item: Pick<SessionItem, "change" | "last" | "value">): string | undefined {
  switch (item.change) {
    case "up": return `Up from ${item.last} last time`;
    case "down": return `Down from ${item.last}, because last time was too much`;
    case "same": return "Same as last time";
    case "break": return "Eased off, as it's been a while";
    case "easyWeek": return "Less than usual: it's your easy week";
    default: return undefined;
  }
}
