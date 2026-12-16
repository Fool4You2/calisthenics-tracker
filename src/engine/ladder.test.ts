import { describe, expect, it } from "vitest";
import { STARTING_EASIER } from "../data/coach";
import { SKILLS } from "../data/skills";
import { currentStep, neighboursOf, normalise, searchSkills, tokensOf } from "./ladder";
import type { StepProgress } from "./types";

const ids = (q: string) => searchSkills(SKILLS, q).map((h) => h.skill.id);
const prog = (done: string[], inProgress?: string): Record<string, StepProgress> =>
  Object.fromEntries(
    SKILLS.flatMap((s) => s.steps).map((t) => [
      t.id,
      { stepId: t.id, status: done.includes(t.id) ? "achieved" : t.id === inProgress ? "in_progress" : "locked", best: 0, cleanSessionsAtTarget: 0, prereqsMet: true } as StepProgress,
    ]),
  );

describe("typing to find a skill", () => {
  it("cleans up what is typed", () => {
    expect(normalise("  Push-UPS! ")).toBe("push ups");
    expect(tokensOf("pull-ups")).toEqual(["pull", "up"]);
    expect(tokensOf("HSPU")).toEqual(["handstand", "push", "up"]);
  });
  it("finds a skill by its name, in any case", () => {
    expect(ids("planche")[0]).toBe("PL");
    expect(ids("PISTOL")[0]).toBe("PS");
    expect(ids("front lever")[0]).toBe("FL");
  });
  it("finds a skill from a word in one of its steps, and points at the step", () => {
    const hit = searchSkills(SKILLS, "tuck planche")[0];
    expect(hit.skill.id).toBe("PL");
    expect(hit.steps.map((s) => s.id)).toContain("PL3");
    const crane = searchSkills(SKILLS, "crane")[0];
    expect(crane.skill.id).toBe("AB");
    const straddle = ids("straddle");
    for (const id of ["PL", "FL", "BL"]) expect(straddle).toContain(id);
  });
  it("copes with different spellings and short forms", () => {
    expect(ids("pushup")).toContain("OPU");
    expect(ids("pull up")).toContain("OAP");
    expect(ids("lsit")).toEqual(["CP"]);
    expect(ids("L-sit")).toEqual(["CP"]);
    expect(ids("v sit")[0]).toBe("CP");
    expect(ids("hspu")[0]).toBe("HSU");
    expect(ids("squats")).toContain("PS");
  });
  it("finds a skill from the everyday description", () => {
    expect(ids("upside down")).toContain("HS");
    expect(ids("flag")).toContain("HFL");
  });
  it("needs every word to match", () => {
    expect(ids("planche pistol")).toEqual([]);
    expect(ids("zzzz")).toEqual([]);
    expect(searchSkills(SKILLS, "   ")).toEqual([]);
  });
  it("puts a name match above a mention in a step", () => {
    const hits = searchSkills(SKILLS, "handstand");
    expect(hits[0].skill.id === "HS" || hits[0].skill.id === "HSU").toBe(true);
    expect(hits.length).toBeGreaterThan(3);
  });
  it("does not list steps when the words only describe the whole skill", () => {
    expect(searchSkills(SKILLS, "planche")[0].steps).toEqual([]);
  });
});

describe("easier and harder", () => {
  const step = (id: string) => SKILLS.flatMap((s) => s.steps).find((t) => t.id === id)!;
  it("links each step to the one before and the one after", () => {
    const n = neighboursOf(step("PL3"), SKILLS);
    expect(n.easier.map((s) => s.id)).toEqual(["PL2"]);
    expect(n.harder.map((s) => s.id)).toEqual(["PL4"]);
  });
  it("shows a fork where the ladder splits", () => {
    expect(neighboursOf(step("PR2"), SKILLS).harder.map((s) => s.id)).toEqual(["PR3", "PR4"]);
    expect(neighboursOf(step("FL3"), SKILLS).harder.map((s) => s.id)).toEqual(["FL3b", "FL4"]);
  });
  it("follows links across skills", () => {
    expect(neighboursOf(step("OA1"), SKILLS).easier.map((s) => s.id)).toEqual(["HS6", "PR6"]);
    expect(neighboursOf(step("HS6"), SKILLS).harder.map((s) => s.id)).toContain("OA1");
    // The same skill's own next step comes first.
    expect(neighboursOf(step("HS6"), SKILLS).harder[0].id).toBe("HS7");
  });
  it("points a lead-in or side step at the next step in its ladder", () => {
    expect(neighboursOf(step("PR1"), SKILLS).harder.map((s) => s.id)).toEqual(["PR2"]);
    expect(neighboursOf(step("PL4b"), SKILLS).harder.map((s) => s.id)).toEqual(["PL5"]);
    expect(neighboursOf(step("AB5"), SKILLS).harder).toEqual([]);
  });
  it("has nothing easier at the start and nothing harder at the top", () => {
    expect(neighboursOf(step("HS1"), SKILLS).easier).toEqual([]);
    expect(neighboursOf(step("PL6"), SKILLS).harder).toEqual([]);
  });
  it("says what to do when the first step is too hard", () => {
    for (const s of SKILLS.flatMap((x) => x.steps)) if (s.requires.length === 0 && !s.optional) expect(STARTING_EASIER[s.id], s.id).toBeTruthy();
  });
});

describe("where you are on a ladder", () => {
  const pl = SKILLS.find((s) => s.id === "PL")!;
  it("is the next step to work on", () => {
    const p = prog(["PL1"], "PL2");
    p.PL2 = { ...p.PL2, status: "available" };
    expect(currentStep(pl, p)).toEqual({ step: pl.steps[1], finished: false });
  });
  it("is the top once everything is done", () => {
    const all = prog(pl.steps.map((s) => s.id));
    const c = currentStep(pl, all);
    expect(c.finished).toBe(true);
    expect(c.step.id).toBe("PL6");
  });
});
