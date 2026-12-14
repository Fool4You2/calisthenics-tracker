import { describe, expect, it } from "vitest";
import { SKILLS } from "../data/skills";
import { MUSCLE_INFO } from "./muscles";
import { FORM } from "./poses";
import { anatomy, regionsFor } from "./anatomy";
import { shoutsFor, skillOf, wrap } from "./fun";
import { boundsOf, effortOf, timeline, viewsFor } from "./motion";
import { angleTo, blend, dir, jointsOf, lerpAngle, project, reach, resolve, type Pose } from "./skeleton";

const close = (a: number, b: number, tol = 0.01) => expect(Math.abs(a - b)).toBeLessThan(tol);

describe("skeleton", () => {
  it("uses compass angles: 0 up, 90 right", () => {
    close(dir(0)[1], -1);
    close(dir(90)[0], 1);
    close(angleTo([0, 0], [0, -5]), 0);
    close(angleTo([0, 0], [5, 0]), 90);
  });
  it("pins the anchor joint", () => {
    const p: Pose = { anchor: "wrist", at: [10, -4], torso: 180, arm: [180, 180], leg: [0, 0] };
    const b = resolve(p).body;
    close(b.wrist[0], 10);
    close(b.wrist[1], -4);
    close(b.hip[1], -4 - 57 - 50);
  });
  it("reaches a target with the joint on the chosen side", () => {
    const r = reach([0, 0], [0, 40], 30, 30, [1, 0], 1);
    const knee = [Math.sin((r.upper * Math.PI) / 180) * 30, 0];
    expect(knee[0]).toBeGreaterThan(0);
    expect(r.short).toBe(0);
    expect(reach([0, 0], [0, 100], 30, 30, [1, 0], 1).short).toBeCloseTo(40);
  });
  it("blends angles the short way round", () => {
    expect(lerpAngle(350, 10, 0.5)).toBeCloseTo(360);
    expect(lerpAngle(10, 350, 0.5)).toBeCloseTo(0);
  });
});

describe("form library", () => {
  const steps = SKILLS.flatMap((s) => s.steps);

  it("has a drawing for every step", () => {
    for (const st of steps) expect(FORM[st.id], st.id).toBeTruthy();
    for (const id of Object.keys(FORM)) expect(steps.some((s) => s.id === id), id).toBe(true);
  });

  it("names real muscles", () => {
    for (const [id, a] of Object.entries(FORM)) {
      expect(a.muscles.length, id).toBeGreaterThan(0);
      for (const m of a.muscles) expect(MUSCLE_INFO[m], `${id} ${m}`).toBeTruthy();
    }
  });

  for (const [id, anim] of Object.entries(FORM)) {
    const wide = anim.view === "front";
    it(`${id}: every reach lands and nothing goes through the floor`, () => {
      const floor = anim.props.some((p) => p.kind === "floor");
      anim.frames.forEach((f, i) => {
        const { body, short } = resolve(f.p, wide);
        expect(short, `${id} frame ${i} reach short by`).toBeLessThan(3);
        if (floor) {
          for (const [x, y] of jointsOf(body)) expect(y, `${id} frame ${i} joint at x=${x.toFixed(0)}`).toBeLessThan(3);
        }
        // Mid-way to the next frame stays finite and above the floor.
        const next = anim.frames[(i + 1) % anim.frames.length].p;
        const mid = blend(f.p, next, 0.5, wide);
        for (const [x, y] of jointsOf(mid)) {
          expect(Number.isFinite(x) && Number.isFinite(y), `${id} mid ${i}`).toBe(true);
          if (floor) expect(y, `${id} between frames ${i} and next`).toBeLessThan(6);
        }
      });
    });
  }
});

describe("depth and turning", () => {
  const straddle: Pose = { anchor: "hip", at: [0, -100], torso: 0, arm: [180, 180], leg: [180, 180], spread: { leg: 90 } };
  it("swings a spread limb out sideways, near leg toward the viewer", () => {
    const b = resolve(straddle).body;
    expect(b.ankle[1]).toBeCloseTo(-100); // fully sideways: no drop
    expect(b.z.ankle).toBeGreaterThan(80);
    expect(b.z.ankle2).toBeLessThan(-80);
  });
  it("shows nothing sideways from the side, and the full width when turned 90 degrees", () => {
    const b = resolve(straddle).body;
    expect(project(b, 0).ankle[0]).toBeCloseTo(b.ankle[0]);
    expect(project(b, 90).ankle[0] - project(b, 90).ankle2[0]).toBeGreaterThan(170);
  });
  it("keeps a spread reach on target", () => {
    const r = resolve({ anchor: "hip", at: [0, -60], torso: 0, arm: [180, 180], leg: [180, 180], legTo: [10, -6], spread: { leg: 30 } });
    expect(r.short).toBe(0);
    expect(r.body.ankle[0]).toBeCloseTo(10, 0);
  });
  it("gives every turned view a note saying why", () => {
    for (const [id, a] of Object.entries(FORM)) if (a.turn) expect(a.note, id).toBeTruthy();
  });
});

describe("motion", () => {
  it("rests on the first of several positions and works hard on the rest", () => {
    const a = FORM.HSU5;
    expect(effortOf(a, 0)).toBeLessThan(0.5);
    expect(effortOf(a, 1)).toBe(1);
    expect(effortOf(FORM.HS5, 0)).toBe(1);
  });
  it("counts strain time only while holding a hard position", () => {
    const tl = timeline(FORM.PL3);
    const holdStart = (FORM.PL3.frames[0].hold ?? 0) + (FORM.PL3.frames[1].move ?? 0);
    expect(tl.at(0.1).strainFor).toBe(0);
    expect(tl.at(holdStart + 1).strainFor).toBeGreaterThan(0.9);
    expect(tl.at(holdStart + 1).effort).toBe(1);
  });
  it("frames every move at every camera angle", () => {
    for (const [id, a] of Object.entries(FORM)) {
      const box = boundsOf(a, timeline(a), viewsFor(a));
      expect(box[2], id).toBeGreaterThan(0);
      expect(box[2] / box[3], id).toBeGreaterThanOrEqual(0.749);
    }
  });
});

describe("shouts", () => {
  it("finds the skill from a step id", () => {
    expect(skillOf("HSU3")).toBe("HSU");
    expect(skillOf("FL-H")).toBe("FL");
    expect(skillOf("PL4b")).toBe("PL");
    for (const id of Object.keys(FORM)) expect(shoutsFor(id).length, id).toBeGreaterThan(1);
  });
  it("wraps on spaces", () => {
    expect(wrap("Push the floor away!")).toEqual(["Push the", "floor away!"]);
  });
});

describe("muscle shapes", () => {
  it("can light up every muscle a move lists, in the view it is drawn from", () => {
    for (const [id, a] of Object.entries(FORM)) {
      const shown = new Set(regionsFor(a.view === "front").map((r) => r.muscle));
      for (const m of a.muscles) expect(shown.has(m), `${id} ${m}`).toBe(true);
    }
  });
  it("draws a closed outline for every body part, with no bad numbers", () => {
    for (const [id, a] of Object.entries(FORM)) {
      const body = resolve(a.frames[0].p, a.view === "front").body;
      const { groups } = anatomy(body, a.turn ?? 0, a.tilt ?? 0, a.view === "front");
      expect(groups.map((g) => g.key).sort(), id).toEqual(["arm", "arm2", "leg", "leg2", "torso"]);
      for (const g of groups) for (const d of [...g.shapes, ...g.regions.map((r) => r.d)]) expect(d, id).not.toMatch(/NaN|Infinity/);
    }
  });
});
