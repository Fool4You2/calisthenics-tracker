import { describe, expect, it } from "vitest";
import { SKILLS } from "../data/skills";
import { MUSCLE_INFO } from "./muscles";
import { FORM } from "./poses";
import { angleTo, blend, dir, jointsOf, lerpAngle, reach, resolve, type Pose } from "./skeleton";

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
