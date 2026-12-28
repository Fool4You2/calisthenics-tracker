import { describe, expect, it } from "vitest";
import { SKILLS } from "../data/skills";
import { defaultSettings } from "../data/startingState";
import { addDays } from "./dates";
import { goalChoices } from "./goal";
import { computeProgress, isPassed } from "./progress";
import { buildSession, canDo, habitWaits, levelsFrom, leftOutText, painRules, restingText, slotOf, timeText, trainingFor, type Session } from "./session";
import type { EndGoal, Entry, Equipment, Feel, Intensity, Override, PainFlag, Skill } from "./types";
import { workload } from "./workload";

const NONE: Partial<Record<Equipment, boolean | null>> = { P: null, B: null, W: null, R: null, V: null, D: null };
const ALL: Partial<Record<Equipment, boolean | null>> = { P: true, B: true, W: true, R: true, V: true, D: true };
const NO = { P: false, B: false, W: false, R: false, V: false, D: false };
const ctx = { achieveAfterCleanSessions: 2, bodyweightKg: 70 };
const step = (id: string) => SKILLS.flatMap((s) => s.steps).find((s) => s.id === id)!;
const goalOf = (skillId: string): EndGoal => {
  const c = goalChoices(SKILLS).find((x) => x.skillId === skillId)!;
  return { skillId, stepId: c.stepId };
};

interface Person { goal?: EndGoal; numbers?: Parameters<typeof levelsFrom>[0]; equipment?: typeof NONE; intensity?: Intensity }

/** Set someone up the way the setup screens do. */
function person({ goal, numbers = {}, equipment = NONE, intensity = "medium" }: Person) {
  const overrides: Override[] = levelsFrom(numbers).map((stepId) => ({ stepId, status: "achieved" }));
  const start = computeProgress(SKILLS, [], overrides, ctx);
  const t = trainingFor(goal, SKILLS, start);
  const skills: Skill[] = SKILLS.map((s) => {
    const priority = s.id === t.focus ? "focus" : t.training.includes(s.id) ? "secondary" : "parked";
    return { ...s, priority, active: priority !== "parked" };
  });
  const settings = { ...defaultSettings("2026-12-14"), endGoal: goal, focusSkillId: t.focus, equipment };
  const session = (entries: Entry[] = [], today = "2026-12-21", level = intensity, easyWeek = false): Session =>
    buildSession({ skills, progress: computeProgress(skills, entries, overrides, ctx), entries, settings, intensity: level, today, easyWeek, bodyweightKg: 70 });
  return { skills, overrides, session };
}
const ids = (s: Session) => s.items.map((i) => i.step.id);

const beginner = { goal: goalOf("HS") };
const athlete = { goal: goalOf("PL"), numbers: { pushUps: 40, pullUps: 15, dips: 20, squats: 50, plankS: 120, wallHandstandS: 60 }, equipment: ALL };

describe("how long a session takes", () => {
  const level = { goal: goalOf("HS") };
  it("counts a full-body warm-up, the wrists on top of it, the exercises and the stretches", () => {
    const s = person(level).session();
    expect(s.time).toMatchObject({ fullBody: 10, wrists: 5, stretches: 4 });
    expect(s.minutes).toBe(s.time.fullBody + s.time.wrists + s.time.exercises + s.time.stretches);
  });
  it("leaves room for every set, its rest, and moving on to the next exercise", () => {
    for (const who of [beginner, athlete]) {
      const s = person(who).session();
      const least = s.items.reduce((n, i) => n + 45 + i.sets * 90, 0) / 60;
      expect(s.time.exercises).toBeGreaterThan(least);
      expect(s.time.exercises).toBeLessThan(least * 2.2);
    }
  });
  it("has no wrist time when nothing puts weight on the hands", () => {
    const hurt: Entry = { stepId: "PU1", date: "2026-12-20", sets: [{ value: 5, clean: true }], pain: [{ joint: "wrist", level: 3 }] };
    const s = person(level).session([hurt]);
    expect(s.items.length).toBeGreaterThan(0);
    expect(s.time.wrists).toBe(0);
  });
  it("says where the minutes go, without a part that isn't there", () => {
    expect(timeText({ fullBody: 10, wrists: 5, exercises: 36, stretches: 4 })).toBe("10 min full-body warm-up, 5 min wrists, 36 min exercises and rest, 4 min stretches");
    expect(timeText({ fullBody: 8, wrists: 0, exercises: 20, stretches: 2 })).toBe("8 min full-body warm-up, 20 min exercises and rest, 2 min stretches");
  });
  it("takes no time when there's nothing safe to do", () => {
    const sets = [{ value: 5, clean: true }];
    const all = person(level).session([{ stepId: "PU1", date: "2026-12-20", sets, pain: (["wrist", "elbow", "shoulder", "other"] as const).map((joint) => ({ joint, level: 3 as const })) }]);
    if (!all.items.length) expect(all.minutes).toBe(0);
    else expect(all.minutes).toBeGreaterThan(0);
  });
});

describe("a session built for one person", () => {
  it("starts someone who has never trained at the first steps", () => {
    const s = person(beginner).session();
    expect(ids(s)).toEqual(["HS0", "PU1", "PB1", "SQ1", "CO1"]);
    for (const i of s.items) expect(i.step.requires, i.step.id).toEqual([]);
  });
  it("gives different people different sessions", () => {
    const a = ids(person(beginner).session()), b = ids(person(athlete).session());
    expect(a.filter((id) => b.includes(id))).toEqual([]);
    const pull = ids(person({ ...beginner, goal: goalOf("FL") }).session());
    expect(pull).not.toEqual(a);
  });
  it("starts a strong person on harder work", () => {
    const s = person(athlete).session();
    expect(ids(s)).toContain("PL1");
    expect(ids(s)).not.toContain("PU1");
    expect(s.items.find((i) => i.step.id === "PL1")!.why).toBe("goal");
  });
  it("only asks for unlocked steps the person has the equipment for, for every goal, level and amount of equipment", () => {
    for (const g of goalChoices(SKILLS)) for (const numbers of [{}, { pushUps: 10, squats: 20, plankS: 40, pullUps: 2 }, athlete.numbers]) for (const equipment of [NONE, NO, ALL]) for (const intensity of ["easy", "medium", "hard"] as const) {
      const p = person({ goal: { skillId: g.skillId, stepId: g.stepId }, numbers, equipment, intensity });
      const s = p.session();
      const who = `${g.skillId} ${JSON.stringify(numbers)} ${intensity} ${JSON.stringify(equipment)}: ${ids(s)}`;
      expect(s.items.length, who).toBeGreaterThanOrEqual(3);
      expect(new Set(ids(s)).size, who).toBe(s.items.length);
      const progress = computeProgress(p.skills, [], p.overrides, ctx);
      for (const i of s.items) {
        expect(canDo(i.step, p.skills.find((x) => x.id === i.step.skillId)!, equipment), `${i.step.id} for ${who}`).toBe(true);
        expect(progress[i.step.id].prereqsMet || isPassed(progress[i.step.id]), `${i.step.id} for ${who}`).toBe(true);
        expect(i.value).toBeGreaterThan(0);
        expect(i.value).toBeLessThanOrEqual(isPassed(progress[i.step.id]) ? 1.5 * i.step.target : i.step.target);
      }
    }
  });
  it("keeps rows going when there is no bar for the next pulling step", () => {
    const s = person({ goal: goalOf("PU"), numbers: { pullUps: 1 }, equipment: NO }).session();
    const pull = s.items.find((i) => i.slot === "pull")!;
    expect(pull.step.id).toBe("PB2");
    expect(pull.why).toBe("noEquipment");
  });
});

describe("picking a level", () => {
  it("makes easy shorter than medium, and medium shorter than hard", () => {
    for (const who of [beginner, athlete, { goal: goalOf("PB") }, { goal: goalOf("PS"), numbers: { squats: 30 } }]) {
      const p = person(who);
      const [e, m, h] = (["easy", "medium", "hard"] as const).map((l) => p.session([], "2026-12-21", l));
      expect(e.items.length).toBeLessThanOrEqual(m.items.length);
      expect(m.items.length).toBeLessThan(h.items.length);
      expect(e.minutes).toBeLessThan(m.minutes);
      expect(m.minutes).toBeLessThan(h.minutes);
      const at = (s: Session, id: string) => s.items.find((i) => i.step.id === id);
      for (const i of e.items) {
        const mm = at(m, i.step.id), hh = at(h, i.step.id);
        if (mm) expect(i.sets * i.value).toBeLessThanOrEqual(mm.sets * mm.value);
        if (mm && hh) expect(mm.sets * mm.value).toBeLessThanOrEqual(hh.sets * hh.value);
      }
    }
  });
});

const log = (id: string, date: string, plan: { sets: number; value: number }, values: number[], extra: Partial<Entry> = {}): Entry => ({
  stepId: id, date: `${date}T10:00:00`, plan, sets: values.map((value) => ({ value, clean: true })), ...extra,
});

describe("more or less work, from what was logged", () => {
  const o = { intensity: "medium" as const, today: "2026-12-10" };
  const plan = { sets: 3, value: 7 };
  const after = (...e: Entry[]) => workload(step("PU1"), e, o);
  const day = (n: number) => `2026-12-0${n}`;
  it("starts below the target", () => {
    expect(after()).toMatchObject({ sets: 3, value: 7, change: "first" });
  });
  it("goes up after a full session in good form", () => {
    expect(after(log("PU1", day(1), plan, [7, 7, 7]))).toMatchObject({ value: 8, change: "up", last: 7 });
  });
  it("jumps ahead when the person did much more", () => {
    expect(after(log("PU1", day(1), plan, [10, 10, 10])).value).toBe(10);
  });
  it("stays after one session that fell short, and goes down after two", () => {
    expect(after(log("PU1", day(1), plan, [7, 5, 4]))).toMatchObject({ value: 7, change: "same" });
    expect(after(log("PU1", day(1), plan, [7, 5, 4]), log("PU1", day(3), plan, [6, 5, 4]))).toMatchObject({ value: 6, change: "down" });
  });
  it("goes down at once when not even one worked", () => {
    expect(after(log("PU1", day(1), plan, [], { sets: [{ value: 0, clean: false }] }))).toMatchObject({ value: 6, change: "down" });
  });
  it("listens to how it felt", () => {
    const felt = (feel: Feel, v = [7, 7, 7]) => after(log("PU1", day(1), plan, v, { feel })).value;
    expect(felt("easy")).toBe(9);
    expect(felt("right")).toBe(8);
    expect(felt("hard")).toBe(7);
    expect(felt("hard", [7, 5, 4])).toBe(6);
  });
  it("holds only once for \"too hard\" when everything was done, then grows again", () => {
    const hard = (n: number) => log("PU1", day(n), plan, [7, 7, 7], { feel: "hard" });
    expect(after(hard(1)).value).toBe(7);
    expect(after(hard(1), hard(3)).value).toBe(8);
  });
  it("blames \"too hard\" on the exercise that fell short, not on the others", () => {
    const both = { feel: "hard" as const, workoutId: "w1" };
    const missed = log("SQ1", day(1), { sets: 3, value: 8 }, [8, 4, 2], both);
    expect(after(log("PU1", day(1), plan, [7, 7, 7], both), missed).value).toBe(8);
    expect(after(log("PU1", day(1), plan, [7, 7, 7], both), { ...missed, workoutId: "w2" }).value).toBe(7);
  });
  it("goes down after pain", () => {
    const pain: PainFlag[] = [{ joint: "wrist", level: 2 }];
    expect(after(log("PU1", day(1), plan, [7, 7, 7], { pain }))).toMatchObject({ value: 6, change: "down" });
  });
  it("goes down when pain stopped it before the first set", () => {
    const stopped = log("PU1", day(3), plan, [], { pain: [{ joint: "wrist", level: 2 }] });
    expect(after(log("PU1", day(1), plan, [7, 7, 7]), stopped).value).toBeLessThan(after(log("PU1", day(1), plan, [7, 7, 7])).value);
    expect(after({ ...stopped, plan: undefined }).value).toBe(6); // a first go starts at 7
  });
  it("eases off after more than two weeks away", () => {
    const e = [log("PU1", "2026-11-10", { sets: 3, value: 10 }, [10, 10, 10])];
    expect(workload(step("PU1"), e, o)).toMatchObject({ value: 8, change: "break" });
  });
  it("halves holds in an easy week", () => {
    expect(workload(step("CO2"), [log("CO2", day(1), { sets: 3, value: 30 }, [30, 30, 30])], { ...o, easyWeek: true })).toMatchObject({ sets: 2, value: 15 });
  });
  it("always asks for enough to move up once the target is reached, even on easy", () => {
    for (const s of SKILLS.flatMap((x) => x.steps).filter((x) => x.metric !== "check")) for (const intensity of ["easy", "medium", "hard"] as const) {
      const w = workload(s, [log(s.id, day(1), { sets: s.sets ?? 1, value: s.target }, Array(s.sets ?? 1).fill(s.target))], { ...o, intensity });
      expect(s.goes ? w.sets * w.value : w.value, s.id).toBe(s.target);
      expect(w.sets, s.id).toBeGreaterThanOrEqual(s.sets ?? 1);
    }
  });
});

describe("pain", () => {
  const hurt = (id: string, level: 2 | 3, joint: PainFlag["joint"] = "wrist") => log(id, "2026-12-19", { sets: 3, value: 5 }, [5, 5, 5], { pain: [{ joint, level }] });
  it("goes back a step on a move that hurt", () => {
    const p = person({ goal: goalOf("PU"), numbers: { pushUps: 4 } });
    const s = p.session([hurt("PU5", 2)]);
    expect(ids(s)).toContain("PU4");
    expect(ids(s)).not.toContain("PU5");
  });
  it("takes the weight off a joint with sharp pain", () => {
    const s = person(beginner).session([hurt("PU1", 3)]);
    expect(s.resting).toEqual(["wrist"]);
    expect(s.items.map((i) => slotOf(i.step.skillId))).not.toContain("push");
    expect(s.items.map((i) => slotOf(i.step.skillId))).not.toContain("balance");
    expect(s.items.length).toBeGreaterThan(0);
  });

  /** Everything that puts body weight on the joint, or pulls hard on it. */
  const LOADS: Record<"wrist" | "elbow" | "shoulder", string[]> = {
    wrist: ["HS", "AB", "PR", "OA", "PU", "DP", "HSU", "OPU", "PL", "CP", "HFL", "MU"],
    elbow: ["HS", "AB", "PR", "OA", "PU", "DP", "HSU", "OPU", "PL", "CP", "HFL", "MU", "PB", "FL", "BL", "OAP", "CO1", "CO2"],
    shoulder: ["HS", "AB", "PR", "OA", "PU", "DP", "HSU", "OPU", "PL", "CP", "HFL", "MU", "PB", "FL", "BL", "OAP", "CO1", "CO2"],
  };
  it.each(["wrist", "elbow", "shoulder"] as const)("puts nothing on a sore %s, for any goal, level or amount of work", (joint) => {
    for (const g of goalChoices(SKILLS)) for (const numbers of [{}, athlete.numbers]) for (const intensity of ["easy", "medium", "hard"] as const) {
      const s = person({ goal: { skillId: g.skillId, stepId: g.stepId }, numbers, equipment: ALL, intensity }).session([hurt("PU1", 3, joint)]);
      for (const i of s.items) expect(LOADS[joint].some((x) => x === i.step.id || x === i.step.skillId), `${i.step.id} for ${g.skillId} on ${intensity}`).toBe(false);
      expect(s.items.length).toBeGreaterThan(0);
    }
  });
  it("leaves out every move of the kind that hurt somewhere else, like a knee", () => {
    const p = person({ goal: goalOf("PS"), numbers: { squats: 30 } });
    expect(p.session().items.map((i) => i.slot)).toContain("legs");
    expect(p.session([hurt("PS2", 3, "other")]).items.map((i) => i.slot)).not.toContain("legs");
    const often = ["2026-12-15", "2026-12-17", "2026-12-19"].map((d) => log("SQ1", d, { sets: 3, value: 5 }, [5, 5, 5], { pain: [{ joint: "other" as const, level: 2 as const }] }));
    expect(p.session(often).items.map((i) => i.slot)).not.toContain("legs");
  });
  it("only promises what the session keeps to", () => {
    expect(restingText([])).toBeUndefined();
    expect(restingText(["wrist", "elbow"])).toMatch(/puts weight on your wrist or elbow until/);
    expect(restingText(["other"])).not.toMatch(/nothing/i);
    expect(restingText(["wrist", "other"])).toMatch(/your wrist until.*like the ones that hurt/);
    // Pain on an exercise the app doesn't know: there's nothing it can leave out, so it doesn't say so.
    expect(person(beginner).session([hurt("free:Running", 3, "other")]).resting).toEqual([]);
  });
});

describe("resting a sore joint", () => {
  const p = person({ goal: goalOf("PL"), numbers: { pushUps: 40, leanS: 20 }, equipment: ALL });
  const ache = (day: string, level: 2 | 3 = 2) => log("PL2", day, { sets: 3, value: 5 }, [5], { pain: [{ joint: "wrist", level }] });
  const slots = (e: Entry[], today: string) => p.session(e, today).items.map((i) => i.slot);

  it("rests it for two weeks after the last time it hurt, not two days", () => {
    const e = [ache("2026-12-01"), ache("2026-12-10"), ache("2026-12-13")];
    for (const d of ["2026-12-14", "2026-12-15", "2026-12-20", "2026-12-26"]) {
      expect(p.session(e, d).resting, d).toEqual(["wrist"]);
      expect(slots(e, d), d).not.toContain("push");
    }
    expect(p.session(e, "2026-12-27").resting).toEqual([]);
    expect(slots(e, "2026-12-27")).toContain("push");
  });
  it("starts the two weeks again when it hurts again while resting", () => {
    expect(p.session([ache("2026-12-01", 3), ache("2026-12-13")], "2026-12-20").resting).toEqual(["wrist"]);
  });
  it("starts fresh once it has been fine for two weeks", () => {
    expect(p.session([ache("2026-11-20", 3), ache("2026-12-13")], "2026-12-20").resting).toEqual([]);
  });
  it("doesn't rest for pain dated in the future", () => {
    expect(p.session([ache("2026-12-25", 3)], "2026-12-20").resting).toEqual([]);
  });
});

describe("after a move hurt", () => {
  const upTo = (...targets: string[]): Override[] => {
    const seen = new Set<string>();
    const visit = (id: string) => step(id).requires.forEach((r) => !seen.has(r) && visit((seen.add(r), r)));
    targets.forEach(visit);
    return [...seen].map((stepId) => ({ stepId, status: "achieved" }));
  };
  const ready = (skillId: string, ...targets: string[]) => {
    const p = person({ goal: goalOf(skillId), numbers: athlete.numbers, equipment: ALL });
    p.overrides.push(...upTo(...targets));
    return p;
  };
  const ouch = (id: string, day = "2026-12-19", joint: PainFlag["joint"] = "wrist", level: 2 | 3 = 2) =>
    log(id, day, { sets: 1, value: step(id).target }, [step(id).target], { pain: [{ joint, level }] });
  const skillIds = (s: Session, skill: string) => s.items.filter((i) => i.step.skillId === skill).map((i) => i.step.id);
  const upsideDown = (s: Session) => ids(s).filter((id) => ["HS", "PR", "OA", "HSU"].includes(step(id).skillId) || id === "AB3");

  it("doesn't give the next harder one when a finished step hurts", () => {
    const p = ready("PL", "PL4");
    p.overrides.push({ stepId: "PL3", status: "achieved" });
    expect(skillIds(p.session([]), "PL")).toEqual(["PL4"]);
    // Not the leaning push-up in between, which bends a sore wrist just as far.
    expect(skillIds(p.session([ouch("PL3")]), "PL")).toEqual(["PL1"]);
  });
  it("keeps going down while the easier one hurts too", () => {
    expect(skillIds(ready("PL", "PL3").session([ouch("PL2", "2026-12-17"), ouch("PL3")]), "PL")).toEqual(["PL1"]);
  });
  it("leaves the skill out for two weeks when nothing easier is left, and says so", () => {
    const p = person(beginner);
    const s = p.session([ouch("PU1")]);
    expect(skillIds(s, "PU")).toEqual([]);
    expect(s.leftOut.map((x) => x.id)).toEqual(["PU1"]);
    expect(skillIds(p.session([ouch("PU1")], "2027-01-02"), "PU")).toEqual(["PU1"]);
  });
  it("comes back sooner once it's done again without pain", () => {
    expect(skillIds(person(beginner).session([ouch("PU1", "2026-12-15"), log("PU1", "2026-12-18", { sets: 3, value: 5 }, [5, 5, 5])]), "PU")).toEqual(["PU1"]);
  });
  it("gives no other upside-down move after neck or other pain in a handstand", () => {
    expect(upsideDown(ready("HSU", "HSU4", "HS4").session([]))).not.toEqual([]);
    expect(upsideDown(ready("HSU", "HSU4", "HS4").session([ouch("HS3", "2026-12-19", "other", 3)]))).toEqual([]);
    const mild = ready("HSU", "HSU4", "HS4").session([ouch("HS3", "2026-12-19", "other", 2)]);
    expect(skillIds(mild, "HSU")).toEqual([]);
  });
  it("picks an easier move that doesn't load the same place harder", () => {
    expect(skillIds(ready("BL", "BL2").session([ouch("BL2", "2026-12-19", "shoulder")]), "BL")).toEqual(["BL0"]);
    const mu = ready("MU", "MU4").session([ouch("MU4")]);
    expect(skillIds(mu, "MU")).toEqual([]);
    expect(ids(mu)).toContain("DP5");
  });
  it("doesn't keep the easier one you swapped to if that hurts as well", () => {
    const p = person(beginner);
    p.overrides.push(...["PU1", "PU2"].map((stepId): Override => ({ stepId, status: "achieved" })));
    expect(skillIds(p.session([{ ...ouch("PU2"), swappedFrom: "PU3" }]), "PU")).toEqual(["PU1"]);
  });
  it("doesn't fall back on a move that hurt when the next one needs equipment", () => {
    const p = person({ goal: goalOf("PB"), equipment: NO });
    p.overrides.push(...["PB1", "PB2"].map((stepId): Override => ({ stepId, status: "achieved" })));
    const kept = ids(p.session([]))!.filter((id) => step(id).skillId === "PB");
    expect(kept).toHaveLength(1);
    expect(ids(p.session([ouch(kept[0])]))).not.toContain(kept[0]);
  });
});

describe("small daily extras while something hurts", () => {
  const waits = (level: 2 | 3, joint: PainFlag["joint"], id = "HS3") => {
    const rules = painRules(SKILLS, [log(id, "2026-12-19", { sets: 1, value: 1 }, [1], { pain: [{ joint, level }] })], "2026-12-21");
    return ["PREP1", "PREP2", "PREP3", "PREP4"].filter((h) => habitWaits(h, rules, SKILLS));
  };
  it("puts handstand practice, wrist work and hanging stretches on hold with the joint they load", () => {
    expect(waits(3, "wrist")).toEqual(["PREP1", "PREP2"]);
    expect(waits(3, "shoulder", "PB6")).toEqual(["PREP1", "PREP2", "PREP3"]);
    expect(waits(2, "other")).toEqual(["PREP2"]);
    expect(waits(3, "other", "SQ1")).toEqual([]);
  });
});

it("names the moves that are left out", () => {
  expect(leftOutText([])).toBeUndefined();
  expect(leftOutText([step("PU1")])).toMatch(/two weeks.*Push-ups against a wall/);
});

describe("someone who can hold a handstand at the wall", () => {
  it("isn't sent to lower their head to the floor before pike push-ups and getting down safely", () => {
    for (const numbers of [{ wallHandstandS: 30 }, { wallHandstandS: 30, pushUps: 20 }, { wallHandstandS: 90, pushUps: 40 }]) {
      const s = person({ goal: goalOf("HSU"), numbers, equipment: ALL }).session();
      expect(ids(s).filter((id) => /^HSU[2-8]/.test(id)), JSON.stringify(numbers)).toEqual([]);
    }
  });
  it("holds for people whose wall handstand was ticked before", () => {
    const p = person({ goal: goalOf("HSU"), equipment: ALL });
    p.overrides.push({ stepId: "HSU2", status: "achieved" });
    expect(ids(p.session())).not.toContain("HSU3");
  });
  it("learns to get down safely before kicking up", () => {
    const s = ids(person({ goal: goalOf("HS"), numbers: { wallHandstandS: 60, pushUps: 20 }, equipment: ALL }).session());
    expect(s).toContain("HS2b");
    expect(s).not.toContain("HS3");
  });
});

describe("a try at something far too hard", () => {
  it("never puts it in the next workout, for any goal", () => {
    for (const g of goalChoices(SKILLS)) for (const sets of [[{ value: 1, clean: false }], [{ value: 0, clean: false }]]) {
      const p = person({ goal: { skillId: g.skillId, stepId: g.stepId }, equipment: ALL });
      if (!step(g.stepId).requires.length) continue;
      expect(ids(p.session([{ stepId: g.stepId, date: "2026-12-18T10:00:00", sets }])), g.stepId).toEqual(ids(p.session([log("CO1", "2026-12-18", { sets: 1, value: 1 }, [1])])));
    }
  });
  it("doesn't take one good second of a full planche as being ready for it", () => {
    expect(ids(person({ goal: goalOf("PL"), equipment: ALL }).session([log("PL6", "2026-12-18", { sets: 1, value: 5 }, [1])]))).not.toContain("PL6");
  });
  it("doesn't take one good second or rep of any locked move as being ready for it", () => {
    for (const s of SKILLS.filter((x) => !x.basic).flatMap((x) => x.steps).filter((x) => x.requires.length && x.metric !== "check")) {
      const p = person({ goal: { skillId: s.skillId, stepId: s.id }, equipment: ALL });
      const once: Entry = { stepId: s.id, date: "2026-12-18T10:00:00", sets: (["L", "R"] as const).map((side) => ({ value: 1, clean: true, side, addedKg: 20 })) };
      expect(ids(p.session([once])), s.id).toEqual(ids(p.session([{ ...once, sets: [{ value: 1, clean: false }] }])));
    }
  });
  it("still trusts someone who can nearly do it", () => {
    expect(ids(person({ goal: goalOf("PL"), equipment: ALL }).session([log("PL6", "2026-12-18", { sets: 1, value: 5 }, [4])]))).toContain("PL6");
  });
});

describe("after three poor sessions on a step", () => {
  const who = person(beginner);
  who.overrides.push(...["PU1", "PU2", "PU3"].map((stepId): Override => ({ stepId, status: "achieved" })));
  const poor = ["2026-12-10", "2026-12-12", "2026-12-14"].map((d) => log("PU4", d, { sets: 1, value: 3 }, [1], { sets: [{ value: 1, clean: false }] }));
  const push = (more: Entry[]) => who.session([...poor, ...more], "2026-12-28").items.find((i) => i.slot === "push")!;
  const easier = (day: string, values: number[], extra: Partial<Entry> = {}) => log("PU3", day, { sets: 3, value: values[0] }, values, extra);

  it("goes one step easier", () => expect([push([]).step.id, push([]).why]).toEqual(["PU3", "stepBack"]));
  it("brings the harder step back once the easier one is done in full", () => {
    expect(push([easier("2026-12-16", [5, 5, 5])]).step.id).toBe("PU3");
    expect(push([easier("2026-12-16", [8, 8, 8])]).step.id).toBe("PU4");
  });
  it("doesn't hold one sloppy extra set against a full session", () => {
    const full = easier("2026-12-16", [8, 8, 8]);
    expect(push([{ ...full, sets: [...full.sets, { value: 6, clean: false }] }]).step.id).toBe("PU4");
  });
  it("brings it back after three good sessions on the easier one, even below its target", () => {
    const good = ["2026-12-16", "2026-12-18", "2026-12-20"].map((d) => easier(d, [6, 6, 6]));
    expect(push(good.slice(0, 2)).step.id).toBe("PU3");
    expect(push(good).step.id).toBe("PU4");
  });
  it("doesn't count easier sessions that hurt or felt too hard", () => {
    expect(push([easier("2026-12-16", [8, 8, 8], { feel: "hard" })]).step.id).toBe("PU3");
    expect(push([easier("2026-12-16", [8, 8, 8], { pain: [{ joint: "other", level: 2 }] })]).step.id).not.toBe("PU4");
  });
  it("counts a full session that felt too hard, once it's been done twice", () => {
    const hard = ["2026-12-16", "2026-12-18"].map((d) => easier(d, [8, 8, 8], { feel: "hard" }));
    expect(push(hard).step.id).toBe("PU4");
  });
  it("counts three sessions that got less than half as poor ones too", () => {
    const p = person({ goal: goalOf("PL"), numbers: { pushUps: 40, leanS: 20 }, equipment: ALL });
    p.overrides.push({ stepId: "PL2", status: "achieved" });
    const short = (n: number, value = 2) => ["2026-12-10", "2026-12-13", "2026-12-16"].slice(0, n).map((d) => log("PL3", d, { sets: 3, value: 5 }, [value, value, value]));
    const lead = (e: Entry[]) => p.session(e).items.find((i) => i.step.skillId === "PL")!;
    expect(lead(short(2)).step.id).toBe("PL3");
    expect(lead(short(3)).step.id).toBe("PL2");
    expect(lead(short(3)).why).toBe("stepBack");
    expect(lead(short(3, 4)).step.id).toBe("PL3");
  });
  it("steps back right after a session where not even one worked", () => {
    const none = log("PU4", "2026-12-26", { sets: 3, value: 3 }, [], { sets: [{ value: 0, clean: false }] });
    expect(who.session([none], "2026-12-28").items.find((i) => i.slot === "push")!.step.id).toBe("PU3");
  });
  it("still leads to the goal", () => {
    const failed = ["2026-12-17", "2026-12-18", "2026-12-19"].map((d) => ({ stepId: "HS1", date: `${d}T10:00:00`, sets: [{ value: 0, clean: false }] }));
    expect(follow({ ...beginner, equipment: ALL }, 200, failed)).toBeLessThan(200);
  });
});

describe("training two days in a row", () => {
  it("rests the muscles that worked yesterday", () => {
    const p = person(beginner);
    const s = p.session(p.session([], "2026-12-20").items.map((i) => log(i.step.id, "2026-12-20", i, Array(i.sets).fill(i.value))));
    expect(s.lightDay).toBe(true);
    expect(s.items.length).toBeGreaterThan(0);
    for (const i of s.items) expect(["push", "pull", "legs"]).not.toContain(i.slot);
  });
});

/** Train every other day, doing exactly what each session asks, and see how long the goal takes. */
function follow(who: Person, limit: number, before: Entry[] = [], feel?: Feel) {
  const p = person(who);
  const goal = who.goal as { stepId: string };
  let entries: Entry[] = before;
  for (let n = 1; n <= limit; n++) {
    const today = addDays("2026-12-21", n * 2);
    const s = p.session(entries, today);
    entries = entries.concat(s.items.map((i) => {
      const one = { value: i.value, clean: true, addedKg: 20 };
      const sided = i.step.metric.endsWith("each_side");
      const sets = Array(i.sets).fill(0).flatMap(() => (sided ? [{ ...one, side: "L" as const }, { ...one, side: "R" as const }] : [one]));
      return { stepId: i.step.id, date: `${today}T10:00:00`, plan: { sets: i.sets, value: i.value }, sets, ...(feel && { feel }) };
    }));
    if (isPassed(computeProgress(p.skills, entries, p.overrides, ctx)[goal.stepId])) return n;
  }
  return Infinity;
}

describe("following the sessions", () => {
  it.each(goalChoices(SKILLS).map((g) => [g.skillId, g.stepId]))("leads a complete beginner all the way to %s without getting stuck", (skillId, stepId) => {
    expect(follow({ goal: { skillId, stepId }, equipment: ALL }, 260)).toBeLessThan(260);
  });
  it("still gets someone with no equipment to a handstand, one-arm push-up and pistol squat", () => {
    for (const id of ["HS", "OPU", "PS"]) expect(follow({ goal: goalOf(id), equipment: NONE }, 260), id).toBeLessThan(260);
  });
});

describe("saying every workout was too hard", () => {
  it("still gets a beginner to the goal, a little slower", () => {
    expect(follow({ goal: goalOf("PL"), equipment: ALL }, 400, [], "hard")).toBeLessThan(400);
  });
});

describe("swapping a move for an easier one", () => {
  const who = person({ ...beginner, numbers: {} });
  who.overrides.push({ stepId: "PU1", status: "achieved" }, { stepId: "PU2", status: "achieved" });
  const swapped = log("PU2", "2026-12-18", { sets: 3, value: 6 }, [6, 6, 6], { swappedFrom: "PU3" });
  const pushes = (entries: Entry[], today = "2026-12-21") => who.session(entries, today).items.filter((i) => i.step.skillId === "PU");

  it("asks for the harder step before any swap", () => expect(pushes([]).map((i) => i.step.id)).toEqual(["PU3"]));
  it("stays on the easier one next time, and says why", () => {
    const [i, ...more] = pushes([swapped]);
    expect(more).toEqual([]);
    expect([i.step.id, i.why]).toEqual(["PU2", "swap"]);
    expect(i.value).toBeGreaterThan(6);
  });
  it("doesn't add work when that felt too hard as well", () => {
    expect(pushes([{ ...swapped, feel: "hard" }])[0]).toMatchObject({ step: { id: "PU2" }, value: 6 });
  });
  it("goes back to the harder step once the easier one is done in full", () => {
    const full = log("PU2", "2026-12-20", { sets: 3, value: 8 }, [8, 8, 8]);
    expect(pushes([swapped, full], "2026-12-22")[0].step.id).toBe("PU3");
    expect(pushes([swapped, { ...full, feel: "hard" }], "2026-12-22")[0].step.id).toBe("PU2");
  });
  it("goes back when the person does the harder step themselves", () => {
    expect(pushes([swapped, log("PU3", "2026-12-20", { sets: 3, value: 5 }, [5, 5, 5])], "2026-12-22")[0].step.id).toBe("PU3");
  });
});

// ---------- found by the third review ----------

/** Everything a step builds on, ticked off by hand. */
const below = (...targets: string[]): Override[] => {
  const seen = new Set<string>();
  const visit = (id: string) => step(id).requires.forEach((r) => !seen.has(r) && visit((seen.add(r), r)));
  targets.forEach(visit);
  return [...seen].map((stepId) => ({ stepId, status: "achieved" }));
};
const readyFor = (skillId: string, stepId: string, equipment = ALL) => {
  const p = person({ goal: { skillId, stepId }, numbers: athlete.numbers, equipment });
  p.overrides.push(...below(stepId));
  return p;
};
const sore = (id: string, joint: PainFlag["joint"], level: 2 | 3 = 2) => log(id, "2026-12-19", { sets: 1, value: 1 }, [1], { pain: [{ joint, level }] });

describe("skipping a step that's still locked", () => {
  const skipping = (skillId: string, stepId: string) => {
    const p = person({ goal: goalOf(skillId), equipment: ALL });
    p.overrides.push({ stepId, skipped: true });
    return ids(p.session());
  };
  it("never puts what comes after it in a beginner's workout, for any step", () => {
    for (const s of SKILLS.flatMap((x) => x.steps).filter((x) => x.requires.length)) {
      expect(skipping(s.skillId, s.id), s.id).toEqual(ids(person({ goal: goalOf(s.skillId), equipment: ALL }).session()));
    }
  });
});

describe("the move to do instead of one that hurt", () => {
  const instead = (skillId: string, id: string, joint: "elbow" | "shoulder", equipment = ALL) => ids(readyFor(skillId, id, equipment).session([sore(id, joint)]));
  /** Slow lowering, dips and big pulls: as hard on elbows and shoulders as what they'd replace, or harder. */
  const ROUGH = ["PB4", "PB7", "DP1", "DP3", "DP4", "DP5", "OAP1", "OAP2", "OAP3", "OAP4", "MU2", "MU3", "MU4", "MU5", "MU6", "MU7", "HSU3", "PL2", "BL0b", "BL1", "BL2"];
  it("isn't slow lowering after a pull-up hurt an elbow", () => {
    const s = instead("PB", "PB5", "elbow");
    expect(s).not.toContain("PB4");
    expect(s).toContain("PB3");
  });
  it("isn't more dips after dips hurt a shoulder", () => {
    for (const equipment of [ALL, { ...NONE, B: true }]) expect(instead("MU", "MU4", "shoulder", equipment).filter((id) => step(id).skillId === "DP" && id !== "DP2")).toEqual([]);
  });
  it.each(["elbow", "shoulder"] as const)("never loads the sore %s as hard, whatever hurt", (joint) => {
    for (const s of SKILLS.filter((x) => ["PB", "MU", "FL", "BL", "OAP", "DP", "HSU", "PL"].includes(x.id)).flatMap((x) => x.steps)) {
      const slot = slotOf(s.skillId);
      const p = readyFor(s.skillId, s.id);
      const got = p.session([sore(s.id, joint)]).items.filter((i) => i.slot === slot).map((i) => i.step.id);
      expect(got.filter((id) => ROUGH.includes(id)), `${s.id}: ${got}`).toEqual([]);
    }
  });
});

describe("pain in a small exercise", () => {
  it("doesn't take someone's handstand away when it was a stomach exercise that hurt", () => {
    const p = readyFor("HS", "HS7");
    p.overrides.push({ stepId: "CO3", status: "achieved" });
    for (const joint of ["elbow", "shoulder", "other"] as const) for (const id of ["CO2", "CO3", "CO4"]) {
      expect(ids(p.session([sore(id, joint)])), `${id} ${joint}`).toContain("HS7");
    }
  });
  it("still holds back harder moves for the same muscles", () => {
    expect(ids(readyFor("PS", "PS2").session([sore("SQ4", "other")]))).not.toContain("PS2");
    expect(ids(readyFor("PL", "PL3").session([sore("PU5", "wrist")]))).not.toContain("PL3");
  });
});

describe("how much to do next time", () => {
  const next = (id: string, entries: Entry[], today: string, extra = {}) => workload(step(id), entries, { intensity: "medium", today, ...extra });
  const free = (id: string, date: string, values: number[]): Entry => ({ stepId: id, date: `${date}T10:00:00`, sets: values.map((value) => ({ value, clean: true })) });

  it("goes by what was done when it came from someone's own plan", () => {
    expect(next("PU6", [free("PU6", "2026-12-01", [10, 10])], "2026-12-03", { best: 10 }).value).toBe(10);
    expect(next("CO2", [free("CO2", "2026-12-01", [30])], "2026-12-03", { best: 30 }).value).toBe(30);
    expect(next("SQ2", [free("SQ2", "2026-12-01", [6])], "2026-12-03").value).toBeGreaterThanOrEqual(6);
  });
  it("never asks for more after someone fell short coming back from a break", () => {
    const before = log("CO2", "2026-10-01", { sets: 3, value: 24 }, [24, 24, 24]);
    const back = next("CO2", [before], "2026-10-31");
    const short = (extra: Partial<Entry> = {}) => next("CO2", [before, log("CO2", "2026-10-31", { sets: 3, value: back.value }, [12, 11, 10], extra)], "2026-11-02").value;
    expect(short()).toBeLessThanOrEqual(back.value);
    expect(short({ feel: "hard" })).toBeLessThan(back.value);
  });
  it.each(["PU4", "PU6", "CO2", "PL3"])("lets someone who does %s every 15 days finish it", (id) => {
    let entries: Entry[] = [];
    for (let n = 0; n < 25; n++) {
      const day = addDays("2026-01-01", n * 15);
      const w = next(id, entries, day);
      entries = [...entries, log(id, day, w, Array(w.sets).fill(w.value))];
    }
    expect(computeProgress(SKILLS, entries, below(id), ctx)[id].status).toBe("achieved");
  });
  it("still eases off when the break was much longer than usual", () => {
    const e = ["2026-01-01", "2026-01-16", "2026-01-31"].map((d) => log("CO2", d, { sets: 3, value: 24 }, [24, 24, 24]));
    expect(next("CO2", e, "2026-04-01").change).toBe("break");
  });
  it("doesn't call it a break when it was done in an easy week", () => {
    const e = [log("CO2", "2026-01-21", { sets: 3, value: 24 }, [24, 24, 24]), log("CO2", "2026-01-28", { sets: 2, value: 12 }, [12, 12], { deload: true })];
    expect(next("CO2", e, "2026-02-05").change).not.toBe("break");
  });
  it("doesn't shrink for someone who always leaves the last set out", () => {
    let entries: Entry[] = [];
    for (let n = 0; n < 12; n++) {
      const day = addDays("2026-01-01", n * 3);
      const w = next("PU6", entries, day);
      expect(w.value, day).toBe(7);
      entries = [...entries, log("PU6", day, w, Array(w.sets - 1).fill(w.value))];
    }
  });
});

describe("amounts that crept up", () => {
  const day = (n: number) => addDays("2026-12-01", n * 3);
  it("never asks for more in an easy week than in a normal one", () => {
    for (const s of SKILLS.flatMap((x) => x.steps)) for (const intensity of ["easy", "medium", "hard"] as const) for (const past of [[], [log(s.id, day(0), { sets: s.sets ?? 1, value: s.target }, Array(s.sets ?? 1).fill(s.target))]]) {
      const [normal, easy] = [false, true].map((easyWeek) => workload(s, past, { intensity, today: day(1), easyWeek }));
      expect(easy.sets * easy.value, `${s.id} ${intensity}`).toBeLessThanOrEqual(normal.sets * normal.value);
    }
  });
  it("doesn't keep raising a finished move for someone who can't do more", () => {
    let entries: Entry[] = [];
    for (let n = 0; n < 14; n++) {
      const w = workload(step("PU4"), entries, { intensity: "medium", today: day(n), best: 3, keepUp: true });
      expect(w.value, day(n)).toBeLessThanOrEqual(4);
      entries = [...entries, log("PU4", day(n), w, Array(w.sets).fill(Math.min(3, w.value)), { feel: "hard" })];
    }
  });
  it("goes up once, not twice, when the same workout was saved twice", () => {
    const one = log("PU6", day(0), { sets: 3, value: 7 }, [7, 7, 7], { workoutId: "w1" });
    const next = (e: Entry[]) => workload(step("PU6"), e, { intensity: "medium", today: day(1) }).value;
    expect(next([one, { ...one }])).toBe(next([one]));
  });
});

describe("steps done as single goes with rest between", () => {
  const goes = ["PB4", "DP3", "HSU3", "PR2", "PR4", "PR5"];
  it.each(goes)("%s counts goes done one at a time", (id) => {
    const one = (d: string) => log(id, d, { sets: 5, value: 1 }, [1, 1, 1, 1, 1]);
    expect(computeProgress(SKILLS, [one("2026-12-01"), one("2026-12-04")], below(id), ctx)[id].status).toBe("achieved");
  });
  it.each(goes)("%s asks for single goes, no more than it takes", (id) => {
    let entries: Entry[] = [];
    for (let n = 0; n < 4; n++) {
      const day = addDays("2026-12-01", n * 3);
      const w = workload(step(id), entries, { intensity: "medium", today: day });
      expect(w.value).toBe(1);
      expect(w.sets).toBeGreaterThanOrEqual(3);
      expect(w.sets).toBeLessThanOrEqual(5);
      entries = [...entries, log(id, day, w, Array(w.sets).fill(1))];
    }
    expect(computeProgress(SKILLS, entries, below(id), ctx)[id].status).toBe("achieved");
  });
  it("carries on sensibly from amounts saved the old way", () => {
    const old = log("PB4", "2026-12-01", { sets: 3, value: 4 }, [4, 4, 4]);
    expect(workload(step("PB4"), [old], { intensity: "medium", today: "2026-12-04" })).toMatchObject({ sets: 5, value: 1 });
  });
  it("lowers it when fewer than half worked", () => {
    const few = log("PB4", "2026-12-01", { sets: 4, value: 1 }, [1], { feel: "hard" });
    expect(workload(step("PB4"), [few], { intensity: "medium", today: "2026-12-04" })).toMatchObject({ sets: 3, value: 1 });
  });
});

describe("nothing goes missing for weeks", () => {
  /** Train three times a week, one short of what's asked, and list which kinds of move each workout had. */
  const weeks = (who: Person, count: number, tweak = (_: string, v: number) => Math.max(1, v - 1)) => {
    const p = person(who);
    let entries: Entry[] = [];
    const out: Session[] = [];
    for (let n = 0; n < count * 3; n++) {
      const today = addDays("2026-01-05", Math.floor(n / 3) * 7 + (n % 3) * 2);
      const s = p.session(entries, today);
      out.push(s);
      entries = entries.concat(s.items.map((i) => {
        const value = tweak(i.step.id, i.value);
        const sides = i.step.metric.endsWith("each_side") ? (["L", "R"] as const) : [undefined];
        return { stepId: i.step.id, date: `${today}T10:00:00`, plan: { sets: i.sets, value: i.value }, sets: Array(i.sets).fill(0).flatMap(() => sides.map((side) => ({ value, clean: true, addedKg: 20, ...(side && { side }) }))) };
      }));
    }
    return out;
  };
  it("trains legs about as often as other muscles on the easy level", () => {
    for (const goal of [{ skillId: "HSU", stepId: "HSU8" }, goalOf("HS"), goalOf("PL")]) {
      const all = weeks({ goal, equipment: ALL, intensity: "easy" }, 12);
      const count = (slot: string) => all.filter((s) => s.items.some((i) => i.slot === slot)).length;
      expect(count("legs"), JSON.stringify(goal)).toBeGreaterThanOrEqual(12);
      expect(Math.abs(count("legs") - count("pull")), JSON.stringify(goal)).toBeLessThanOrEqual(3);
    }
  });
  it("keeps handstand practice going while a stomach exercise holds up the next step", () => {
    const stuck = (id: string, v: number) => (id === "CO3" ? Math.min(15, v) : v);
    for (const numbers of [{}, { pushUps: 10, plankS: 45, wallHandstandS: 25 }]) {
      const all = weeks({ goal: goalOf("HS"), numbers, equipment: ALL }, 14, stuck);
      expect(all.filter((s) => !s.items.some((i) => i.step.skillId === "HS")).length, JSON.stringify(numbers)).toBe(0);
    }
  });
});
