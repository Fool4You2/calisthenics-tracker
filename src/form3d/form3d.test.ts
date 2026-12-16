import { Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { MUSCLE_INFO, type Muscle } from "../form/muscles";
import { FORM } from "../form/poses";
import { resolve } from "../form/skeleton";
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
    const arm = new Set(BONES.flatMap((b, i) => (/^(arm|fore|hand|fing)/.test(b) ? [i] : [])));
    const leg = new Set(BONES.flatMap((b, i) => (/^(thigh|shin|foot)/.test(b) ? [i] : [])));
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
function skinned(mats: Float32Array) {
  const out = new Float32Array(P.length);
  for (let i = 0; i < n; i++) {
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
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

describe.skipIf(!HAVE_MODEL)("posing the 3D body", () => {
  const poses = Object.entries(FORM).flatMap(([id, a]) => a.frames.map((f, k) => ({ id: `${id}#${k}`, anim: a, body: resolve(f.p, a.view === "front").body })));

  it("tears nothing apart in any position of any move", () => {
    const I = body.index;
    for (const { id, anim, body: b } of poses) {
      const holds = holdsFor(b, anim.props);
      const mats = poseRig(b, { wide: anim.view === "front", hold: holds.hold, grips: holds.grips });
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
      const mats = poseRig(b, { wide: true, hold: holds.hold, grips: holds.grips });
      for (const [side, joint] of [[1, "wrist"], [0, "wrist2"]] as const) {
        const m = new Matrix4().fromArray(mats, BONES.indexOf(`hand${side}`) * 16);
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
      const out = skinned(poseRig(b, { wide: anim.view === "front", hold: holds.hold, grips: holds.grips }));
      let low = Infinity;
      for (let i = 1; i < out.length; i += 3) low = Math.min(low, out[i]);
      // Skin presses into the floor a little where it touches; a head or knee through it is a mistake.
      expect(low, id).toBeGreaterThan(-1.6);
    }
  }, 60_000);

  it("closes the hands round the bar when hanging and lays them flat on the floor", () => {
    const hang = resolve(FORM.FL1.frames[0].p).body;
    expect(holdsFor(hang, FORM.FL1.props).hold).toEqual(["grip", "grip"]);
    const plank = resolve(FORM.HS1.frames[0].p).body;
    expect(holdsFor(plank, FORM.HS1.props).hold).toEqual(["flat", "flat"]);
  });
});
