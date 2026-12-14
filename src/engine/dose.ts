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
        hints.push("Daily, short and low-fatigue: 1-10 min beats one long weekly session.");
      } else if (skill.kind === "strength") {
        hints.push("Train hard and first in the session, 2-3 times a week, 24-48 h apart.");
        if (hoursSinceLast !== undefined && hoursSinceLast >= 0 && hoursSinceLast < MIN_REST_HOURS) {
          tooSoon = true;
          const ago = hoursSinceLast < 1 ? "less than an hour" : `${Math.round(hoursSinceLast)} h`;
          hints.push(`Trained ${ago} ago: give it 24-48 h before going hard again.`);
        }
      } else if (skill.kind === "mixed") {
        hints.push("Practise technique often; leave 24-48 h after hard strength efforts.");
      }
      if (skill.id === "HS" && !isPassed(progress["HS6"])) {
        hints.push("Early handstand: about 70% wall drills, 30% freestanding attempts. Daily short dose plus 2-3 harder sessions a week.");
      }
      const h: DoseHint = { skillId: skill.id, hints, tooSoon };
      if (hoursSinceLast !== undefined) h.hoursSinceLast = hoursSinceLast;
      return h;
    });
}
