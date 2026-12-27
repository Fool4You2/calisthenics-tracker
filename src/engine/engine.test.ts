import { describe, expect, it } from "vitest";
import { GATES, HABITS, SKILLS } from "../data/skills";
import { STARTING_STATE } from "../data/startingState";
import { TEMPLATES } from "../data/templates";
import { kgToGoal, latestBodyweight, weightOn, pctOfBodyweight, progressToTarget, sevenDayAverage } from "./body";
import { addDays, daysBetween, weekStart } from "./dates";
import { doseHints } from "./dose";
import { evaluateGate, manualKey } from "./gates";
import { computeProgress, entryMeetsTarget, isPassed, nextUp, previousStep, skillCompletion } from "./progress";
import type { Entry, Override, Skill, Step } from "./types";
import {
  capWarning, deloadInfo, deloadTarget, painWarnings, regressionSuggestions,
  straightArmWarning, tripleRaiseWarning, wouldExceedCap,
} from "./warnings";

const ctx = { achieveAfterCleanSessions: 2, bodyweightKg: 62 };
/** Someone partway in: working on the crow and L-sit, and keeping up the elbow lever. */
const someTraining: Override[] = [
  { stepId: "AB1", status: "in_progress", best: 15 },
  { stepId: "AB2", status: "available", best: 0 },
  { stepId: "AB4", status: "maintenance", best: 20 },
  { stepId: "CP1", status: "achieved" },
  { stepId: "CP2", status: "in_progress", best: 10 },
  { stepId: "HS1", status: "unknown" },
  { stepId: "HS2", status: "unknown" },
  { stepId: "PU5", status: "achieved" },
];
/** The library with three strength skills in training: planche, handstand push-up and L-sit. */
const clone = (): Skill[] =>
  structuredClone(SKILLS).map((s) => (["PL", "HSU", "CP", "AB"].includes(s.id) ? { ...s, active: true, priority: "secondary" as const } : s));
const step = (id: string): Step => SKILLS.flatMap((s) => s.steps).find((s) => s.id === id)!;
const hold = (stepId: string, date: string, values: number[], clean = true, extra: Partial<Entry> = {}): Entry => ({
  stepId, date: `${date}T10:00:00`, sets: values.map((value) => ({ value, clean })), ...extra,
});

describe("seed data integrity", () => {
  const all = SKILLS.flatMap((s) => s.steps);
  const ids = new Set(all.map((s) => s.id));

  it("has unique step ids", () => {
    expect(ids.size).toBe(all.length);
  });
  it("every requires id exists", () => {
    for (const s of all) for (const r of s.requires) expect(ids.has(r), `${s.id} -> ${r}`).toBe(true);
  });
  it("gates and templates reference real steps", () => {
    for (const g of GATES) for (const r of [...g.requires, ...(g.recommended ?? [])]) expect(ids.has(r), r).toBe(true);
    for (const t of TEMPLATES) for (const i of t.items) {
      if (i.stepId && !i.stepId.startsWith("free:")) expect(ids.has(i.stepId), i.stepId).toBe(true);
      if (i.habitId) expect(HABITS.some((h) => h.id === i.habitId)).toBe(true);
    }
  });
  it("starting active/parked lists cover every skill", () => {
    const listed = [...STARTING_STATE.activeSkills, ...STARTING_STATE.parkedSkills].sort();
    expect(listed).toEqual(SKILLS.map((s) => s.id).sort());
    for (const s of SKILLS) expect(s.active).toBe(STARTING_STATE.activeSkills.includes(s.id));
  });
  it("starts everyone inside the limit of 3 strength skills, not counting the basics", () => {
    expect(capWarning(SKILLS, 3)).toBeNull();
  });
});

describe("E1 achievement", () => {
  it("3 x 30 s clean in 2 sessions achieves CP2 and unlocks CP3 (acceptance)", () => {
    const entries = [hold("CP2", "2026-12-15", [30, 30, 30]), hold("CP2", "2026-12-17", [31, 30, 32])];
    const p = computeProgress(SKILLS, entries, someTraining, ctx);
    expect(p.CP2.status).toBe("achieved");
    expect(p.CP2.achievedOn).toContain("2026-12-17");
    expect(p.CP3.status).toBe("available");
  });
  it("one session is not enough", () => {
    const p = computeProgress(SKILLS, [hold("CP2", "2026-12-15", [30, 30, 30])], [], ctx);
    expect(p.CP2.status).toBe("in_progress");
    expect(p.CP2.cleanSessionsAtTarget).toBe(1);
  });
  it("sessions must be consecutive", () => {
    const e = [hold("CP2", "2026-12-01", [30, 30, 30]), hold("CP2", "2026-12-03", [20, 20, 20]), hold("CP2", "2026-12-05", [30, 30, 30])];
    expect(computeProgress(SKILLS, e, [], ctx).CP2.status).toBe("in_progress");
  });
  it("unclean or assisted sets do not count", () => {
    const e = [hold("CP2", "2026-12-01", [30, 30, 30], false), hold("CP2", "2026-12-03", [30, 30, 30], false)];
    expect(computeProgress(SKILLS, e, [{ stepId: "CP1b", status: "achieved" }], ctx).CP2.status).toBe("in_progress");
    expect(computeProgress(SKILLS, e, [], ctx).CP2.status).toBe("locked"); // failed tries don't open a locked step
    const a: Entry = { stepId: "MU2", date: "2026-12-01T10:00", sets: [{ value: 5, clean: true, assisted: true }] };
    expect(entryMeetsTarget(step("MU2"), a, ctx)).toBe(false);
  });
  it("N is editable", () => {
    const e = [hold("CP2", "2026-12-15", [30, 30, 30])];
    expect(computeProgress(SKILLS, e, [], { ...ctx, achieveAfterCleanSessions: 1 }).CP2.status).toBe("achieved");
  });
  it("needs the right number of sets", () => {
    expect(entryMeetsTarget(step("CP2"), hold("CP2", "2026-12-01", [30, 30]), ctx)).toBe(false);
  });
  it("altTarget passes with one long set (tuck front lever 30 s)", () => {
    expect(entryMeetsTarget(step("FL2"), hold("FL2", "2026-12-01", [30]), ctx)).toBe(true);
    expect(entryMeetsTarget(step("FL2"), hold("FL2", "2026-12-01", [15]), ctx)).toBe(false);
  });
  it("each-side metrics need both sides", () => {
    const s = step("OA4");
    const left: Entry = { stepId: "OA4", date: "2026-12-01T10:00", sets: [{ value: 10, clean: true, side: "L" }] };
    const both: Entry = { ...left, sets: [...left.sets, { value: 12, clean: true, side: "R" }] };
    expect(entryMeetsTarget(s, left, ctx)).toBe(false);
    expect(entryMeetsTarget(s, both, ctx)).toBe(true);
  });
  it("weighted steps use bodyweight (MU3 at +20%)", () => {
    const e = (kg: number): Entry => ({ stepId: "MU3", date: "2026-12-01T10:00", sets: [{ value: 1, clean: true, addedKg: kg }] });
    expect(entryMeetsTarget(step("MU3"), e(12.4), ctx)).toBe(true);
    expect(entryMeetsTarget(step("MU3"), e(10), ctx)).toBe(false);
    expect(entryMeetsTarget(step("MU3"), e(14), { ...ctx, bodyweightKg: 70 })).toBe(true);
  });
  it("manual override marks achieved", () => {
    const p = computeProgress(SKILLS, [], [{ stepId: "HS1", status: "achieved" }], ctx);
    expect(p.HS1.status).toBe("achieved");
    expect(p.HS2.status).toBe("available");
  });
  it("best tracks clean sets and override best", () => {
    const p = computeProgress(SKILLS, [hold("AB1", "2026-12-01", [12, 18], true), hold("AB1", "2026-12-02", [25], false)], someTraining, ctx);
    expect(p.AB1.best).toBe(18);
    expect(computeProgress(SKILLS, [], someTraining, ctx).AB1.best).toBe(15);
  });
});

describe("E2 availability", () => {
  it("applies statuses set by hand", () => {
    const p = computeProgress(SKILLS, [], someTraining, ctx);
    expect(p.AB1.status).toBe("in_progress");
    expect(p.AB2.status).toBe("available");
    expect(p.AB4.status).toBe("maintenance");
    expect(p.CP1.status).toBe("achieved");
    expect(p.CP2.status).toBe("in_progress");
    expect(p.HS1.status).toBe("unknown");
    expect(p.HS3.status).toBe("locked");
    expect(p.PL1.status).toBe("available");
    expect(p.PL2.status).toBe("locked");
  });
  it("optional steps never block later steps", () => {
    const overrides: Override[] = ["FL1", "FL2", "FL3"].map((stepId) => ({ stepId, status: "achieved" }));
    const p = computeProgress(SKILLS, [], overrides, ctx);
    expect(p.FL3b.status).toBe("available");
    expect(p.FL4.status).toBe("available");
  });
  it("skipped rungs unlock the next one (T8)", () => {
    const p = computeProgress(SKILLS, [], [{ stepId: "FL1", status: "achieved" }, { stepId: "FL2", skipped: true }], ctx);
    expect(p.FL3.status).toBe("available");
  });
  it("cross-skill requirements (OA1 needs HS6 and PR6)", () => {
    const some = computeProgress(SKILLS, [], [{ stepId: "HS6", status: "achieved" }], ctx);
    expect(some.OA1.status).toBe("locked");
    const both = computeProgress(SKILLS, [], [{ stepId: "HS6", status: "achieved" }, { stepId: "PR6", status: "achieved" }], ctx);
    expect(both.OA1.status).toBe("available");
  });
  it("maintenance counts as passed for unlocking", () => {
    expect(computeProgress(SKILLS, [], someTraining, ctx).AB5.status).toBe("available");
  });
});

describe("E3 next up", () => {
  it("is the first non-achieved, non-optional, unlocked step", () => {
    const p = computeProgress(SKILLS, [], someTraining, ctx);
    const by = (id: string) => SKILLS.find((s) => s.id === id)!;
    expect(nextUp(by("AB"), p)?.id).toBe("AB1");
    expect(nextUp(by("CP"), p)?.id).toBe("CP2");
    expect(nextUp(by("HS"), p)?.id).toBe("HS0b"); // working on the crow already covers HS0
    expect(nextUp(by("PL"), p)?.id).toBe("PL1");
  });
  it("skips optional steps", () => {
    const overrides: Override[] = ["FL1", "FL2", "FL3"].map((stepId) => ({ stepId, status: "achieved" }));
    expect(nextUp(SKILLS.find((s) => s.id === "FL")!, computeProgress(SKILLS, [], overrides, ctx))?.id).toBe("FL4");
  });
  it("counts the small steps under a harder one as done", () => {
    const p = computeProgress(SKILLS, [], [{ stepId: "OAP1", status: "achieved" }], ctx);
    for (const id of ["PB1", "PB5", "PB7"]) expect(isPassed(p[id]), id).toBe(true);
    expect(isPassed(p.PU1)).toBe(false);
    // Skipping a step says nothing about being able to do the ones under it.
    expect(isPassed(computeProgress(SKILLS, [], [{ stepId: "OAP1", skipped: true }], ctx).PB1)).toBe(false);
  });
  it("doesn't send someone back to an in-between step they are already past", () => {
    const p = computeProgress(SKILLS, [hold("HSU5", "2026-12-15", [2])], [], ctx);
    expect(isPassed(p.HSU4b)).toBe(true);
    expect(isPassed(p.HSU1)).toBe(false);
    // One try at something hard doesn't prove the basics.
    expect(isPassed(computeProgress(SKILLS, [hold("PU6", "2026-12-15", [2])], [], ctx).PU5)).toBe(false);
  });
  it("completion counts non-optional steps", () => {
    const p = computeProgress(SKILLS, [], someTraining, ctx);
    expect(skillCompletion(SKILLS.find((s) => s.id === "CP")!, p)).toBeCloseTo(3 / 8);
  });
});

describe("E4 gates", () => {
  const oa0 = GATES.find((g) => g.id === "OA0")!;
  const name = (id: string) => step(id).name;
  it("shows missing prerequisites and a percentage (acceptance)", () => {
    const p = computeProgress(SKILLS, [], [{ stepId: "HS6", status: "achieved" }], ctx);
    const r = evaluateGate(oa0, p, name, { [manualKey("OA0", oa0.manualChecks[0])]: true });
    expect(r.total).toBe(4);
    expect(r.metCount).toBe(2);
    expect(r.percent).toBe(50);
    expect(r.passed).toBe(false);
    expect(r.conditions.filter((c) => !c.met).map((c) => c.stepId ?? c.label)).toEqual(["PR6", oa0.manualChecks[1]]);
  });
  it("passes only when every condition passes", () => {
    const p = computeProgress(SKILLS, [], [{ stepId: "HS6", status: "achieved" }, { stepId: "PR6", status: "achieved" }], ctx);
    const manual = Object.fromEntries(oa0.manualChecks.map((m) => [manualKey("OA0", m), true]));
    const r = evaluateGate(oa0, p, name, manual);
    expect(r.passed).toBe(true);
    expect(r.percent).toBe(100);
    expect(r.recommended.every((c) => !c.met)).toBe(true); // HS7/PR7 shown, not counted
  });
});

describe("readiness checks and skipped steps", () => {
  it("doesn't count a skipped step as ready", () => {
    const oa0 = GATES.find((g) => g.id === "OA0")!;
    const done = oa0.requires.flatMap((id) => step(id).requires).map((stepId): Override => ({ stepId, status: "achieved" }));
    const p = computeProgress(SKILLS, [], [...done, ...oa0.requires.map((stepId) => ({ stepId, skipped: true }))], ctx);
    expect(evaluateGate(oa0, p, (id) => id, {}).metCount).toBe(0);
  });
});

describe("E5 overload", () => {
  it("activating a fourth strength skill warns (acceptance)", () => {
    const skills = clone();
    expect(wouldExceedCap(skills, "FL", 3)).toBe(true);
    expect(wouldExceedCap(skills, "OA", 3)).toBe(false); // technique skill
    const fl = skills.find((s) => s.id === "FL")!;
    fl.active = true;
    fl.priority = "secondary";
    const w = capWarning(skills, 3);
    expect(w?.rule).toBe("E5a");
    expect(w?.message).toContain("More goals means slower progress on each");
  });
  it("maintenance skills do not count against the cap", () => {
    const skills = clone();
    skills.find((s) => s.id === "CP")!.priority = "maintenance";
    const fl = skills.find((s) => s.id === "FL")!;
    fl.active = true;
    fl.priority = "secondary";
    expect(capWarning(skills, 3)).toBeNull();
  });
  it("warns when two straight-arm skills progress in one week", () => {
    const today = "2026-12-17";
    const e = [
      hold("PL1", "2026-12-14", [10, 10, 10]), hold("PL1", "2026-12-15", [10, 10, 10]),
      hold("AB2", "2026-12-15", [10, 10, 10]), hold("AB2", "2026-12-16", [10, 10, 10]),
    ];
    const p = computeProgress(SKILLS, e, someTraining, ctx);
    expect(straightArmWarning(clone(), p, today)?.skillIds?.sort()).toEqual(["AB", "PL"]);
    const onlyOne = computeProgress(SKILLS, e.slice(0, 2), someTraining, ctx);
    expect(straightArmWarning(clone(), onlyOne, today)).toBeNull();
  });
  it("counts a straight-arm skill activated this week as newly started", () => {
    const skills = clone();
    const fl = skills.find((s) => s.id === "FL")!;
    Object.assign(fl, { active: true, priority: "secondary", activatedOn: "2026-12-15" });
    const e = [hold("PL1", "2026-12-14", [10, 10, 10]), hold("PL1", "2026-12-15", [10, 10, 10])];
    const p = computeProgress(skills, e, [], ctx);
    expect(straightArmWarning(skills, p, "2026-12-16")?.skillIds?.sort()).toEqual(["FL", "PL"]);
  });
  it("warns when volume, intensity and frequency all rise", () => {
    const prev = [hold("CP2", "2026-12-08", [10, 10])];
    const cur = [hold("CP2", "2026-12-14", [12, 12]), hold("CP2", "2026-12-16", [12, 12])];
    expect(tripleRaiseWarning(SKILLS, [...prev, ...cur], "2026-12-16")?.skillIds).toEqual(["CP"]);
    const notIntensity = [hold("CP2", "2026-12-14", [8, 8]), hold("CP2", "2026-12-16", [8, 8])];
    expect(tripleRaiseWarning(SKILLS, [...prev, ...notIntensity], "2026-12-16")).toBeNull();
    expect(tripleRaiseWarning(SKILLS, cur, "2026-12-16")).toBeNull(); // no previous week to compare
  });
});

describe("E6 deload", () => {
  const settings = { programStartDate: "2026-12-14", deloadEveryWeeks: 4 };
  it("every 4th week is a deload week", () => {
    expect(deloadInfo(settings, "2026-12-14").isDeload).toBe(false);
    expect(deloadInfo(settings, "2026-12-14").nextDeloadStart).toBe("2027-01-04");
    const d = deloadInfo(settings, "2027-01-06");
    expect(d.isDeload).toBe(true);
    expect(d.weekNumber).toBe(4);
    expect(deloadInfo(settings, "2027-01-11").isDeload).toBe(false);
    expect(deloadInfo(settings, "2027-02-01").isDeload).toBe(true);
  });
  it("halves hold targets", () => {
    expect(deloadTarget(step("CP2"))).toBe(15);
    expect(deloadTarget(step("HSU5"))).toBe(3);
  });
  it("deload sessions don't count toward clean sessions at target", () => {
    const e = [hold("CP2", "2027-01-05", [30, 30, 30], true, { deload: true }), hold("CP2", "2027-01-07", [30, 30, 30], true, { deload: true })];
    const p = computeProgress(SKILLS, e, [], ctx);
    expect(p.CP2.status).toBe("in_progress");
    expect(p.CP2.cleanSessionsAtTarget).toBe(0);
  });
  it("deload sessions don't break a streak either", () => {
    const e = [
      hold("CP2", "2026-12-30", [30, 30, 30]),
      hold("CP2", "2027-01-05", [15, 15, 15], true, { deload: true }),
      hold("CP2", "2027-01-12", [30, 30, 30]),
    ];
    expect(computeProgress(SKILLS, e, [], ctx).CP2.status).toBe("achieved");
  });
});

describe("E7 pain", () => {
  const pained = (date: string, level: 0 | 1 | 2 | 3, joint: "wrist" | "elbow" = "wrist", stepId = "HS2") =>
    hold(stepId, date, [20], true, { pain: [{ joint, level }] });
  it("wrist level 2 twice in 14 days shows the step-back banner (acceptance)", () => {
    const w = painWarnings([pained("2026-12-03", 2), pained("2026-12-14", 2, "wrist", "PL1")], "2026-12-15");
    expect(w).toHaveLength(1);
    expect(w[0].level).toBe("warn");
    expect(w[0].message).toMatch(/go back one step/i);
    expect(w[0].message).toContain("not medical advice");
    expect(w[0].stepIds).toEqual(["HS2", "PL1"]);
  });
  it("ignores pain outside the window, below level 2 or on other joints", () => {
    expect(painWarnings([pained("2026-11-20", 2), pained("2026-12-14", 2)], "2026-12-15")).toHaveLength(0);
    expect(painWarnings([pained("2026-12-10", 1), pained("2026-12-14", 1)], "2026-12-15")).toHaveLength(0);
    expect(painWarnings([pained("2026-12-10", 2, "elbow"), pained("2026-12-14", 2)], "2026-12-15")).toHaveLength(0);
  });
  it("level 3 says stop and see a professional", () => {
    const w = painWarnings([pained("2026-12-14", 3)], "2026-12-15");
    expect(w[0].level).toBe("stop");
    expect(w[0].message).toMatch(/doctor or physio/);
  });
  it("persisting pain (3 days) says stop", () => {
    const w = painWarnings([pained("2026-12-08", 2), pained("2026-12-11", 2), pained("2026-12-14", 2)], "2026-12-15");
    expect(w[0].level).toBe("stop");
  });
  it("keeps saying stop for as long as the workouts rest the joint", () => {
    const e = [pained("2026-12-01", 2), pained("2026-12-10", 2), pained("2026-12-13", 2)];
    expect(painWarnings(e, "2026-12-26").map((w) => w.level)).toEqual(["stop"]);
    expect(painWarnings(e, "2026-12-27")).toEqual([]);
  });
});

describe("moving up and pain", () => {
  const pl1 = (day: string, level?: 1 | 2 | 3) => hold("PL1", day, [10, 10, 10], true, level ? { pain: [{ joint: "wrist", level }] } : {});
  const status = (...e: Entry[]) => computeProgress(SKILLS, e, [], ctx).PL1.status;
  it("doesn't count sessions with moderate or sharp pain", () => {
    expect(status(pl1("2026-12-01", 2), pl1("2026-12-03", 2))).not.toBe("achieved");
    expect(status(pl1("2026-12-01"), pl1("2026-12-03", 3))).not.toBe("achieved");
  });
  it("starts the count again after a session that hurt", () => {
    expect(status(pl1("2026-12-01"), pl1("2026-12-03", 2), pl1("2026-12-05"))).not.toBe("achieved");
    expect(status(pl1("2026-12-01"), pl1("2026-12-03", 2), pl1("2026-12-05"), pl1("2026-12-07"))).toBe("achieved");
  });
  it("still counts sessions with slight pain", () => {
    expect(status(pl1("2026-12-01", 1), pl1("2026-12-03", 1))).toBe("achieved");
  });
  it("copes with an exercise stopped before the first set", () => {
    const stopped: Entry = { stepId: "PL1", date: "2026-12-03T10:00:00", sets: [], pain: [{ joint: "wrist", level: 3 }] };
    expect(status(pl1("2026-12-01"), stopped)).not.toBe("achieved");
    expect(painWarnings([stopped], "2026-12-04")[0].level).toBe("stop");
    expect(regressionSuggestions(SKILLS, [...["2026-12-01", "2026-12-02", "2026-12-03"].map((d) => hold("PL3", d, [2], false)), { ...stopped, stepId: "PL3", date: "2026-12-04T10:00:00" }])).toHaveLength(1);
  });
});

describe("the easier step before a step", () => {
  it("is one the step builds on, never just the one listed above it", () => {
    for (const skill of SKILLS) for (const s of skill.steps) {
      const prev = previousStep(skill, s);
      if (prev) expect(s.requires, `${prev.id} before ${s.id}`).toContain(prev.id);
    }
  });
  it("isn't a handstand for the elbow lever", () => {
    const by = (id: string) => SKILLS.find((s) => s.id === id)!;
    expect(previousStep(by("AB"), step("AB4a"))).toBeUndefined();
    expect(previousStep(by("PR"), step("PR4"))?.id).toBe("PR2");
    expect(previousStep(by("PL"), step("PL3"))?.id).toBe("PL2");
  });
});

describe("going upside down", () => {
  const before = (id: string, seen = new Set<string>()): Set<string> => {
    for (const r of step(id).requires) if (!seen.has(r)) before(r, seen.add(r));
    return seen;
  };
  it("teaches getting down safely before wall handstands for push-ups", () => {
    for (const id of ["HSU2", "HSU3", "HSU4", "HSU5"]) expect(before(id), id).toContain("HS2b");
    // Asked for by the step itself, so an old tick on the hold before it can't let anyone through.
    expect(step("HSU3").requires).toEqual(expect.arrayContaining(["HS2b", "HSU1"]));
    // Two more moves that go upside down and can tip over.
    for (const id of ["PR4", "AB3"]) expect(step(id).requires, id).toContain("HS2b");
  });
  it("only takes getting down safely as done from harder handstands, not from holding one at the wall", () => {
    const after = (id: string) => computeProgress(SKILLS, [], [{ stepId: id, status: "achieved" }], ctx).HS2b.status;
    expect(after("HSU2")).not.toBe("achieved");
    expect(after("HS3")).toBe("achieved");
  });
  it("says how to come down on the first step that goes up", () => {
    for (const id of ["HS2", "HSU2"]) expect(step(id).cues.join(" "), id).toMatch(/to come down, walk/i);
  });
  it("says how to get out of every wall handstand push-up, also when stuck at the bottom", () => {
    for (const id of ["HSU3", "HSU4", "HSU4b", "HSU5"]) expect(step(id).cues.join(" "), id).toMatch(/walk your feet down the wall/i);
    for (const id of ["HSU3", "HSU4", "HSU4b", "HSU5"]) expect(step(id).cues.join(" "), id).toMatch(/from the wall/i);
    const raised = step("HSU6");
    expect(raised.cues.join(" ")).toMatch(/back to the wall/i);
    expect(raised.cues.join(" ")).toMatch(/to come down/i);
    expect(raised.cues.join(" ")).toMatch(/stuck/i);
    expect(raised.cues.join(" ")).not.toMatch(/walk your/i);
    expect(raised.requires).toContain("HS3"); // kicking up gently
  });
});

describe("E8 regression", () => {
  it("suggests the previous step after 3 unclean sessions", () => {
    const e = ["2026-12-01", "2026-12-03", "2026-12-05"].map((d) => hold("PL3", d, [5, 4], false));
    const s = regressionSuggestions(SKILLS, e);
    expect(s).toEqual([{ stepId: "PL3", previousStepId: "PL2" }]);
  });
  it("includes the listed regression", () => {
    const e = ["2026-12-01", "2026-12-03", "2026-12-05"].map((d) => hold("HS2", d, [10], false));
    expect(regressionSuggestions(SKILLS, e)[0].regression).toMatch(/part of the way up/i);
  });
  it("one clean session in the last 3 clears it", () => {
    const e = [hold("PL3", "2026-12-01", [5], false), hold("PL3", "2026-12-03", [5], true), hold("PL3", "2026-12-05", [5], false)];
    expect(regressionSuggestions(SKILLS, e)).toHaveLength(0);
  });
});

describe("E9 dose hints", () => {
  const p = computeProgress(SKILLS, [], someTraining, ctx);
  it("technique daily, strength 24-48 h apart, 70/30 for early handstand", () => {
    const h = doseHints(clone(), [], p, new Date("2026-12-15T10:00:00"));
    expect(h.find((x) => x.skillId === "HS")!.hints.join(" ")).toMatch(/every day.*7 goes at the wall for every 3/s);
    expect(h.find((x) => x.skillId === "PL")!.hints[0]).toMatch(/day or two of rest/);
    expect(h.some((x) => x.skillId === "FL")).toBe(false); // parked
  });
  it("flags strength skills trained under 24 h ago", () => {
    const e = [hold("PL1", "2026-12-14", [10])];
    const h = doseHints(clone(), e, p, new Date("2026-12-14T20:00:00"));
    expect(h.find((x) => x.skillId === "PL")!.tooSoon).toBe(true);
    const later = doseHints(clone(), e, p, new Date("2026-12-15T12:00:00"));
    expect(later.find((x) => x.skillId === "PL")!.tooSoon).toBe(false);
  });
});

describe("E10 bodyweight", () => {
  const bw = [{ date: "2026-12-01", kg: 62 }, { date: "2026-12-10", kg: 63 }, { date: "2026-12-14", kg: 63.6 }];
  it("uses the latest entry", () => {
    expect(latestBodyweight(bw)).toBe(63.6);
    expect(latestBodyweight([], 62)).toBe(62);
  });
  it("7-day average and progress to target", () => {
    expect(sevenDayAverage(bw, "2026-12-14")).toBeCloseTo(63.3);
    expect(progressToTarget(62, 66, 70)).toBe(50);
    expect(pctOfBodyweight(12.4, 62)).toBeCloseTo(20);
  });
  it("kg left to a goal weight, whether gaining or losing", () => {
    expect(kgToGoal(62, 66, 70)).toBe(4);
    expect(kgToGoal(62, 71, 70)).toBe(0);
    expect(kgToGoal(90, 85, 80)).toBe(5);
    expect(kgToGoal(90, 79, 80)).toBe(0);
  });
});

describe("dates", () => {
  it("weeks start on Monday", () => {
    expect(weekStart("2026-12-20")).toBe("2026-12-14");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-12-14", "2027-01-04")).toBe(21);
  });
});

describe("what counts as a session", () => {
  const ten = (date: string, workoutId?: string) => hold("PU1", date, [10, 10, 10], true, { ...(workoutId && { workoutId }) });
  const status = (...e: Entry[]) => computeProgress(clone(), e, [], ctx).PU1.status;
  it("counts the same move twice in one workout as one", () => {
    expect(status(ten("2026-12-20", "w1"), ten("2026-12-20", "w1"))).toBe("in_progress");
    expect(status(ten("2026-12-20", "w1"), ten("2026-12-22", "w2"))).toBe("achieved");
  });
  it("adds the sets of one workout together", () => {
    const part = (workoutId: string, date: string, n: number) => hold("PU1", date, Array(n).fill(10), true, { workoutId });
    expect(status(part("w1", "2026-12-20", 2), part("w1", "2026-12-20", 1), part("w2", "2026-12-22", 3))).toBe("achieved");
  });
  it("doesn't pass a step whose target can't be read", () => {
    for (const target of [NaN, null, 0] as number[]) {
      const skills = clone().map((s) => ({ ...s, steps: s.steps.map((x) => (x.id === "PU1" ? { ...x, target } : x)) }));
      expect(computeProgress(skills, [ten("2026-12-20"), ten("2026-12-22")], [], ctx).PU1.status).toBe("in_progress");
    }
  });
});

describe("weighted steps and a changing body weight", () => {
  const pull = (date: string): Entry => ({ stepId: "MU3", date: `${date}T10:00:00`, sets: [{ value: 2, clean: true, addedKg: 14 }] });
  const weighed = [{ date: "2026-12-01", kg: 70 }, { date: "2026-12-20", kg: 75 }];
  const at = (day: string) => weightOn(weighed, day);
  it("knows what someone weighed on a day", () => {
    expect([at("2026-11-01"), at("2026-12-10"), at("2026-12-20"), at("2027-01-05")]).toEqual([70, 70, 75, 75]);
    expect(weightOn([], "2026-12-10", 62)).toBe(62);
  });
  it("keeps a weighted pull-up earned at the weight of that day", () => {
    const c = { ...ctx, bodyweightKg: 75, weightOn: at };
    expect(computeProgress(clone(), [pull("2026-12-05"), pull("2026-12-08")], [], c).MU3.status).toBe("achieved");
    expect(computeProgress(clone(), [pull("2026-12-21"), pull("2026-12-23")], [], c).MU3.status).toBe("in_progress");
  });
});

describe("skipping", () => {
  const p = (...skip: string[]) => computeProgress(clone(), [], skip.map((stepId) => ({ stepId, skipped: true })), ctx);
  it("only opens the next step once the skipped one could be started", () => {
    expect(p("PL5").PL6.status).toBe("locked");
    expect(isPassed(p("PL5").PL5)).toBe(false);
    expect(p("PU1").PU2.status).toBe("available");
    expect(p("PU1", "PU2").PU3.status).toBe("available");
    expect(p("PU2").PU3.status).toBe("locked");
  });
});
