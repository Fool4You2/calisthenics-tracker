// What a brand-new device starts with. It says nothing about the person: their weight, equipment and
// progress stay blank until they fill them in during setup.
import type { Settings } from "../engine/types";

export const STARTING_STATE = {
  focusSkillId: "HS",
  activeSkills: ["HS", "HSU", "PR", "PL", "AB", "CP"],
  parkedSkills: ["OA", "FL", "BL", "MU", "HFL", "OAP", "OPU", "PS"],
  // Two sessions with rest days between them.
  schedule: {
    Mon: "cal_day1", Tue: "rest", Wed: "rest", Thu: "cal_day2",
    Fri: "rest", Sat: "rest", Sun: "rest",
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
    programStartDate: today,
    // null: not answered yet.
    equipment: { P: null, B: null, W: null, R: null, V: null, D: null },
    onboarded: false,
  };
}
