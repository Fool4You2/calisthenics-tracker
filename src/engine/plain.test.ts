import { describe, expect, it } from "vitest";
import { COACH_NOTES, mistakesFor, SKILL_MISTAKES, STEP_MISTAKES, WARMUP } from "../data/coach";
import { SKILL_PLAIN, STEP_PLAIN } from "../data/plain";
import { SKILLS } from "../data/skills";
import { levelUpStatus, plainTarget, readAmounts, typedNumber, weekCells, weekStreak, weightSummary } from "./plain";
import type { Step } from "./types";

const step = (over: Partial<Step>): Step => ({
  id: "X1", skillId: "X", order: 1, name: "X", criterion: "", metric: "hold_s", target: 10, requires: [], cues: [], src: "", ...over,
});

describe("plain-language library", () => {
  it("describes every skill and every step", () => {
    for (const s of SKILLS) {
      expect(SKILL_PLAIN[s.id], s.id).toBeTruthy();
      for (const st of s.steps) expect(STEP_PLAIN[st.id]?.look, st.id).toBeTruthy();
    }
  });
  it("gives every checklist step a plain test", () => {
    for (const st of SKILLS.flatMap((s) => s.steps).filter((s) => s.metric === "check")) {
      expect(STEP_PLAIN[st.id]?.test, st.id).toBeTruthy();
    }
  });
  it("has no entries for steps that don't exist", () => {
    const ids = new Set(SKILLS.flatMap((s) => s.steps.map((st) => st.id)));
    for (const id of Object.keys(STEP_PLAIN)) expect(ids.has(id), id).toBe(true);
  });
});

describe("plainTarget", () => {
  it("phrases holds", () => {
    expect(plainTarget(step({ metric: "hold_s", target: 20, sets: 3 }))).toBe("Hold it for 20 seconds, 3 times");
    expect(plainTarget(step({ metric: "hold_s", target: 10 }))).toBe("Hold it for 10 seconds");
    expect(plainTarget(step({ metric: "hold_s_each_side", target: 5 }))).toBe("Hold it for 5 seconds on each side");
  });
  it("phrases reps", () => {
    expect(plainTarget(step({ metric: "reps", target: 6, sets: 3 }))).toBe("3 sets of 6");
    expect(plainTarget(step({ metric: "reps", target: 5 }))).toBe("5 in a row");
    expect(plainTarget(step({ metric: "reps", target: 1 }))).toBe("1 good-form rep");
    expect(plainTarget(step({ metric: "reps_each_side", target: 3, sets: 3 }))).toBe("3 sets of 3 on each side");
  });
  it("turns a bodyweight percentage into kilograms when bodyweight is known", () => {
    const s = step({ metric: "reps", target: 1, minAddedPctBW: 20 });
    expect(plainTarget(s, 62)).toBe("1 good-form rep with at least 12.5 kg extra");
    expect(plainTarget(s)).toBe("1 good-form rep with extra weight of 20% of your body weight");
  });
  it("uses the plain test for checklist steps", () => {
    expect(plainTarget(step({ id: "MU1", metric: "check" }))).toBe(STEP_PLAIN.MU1.test);
  });
});

describe("weekStreak", () => {
  // 2026-12-14 is a Monday.
  it("counts finished weeks that met the target, and doesn't break on the week in progress", () => {
    const dates = ["2026-11-24", "2026-11-26", "2026-12-01", "2026-12-03T18:00:00", "2026-12-08", "2026-12-10"];
    const r = weekStreak(dates, "2026-12-14", 2);
    expect(r.streak).toBe(3);
    expect(r.thisWeek).toEqual([]);
    expect(r.metThisWeek).toBe(false);
  });
  it("adds the current week once it's met", () => {
    const r = weekStreak(["2026-12-08", "2026-12-10", "2026-12-14", "2026-12-16"], "2026-12-16", 2);
    expect(r.streak).toBe(2);
    expect(r.thisWeek).toEqual(["2026-12-14", "2026-12-16"]);
    expect(r.metThisWeek).toBe(true);
  });
  it("counts several entries on one day once", () => {
    const r = weekStreak(["2026-12-08", "2026-12-08T09:00:00", "2026-12-08T19:00:00"], "2026-12-14", 2);
    expect(r.streak).toBe(0);
  });
  it("stops at a missed week", () => {
    const r = weekStreak(["2026-11-24", "2026-11-26", "2026-12-08", "2026-12-10"], "2026-12-14", 2);
    expect(r.streak).toBe(1);
  });
});

describe("levelUpStatus", () => {
  it("says how many more clean sessions are needed", () => {
    expect(levelUpStatus(0, 2)).toBe("Hit the target in 2 sessions to level up");
    expect(levelUpStatus(1, 2)).toBe("1 more session at target to level up");
    expect(levelUpStatus(2, 2)).toBe("Ready to level up");
  });
});

describe("coaching notes", () => {
  it("covers every skill with common mistakes", () => {
    for (const s of SKILLS) expect(SKILL_MISTAKES[s.id]?.length, s.id).toBeGreaterThanOrEqual(3);
  });
  it("only has step notes for steps that exist", () => {
    const ids = new Set(SKILLS.flatMap((s) => s.steps.map((st) => st.id)));
    for (const id of Object.keys(STEP_MISTAKES)) expect(ids.has(id), id).toBe(true);
    for (const id of Object.keys(SKILL_MISTAKES)) expect(SKILLS.some((s) => s.id === id), id).toBe(true);
  });
  it("shows a step's own notes first and caps the list", () => {
    const list = mistakesFor("FL2", "FL");
    expect(list[0]).toBe(STEP_MISTAKES.FL2[0]);
    expect(list.length).toBeLessThanOrEqual(4);
    expect(mistakesFor("HS3", "HS", 2)).toHaveLength(2);
  });
  it("has a warm-up and notes with real content, ending in full stops", () => {
    expect(WARMUP.length).toBeGreaterThanOrEqual(3);
    for (const part of WARMUP) {
      expect(part.moves.length).toBeGreaterThan(0);
      for (const m of part.moves) expect(m.how.length).toBeGreaterThan(20);
    }
    for (const n of COACH_NOTES) for (const p of n.points) expect(p, p).toMatch(/[.!]$/);
    for (const list of Object.values({ ...SKILL_MISTAKES, ...STEP_MISTAKES })) for (const p of list) expect(p, p).toMatch(/[.!]$/);
  });
});

describe("body weight in words", () => {
  it("says what's known, and never prints a missing number", () => {
    expect(weightSummary(62, 70)).toBe("62 kg now, goal 70 kg");
    expect(weightSummary(62, undefined)).toBe("62 kg now");
    expect(weightSummary(undefined, 70)).toBe("Goal 70 kg, no weight saved yet");
    expect(weightSummary(undefined, undefined)).toBe("Save your weight and see how it changes");
  });
});

describe("numbers typed into a box", () => {
  it("reads decimals with a dot or a comma", () => {
    expect(typedNumber("62.5")).toBe(62.5);
    expect(typedNumber(" 62,5 ")).toBe(62.5);
    expect(typedNumber("0")).toBe(0);
  });
  it("treats blank or unreadable text as not answered", () => {
    expect(typedNumber("  ")).toBeUndefined();
    expect(typedNumber("about ten")).toBeUndefined();
  });
});

describe("amounts typed in for a step", () => {
  const typed = (o: Partial<Parameters<typeof readAmounts>[0]> = {}) => readAmounts({ metric: "reps", sets: "3", target: "8", altTarget: "", minAddedPctBW: "", ...o });
  it("reads a comma as a decimal point, in whole reps or seconds", () => {
    expect(typed({ metric: "hold_s", target: "22,5" })).toEqual({ sets: 3, target: 23 });
    expect(typed({ minAddedPctBW: "12,5", altTarget: "30" })).toEqual({ sets: 3, target: 8, minAddedPctBW: 12.5, altTarget: 30 });
  });
  it("says what's wrong instead of saving something it can't read", () => {
    for (const bad of ["about ten", "5-6", "0", "-3", "Infinity", ""]) expect(typed({ target: bad }), bad).toHaveProperty("problem");
    expect(typed({ sets: "x" })).toHaveProperty("problem");
    expect(typed({ altTarget: "1:30" })).toHaveProperty("problem");
    expect(typed({ metric: "check", target: "", sets: "" })).toEqual({ sets: 1, target: 1 });
  });
});

describe("the week at the top of Home", () => {
  const cells = weekCells("2026-12-30", new Set(["2026-12-28", "2026-12-30"]), (d) => d === "2026-12-30" || d === "2027-01-01");
  it("runs from Monday to Sunday with the dates, also into a new month", () => {
    expect(cells.map((c) => `${c.key} ${c.date}`)).toEqual(["Mon 28", "Tue 29", "Wed 30", "Thu 31", "Fri 1", "Sat 2", "Sun 3"]);
  });
  it("marks one day as today", () => {
    expect(cells.filter((c) => c.isToday).map((c) => c.key)).toEqual(["Wed"]);
  });
  it("shows a day as trained rather than planned once it's done", () => {
    expect(cells.map((c) => c.state)).toEqual(["done", undefined, "done", undefined, "planned", undefined, undefined]);
  });
});
