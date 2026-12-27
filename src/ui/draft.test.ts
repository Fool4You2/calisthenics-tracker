import { describe, expect, it } from "vitest";
import { COULD_NOT, entriesFrom, gaveUp, hurts, soreNow, swapItem, type Draft, type DraftItem } from "./draft";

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
