// Rule E9: dose hints (T1, T7, T11).
import { isPassed } from "./progress";
import type { Entry, Skill, StepProgress } from "./types";

export interface DoseHint {
  skillId: string;
  hints: string[];
  /** Strength skill trained less than 24 h ago. */
  tooSoon: boolean;
  hoursSinceLast?: number;
}

export const MIN_REST_HOURS = 24;

export function doseHints(
  skills: Skill[],
  entries: Entry[],
  progress: Record<string, StepProgress>,
  now: Date,
): DoseHint[] {
  return skills
    .filter((s) => s.active)
    .map((skill) => {
      const ids = new Set(skill.steps.map((s) => s.id));
      const last = entries
        .filter((e) => ids.has(e.stepId))
        .reduce<string | undefined>((m, e) => (!m || e.date > m ? e.date : m), undefined);
      const hoursSinceLast = last ? (now.getTime() - new Date(last).getTime()) / 3_600_000 : undefined;
      const hints: string[] = [];
      let tooSoon = false;
      if (skill.kind === "technique") {
        hints.push("A little every day: 1-10 minutes, stopping before you get tired, beats one long session a week.");
      } else if (skill.kind === "strength") {
        hints.push("Do it first in your session, when you're fresh, 2-3 times a week with a day or two of rest between.");
        if (hoursSinceLast !== undefined && hoursSinceLast >= 0 && hoursSinceLast < MIN_REST_HOURS) {
          tooSoon = true;
          const ago = hoursSinceLast < 1 ? "less than an hour" : `${Math.round(hoursSinceLast)} hours`;
          hints.push(`Trained ${ago} ago: give it a day or two before going hard again.`);
        }
      } else if (skill.kind === "mixed") {
        hints.push("Practise the movement often, but leave a day or two after a hard, tiring session.");
      }
      if (skill.id === "HS" && !isPassed(progress["HS6"])) {
        hints.push("For now, do about 7 goes at the wall for every 3 without it. A few minutes every day, plus 2-3 longer sessions a week.");
      }
      const h: DoseHint = { skillId: skill.id, hints, tooSoon };
      if (hoursSinceLast !== undefined) h.hoursSinceLast = hoursSinceLast;
      return h;
    });
}
