import { describe, expect, it } from "vitest";
import { SKILLS } from "../data/skills";
import { defaultSettings } from "../data/startingState";
import { aroundDay, bestDays, goalSlots, OTHER, scheduleWith, weighDay, type ChoiceContext } from "./dayChoice";
import { goalChoices } from "./goal";
import { computeProgress } from "./progress";
import { AUTO, buildSession, levelsFrom, trainingFor } from "./session";
import { DAYS, type DayKey, type Intensity, type Muscle, type OtherWorkout, type Override } from "./types";

const w = (name: string, days: DayKey[], muscles: Muscle[]): OtherWorkout => ({ id: name, name, days, muscles, exercises: [] });
const PPL = [w("Push", ["Mon"], ["chest", "shoulders", "triceps"]), w("Pull", ["Wed"], ["back", "biceps"]), w("Legs", ["Fri"], ["legs"])];
const PPL6 = [w("Push", ["Mon", "Thu"], ["chest", "shoulders", "triceps"]), w("Pull", ["Tue", "Fri"], ["back", "biceps"]), w("Legs", ["Wed", "Sat"], ["legs"])];
const BRO = [w("Chest", ["Mon"], ["chest"]), w("Back", ["Tue"], ["back"]), w("Legs", ["Wed"], ["legs"]), w("Shoulders", ["Thu"], ["shoulders"]), w("Arms", ["Fri"], ["biceps", "triceps"])];
const FULL = [w("Full body", ["Mon", "Wed", "Fri"], ["chest", "shoulders", "back", "legs", "core"])];
const PLANS = { PPL, PPL6, BRO, FULL };
const handstand = { label: "Handstand", slots: ["balance", "push"] as ("balance" | "push")[] };
const ctx = (workouts: OtherWorkout[], chosen: DayKey[] = []): ChoiceContext => ({ workouts, chosen, goal: handstand, hasBar: true });

describe("what a calisthenics day gains and costs", () => {
  it("always gives at least one of each, for every day of every plan", () => {
    for (const plan of Object.values(PLANS)) for (const d of DAYS) for (const chosen of [[], ["Mon"], ["Tue", "Thu"]] as DayKey[][]) {
      const c = weighDay(d, ctx(plan, chosen));
      expect(c.pros.length, d).toBeGreaterThan(0);
      expect(c.cons.length, d).toBeGreaterThan(0);
      for (const t of [...c.pros, ...c.cons]) expect(t).toMatch(/^[A-Z].*\.$/);
    }
  });
  it("warns when the only leg workout would go, and says so less when another stays", () => {
    const only = weighDay("Fri", ctx(PPL)), one = weighDay("Wed", ctx(PPL6));
    expect(only.cons.join()).toContain("only leg workout");
    expect(only.verdict).toBe("costly");
    expect(one.cons.join()).toContain("Legs go from 2 days of your own workouts a week to 1");
    expect(one.cost).toBeLessThan(only.cost);
  });
  it("counts the days already given up", () => {
    expect(weighDay("Sat", ctx(PPL6, ["Wed"])).cons.join()).toContain("only leg workout");
  });
  it("points out a like-for-like swap for the goal", () => {
    expect(weighDay("Mon", ctx(PPL)).pros.join()).toContain("same muscles as your goal, Handstand");
    expect(weighDay("Fri", ctx(PPL)).pros.join()).not.toContain("your goal, Handstand");
  });
  it("says when the muscles needed would be tired from the day before", () => {
    expect(weighDay("Tue", ctx(PPL6)).cons.join()).toContain("the day before");
  });
  it("knows a back workout is hard to replace without a bar", () => {
    const without = weighDay("Wed", { ...ctx(PPL), hasBar: false });
    expect(without.cons.join()).toContain("without a pull-up bar");
    expect(without.cost).toBeGreaterThan(weighDay("Wed", ctx(PPL)).cost);
  });
  it("won't suggest using up the last rest day", () => {
    expect(weighDay("Sun", ctx(PPL6))).toMatchObject({ verdict: "costly", workouts: [] });
    expect(weighDay("Sun", ctx(PPL6)).cons.join()).toContain("no rest day left");
    expect(bestDays(2, ctx(PPL6))).not.toContain("Sun");
  });
  it("suggests days that keep the legs and a rest day, and aren't next to each other", () => {
    for (const [name, plan] of Object.entries(PLANS)) {
      const days = bestDays(2, ctx(plan));
      const week = scheduleWith(days, plan);
      expect(Object.values(week).filter((v) => v === AUTO), name).toHaveLength(2);
      expect(Object.values(week), name).toContain("rest");
      expect(DAYS.some((d) => week[d] === OTHER && plan.some((x) => x.days.includes(d) && x.muscles.includes("legs"))), name).toBe(true);
      expect(Math.abs(DAYS.indexOf(days[0]) - DAYS.indexOf(days[1])), name).toBeGreaterThan(1);
    }
  });
});

describe("calisthenics planned around other workouts", () => {
  const goal = goalChoices(SKILLS).find((c) => c.skillId === "HS")!;
  const DATE: Record<DayKey, string> = { Mon: "2026-12-21", Tue: "2026-12-22", Wed: "2026-12-23", Thu: "2026-12-24", Fri: "2026-12-25", Sat: "2026-12-26", Sun: "2026-12-27" };
  const build = (plan: OtherWorkout[], days: DayKey[], day: DayKey, intensity: Intensity = "medium", numbers: Parameters<typeof levelsFrom>[0] = {}) => {
    const overrides: Override[] = levelsFrom(numbers).map((stepId) => ({ stepId, status: "achieved" }));
    const progress = computeProgress(SKILLS, [], overrides, { achieveAfterCleanSessions: 2, bodyweightKg: 70 });
    const endGoal = { skillId: "HS", stepId: goal.stepId };
    const t = trainingFor(endGoal, SKILLS, progress);
    const skills = SKILLS.map((s) => ({ ...s, active: s.id === t.focus || t.training.includes(s.id), priority: s.id === t.focus ? "focus" as const : t.training.includes(s.id) ? "secondary" as const : "parked" as const }));
    const settings = { ...defaultSettings(DATE.Mon), endGoal, focusSkillId: t.focus, otherWorkouts: plan, schedule: scheduleWith(days, plan) };
    return buildSession({ skills, progress, entries: [], settings, intensity, today: DATE[day], around: aroundDay(settings, DATE[day]) });
  };
  const slots = (s: ReturnType<typeof build>) => s.items.map((i) => i.slot);

  it("leaves legs alone the day after a leg workout", () => {
    const s = build(PPL6, ["Thu"], "Thu");
    expect(slots(s)).not.toContain("legs");
    expect(s.spared).toEqual(["legs"]);
  });
  it("makes up for the workout the day replaced", () => {
    const s = build(PPL6, ["Wed"], "Wed");
    expect(s.items.find((i) => i.slot === "legs")?.why).toBe("makesUp");
  });
  it("keeps goal moves after a push workout, with a set less", () => {
    const s = build(PPL, ["Tue"], "Tue");
    const v = s.items.find((i) => i.why === "goal" && i.slot === "balance")!;
    expect(v).toBeDefined();
    expect(s.items.filter((i) => i.slot === "push").every((i) => i.eased === "yesterday" && i.sets === 2)).toBe(true);
  });
  it("goes easier on what tomorrow's workout trains", () => {
    const pull = build(PPL, ["Tue"], "Tue").items.find((i) => i.slot === "pull");
    expect(pull).toMatchObject({ eased: "tomorrow", sets: 2 });
  });
  it("always gives a real session, for every plan, day, level and effort", () => {
    for (const plan of Object.values(PLANS)) for (const day of DAYS) for (const intensity of ["easy", "medium", "hard"] as const) for (const n of [{}, { pushUps: 40, pullUps: 15, dips: 20, squats: 50, plankS: 120, wallHandstandS: 60 }]) {
      const s = build(plan, [day], day, intensity, n);
      expect(s.items.length, `${day} ${intensity}`).toBeGreaterThanOrEqual(3);
      expect(new Set(s.items.map((i) => i.step.id)).size).toBe(s.items.length);
      expect(s.items.some((i) => i.why === "goal" || i.why === "focus"), `${day} ${intensity}`).toBe(true);
      for (const i of s.items) expect(i.sets).toBeGreaterThanOrEqual(1);
    }
  });
  it("changes nothing for people with no other workouts", () => {
    expect(aroundDay({ ...defaultSettings(DATE.Mon) }, DATE.Mon)).toBeUndefined();
  });
  it("knows which muscles a goal leans on", () => {
    expect(goalSlots("HS", ["PU", "CO"], SKILLS)).toEqual(["balance", "push"]);
    expect(goalSlots("FL", ["PB"], SKILLS)).toEqual(["pull"]);
  });
});
