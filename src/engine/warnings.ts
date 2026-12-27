// Rules E5-E8: overload, deload, pain, regression. Pain handling is conservative guidance, not medical advice.
import { addDays, daysBetween, toDay, weekStart } from "./dates";
import { JOINTS, PAIN_WINDOW_DAYS, restOf } from "./pain";
import { didHurt, goesDone, inGoes, easierStep, entryMeetsTarget, isHold, noneWorked } from "./progress";
import { floorOf as leastOf } from "./workload";
import type { Entry, Settings, Skill, Step, StepProgress } from "./types";

export type WarningLevel = "info" | "warn" | "stop";

export interface Warning {
  id: string;
  rule: "E5a" | "E5b" | "E5c" | "E6" | "E7" | "E8";
  level: WarningLevel;
  title: string;
  message: string;
  skillIds?: string[];
  stepIds?: string[];
}

const SLOWER = "More goals means slower progress on each.";

// ---------- E5 overload ----------

/** Strength skills that count against the cap: active, and not parked, maintenance-only or one of the basics. */
export function activeStrengthSkills(skills: Skill[]): Skill[] {
  return skills.filter((s) => s.active && !s.basic && s.kind === "strength" && s.priority !== "parked" && s.priority !== "maintenance");
}

/** E5a, checked before activation: would activating this skill exceed the cap? */
export function wouldExceedCap(skills: Skill[], skillId: string, cap: number): boolean {
  const skill = skills.find((s) => s.id === skillId);
  if (!skill || skill.basic || skill.kind !== "strength") return false;
  const current = activeStrengthSkills(skills).filter((s) => s.id !== skillId).length;
  return current + 1 > cap;
}

export function capWarning(skills: Skill[], cap: number): Warning | null {
  const active = activeStrengthSkills(skills);
  if (active.length <= cap) return null;
  return {
    id: "E5a",
    rule: "E5a",
    level: "warn",
    title: `${active.length} hard strength skills at once (suggested: ${cap})`,
    message: `${SLOWER} Consider putting one on hold: ${active.map((s) => s.name).join(", ")}.`,
    skillIds: active.map((s) => s.id),
  };
}

const stepStraightArm = (skill: Skill, step: Step) => step.straightArm ?? skill.straightArm;

/** E5b: more than one straight-arm skill newly started (activated) or newly progressed (a straight-arm step achieved) this week. */
export function straightArmWarning(skills: Skill[], progress: Record<string, StepProgress>, today: string): Warning | null {
  const wk = weekStart(today);
  const inWeek = (d?: string) => !!d && weekStart(toDay(d)) === wk;
  const hits = skills.filter((skill) => {
    const arm = skill.straightArm || skill.steps.some((st) => stepStraightArm(skill, st));
    if (!arm || !skill.active) return false;
    if (skill.straightArm && inWeek(skill.activatedOn)) return true;
    return skill.steps.some((st) => stepStraightArm(skill, st) && inWeek(progress[st.id]?.achievedOn));
  });
  if (hits.length <= 1) return null;
  return {
    id: "E5b",
    rule: "E5b",
    level: "warn",
    title: "Several straight-arm skills moved up this week",
    message: `${hits.map((s) => s.name).join(", ")} were all started or progressed this week. The cords that join muscle to bone (tendons) get stronger more slowly than muscles, so keep one of them at its current step for now. ${SLOWER}`,
    skillIds: hits.map((s) => s.id),
  };
}

interface WeekStats {
  volume: number;
  frequency: number;
  intensityOrder: number;
  intensityValue: number;
}

function weekStats(skill: Skill, entries: Entry[], from: string, to: string): WeekStats | null {
  const order = new Map(skill.steps.map((s) => [s.id, s.order]));
  const inRange = entries.filter((e) => {
    const d = toDay(e.date);
    return order.has(e.stepId) && d >= from && d <= to;
  });
  if (!inRange.length) return null;
  const days = new Set(inRange.map((e) => toDay(e.date)));
  let volume = 0;
  let intensityOrder = 0;
  let intensityValue = 0;
  for (const e of inRange) {
    const o = order.get(e.stepId)!;
    const maxSet = Math.max(0, ...e.sets.map((s) => s.value));
    volume += e.sets.reduce((a, s) => a + s.value, 0);
    if (o > intensityOrder) {
      intensityOrder = o;
      intensityValue = maxSet;
    } else if (o === intensityOrder) intensityValue = Math.max(intensityValue, maxSet);
  }
  return { volume, frequency: days.size, intensityOrder, intensityValue };
}

/** E5c: volume, intensity and frequency all raised for one skill versus last week. */
export function tripleRaiseWarning(skills: Skill[], entries: Entry[], today: string): Warning | null {
  const thisStart = weekStart(today);
  const prevStart = addDays(thisStart, -7);
  const prevEnd = addDays(thisStart, -1);
  const hits = skills.filter((skill) => {
    const cur = weekStats(skill, entries, thisStart, toDay(today));
    const prev = weekStats(skill, entries, prevStart, prevEnd);
    if (!cur || !prev) return false;
    const intensityUp =
      cur.intensityOrder > prev.intensityOrder ||
      (cur.intensityOrder === prev.intensityOrder && cur.intensityValue > prev.intensityValue);
    return cur.volume > prev.volume && cur.frequency > prev.frequency && intensityUp;
  });
  if (!hits.length) return null;
  return {
    id: "E5c",
    rule: "E5c",
    level: "warn",
    title: "More, harder and more often, all at once",
    message: `${hits.map((s) => s.name).join(", ")}: this week you did more sets, harder versions and more sessions. Increase only one or two of those at a time. ${SLOWER}`,
    skillIds: hits.map((s) => s.id),
  };
}

// ---------- E6 deload ----------

export interface DeloadInfo {
  isDeload: boolean;
  /** 1-based week number in the current program. */
  weekNumber: number;
  /** Monday the next deload week starts (or this one, if in deload). */
  nextDeloadStart: string;
}

export function deloadInfo(settings: Pick<Settings, "programStartDate" | "deloadEveryWeeks">, today: string): DeloadInfo {
  const n = settings.deloadEveryWeeks;
  const start = weekStart(settings.programStartDate);
  const weekIndex = Math.max(0, Math.floor(daysBetween(start, toDay(today)) / 7));
  const weekNumber = weekIndex + 1;
  if (n <= 0) return { isDeload: false, weekNumber, nextDeloadStart: "" };
  const isDeload = weekNumber % n === 0;
  const weeksAhead = isDeload ? 0 : n - (weekNumber % n);
  return { isDeload, weekNumber, nextDeloadStart: addDays(start, (weekIndex + weeksAhead) * 7) };
}

/** Deload week target: hold targets are halved; reps unchanged; weighted work is skipped. */
export function deloadTarget(step: Step): number {
  return isHold(step) ? Math.max(1, Math.ceil(step.target / 2)) : step.target;
}

export function deloadWarning(info: DeloadInfo): Warning | null {
  if (!info.isDeload) return null;
  return {
    id: "E6",
    rule: "E6",
    level: "info",
    title: `Easy week (week ${info.weekNumber})`,
    message: "Every few weeks an easier week lets your body catch up. Roughly halve hold times and skip weighted work. Sessions this week don't count toward levelling up.",
  };
}

// ---------- E7 pain ----------

export function painWarnings(entries: Entry[], today: string): Warning[] {
  const t = toDay(today);
  const recent = entries.filter((e) => {
    const age = daysBetween(toDay(e.date), t);
    return age >= 0 && age < PAIN_WINDOW_DAYS && e.pain?.length;
  });
  const out: Warning[] = [];
  for (const joint of JOINTS) {
    const rest = restOf(joint, entries, t);
    if (rest) {
      out.push({
        id: `E7-stop-${joint}`,
        rule: "E7",
        level: "stop",
        title: `Stop the skills that hurt your ${joint}`,
        message: `You logged ${rest.sharp ? "sharp pain" : "pain on 3 or more days"}, and it hasn't been gone for two weeks yet. Stop the skills involved and see a doctor or physiotherapist before you start them again. Never train through sharp pain. This is not medical advice.`,
        stepIds: rest.stepIds,
      });
      continue;
    }
    const hits = recent.flatMap((e) =>
      (e.pain ?? []).filter((p) => p.joint === joint && p.level >= 2).map((p) => ({ e, level: p.level })),
    );
    if (hits.length >= 2) {
      const stepIds = [...new Set(hits.map((h) => h.e.stepId))];
      out.push({
        id: `E7-${joint}`,
        rule: "E7",
        level: "warn",
        title: `${joint[0].toUpperCase()}${joint.slice(1)} pain twice in ${PAIN_WINDOW_DAYS} days`,
        message: `Go back one step to an easier move on the skills involved, do fewer sets, and warm up your ${joint} thoroughly. Never train through sharp pain. This is not medical advice.`,
        stepIds,
      });
    }
  }
  return out;
}

// ---------- E8 regression ----------

export interface RegressionSuggestion {
  stepId: string;
  previousStepId?: string;
  regression?: string;
}

export const REGRESSION_AFTER = 3;

/** Good sessions on the easier step that bring the harder one back, when none of them was the full amount. */
const GOOD_SESSIONS_BACK = 3;

/** Has a step been done in full? A session that felt too hard needs a second one to back it up. */
export function doneInFull(step: Step, entries: Entry[], bodyweightKg?: number): boolean {
  const full = entries.filter((e) => e.stepId === step.id && entryMeetsTarget(step, e, { achieveAfterCleanSessions: 1, bodyweightKg }));
  return full.length >= 2 || full.some((e) => e.feel !== "hard");
}

/** Less than half of what was asked, or no good set at all. */
function fellFarShort(step: Step, e: Entry): boolean {
  if (inGoes(step)) return goesDone(e.sets) < (e.plan ? e.plan.sets * e.plan.value : leastOf(step)) / 2 || !goesDone(e.sets);
  const best = (side?: "L" | "R") => Math.max(0, ...e.sets.filter((s) => s.clean && (!side || s.side === side)).map((s) => s.value));
  const sides = [...new Set(e.sets.map((s) => s.side))];
  const did = Math.min(...sides.map((s) => best(s)));
  return did <= 0 || did < (e.plan?.value ?? leastOf(step)) / 2;
}

/** Has the easier step gone well enough since `since` to try the harder one again? */
function readyAgain(easier: Step, entries: Entry[], since: string, bodyweightKg?: number): boolean {
  const done = entries.filter((e) => e.stepId === easier.id && e.date > since && !didHurt(e) && e.sets.length);
  return doneInFull(easier, done, bodyweightKg)
    || done.filter((e) => e.sets.every((s) => s.clean)).length >= GOOD_SESSIONS_BACK;
}

/**
 * E8: the last 3 sessions on a step got nowhere near what was asked, or the last one got nothing at all, and the easier step
 * hasn't been done well since.
 */
export function regressionSuggestions(skills: Skill[], entries: Entry[], bodyweightKg?: number): RegressionSuggestion[] {
  const out: RegressionSuggestion[] = [];
  for (const skill of skills) {
    for (const step of skill.steps) {
      const last = entries
        .filter((e) => e.stepId === step.id && e.sets.length)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, REGRESSION_AFTER);
      if (!last.length) continue;
      if ((step.metric !== "check" && noneWorked(last[0].sets)) || (last.length === REGRESSION_AFTER && last.every((e) => fellFarShort(step, e)))) {
        const prev = easierStep(skills, step);
        if (prev && readyAgain(prev, entries, last[0].date, bodyweightKg)) continue;
        const s: RegressionSuggestion = { stepId: step.id };
        if (prev) s.previousStepId = prev.id;
        if (step.regression) s.regression = step.regression;
        out.push(s);
      }
    }
  }
  return out;
}
