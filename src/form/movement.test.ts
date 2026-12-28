// What a body can and can't do, checked at every moment of every move.
import { describe, expect, it } from "vitest";
import { SKILLS } from "../data/skills";
import { centreOfMass } from "./balance";
import { timeline } from "./motion";
import { FORM } from "./poses";
import { resolve, type Body } from "./skeleton";

const STEPS = 160;
const turn = (x: number) => ((((x % 360) + 540) % 360) - 180);
const moves = Object.entries(FORM);
const joint = (b: Body, k: "s1" | "s2" | "elbow" | "elbow2" | "wrist" | "wrist2") => [b[k][0], b[k][1], b.z[k]];
/** How far a joint is from straight, in degrees. */
const bend = (a: number[], b: number[], c: number[]) => {
  const u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - b[i]);
  const cos = u.reduce((s, x, i) => s + x * v[i], 0) / Math.hypot(...u) / Math.hypot(...v);
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
};

describe("a body moving", () => {
  it("only bends elbows and knees the way they go, and no further than they go", () => {
    for (const [id, a] of moves) {
      if (a.view === "front") continue;
      const tl = timeline(a);
      for (let i = 0; i <= STEPS; i++) {
        const t = (tl.total * i) / STEPS;
        const g = tl.at(t).body.angles;
        for (const e of [turn(g.ua - g.fa), turn(g.ua2 - g.fa2)]) {
          expect(e, `${id} elbow at ${t.toFixed(2)}s`).toBeGreaterThan(-8);
          expect(e, `${id} elbow at ${t.toFixed(2)}s`).toBeLessThan(155);
        }
        for (const k of [turn(g.sh - g.th), turn(g.sh2 - g.th2)]) {
          expect(k, `${id} knee at ${t.toFixed(2)}s`).toBeGreaterThan(-8);
          expect(k, `${id} knee at ${t.toFixed(2)}s`).toBeLessThan(160);
        }
      }
    }
  }, 30_000);

  it("only bends ankles the way they go: toes toward the shin, or pointed, but never up behind the calf", () => {
    for (const [id, a] of moves) {
      if (a.view === "front") continue;
      const tl = timeline(a);
      for (let i = 0; i <= STEPS; i++) {
        const t = (tl.total * i) / STEPS;
        const g = tl.at(t).body.angles;
        for (const f of [turn(g.foot - g.sh), turn(g.foot2 - g.sh2)]) {
          expect(f, `${id} ankle at ${t.toFixed(2)}s`).toBeGreaterThan(-140); // up on the toes
          expect(f, `${id} ankle at ${t.toFixed(2)}s`).toBeLessThan(25);
        }
      }
    }
  }, 30_000);

  it("stands the soles flat on the wall in the plank with the feet up it, toes down", () => {
    const { frames, props } = FORM.HS0b;
    const wall = props!.find((p) => p.kind === "wall") as { x: number };
    const b = resolve(frames[0].p).body;
    expect(b.toe[1]).toBeGreaterThan(b.ankle[1] + 10); // down is up in numbers here
    expect(b.toe[0]).toBeCloseTo(b.ankle[0], 0);
    // As far from the wall as an ankle is from the floor when standing.
    expect(b.ankle[0] - wall.x).toBeCloseTo(8.8, 0);
  });

  it("never swings a leg through the body on the way between positions", () => {
    for (const [id, a] of moves) {
      if (a.view === "front") continue;
      const tl = timeline(a);
      let last: number[] | undefined;
      let fold = [0, 0];
      for (let i = 0; i <= STEPS; i++) {
        const t = (tl.total * i) / STEPS;
        const g = tl.at(t).body.angles;
        const now = [turn(g.torso + 180 - g.th), turn(g.torso + 180 - g.th2)];
        const before = last;
        fold = before ? fold.map((f, k) => f + turn(now[k] - before[k])) : now;
        last = now;
        for (const f of fold) {
          expect(f, `${id} hip at ${t.toFixed(2)}s`).toBeGreaterThan(-50);
          expect(f, `${id} hip at ${t.toFixed(2)}s`).toBeLessThan(178);
        }
      }
    }
  });

  it("keeps the arms straight in the hard part of straight-arm moves", () => {
    for (const step of SKILLS.flatMap((s) => s.steps)) {
      const a = FORM[step.id];
      if (!step.straightArm || !a) continue;
      const wide = a.view === "front";
      const b = a.frames.map((f) => resolve(f.p, wide).body);
      const best = Math.min(...b.map((x) => bend(joint(x, "s1"), joint(x, "elbow"), joint(x, "wrist"))));
      expect(best, step.id).toBeLessThan(30);
    }
  });

  it("keeps the arm that carries the weight straight all through the one-arm handstand steps", () => {
    for (const [id, a] of moves) {
      if (!/^OA\d/.test(id)) continue;
      const tl = timeline(a);
      for (let i = 0; i <= STEPS; i++) {
        const t = (tl.total * i) / STEPS;
        const b = tl.at(t).body;
        const near = bend(joint(b, "s1"), joint(b, "elbow"), joint(b, "wrist"));
        const far = bend(joint(b, "s2"), joint(b, "elbow2"), joint(b, "wrist2"));
        const com = centreOfMass(b)[0];
        // Shifting weight and dropping a hip keep both hands down, so both arms stay straight.
        const both = id === "OA2" || id === "OA3";
        const worst = both ? Math.max(near, far) : Math.abs(b.wrist[0] - com) < Math.abs(b.wrist2[0] - com) ? near : far;
        expect(worst, `${id} elbow at ${t.toFixed(2)}s`).toBeLessThan(13);
      }
    }
  });
});
