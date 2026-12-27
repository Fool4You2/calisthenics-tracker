import { describe, expect, it } from "vitest";
import { SKILLS } from "../data/skills";
import { balanceErrors, centreOfMass, settle } from "./balance";
import { MUSCLE_INFO, WORKED } from "./muscles";
import { FORM } from "./poses";
import { anatomy, regionsFor } from "./anatomy";
import { shoutsFor, skillOf, wrap } from "./fun";
import { boundsOf, effortOf, timeline, viewsFor } from "./motion";
import { angleTo, blend, dir, ELBOW_FOLD, KNEE_FOLD, flow, jointsOf, lerpAngle, project, reach, resolve, swing, type Pose } from "./skeleton";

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
  it("reaches a target with the joint folding the way it's told", () => {
    // Facing right, reaching straight down: a knee points forward, an elbow back.
    const r = reach([0, 0], [0, 40], 30, 30, KNEE_FOLD);
    expect(Math.sin((r.upper * Math.PI) / 180) * 30).toBeGreaterThan(0);
    expect(Math.sin((reach([0, 0], [0, 40], 30, 30, ELBOW_FOLD).upper * Math.PI) / 180) * 30).toBeLessThan(0);
    expect(r.short).toBe(0);
    expect(reach([0, 0], [0, 100], 30, 30, ELBOW_FOLD).short).toBeCloseTo(40);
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

describe("wall handstands", () => {
  // The belly faces left in these drawings, so facing the wall means the wall is on the left.
  for (const id of ["HS2", "HSU2", "HSU3", "HSU4", "HSU4b", "HSU5"]) {
    it(`${id}: faces the wall with the toes on it, as the tip for coming down says`, () => {
      const wall = FORM[id].props.find((p) => p.kind === "wall")!;
      if (wall.kind !== "wall") throw new Error("no wall");
      expect(wall.room).toBe("right");
      for (const f of FORM[id].frames) {
        const b = resolve(f.p).body;
        expect(Math.abs(b.toe[0] - wall.x), "toes to wall").toBeLessThan(9);
        for (const [x] of jointsOf(b)) expect(x).toBeGreaterThan(wall.x);
      }
    });
  }
  it("HSU6: has the back to the wall and the heels on it, as hands on parallettes can't walk in or out", () => {
    const wall = FORM.HSU6.props.find((p) => p.kind === "wall")!;
    if (wall.kind !== "wall") throw new Error("no wall");
    expect(wall.room).toBe("left");
    for (const f of FORM.HSU6.frames) {
      const b = resolve(f.p).body;
      expect(Math.min(...jointsOf(b).map(([x]) => wall.x - x)), "nothing in the wall").toBeGreaterThan(0);
      expect(wall.x - b.ankle[0], "heels to wall").toBeLessThan(12);
    }
  });
  it("brings the head down to the mat or floor", () => {
    for (const id of ["HSU3", "HSU4", "HSU5", "HSU6"]) {
      const [top, bottom] = FORM[id].frames.map((f) => resolve(f.p).body.shoulder);
      expect(bottom[1] - top[1], id).toBeGreaterThan(8);
    }
  });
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
  }, 60_000);
});

describe("main and helping muscles", () => {
  it("gives every move main muscles, and never lists one as both", () => {
    for (const [id, a] of Object.entries(FORM)) {
      expect(WORKED[id], id).toBeTruthy();
      expect(a.muscles.length, id).toBeGreaterThan(0);
      for (const m of a.help) expect(a.muscles.includes(m), `${id} ${m}`).toBe(false);
      for (const m of [...a.muscles, ...a.help]) expect(MUSCLE_INFO[m], `${id} ${m}`).toBeTruthy();
    }
  });
});

describe("spine and shoulder blades", () => {
  const base: Pose = { anchor: "hip", at: [0, -100], torso: 0, arm: [180, 180], leg: [180, 180] };
  it("arches the upper back backward and rounds it forward", () => {
    const flat = resolve(base).body.shoulder;
    expect(resolve({ ...base, bend: 20 }).body.shoulder[0]).toBeLessThan(flat[0] - 5);
    expect(resolve({ ...base, bend: -20 }).body.shoulder[0]).toBeGreaterThan(flat[0] + 5);
  });
  it("moves the shoulder joint forward and up with the shoulder blades", () => {
    const b0 = resolve(base).body;
    const b1 = resolve({ ...base, scap: { pro: 1, up: 1 } }).body;
    expect(b1.s1[0]).toBeGreaterThan(b0.s1[0] + 3); // chest faces right
    expect(b1.s1[1]).toBeLessThan(b0.s1[1] - 3);
  });
});

describe("natural motion", () => {
  it("leads with the trunk, then the limbs, then the head", () => {
    const k = flow(0.5);
    expect(k.core).toBeGreaterThan(k.limbs);
    expect(k.limbs).toBeGreaterThan(k.head);
    expect(flow(0)).toEqual({ core: 0, limbs: 0, head: 0 });
    expect(flow(1)).toEqual({ core: 1, limbs: 1, head: 1 });
  });
  it("keeps planted hands and feet exactly where they are while the body moves", () => {
    const ends = ["wrist", "wrist2", "ankle", "ankle2"] as const;
    for (const [id, a] of Object.entries(FORM)) {
      const wide = a.view === "front";
      a.frames.forEach((f, i) => {
        if (a.frames.length < 2) return;
        const g = a.frames[(i + 1) % a.frames.length];
        const A = resolve(f.p, wide).body;
        const B = resolve(g.p, wide).body;
        for (const j of ends) {
          if (Math.hypot(A[j][0] - B[j][0], A[j][1] - B[j][1]) > 0.5) continue;
          for (const t of [0.25, 0.5, 0.75]) {
            const m = blend(f.p, g.p, t, wide);
            expect(Math.hypot(m[j][0] - A[j][0], m[j][1] - A[j][1]), `${id} ${i} ${j} at ${t}`).toBeLessThan(1);
          }
        }
      });
    }
  });
});

describe("balance", () => {
  it("puts the weight over the hands and feet, or under the bar, in every still hold", () => {
    for (const [id, a] of Object.entries(FORM)) {
      for (const e of balanceErrors(a)) expect(e.off, `${id} frame ${e.frame}`).toBeLessThan(0.5);
    }
  });
  it("finds the centre of mass between the hips and chest when standing", () => {
    const b = resolve({ anchor: "ankle", at: [0, -3], torso: 0, arm: [180, 180], leg: [180, 180], foot: 90 }).body;
    const c = centreOfMass(b);
    expect(c[1]).toBeLessThan(b.hip[1]);
    expect(c[1]).toBeGreaterThan(b.shoulder[1]);
  });
  it("leans a tipping hold back over the hands", () => {
    const tipping: Pose = { anchor: "wrist", at: [0, -4.5], torso: 90, head: 100, arm: [180, 180], hand: 270, leg: [270, 270] };
    const props = [{ kind: "floor" as const }];
    const before = balanceErrors({ frames: [{ p: tipping }], props, muscles: [], help: [] })[0].off;
    const after = balanceErrors({ frames: [{ p: settle(tipping, props) }], props, muscles: [], help: [] })[0].off;
    expect(before).toBeGreaterThan(3);
    expect(after).toBeLessThan(0.5);
  });
});

describe("follow-through and breathing", () => {
  it("swings a little past the end and settles exactly on it", () => {
    expect(swing(0, 0.04)).toBe(0);
    expect(swing(1, 0.04)).toBeCloseTo(1, 9);
    const peak = Math.max(...Array.from({ length: 50 }, (_, i) => swing(0.6 + (i / 50) * 0.4, 0.04)));
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1.05);
  });
  it("fills the chest out when breathing in", () => {
    const b = resolve({ anchor: "ankle", at: [0, -3], torso: 0, arm: [180, 180], leg: [180, 180], foot: 90 }).body;
    const width = (breath: number) => {
      const torso = anatomy(b, 0, 0, false, [], breath).groups.find((g) => g.key === "torso")!;
      const xs = torso.shapes[0].match(/-?\d+(\.\d+)?/g)!.map(Number).filter((_, i) => i % 2 === 0);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(width(1)).toBeGreaterThan(width(0));
  });
});
