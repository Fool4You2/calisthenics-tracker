import { Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { MUSCLE_INFO, type Muscle } from "../form/muscles";
import { FORM } from "../form/poses";
import { timeline } from "../form/motion";
import { resolve, type Body } from "../form/skeleton";
import { parseBody } from "./bodyData";
import { unpack } from "./pack";
import { holdsFor } from "./holds";
import { BONES, poseRig, S, skinWeights } from "./rig";
import { MUSCLES, NO_MUSCLE, zoneOf } from "./zones";

// The model as the app gets it: packed into its code by the build (see vite.config.ts), which
// also proves it unpacks. Builds without the model skip these tests.
const packed = (await import("virtual:body-model")).default;
const HAVE_MODEL = !!packed;
const body = HAVE_MODEL
  ? parseBody(await unpack(packed))
  : { positions: new Float32Array(0), index: new Uint16Array(0), min: [0, 0, 0], max: [0, 0, 0] };
const n = body.positions.length / 3;
const skin = skinWeights(body.positions);
const P = body.positions;

describe.skipIf(!HAVE_MODEL)("the 3D body", () => {
  it("loads a whole person, about 1.9 m tall", () => {
    expect(n).toBeGreaterThan(40000);
    expect(body.index.length % 3).toBe(0);
    expect(body.max[1] - body.min[1]).toBeGreaterThan(1.8);
    expect(body.max[1] - body.min[1]).toBeLessThan(2);
  });

  it("gives every vertex bone weights that add up to one", () => {
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += skin.weight[i * 4 + k];
      expect(Math.abs(sum - 1), `vertex ${i}`).toBeLessThan(1e-4);
    }
  });

  it("never moves a foot with a hand, or a hand with a leg", () => {
    const arm = new Set(BONES.flatMap((b, i) => (/^(sh\d|pit|arm|el\d|fore|hand|fing)/.test(b) ? [i] : [])));
    const leg = new Set(BONES.flatMap((b, i) => (/^(hp|thigh|kn|shin|foot)/.test(b) ? [i] : [])));
    for (let i = 0; i < n; i++) {
      const y = P[i * 3 + 1];
      for (let k = 0; k < 4; k++) {
        if (skin.weight[i * 4 + k] < 0.01) continue;
        const b = skin.index[i * 4 + k];
        if (y < -0.5) expect(arm.has(b), `vertex ${i}`).toBe(false);
        if (Math.abs(P[i * 3]) > 0.4) expect(leg.has(b), `vertex ${i}`).toBe(false);
      }
    }
  });

  it("can light up every muscle on both sides", () => {
    const count = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const z = zoneOf(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      if (z.muscle === NO_MUSCLE || z.amount < 0.5) continue;
      const key = `${MUSCLES[z.muscle]}${P[i * 3] < 0 ? "R" : "L"}`;
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    for (const m of Object.keys(MUSCLE_INFO) as Muscle[])
      for (const side of ["R", "L"]) expect(count.get(m + side) ?? 0, m + side).toBeGreaterThan(150);
  });
});

/** Skin the body on the CPU for a set of bone matrices. */
function skinned(mats: Float32Array, only?: number[]) {
  const count = only?.length ?? n;
  const out = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) {
    const i = only ? only[v] : v;
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 4; k++) {
      const w = skin.weight[i * 4 + k];
      if (!w) continue;
      const o = skin.index[i * 4 + k] * 16;
      const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
      x += w * (mats[o] * px + mats[o + 4] * py + mats[o + 8] * pz + mats[o + 12]);
      y += w * (mats[o + 1] * px + mats[o + 5] * py + mats[o + 9] * pz + mats[o + 13]);
      z += w * (mats[o + 2] * px + mats[o + 6] * py + mats[o + 10] * pz + mats[o + 14]);
    }
    out[v * 3] = x;
    out[v * 3 + 1] = y;
    out[v * 3 + 2] = z;
  }
  return out;
}

describe.skipIf(!HAVE_MODEL)("posing the 3D body", () => {
  const poses = Object.entries(FORM).flatMap(([id, a]) => a.frames.map((f, k) => ({ id: `${id}#${k}`, anim: a, body: resolve(f.p, a.view === "front").body })));

  it("tears nothing apart in any position of any move", () => {
    const I = body.index;
    for (const { id, anim, body: b } of poses) {
      const holds = holdsFor(b, anim.props);
      const mats = poseRig(b, { wide: anim.view === "front", hold: holds.hold, grips: holds.grips, sure: holds.sure });
      for (const v of mats) expect(Number.isFinite(v), id).toBe(true);
      const out = skinned(mats);
      let worst = 0;
      for (let t = 0; t < I.length; t += 3)
        for (let k = 0; k < 3; k++) {
          const a = I[t + k], c = I[t + ((k + 1) % 3)];
          const d = Math.hypot(out[a * 3] - out[c * 3], out[a * 3 + 1] - out[c * 3 + 1], out[a * 3 + 2] - out[c * 3 + 2]);
          const d0 = Math.hypot(P[a * 3] - P[c * 3], P[a * 3 + 1] - P[c * 3 + 1], P[a * 3 + 2] - P[c * 3 + 2]) * S;
          worst = Math.max(worst, d - 3 * d0);
        }
      // An edge may stretch where skin folds (armpits, fingers), but never into a long sliver.
      expect(worst, id).toBeLessThan(12);
    }
  }, 60_000);

  it("puts the hands where the figure's hands are, from the front", () => {
    const wrist = new Vector3(-0.49, 0.047, 0.03);
    for (const { id, anim, body: b } of poses) {
      if (anim.view !== "front") continue;
      const holds = holdsFor(b, anim.props);
      const mats = poseRig(b, { wide: true, hold: holds.hold, grips: holds.grips, sure: holds.sure });
      for (const [side, joint] of [[1, "wrist"], [0, "wrist2"]] as const) {
        const m = new Matrix4().fromArray(mats, BONES.indexOf(`hand_${side}`) * 16);
        const at = new Vector3(side ? -wrist.x : wrist.x, wrist.y, wrist.z).applyMatrix4(m);
        const want = new Vector3(b[joint][0], -b[joint][1], b.z[joint]);
        // Hands closing round a pole slide onto it, so allow a little more there.
        expect(at.distanceTo(want), `${id} ${joint}`).toBeLessThan(holds.grips[side ? 0 : 1] ? 12 : 2.5);
      }
    }
  });

  it("rests on the floor without sinking into it, in every position of every move", () => {
    for (const { id, anim, body: b } of poses) {
      if (!anim.props.some((p) => p.kind === "floor")) continue;
      const holds = holdsFor(b, anim.props);
      const out = skinned(poseRig(b, { wide: anim.view === "front", hold: holds.hold, grips: holds.grips, sure: holds.sure }));
      let low = Infinity;
      for (let i = 1; i < out.length; i += 3) low = Math.min(low, out[i]);
      // Skin presses into the floor a little where it touches; a head or knee through it is a mistake.
      expect(low, id).toBeGreaterThan(-1.6);
    }
  }, 60_000);

  it("rests on the wall without sinking into it, in every position of every move", () => {
    const deepest: Record<string, number> = {};
    for (const { id, anim, body: b } of poses) {
      const wall = anim.props.find((p) => p.kind === "wall");
      if (wall?.kind !== "wall") continue;
      const holds = holdsFor(b, anim.props);
      const out = skinned(poseRig(b, { wide: anim.view === "front", hold: holds.hold, grips: holds.grips, sure: holds.sure }));
      let gap = Infinity;
      for (let i = 0; i < out.length; i += 3) gap = Math.min(gap, wall.room === "right" ? out[i] - wall.x : wall.x - out[i]);
      deepest[id] = Math.min(deepest[id] ?? Infinity, Math.round(gap * 10) / 10);
    }
    expect(Object.entries(deepest).filter(([, gap]) => gap < -1.6)).toEqual([]);
    expect(deepest["HS0b#0"], "feet on the wall").toBeLessThan(1.5);
  }, 60_000);

  it("never jumps while moving: skin goes no faster than the body carrying it", () => {
    // A spread of points all over the body is enough to see a joint flip.
    const some = Array.from({ length: Math.floor(n / 97) }, (_, i) => i * 97);
    const joints = ["wrist", "wrist2", "elbow", "elbow2", "knee", "knee2", "ankle", "ankle2", "head", "hip"] as const;
    for (const [id, anim] of Object.entries(FORM)) {
      const tl = timeline(anim);
      const steps = Math.round(tl.total * 40);
      let last: Float32Array | undefined, was: Body | undefined;
      for (let s = 0; s <= steps; s++) {
        const b = tl.at((tl.total * s) / steps).body;
        const holds = holdsFor(b, anim.props);
        const now = skinned(poseRig(b, { wide: anim.view === "front", hold: holds.hold, grips: holds.grips, sure: holds.sure }), some);
        if (last && was) {
          const from = was;
          const carried = Math.max(...joints.map((j) => Math.hypot(b[j][0] - from[j][0], b[j][1] - from[j][1], b.z[j] - from.z[j])));
          let worst = 0;
          for (let k = 0; k < now.length; k += 3) worst = Math.max(worst, Math.hypot(now[k] - last[k], now[k + 1] - last[k + 1], now[k + 2] - last[k + 2]));
          expect(worst, `${id} at ${((tl.total * s) / steps).toFixed(2)}s`).toBeLessThan(1.5 * carried + 5);
        }
        last = now;
        was = b;
      }
    }
  }, 60_000);

  it("keeps bent elbows, knees and hips full instead of caving in", () => {
    // Skin near each joint, on the outside of its bend: the point of the elbow, the kneecap, the buttock.
    const spots = [
      { name: "elbow", bone: "el2", at: [-0.37, 0.28, -0.045], side: -1 },
      { name: "knee", bone: "kn2", at: [-0.142, -0.43, -0.02], side: 1 },
      { name: "hip", bone: "hp2", at: [-0.095, -0.04, -0.005], side: -1 },
    ].map((j) => ({
      ...j,
      skin: Array.from({ length: n }, (_, i) => i).filter((i) => {
        const d = [P[i * 3] - j.at[0], P[i * 3 + 1] - j.at[1], P[i * 3 + 2] - j.at[2]];
        return Math.abs(d[0]) < 0.06 && Math.abs(d[1]) < 0.05 && d[2] * j.side > 0.02 && d[2] * j.side < 0.2;
      }),
    }));
    for (const j of spots) expect(j.skin.length, j.name).toBeGreaterThan(20);
    for (const { id, anim, body: b } of poses) {
      const holds = holdsFor(b, anim.props);
      const mats = poseRig(b, { wide: anim.view === "front", hold: holds.hold, grips: holds.grips, sure: holds.sure });
      for (const j of spots) {
        const m = new Matrix4().fromArray(mats, BONES.indexOf(`${j.bone}_0` as (typeof BONES)[number]) * 16);
        const centre = new Vector3(j.at[0], j.at[1], j.at[2]).applyMatrix4(m);
        const out = skinned(mats, j.skin);
        let kept = 0;
        j.skin.forEach((i, k) => {
          const rest = Math.hypot(P[i * 3] - j.at[0], P[i * 3 + 1] - j.at[1], P[i * 3 + 2] - j.at[2]) * S;
          kept += Math.hypot(out[k * 3] - centre.x, out[k * 3 + 1] - centre.y, out[k * 3 + 2] - centre.z) / rest;
        });
        expect(kept / j.skin.length, `${id} ${j.name}`).toBeGreaterThan(0.8);
      }
    }
  });

  it("closes the hands round the bar when hanging and lays them flat on the floor", () => {
    const hang = resolve(FORM.FL1.frames[0].p).body;
    expect(holdsFor(hang, FORM.FL1.props).hold).toEqual(["grip", "grip"]);
    const plank = resolve(FORM.HS1.frames[0].p).body;
    expect(holdsFor(plank, FORM.HS1.props).hold).toEqual(["flat", "flat"]);
  });
});
