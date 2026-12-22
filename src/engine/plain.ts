// Plain-language phrasing and simple motivation stats. Pure functions.
import { STEP_PLAIN } from "../data/plain";
import { toDay, weekStart } from "./dates";
import type { Dose, Step } from "./types";

/** A step's target in everyday words, e.g. "Hold it for 20 seconds, 3 times". */
export function plainTarget(step: Step, bodyweightKg?: number, target = step.target): string {
  if (step.metric === "check") return STEP_PLAIN[step.id]?.test ?? step.criterion;
  const side = step.metric === "hold_s_each_side" || step.metric === "reps_each_side" ? " on each side" : "";
  const sets = step.sets && step.sets > 1 ? step.sets : 0;
  let text: string;
  if (step.metric === "hold_s" || step.metric === "hold_s_each_side") {
    text = `Hold it for ${target} second${target === 1 ? "" : "s"}${sets ? `, ${sets} times` : ""}${side}`;
  } else {
    text = sets ? `${sets} sets of ${target}${side}` : target === 1 ? `1 good-form rep${side}` : `${target} in a row${side}`;
  }
  if (step.minAddedPctBW) {
    text += bodyweightKg
      ? ` with at least ${Math.ceil(((bodyweightKg * step.minAddedPctBW) / 100) * 2) / 2} kg extra`
      : ` with extra weight of ${step.minAddedPctBW}% of your body weight`;
  }
  return text;
}

/** How much to do in one session, e.g. "3 sets of 7" or "2 holds of 10 seconds on each side". */
export function doseText(step: Step, dose: Dose): string {
  if (step.metric === "check") return plainTarget(step);
  const { sets, value } = dose;
  const side = step.metric.endsWith("each_side") ? " on each side" : "";
  if (step.metric.startsWith("hold")) return `${sets === 1 ? "1 hold" : `${sets} holds`} of ${value} second${value === 1 ? "" : "s"}${side}`;
  if (value === 1) return sets === 1 ? `1 good one${side}` : `1 at a time, ${sets} times${side}`;
  return sets === 1 ? `${value} in a row${side}` : `${sets} sets of ${value}${side}`;
}

/** Current and goal weight in one line, leaving out whichever isn't set. */
export function weightSummary(nowKg?: number, goalKg?: number): string {
  if (nowKg) return `${nowKg} kg now${goalKg ? `, goal ${goalKg} kg` : ""}`;
  return goalKg ? `Goal ${goalKg} kg, no weight saved yet` : "Save your weight and see how it changes";
}

/** A number typed into a box; undefined when it's blank or can't be read. */
export function typedNumber(text: string): number | undefined {
  const n = Number(text.trim().replace(",", "."));
  return text.trim() === "" || Number.isNaN(n) ? undefined : n;
}

export interface WeekStreak {
  /** Weeks in a row that reached the session target. The week in progress counts once it's reached. */
  streak: number;
  /** Days this week with at least one logged session, sorted. */
  thisWeek: string[];
  metThisWeek: boolean;
  target: number;
}

export function weekStreak(entryDates: string[], today: string, target: number): WeekStreak {
  const days = new Set(entryDates.map((d) => toDay(d)));
  const perWeek = new Map<string, number>();
  for (const d of days) perWeek.set(weekStart(d), (perWeek.get(weekStart(d)) ?? 0) + 1);
  const goal = Math.max(1, target);
  const current = weekStart(today);
  const metThisWeek = (perWeek.get(current) ?? 0) >= goal;
  let streak = metThisWeek ? 1 : 0;
  let wk = prevWeek(current);
  while ((perWeek.get(wk) ?? 0) >= goal) {
    streak++;
    wk = prevWeek(wk);
  }
  const thisWeek = [...days].filter((d) => weekStart(d) === current && d <= today).sort();
  return { streak, thisWeek, metThisWeek, target: goal };
}

function prevWeek(monday: string): string {
  const [y, m, d] = monday.split("-").map(Number);
  return weekStart(toDay(new Date(y, m - 1, d - 7)));
}

/** How close a step is to being achieved, in words. */
export function levelUpStatus(cleanSessions: number, needed: number): string {
  const left = needed - cleanSessions;
  if (left <= 0) return "Ready to level up";
  if (cleanSessions === 0) return `Hit the target in ${needed} session${needed === 1 ? "" : "s"} to level up`;
  return `${left} more session${left === 1 ? "" : "s"} at target to level up`;
}
