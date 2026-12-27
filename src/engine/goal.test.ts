import { describe, expect, it } from "vitest";
import { SKILLS } from "../data/skills";
import { defaultSettings } from "../data/startingState";
import { goalChoices, goalView } from "./goal";
import { computeProgress } from "./progress";
import type { Override } from "./types";

const progressWith = (...done: string[]) =>
  computeProgress(SKILLS, [], done.map((stepId): Override => ({ stepId, status: "achieved" })), { achieveAfterCleanSessions: 2 });

describe("the end goal", () => {
  it("isn't chosen for anyone in advance", () => {
    expect(defaultSettings("2026-12-22").endGoal).toBeUndefined();
    expect(goalView(undefined, SKILLS, {})).toBeUndefined();
  });

  it("offers every skill, ending at its last step that can't be skipped", () => {
    const choices = goalChoices(SKILLS);
    expect(choices.map((c) => c.skillId)).toEqual(SKILLS.map((s) => s.id));
    expect(choices.find((c) => c.skillId === "MU")!.stepId).toBe("MU7"); // the ring one is optional
    expect(choices.find((c) => c.skillId === "PL")!.stepId).toBe("PL6");
  });

  it("counts the steps done on the way and finds the next one", () => {
    const v = goalView({ skillId: "PL", stepId: "PL6" }, SKILLS, progressWith("PL1", "PL2"))!;
    expect(v.label).toBe("Planche");
    expect(v.done).toBe(2);
    expect(v.steps.at(-1)!.id).toBe("PL6");
    expect(v.steps.some((s) => s.optional)).toBe(false);
    expect(v.next?.id).toBe("PL3");
    expect(v.reached).toBe(false);
  });

  it("is reached when its own step is done, even if earlier ones were never ticked", () => {
    const v = goalView({ skillId: "PL", stepId: "PL6" }, SKILLS, progressWith("PL6"))!;
    expect(v.reached).toBe(true);
    expect(v.next).toBeUndefined();
  });

  it("isn't reached by skipping the last step", () => {
    const done: Override[] = ["PL1", "PL2", "PL3", "PL4", "PL5"].map((stepId) => ({ stepId, status: "achieved" }));
    const p = computeProgress(SKILLS, [], [...done, { stepId: "PL6", skipped: true }], { achieveAfterCleanSessions: 2 });
    const v = goalView({ skillId: "PL", stepId: "PL6" }, SKILLS, p)!;
    expect(v.reached).toBe(false);
    expect(v.next?.id).toBe("PL6");
  });

  it("names the skills to build first instead of sending a beginner to a locked step", () => {
    const start = goalView({ skillId: "OA", stepId: "OA11" }, SKILLS, progressWith())!;
    expect(start.next).toBeUndefined();
    expect(start.comesFirst.map((s) => s.id)).toEqual(["HS", "PR"]);
    const ready = goalView({ skillId: "OA", stepId: "OA11" }, SKILLS, progressWith("HS6", "PR6"))!;
    expect(ready.next?.id).toBe("OA1");
    expect(ready.comesFirst).toEqual([]);
  });

  it("tells wall and no-wall handstand push-ups apart", () => {
    const wall = goalView({ skillId: "HSU", stepId: "HSU5" }, SKILLS, {})!;
    const free = goalView({ skillId: "HSU", stepId: "HSU8" }, SKILLS, {})!;
    expect(wall.label).toBe("Handstand push-up against a wall");
    expect(wall.steps.at(-1)!.id).toBe("HSU5");
    expect(free.label).toBe("Handstand push-up with no wall");
    expect(free.steps.length).toBeGreaterThan(wall.steps.length);
  });

  it("shows a goal in the person's own words, with no steps to track", () => {
    const v = goalView({ text: "  Do a backflip " }, SKILLS, {})!;
    expect(v.label).toBe("Do a backflip");
    expect(v.steps).toEqual([]);
    expect(v.reached).toBe(false);
    expect(goalView({ text: "   " }, SKILLS, {})).toBeUndefined();
  });
});
