import { describe, expect, it } from "vitest";
import { SKILLS } from "../data/skills";
import { defaultSettings } from "../data/startingState";
import { addDays } from "./dates";
import { goalChoices } from "./goal";
import { computeProgress, isPassed } from "./progress";
import { buildSession, canDo, levelsFrom, slotOf, trainingFor, type Session } from "./session";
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
  it("listens to how it felt", () => {
    const felt = (feel: Feel, v = [7, 7, 7]) => after(log("PU1", day(1), plan, v, { feel })).value;
    expect(felt("easy")).toBe(9);
    expect(felt("right")).toBe(8);
    expect(felt("hard")).toBe(7);
    expect(felt("hard", [7, 5, 4])).toBe(6);
  });
  it("goes down after pain", () => {
    const pain: PainFlag[] = [{ joint: "wrist", level: 2 }];
    expect(after(log("PU1", day(1), plan, [7, 7, 7], { pain }))).toMatchObject({ value: 6, change: "down" });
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
      expect(w.value, s.id).toBe(s.target);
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
function follow(who: Person, limit: number) {
  const p = person(who);
  const goal = who.goal as { stepId: string };
  let entries: Entry[] = [];
  for (let n = 1; n <= limit; n++) {
    const today = addDays("2026-12-21", n * 2);
    const s = p.session(entries, today);
    entries = entries.concat(s.items.map((i) => {
      const one = { value: i.value, clean: true, addedKg: 20 };
      const sided = i.step.metric.endsWith("each_side");
      const sets = Array(i.sets).fill(0).flatMap(() => (sided ? [{ ...one, side: "L" as const }, { ...one, side: "R" as const }] : [one]));
      return { stepId: i.step.id, date: `${today}T10:00:00`, plan: { sets: i.sets, value: i.value }, sets };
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
