// Appendix A: starting state applied on first launch; the onboarding wizard confirms or changes it.
import type { Override, Settings } from "../engine/types";

export const STARTING_STATE = {
  bodyweightKg: 62,
  targetWeightKg: 70,
  focusSkillId: "HS",
  activeSkills: ["HS", "HSU", "PR", "PL", "AB", "CP"],
  parkedSkills: ["OA", "FL", "BL", "MU", "HFL", "OAP", "OPU", "PS"],
  progress: {
    AB1: { status: "in_progress", best: 15 },
    AB2: { status: "available", best: 0 },
    AB4: { status: "maintenance", best: 20 },
    CP1: { status: "achieved" },
    CP2: { status: "in_progress", best: 10 },
    HS1: { status: "unknown" },
    HS2: { status: "unknown" },
  } as Record<string, Omit<Override, "stepId">>,
  milestone: { id: "HSU5", label: "Wall handstand push-ups, all the way down", targetDate: "2027-07-31", confirmWithUser: true },
  schedule: {
    Mon: "gym_upper", Tue: "cal_day1", Wed: "gym_legs", Thu: "cal_day2",
    Fri: "gym_upper_arms", Sat: "rest", Sun: "rest",
  } as Settings["schedule"],
};

export function defaultSettings(today: string): Settings {
  return {
    focusSkillId: STARTING_STATE.focusSkillId,
    maxActiveStrengthSkills: 3,
    deloadEveryWeeks: 4,
    restTimerSec: 90,
    achieveAfterCleanSessions: 2,
    schedule: { ...STARTING_STATE.schedule },
    targetWeightKg: STARTING_STATE.targetWeightKg,
    programStartDate: today,
    // Parallettes, wall, pull-up bar: stated. Rings, pole, straight dip bar: unknown until onboarding.
    equipment: { P: true, W: true, B: true, R: null, V: null, D: null },
    hspuMeaning: "unconfirmed",
    milestone: {
      id: STARTING_STATE.milestone.id,
      label: STARTING_STATE.milestone.label,
      targetDate: STARTING_STATE.milestone.targetDate,
      // "within about 8 months of late Nov 2026"
      startDate: "2026-11-30",
    },
    onboarded: false,
  };
}

export function startingOverrides(): Override[] {
  return Object.entries(STARTING_STATE.progress).map(([stepId, o]) => ({ stepId, ...o }));
}
