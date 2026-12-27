import { describe, expect, it } from "vitest";
import { SKILLS } from "../data/skills";
import { addItem, COULD_NOT, entriesFrom, gaveUp, hurts, isFinished, painNow, resume, savedAt, soreNow, swapItem, switchForm, type Draft, type DraftItem } from "./draft";

const item = (key: string, extra: Partial<DraftItem> = {}): DraftItem => ({ key, stepId: key, label: key, sets: [], pain: [], done: false, ...extra });
const draft = (...items: DraftItem[]): Draft => ({ id: "w1", startedAt: "2026-12-26T09:00:00Z", deload: false, items });
const NOW = "2026-12-26T10:00:00Z";
const sharp = { joint: "wrist", level: 3 } as const;
const set = { value: 5, clean: true };

describe("what a finished workout saves", () => {
  it("keeps pain on an exercise stopped before the first set", () => {
    expect(entriesFrom(draft(item("PU1", { pain: [sharp] })), NOW)).toEqual([{ stepId: "PU1", date: NOW, sets: [], workoutId: "w1", pain: [sharp] }]);
  });
  it("leaves out exercises with nothing done and nothing hurting", () => {
    const d = draft(item("PU1"), item("PU2", { pain: [{ joint: "wrist", level: 0 }] }), item("warm", { stepId: undefined, done: true }), item("SQ1", { sets: [set] }));
    expect(entriesFrom(d, NOW).map((e) => e.stepId)).toEqual(["SQ1"]);
  });
  it("saves the amount asked for, the swap, the easy week and the kind of a person's own exercise", () => {
    const d = { ...draft(item("free:Rope", { metric: "reps", sets: [set], plan: { sets: 3, value: 5 }, swappedFrom: "PU3" })), deload: true };
    expect(entriesFrom(d, NOW)[0]).toMatchObject({ plan: { sets: 3, value: 5 }, swappedFrom: "PU3", deload: true, metric: "reps" });
  });
});

describe("swapping for an easier exercise", () => {
  it("puts it in the same place", () => {
    const d = [item("a"), item("PU3"), item("b")];
    expect(swapItem(d, "PU3", item("new", { stepId: "PU2" })).map((i) => i.key)).toEqual(["a", "new", "b"]);
  });
  it("keeps the exercise that hurt, so the pain is still saved", () => {
    const after = swapItem([item("PU3", { pain: [sharp] })], "PU3", item("new", { stepId: "PU2" }));
    expect(after.map((i) => [i.stepId, hurts(i)])).toEqual([["PU3", true], ["PU2", false]]);
  });
});

describe("an exercise the person couldn't do", () => {
  it("is saved as a try that didn't work", () => {
    const i = item("PU4", { sets: [COULD_NOT] });
    expect(gaveUp(i)).toBe(true);
    expect(entriesFrom(draft(i), NOW)[0].sets).toEqual([{ value: 0, clean: false }]);
  });
  it("doesn't hide a set that did work", () => expect(gaveUp(item("PU4", { sets: [COULD_NOT, set] }))).toBe(false));
});

it("knows what got sore during this workout, on top of what was resting", () => {
  const d = draft(item("PU1", { pain: [sharp, { joint: "elbow", level: 1 }] }));
  expect(soreNow(d, ["shoulder"])).toEqual(["shoulder", "wrist"]);
});

describe("an unfinished workout", () => {
  const now = new Date("2026-12-26T10:00:00");
  const from = (startedAt: string, ...items: DraftItem[]): Draft => ({ ...draft(...items), startedAt: new Date(startedAt).toISOString() });
  const begun = item("PU1", { sets: [set] });
  it("is carried on with the same day, or just past midnight", () => {
    expect(resume(from("2026-12-26T09:00:00", begun), now, true)).toBe("continue");
    expect(resume(from("2026-12-25T23:30:00", begun), new Date("2026-12-26T00:20:00"), true)).toBe("continue");
  });
  it("never quietly takes the place of today's workout when it's from another day", () => {
    for (const wantsNew of [true, false]) expect(resume(from("2026-12-22T18:00:00", begun), now, wantsNew)).toBe("ask");
    expect(resume(from("2026-12-22T18:00:00", item("PU1", { pain: [sharp] })), now, true)).toBe("ask");
  });
  it("makes way for today's workout when nothing in it was done", () => {
    expect(resume(from("2026-12-26T09:00:00", item("PU1")), now, true)).toBe("new");
    expect(resume(from("2026-12-22T09:00:00", item("PU1")), now, false)).toBe("new");
    expect(resume(from("2026-12-26T09:00:00", item("PU1")), now, false)).toBe("continue");
    expect(resume(null, now, true)).toBe("new");
  });
  it("is saved under the day it was done", () => {
    const old = from("2026-12-22T18:00:00", begun);
    expect(savedAt(old, now)).toBe(old.startedAt);
    expect(savedAt(from("2026-12-26T09:00:00", begun), now)).toBe(now.toISOString());
  });
});

describe("sets and tries", () => {
  it("can't turn a try that got nowhere into a good set", () => {
    expect(switchForm([COULD_NOT], 0)).toEqual([COULD_NOT]);
    expect(switchForm([set, { ...set, clean: false }], 1)).toEqual([set, set]);
  });
  it("never shows a try that didn't work as done", () => {
    const one = (extra: Partial<DraftItem>) => item("PB5", { metric: "reps", plan: { sets: 1, value: 1 }, ...extra });
    expect(isFinished(one({ sets: [COULD_NOT] }))).toBe(false);
    expect(isFinished(one({ sets: [{ value: 1, clean: true }] }))).toBe(true);
    const tick = (value: number) => isFinished(item("HS1", { metric: "check", sets: [{ value, clean: value > 0 }] }));
    expect([tick(0), tick(1)]).toEqual([false, true]);
  });
  it("adds single goes up, however they were typed in", () => {
    const goes = (...values: number[]) => isFinished(item("PB4", { metric: "reps", plan: { sets: 4, value: 1 }, sets: values.map((value) => ({ value, clean: true })) }), true);
    expect([goes(1, 1, 1), goes(1, 1, 1, 1), goes(4)]).toEqual([false, true, true]);
  });
  it("opens the exercise that's already there instead of adding it twice", () => {
    const list = [item("a"), item("PU1", { sets: [set] })];
    expect(addItem(list, item("new", { stepId: "PU1" }))).toEqual({ items: list, open: "PU1" });
    const more = addItem(list, item("new", { stepId: "PU2" }));
    expect([more.items.length, more.open]).toEqual([3, "new"]);
  });
  it("doesn't add a second copy when swapping to one that's already there", () => {
    const list = [item("SQ1"), item("SQ2")];
    expect(swapItem(list, "SQ2", item("new", { stepId: "SQ1" })).map((i) => i.key)).toEqual(["SQ1"]);
  });
});

describe("pain marked during the workout", () => {
  const step = (id: string) => SKILLS.flatMap((s) => s.steps).find((s) => s.id === id)!;
  it("counts straight away, together with what was logged before", () => {
    const d = draft(item("PU2", { pain: [sharp] }), item("HS0"));
    const rules = painNow(d, SKILLS, [], "2026-12-26");
    for (const id of ["PU1", "HS0", "PL1"]) expect(rules.barred(step(id)), id).toBe(true);
    expect(rules.barred(step("SQ1"))).toBe(false);
    expect(painNow(draft(item("PU2")), SKILLS, [], "2026-12-26").barred(step("PU1"))).toBe(false);
  });
  it("rules out rough moves for a joint that ached", () => {
    const rules = painNow(draft(item("PB6", { sets: [set], pain: [{ joint: "elbow", level: 2 }] })), SKILLS, [], "2026-12-26");
    expect(rules.hurt(step("PB4")).length).toBeGreaterThan(0);
    expect(rules.hurt(step("PB3"))).toEqual([]);
  });
});
