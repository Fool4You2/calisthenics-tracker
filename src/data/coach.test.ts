import { describe, expect, it } from "vitest";
import type { Joint } from "../engine/types";
import { mistakesFor, stretchesFor, warmUpFor } from "./coach";

const names = (sore: Joint[], o = { hands: true, legs: true, bar: true }) => warmUpFor({ ...o, sore }).flatMap((p) => p.moves.map((m) => m.name));
const stretches = (sore: Joint[]) => stretchesFor(sore).moves.map((m) => m.name);

describe("the warm-up when something hurts", () => {
  it("changes nothing when nothing hurts", () => {
    expect(names([])).toEqual(expect.arrayContaining(["Wrist circles", "Shoulder push-ups", "Shoulder pulls", "Easy squats"]));
    expect(stretches([])).toHaveLength(4);
  });
  it("puts no weight through the hands with a sore wrist, elbow or shoulder", () => {
    for (const j of ["wrist", "elbow", "shoulder"] as const) {
      const text = warmUpFor({ hands: true, legs: true, bar: true, sore: [j] }).flatMap((p) => p.moves.map((m) => m.how)).join(" ");
      expect(text, j).not.toMatch(/plank|hands and knees|hands on the floor|palms/i);
    }
  });
  it("doesn't hang from a bar with a sore elbow or shoulder", () => {
    for (const j of ["elbow", "shoulder"] as const) expect(names([j]), j).not.toContain("Shoulder pulls");
  });
  it("leaves big arm circles out with a sore shoulder", () => expect(names(["shoulder"])).not.toContain("Arm circles"));
  it("always leaves something to do", () => {
    for (const legs of [true, false]) for (const sore of [["shoulder"], ["wrist", "elbow", "shoulder", "other"]] as Joint[][]) {
      const parts = warmUpFor({ hands: false, legs, bar: false, sore });
      expect(parts.flatMap((p) => p.moves).length).toBeGreaterThan(0);
      for (const p of parts) expect(p.moves.length, p.title).toBeGreaterThan(0);
    }
  });
  it("leaves out the stretches that pull on the sore joint", () => {
    expect(stretches(["wrist"])).not.toContain("Wrists");
    expect(stretches(["elbow"])).not.toContain("Wrists");
    for (const j of ["elbow", "shoulder"] as const) expect(stretches([j]), j).not.toContain("Chest");
    expect(stretches(["wrist", "elbow", "shoulder", "other"]).length).toBeGreaterThan(0);
  });
});

it("doesn't tell anyone facing the wall to fix an arch by moving their hands", () => {
  for (const id of ["HSU3", "HSU4", "HSU4b", "HSU5"]) {
    const text = mistakesFor(id, "HSU").join(" ");
    expect(text, id).not.toMatch(/makes you arch against it/i);
    expect(text, id).toMatch(/tips you over, away from the wall/i);
  }
});

it("gives one way of coming down from the wall, facing it", () => {
  expect(mistakesFor("HSU3", "HSU")[0]).toMatch(/walk your feet down/i);
  expect(mistakesFor("HSU3", "HSU")[0]).not.toMatch(/step off/i);
});
