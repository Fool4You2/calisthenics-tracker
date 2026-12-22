// A skeleton for the anatomy model, driven by the same stick figure that acts out every move.
//
// The model stands in an A pose, in metres, y up, facing +z; its right side is at x < 0.
// The stick figure is drawn from the side, in its own units, y down, with z toward the camera,
// facing +x (or, for a front view, with x across the body and facing the camera).
// Each bone maps the model's rest pose onto the figure's joints. Torso, arms and legs stretch
// along their length to the figure's proportions; head, hands and feet only scale.
//
// Joints: blending skin straight between two bones makes a bent joint cave in. So each big joint has
// a few in-between bones that share its turn, all turning round the joint's centre, and the skin
// takes its share of the turn by where it lies round the joint: spread wide over the outside of the
// bend (the buttock, the point of the elbow) and tight in the crease.

import { Matrix4, Quaternion, Vector3 } from "three";
import { LEN, SHOULDER_HALF, type Body, type Vec } from "../form/skeleton";

/** Figure units per metre of the model. */
export const S = 95;
/** Extra size for parts that keep their shape. */
const HAND_K = 0.92;
const FOOT_K = 0.86;
const HEAD_K = 1;
/** Shoulder joint to the middle of the head, in figure units (the stick figure uses 16.5; a little more keeps a neck). */
const NECK_REACH = 21;

/** The pelvis takes this share of a thigh's fold past PELVIS_FROM, up to PELVIS_MAX (radians). */
const PELVIS_FROM = 0.7;
const PELVIS_SHARE = 0.3;
const PELVIS_MAX = 0.6;
/** The most the upper arm's skin twists between shoulder and elbow (radians). */
const ROLL_MAX = 1.2;

/** How far armpit skin is pulled straight between the ribs and the arm, 0 to 1. */
const TAUT = 0.7;

type V3 = [number, number, number];
/** Rest joints, model's right side. The left mirrors x. */
const REST = {
  hip: [0, -0.04, -0.01] as V3,
  shoulder: [0, 0.535, -0.03] as V3,
  head: [0, 0.8, 0.02] as V3,
  h: [-0.095, -0.04, -0.005] as V3,
  knee: [-0.142, -0.43, -0.02] as V3,
  ankle: [-0.19, -0.855, -0.05] as V3,
  toe: [-0.235, -0.94, 0.15] as V3,
  s: [-0.205, 0.535, -0.05] as V3,
  elbow: [-0.37, 0.28, -0.045] as V3,
  wrist: [-0.49, 0.047, 0.03] as V3,
  tip: [-0.515, -0.16, 0.05] as V3,
};
const vec = (p: V3) => new Vector3(p[0], p[1], p[2]);
const mir = (p: V3, side: Side): Vector3 => new Vector3(side === 0 ? p[0] : -p[0], p[1], p[2]);
const lerpV = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const CHEST = lerpV(REST.hip, REST.shoulder, LEN.lowBack / LEN.torso);
/** Knuckles: where the fingers bend. */
const KNUCKLE = lerpV(REST.wrist, REST.tip, 0.47);
/** Where on the hand's middle line a bar sits (it then rests on the palm, PALM_SKIN further out). */
const GRIP_AT = lerpV(REST.wrist, REST.tip, 0.36);
const PALM_SKIN = 1.8;
/** How far out from the middle the hands are, in figure units (the model's shoulders are wider than the stick figure's). */
export const HAND_Z = S * 0.205;

/** 0: model's right, 1: model's left. */
export type Side = 0 | 1;

// ---------- bones ----------
export const BONES = [
  "spine", "pelvis", "chest", "neck", "head",
  ...([0, 1] as const).flatMap((s) =>
    [
      "clav", "sh1", "sh2", "sh3", "pit1", "pit2", "pit3", "arm0", "arm1", "arm2", "arm3", "el1", "el2", "el3", "fore0", "fore1", "fore2", "fore3", "hand", "fing",
      "hp1", "hp2", "hp3", "hp4", "thigh", "kn1", "kn2", "kn3", "shin", "foot",
    ].map((b) => `${b}_${s}`),
  ),
] as const;
/** The bones across each joint, from the still side to the moving side. */
const SHOULDER_CHAIN = ["clav", "sh1", "sh2", "sh3", "arm0"];
/** The same turn, but carried straight from the ribs to the arm rather than round the shoulder: the armpit. */
const ARMPIT_CHAIN = ["clav", "pit1", "pit2", "pit3", "arm0"];
const ELBOW_CHAIN = ["arm3", "el1", "el2", "el3", "fore0"];
const HIP_CHAIN = ["pelvis", "hp1", "hp2", "hp3", "hp4", "thigh"];
const KNEE_CHAIN = ["thigh", "kn1", "kn2", "kn3", "shin"];
export type BoneName = (typeof BONES)[number];
const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;
const sided = (name: string, side: Side) => B[(name === "pelvis" ? name : `${name}_${side}`) as BoneName];
export const boneIndex = (name: BoneName) => B[name];

// ---------- skin weights ----------
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit3 = (a: V3): V3 => {
  const l = len3(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const U_ARM = unit3(sub3(REST.elbow, REST.s));
const U_FORE = unit3(sub3(REST.wrist, REST.elbow));
const U_HAND = unit3(sub3(REST.tip, REST.wrist));
const U_THIGH = unit3(sub3(REST.knee, REST.h));
const U_SHIN = unit3(sub3(REST.ankle, REST.knee));
const U_FOOT = unit3(sub3(REST.toe, REST.ankle));
const N_ELBOW = unit3([U_ARM[0] + U_FORE[0], U_ARM[1] + U_FORE[1], U_ARM[2] + U_FORE[2]]);
const N_WRIST = unit3([U_FORE[0] + U_HAND[0], U_FORE[1] + U_HAND[1], U_FORE[2] + U_HAND[2]]);
const N_KNEE = unit3([U_THIGH[0] + U_SHIN[0], U_THIGH[1] + U_SHIN[1], U_THIGH[2] + U_SHIN[2]]);
const N_ANKLE = unit3([U_SHIN[0] + U_FOOT[0], U_SHIN[1] + U_FOOT[1], U_SHIN[2] + U_FOOT[2]]);
const FORE_LEN = len3(sub3(REST.wrist, REST.elbow));

/** What part of the body a rest-pose point belongs to, before blending. Shared with the muscle map. */
export interface Place {
  side: Side;
  /** Point mirrored onto the model's right side. */
  q: V3;
  arm: number;
  leg: number;
}

export function placeOf(x: number, y: number, z: number): Place {
  const side: Side = x < 0 ? 0 : 1;
  const q: V3 = [-Math.abs(x), y, z];
  // Arm: close to the upper arm's line, from the shoulder joint outward.
  const rel = sub3(q, REST.s);
  const t = dot3(rel, U_ARM);
  const r = len3([rel[0] - t * U_ARM[0], rel[1] - t * U_ARM[1], rel[2] - t * U_ARM[2]]);
  const beyondElbow = dot3(sub3(q, REST.elbow), N_ELBOW);
  let arm = beyondElbow > -0.02 && y > -0.22 ? (q[0] < -0.29 ? 1 : smooth(-0.25, -0.31, q[0])) : smooth(0.125, 0.062, r) * smooth(-0.075, 0.005, t);
  if (y > 0.66) arm = 0;
  // Leg: below a cut through the hip joint that drops toward the crotch and under the buttock.
  const medial = Math.max(0, 1 - Math.abs(q[0]) / 0.095);
  const cut = REST.h[1] - 0.085 * medial * medial - 0.1 * smooth(-0.05, -0.13, z) - 0.03 * smooth(0.02, 0.1, z) * medial;
  const leg = y > 0.1 || (q[0] < -0.3 && y > -0.3) ? 0 : smooth(0.035, -0.045, y - cut);
  return { side, q, arm, leg: Math.min(leg, 1 - arm) };
}

/**
 * How far round a joint a point sits, as its share of the joint's turn: 0 on the still side, 1 on
 * the moving side. `up` points back along the still part, `front` toward the crease, `out` away from
 * the body. Each side has its own range of angles from `up` (degrees) over which the share grows.
 */
interface Sectors { front: [number, number]; back: [number, number]; out: [number, number]; in: [number, number] }
const HIP_SECTORS: Sectors = { front: [58, 118], back: [48, 152], out: [50, 128], in: [98, 162] };
const ELBOW_SECTORS: Sectors = { front: [55, 125], back: [38, 112], out: [45, 125], in: [45, 125] };
const KNEE_SECTORS: Sectors = { front: [48, 132], back: [60, 120], out: [50, 130], in: [50, 130] };
function turnShare(q: V3, at: V3, up: V3, front: V3, out: V3, sec: Sectors): number {
  const d = sub3(q, at);
  const u = dot3(d, up), f = dot3(d, front), o = dot3(d, out);
  const rho = Math.hypot(f, o);
  const ang = (Math.atan2(rho, u) * 180) / Math.PI;
  const k = rho > 1e-6 ? [f / rho, o / rho] : [0, 0];
  const wf = k[0] * k[0], wo = k[1] * k[1];
  const A = k[0] > 0 ? sec.front : sec.back, C = k[1] > 0 ? sec.out : sec.in;
  const from = wf * A[0] + wo * C[0], to = wf * A[1] + wo * C[1];
  if (to <= from) return ang > 90 ? 1 : 0;
  // Mostly an even spread, eased a little at both ends.
  const t = Math.min(1, Math.max(0, (ang - from) / (to - from)));
  return 0.5 * t + 0.5 * t * t * (3 - 2 * t);
}
/** A joint's own directions at rest: back along the still part, and front and out square to it. */
function jointFrame(up: V3): { up: V3; front: V3; out: V3 } {
  const u = unit3(up);
  const o0: V3 = [-1, 0, 0];
  const out = unit3([o0[0] - dot3(o0, u) * u[0], o0[1] - dot3(o0, u) * u[1], o0[2] - dot3(o0, u) * u[2]]);
  // up x out, turned to face forward (+z).
  const c: V3 = [u[1] * out[2] - u[2] * out[1], u[2] * out[0] - u[0] * out[2], u[0] * out[1] - u[1] * out[0]];
  return { up: u, out, front: c[2] < 0 ? [-c[0], -c[1], -c[2]] : c };
}
const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]];
const HIP_FRAME = jointFrame([0, 1, 0]);
const ELBOW_FRAME = jointFrame(neg(N_ELBOW));
const KNEE_FRAME = jointFrame(neg(N_KNEE));
/** Square to the upper arm, toward the ribs. */
const ARM_IN = neg(jointFrame(U_ARM).out);
/**
 * The shoulder: how much of the arm's turn a point takes, and how taut the skin is there. The
 * shoulder blade and the muscle over it take part of the turn, so the rest is spread wide over the
 * cap of the shoulder. In the armpit the skin runs straight from the ribs to the arm.
 */
function shoulderShare(q: V3, y: number, z: number): { share: number; taut: number } {
  const rel = sub3(q, REST.s);
  const t = dot3(rel, U_ARM);
  const off: V3 = [rel[0] - t * U_ARM[0], rel[1] - t * U_ARM[1], rel[2] - t * U_ARM[2]];
  const inward = dot3(off, ARM_IN);
  const r = Math.hypot(Math.max(0, inward), 0.75 * off[2]);
  const arm = smooth(0.125, 0.06, r) * smooth(-0.085, 0.065, t) * (1 - smooth(0.6, 0.68, y));
  const blade = 0.36 * (1 - smooth(0.05, 0.19, len3(rel))) * smooth(0.36, 0.46, y) * (1 - smooth(-0.06, 0, y - 0.715 + 0.25 * z));
  return { share: arm + (1 - arm) * blade, taut: smooth(0.0, 0.045, inward) };
}
/** The middle of the armpit. */
const ARMPIT: V3 = [REST.s[0] + 0.08 * U_ARM[0] + 0.07 * ARM_IN[0], REST.s[1] + 0.08 * U_ARM[1] + 0.07 * ARM_IN[1], REST.s[2] + 0.08 * U_ARM[2] + 0.07 * ARM_IN[2]];
const ARM_LEN = len3(sub3(REST.elbow, REST.s));

/** Up to four bones and weights for every vertex, from its rest position. */
export function skinWeights(positions: Float32Array): { index: Uint16Array; weight: Float32Array } {
  const n = positions.length / 3;
  const index = new Uint16Array(n * 4);
  const weight = new Float32Array(n * 4);
  const w = new Float32Array(BONES.length);
  /** Put `amount` on a chain of bones at `share` of the way along it; what lands on its first or last bone goes to `first` or `last`. */
  const along = (chain: string[], side: Side, share: number, amount: number, first?: (k: number) => void, last?: (k: number) => void) => {
    const c = Math.min(1, Math.max(0, share)) * (chain.length - 1);
    const i = Math.min(chain.length - 2, Math.floor(c));
    for (const [b, k] of [[i, 1 - (c - i)], [i + 1, c - i]] as const) {
      if (k <= 0) continue;
      if (b === 0 && first) first(k * amount);
      else if (b === chain.length - 1 && last) last(k * amount);
      else w[sided(chain[b], side)] += k * amount;
    }
  };
  /** Share out along a run of twisting bones: `t` from 0 to 1. */
  const twist = (name: string, side: Side, t: number, amount: number) => {
    const u = Math.min(1, Math.max(0, t)) * 3;
    for (let k = 0; k < 4; k++) w[sided(`${name}${k}`, side)] += amount * Math.max(0, 1 - Math.abs(u - k));
  };
  for (let i = 0; i < n; i++) {
    w.fill(0);
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const { side, q, arm } = placeOf(x, y, z);

    const torso = (amount: number) => {
      // Head on its neck, then the chest over the lower back, over the pelvis.
      const head = smooth(-0.02, 0.022, y - 0.715 + 0.25 * z);
      const central = 1 - smooth(0.075, 0.13, -q[0]);
      const neck = (1 - head) * smooth(0.585, 0.64, y) * central;
      const body = 1 - head - neck;
      const upper = smooth(CHEST[1] - 0.075, CHEST[1] + 0.075, y);
      const low = 1 - smooth(-0.02, 0.2, y);
      // The shoulder girdle slides with the shoulder blades.
      const gir = (1 - smooth(0.07, 0.17, len3(sub3(q, REST.s)))) * smooth(0.3, 0.42, y) * (1 - head);
      w[B.head] += amount * head;
      w[B.neck] += amount * neck;
      w[B.spine] += amount * body * (1 - upper) * (1 - low);
      w[B.pelvis] += amount * body * (1 - upper) * low;
      w[B.chest] += amount * body * upper * (1 - gir);
      w[sided("clav", side)] += amount * body * upper * gir;
    };

    if (arm > 0 || y > 0.25) {
      const upperArm = (amount: number) => twist("arm", side, dot3(sub3(q, REST.s), U_ARM) / ARM_LEN / 0.55 - 0.35, amount);
      const elbow = turnShare(q, REST.elbow, ELBOW_FRAME.up, ELBOW_FRAME.front, ELBOW_FRAME.out, ELBOW_SECTORS);
      const hand = smooth(-0.012, 0.02, dot3(sub3(q, REST.wrist), N_WRIST));
      if (elbow <= 0 || arm < 0.999) {
        const { share, taut } = shoulderShare(q, y, z);
        along(SHOULDER_CHAIN, side, share, 1 - taut, torso, upperArm);
        along(ARMPIT_CHAIN, side, share, taut, torso, upperArm);
      } else {
        along(ELBOW_CHAIN, side, elbow, 1 - hand, upperArm, (k) =>
          // The forearm twists a little more toward the wrist: four bones share the turn.
          twist("fore", side, dot3(sub3(q, REST.elbow), U_FORE) / FORE_LEN, k));
        if (hand > 0) {
          const kn = dot3(sub3(q, KNUCKLE), U_HAND);
          // The thumb stays with the palm; the web between it and the fingers shares.
          const thumb = smooth(0.018, 0.036, dot3(sub3(q, REST.wrist), [0, 0, 1])) * (1 - smooth(0.04, 0.07, kn));
          const fing = smooth(-0.01, 0.014, kn) * (1 - thumb);
          w[sided("hand", side)] += hand * (1 - fing);
          w[sided("fing", side)] += hand * fing;
        }
      }
    } else {
      const foot = smooth(-0.02, 0.022, dot3(sub3(q, REST.ankle), N_ANKLE));
      const leg = (s: Side, p: V3, amount: number) => {
        const hip = turnShare(p, REST.h, HIP_FRAME.up, HIP_FRAME.front, HIP_FRAME.out, HIP_SECTORS);
        along(HIP_CHAIN, s, hip, amount, torso, (k) => {
          const knee = turnShare(p, REST.knee, KNEE_FRAME.up, KNEE_FRAME.front, KNEE_FRAME.out, KNEE_SECTORS);
          along(KNEE_CHAIN, s, knee, k * (1 - foot));
          w[sided("foot", s)] += k * foot;
        });
      };
      // Between the legs, skin near the middle line goes half with each.
      const own = y < -0.155 ? 1 : 0.5 + 0.5 * smooth(0, 0.03, -q[0]);
      leg(side, q, own);
      if (own < 1) leg(side === 0 ? 1 : 0, [-q[0], q[1], q[2]], 1 - own);
    }
    // Keep the four strongest.
    let total = 0;
    for (let k = 0; k < 4; k++) {
      let best = 0;
      for (let j = 1; j < w.length; j++) if (w[j] > w[best]) best = j;
      index[i * 4 + k] = best;
      weight[i * 4 + k] = w[best];
      total += w[best];
      w[best] = -1;
    }
    for (let k = 0; k < 4; k++) weight[i * 4 + k] = Math.max(0, weight[i * 4 + k]) / (total || 1);
    if (total === 0) { index[i * 4] = B.spine; weight[i * 4] = 1; }
  }
  return { index, weight };
}

// ---------- posing ----------
/** How a hand meets what it's holding. */
export type Hold = "free" | "flat" | "grip";

/** The figure's point as a three.js point. */
export const toWorld = (p: Vec, z = 0) => new Vector3(p[0], -p[1], z);
const angleDir = (a: number) => new Vector3(Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180), 0);

const basis = (m: Matrix4, axis: Vector3, ref: Vector3) => {
  const a = axis.clone().normalize();
  const r = ref.clone().addScaledVector(a, -ref.dot(a));
  if (r.lengthSq() < 1e-8) r.copy(Math.abs(a.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)).addScaledVector(a, -(Math.abs(a.y) < 0.9 ? a.y : a.x));
  r.normalize();
  const c = new Vector3().crossVectors(a, r);
  return m.makeBasis(a, r, c);
};

/** Where a bone goes: its rest point `r0` lands on `r1`, turned by `turn`, after stretching by `shape` (in the rest pose's own directions). */
interface Placed {
  r0: Vector3;
  r1: Vector3;
  turn: Quaternion;
  shape: Matrix4;
}
/** The turn that carries a rest direction and a reference square to it onto posed ones. */
const turnOf = (a0: Vector3, ref0: Vector3, a1: Vector3, ref1: Vector3) =>
  new Quaternion().setFromRotationMatrix(basis(new Matrix4(), a1, ref1).multiply(basis(new Matrix4(), a0, ref0).transpose()));
/** Stretch `along` a direction and scale `across` it. */
const shapeOf = (a0: Vector3, along: number, across: number) => {
  const f = basis(new Matrix4(), a0, new Vector3(0.3, 0.2, 1));
  return f.clone().multiply(new Matrix4().makeScale(along, across, across)).multiply(f.transpose());
};
const matrixOf = (p: Placed) =>
  new Matrix4().makeTranslation(p.r1.x, p.r1.y, p.r1.z).multiply(new Matrix4().makeRotationFromQuaternion(p.turn)).multiply(p.shape).multiply(new Matrix4().makeTranslation(-p.r0.x, -p.r0.y, -p.r0.z));

/** Bone matrix: rest frame (root, axis, ref) onto posed frame, stretched `along` the bone and scaled `across`. */
function boneMatrix(out: Matrix4, r0: Vector3, a0: Vector3, ref0: Vector3, r1: Vector3, a1: Vector3, ref1: Vector3, along: number, across: number) {
  return out.copy(matrixOf({ r0, r1, turn: turnOf(a0, ref0, a1, ref1), shape: shapeOf(a0, along, across) }));
}

/**
 * The bones between two parts of a joint, each a step further round from the still part to the
 * moving one, all turning about the joint's centre. `longWay`: turn the long way round.
 */
function between(still: Placed, moving: Placed, centre: Vector3, k: number, longWay = false): Matrix4 {
  const a = still.turn, b = moving.turn.clone();
  if (a.dot(b) < 0 !== longWay) b.set(-b.x, -b.y, -b.z, -b.w);
  // Slerp by hand: three's own always takes the short way.
  const cos = Math.min(1, Math.max(-1, a.dot(b)));
  const th = Math.acos(cos), sn = Math.sin(th);
  const ka = sn < 1e-5 ? 1 - k : Math.sin((1 - k) * th) / sn, kb = sn < 1e-5 ? k : Math.sin(k * th) / sn;
  const turn = new Quaternion(a.x * ka + b.x * kb, a.y * ka + b.y * kb, a.z * ka + b.z * kb, a.w * ka + b.w * kb).normalize();
  const shape = new Matrix4();
  for (let i = 0; i < 16; i++) shape.elements[i] = still.shape.elements[i] * (1 - k) + moving.shape.elements[i] * k;
  const at = centre.clone().applyMatrix4(matrixOf(still)).lerp(centre.clone().applyMatrix4(matrixOf(moving)), k);
  return matrixOf({ r0: centre, r1: at, turn, shape });
}

/** Pull an in-between bone part of the way to a straight blend of its two ends, so skin hangs across a gap instead of bulging. */
const slack = (m: Matrix4, still: Matrix4, moving: Matrix4, k: number) => {
  for (let i = 0; i < 16; i++) m.elements[i] = m.elements[i] * (1 - TAUT) + (still.elements[i] * (1 - k) + moving.elements[i] * k) * TAUT;
  return m;
};

/** `v` with everything along the unit axis `u` taken out, one long. */
const square = (v: Vector3, u: Vector3) => v.clone().addScaledVector(u, -v.dot(u)).normalize();
/** Signed turn about the unit axis `u` from `a` to `b` (both square to it). */
const turnAbout = (a: Vector3, b: Vector3, u: Vector3) => Math.atan2(new Vector3().crossVectors(a, b).dot(u), a.dot(b));

/** Elbow for a two-part limb from `root` reaching `target`, bending toward `pole`. */
function reach(root: Vector3, target: Vector3, pole: Vector3, l1: number, l2: number): Vector3 {
  const d = target.clone().sub(root);
  const dist = d.length();
  const u = d.clone().normalize();
  const side = pole.clone().sub(root);
  side.addScaledVector(u, -side.dot(u));
  if (side.lengthSq() < 1e-6) side.set(0, 0, 0);
  else side.normalize();
  if (dist >= l1 + l2 - 1e-6 || side.lengthSq() === 0) return root.clone().addScaledVector(u, l1);
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  return root.clone().addScaledVector(u, a).addScaledVector(side, h);
}

/** Something a hand closes round: a point on its middle line, the line's direction, its thickness. */
export interface Grip {
  /** Leave out for things that hang free and go where the hand goes (rings, a towel). */
  at?: Vector3;
  axis: Vector3;
  r: number;
  /** Thumbs forward rather than turned in (rings). */
  neutral?: boolean;
  /** How far the fingers bend, in degrees. */
  curl?: number;
  /**
   * Pushing down on top of it (parallettes): the palm rests on the bar, the thumb points along
   * it, and the fingers reach outward over it and curl down the outside.
   */
  push?: boolean;
}

export interface PoseOpts {
  wide: boolean;
  /** What each hand (near, far) closes round, if anything. */
  grips?: [Grip | undefined, Grip | undefined];
  /** How each hand (near, far) meets what it holds. */
  hold?: [Hold, Hold];
  /** How far each hand has settled into its hold, 0 to 1 (1 if left out). */
  sure?: [number, number];
  /** 0 to 1: a slow breath in. */
  breath?: number;
  /** Filled in: where each hand's grip sits, and which way its palm faces. */
  hands?: { at: Vector3; palm: Vector3; dir: Vector3 }[];
}

/** One 4x4 matrix per bone (column-major, 16 numbers each) for the figure's body. */
export function poseRig(b: Body, opts: PoseOpts, out = new Float32Array(BONES.length * 16)): Float32Array {
  const { wide } = opts;
  const a = b.angles;
  const at = (j: keyof Body["z"]) => toWorld(b[j], b.z[j]);
  const M = new Matrix4();
  const put = (i: number, m: Matrix4) => m.toArray(out, i * 16);

  // Torso: the model's right side, in the world.
  const hip = at("hip");
  const chest = at("chest");
  const shoulder = at("shoulder");
  const upDir = shoulder.clone().sub(chest).normalize();
  const lowDir = chest.clone().sub(hip).normalize();
  const right = wide ? angleDir(a.torso - a.bend + 90).negate() : new Vector3(0, 0, 1);
  const restRight = new Vector3(-1, 0, 0);
  const torsoAlong = LEN.torso / (vec(REST.shoulder).sub(vec(REST.hip)).length());
  const spineM = boneMatrix(new Matrix4(), vec(REST.hip), vec(CHEST).sub(vec(REST.hip)), restRight, hip, lowDir, right, torsoAlong, S);
  put(B.spine, spineM);
  // The pelvis tips with the thighs once they fold up, as it really does, so the hip itself folds less.
  const belly = new Vector3().crossVectors(lowDir, right).normalize();
  const fold = (h: Vector3, k: Vector3) => {
    const d = k.clone().sub(h);
    return Math.atan2(d.dot(belly), -d.dot(lowDir));
  };
  const folds = [fold(at("h1"), at("knee")), fold(at("h2"), at("knee2"))];
  const tip = Math.min(PELVIS_MAX, folds.reduce((sum, f) => sum + Math.max(0, f - PELVIS_FROM) * PELVIS_SHARE, 0) / 2);
  const torsoRest = vec(CHEST).sub(vec(REST.hip));
  const pelvis: Placed = {
    r0: vec(REST.hip), r1: hip,
    turn: new Quaternion().setFromAxisAngle(right, tip).multiply(turnOf(torsoRest, restRight, lowDir, right)),
    shape: shapeOf(torsoRest, torsoAlong, S),
  };
  put(B.pelvis, matrixOf(pelvis));
  const breath = 1 + 0.018 * (opts.breath ?? 0);
  const chestRest = vec(REST.shoulder).sub(vec(CHEST));
  const chestTurn = turnOf(chestRest, restRight, upDir, right);
  const chestShape = shapeOf(chestRest, torsoAlong, S * breath);
  const chestM = matrixOf({ r0: vec(CHEST), r1: chest, turn: chestTurn, shape: chestShape });
  put(B.chest, chestM);

  // Neck and head turn from the chest by however far the figure's head turns from its upper back.
  const headDir = at("head").sub(shoulder).normalize();
  const turn = new Quaternion().setFromUnitVectors(upDir, headDir);
  const chestRot = new Quaternion().setFromRotationMatrix(basis(new Matrix4(), upDir, right).multiply(basis(new Matrix4(), vec(REST.shoulder).sub(vec(CHEST)), restRight).transpose()));
  const restNeck = vec(REST.head).sub(vec(REST.shoulder));
  const neckAxis = restNeck.clone().normalize().applyQuaternion(chestRot).applyQuaternion(turn);
  const headAt = shoulder.clone().addScaledVector(neckAxis, NECK_REACH);
  const headRight = right.clone().applyQuaternion(turn);
  put(B.neck, boneMatrix(M, vec(REST.shoulder), restNeck, restRight, shoulder, neckAxis, headRight, NECK_REACH / restNeck.length(), S));
  put(B.head, boneMatrix(M, vec(REST.head), restNeck, restRight, headAt, neckAxis, headRight, S * HEAD_K, S * HEAD_K));

  // Limbs. Near limbs are the model's right from the side, its left from the front.
  const nearSide: Side = wide ? 1 : 0;
  for (const side of [0, 1] as Side[]) {
    const near = side === nearSide;
    const out3 = side === 0 ? right.clone() : right.clone().negate(); // outward, this side
    const restOut = new Vector3(side === 0 ? -1 : 1, 0, 0);
    const restFwd = new Vector3(0, 0, 1);
    const fwd = wide ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
    // The plane a limb swings in: across the body from the side, front-to-back from the front.
    const plane = (inPlane: number, spread: number) =>
      wide ? fwd.clone() : angleDir(inPlane).multiplyScalar(-Math.sin((spread * Math.PI) / 180)).addScaledVector(out3, Math.cos((spread * Math.PI) / 180));
    const restPlane = wide ? restFwd : restOut;
    const j = near
      ? { s: "s1", e: "elbow", w: "wrist", t: "handTip", h: "h1", k: "knee", an: "ankle", toe: "toe" }
      : { s: "s2", e: "elbow2", w: "wrist2", t: "handTip2", h: "h2", k: "knee2", an: "ankle2", toe: "toe2" };
    const ang = near
      ? { ua: a.ua, fa: a.fa, hand: a.hand, spA: a.spA, th: a.th, sh: a.sh, foot: a.foot, spL: a.spL }
      : { ua: a.ua2, fa: a.fa2, hand: a.hand2, spA: a.spA2, th: a.th2, sh: a.sh2, foot: a.foot2, spL: a.spL2 };
    const P = (k: string) => at(k as keyof Body["z"]);

    // Shoulder girdle: carried by the chest, then slid by the shoulder blades.
    const s1 = P(j.s);
    const lateral = wide ? angleDir(a.torso - a.bend + 90).multiplyScalar(near ? 1 : -1) : new Vector3(0, 0, near ? 1 : -1);
    const slide = s1.clone().sub(shoulder).addScaledVector(lateral, -SHOULDER_HALF);
    const clavM = new Matrix4().makeTranslation(slide.x, slide.y, slide.z).multiply(chestM);
    put(sided("clav", side), clavM);
    const gh = mir(REST.s, side).applyMatrix4(clavM);

    // Arm: reach the figure's wrist from the model's own shoulder joint.
    const restS = mir(REST.s, side), restE = mir(REST.elbow, side), restW = mir(REST.wrist, side), restT = mir(REST.tip, side);
    const restUpper = restE.clone().sub(restS), restFore = restW.clone().sub(restE);
    const crossed = wide && Math.abs(near ? a.tU : a.tU2) > 20;
    const hold = opts.hold?.[near ? 0 : 1] ?? "free";
    const grip = opts.grips?.[near ? 0 : 1];
    const sure = opts.sure?.[near ? 0 : 1] ?? 1;
    const flat = hold === "flat" ? sure : 0;
    const s = side === 0 ? -1 : 1;
    let wrist0 = P(j.w);
    if (!wide) wrist0 = wrist0.clone().addScaledVector(lateral, gh.clone().sub(s1).dot(lateral));
    const handDir0 = P(j.t).sub(P(j.w));
    // The line the elbow hinges round: square to the figure's bent arm. An elbow only folds one way,
    // so this also says which way the inside of the elbow faces.
    const figUpper = P(j.e).sub(P(j.s)).normalize(), figFore = P(j.w).sub(P(j.e)).normalize();
    const hinge0 = new Vector3().crossVectors(figUpper, figFore);
    // Straight arms: from the side they fold forward; from the front, with the elbow out to the side.
    if (hinge0.length() < 0.05) hinge0.copy(wide ? new Vector3().crossVectors(figUpper, lateral.clone().negate()) : new Vector3(0, 0, 1));
    hinge0.normalize();
    // The model's shoulder isn't quite where the figure's is. A straight arm takes up the difference in
    // its length, a few percent, rather than bending an elbow that should be straight.
    const figReach = P(j.w).distanceTo(P(j.s));
    const firm = smooth(0.8, 0.94, figReach / (LEN.upperArm + LEN.foreArm));
    const arm = (wrist: Vector3) => {
      const line = wrist.clone().sub(gh).normalize();
      const fit = 1 + (Math.min(1.12, Math.max(0.88, wrist.distanceTo(gh) / figReach)) - 1) * firm;
      const elbow = reach(gh, wrist, gh.clone().addScaledVector(line.clone().cross(hinge0), 50), LEN.upperArm * fit, LEN.foreArm * fit);
      const upperAxis = elbow.clone().sub(gh), foreAxis = wrist.clone().sub(elbow);
      const ua = upperAxis.clone().normalize(), fa = foreAxis.clone().normalize();
      // The upper arm rolls along its length until the elbow's own hinge lines up with the bend.
      // (An arm reaching toward the camera starts from the shortest swing off the chest instead.)
      const loose = crossed
        ? new Quaternion().setFromUnitVectors(restUpper.clone().normalize().applyQuaternion(chestTurn), ua).multiply(chestTurn)
        : turnOf(restUpper, restPlane, upperAxis, plane(ang.ua, ang.spA));
      // Seen from the front, an arm right overhead has gone up forward and turned out, so the inside
      // of the elbow faces the head on the way and backward at the top.
      const overhead = wide && !crossed ? smooth(0.78, 0.95, ua.dot(upDir)) : 0;
      if (overhead > 0) {
        const front = square(fwd, ua);
        const raised = square(restFwd.clone().addScaledVector(restUpper, -restFwd.dot(restUpper) / restUpper.lengthSq()).applyQuaternion(turnOf(restUpper, restOut, upperAxis, out3)), ua);
        let d = turnAbout(front, raised, ua);
        if (front.clone().applyAxisAngle(ua, d / 2).dot(out3) > 0) d -= Math.sign(d) * 2 * Math.PI;
        loose.premultiply(new Quaternion().setFromAxisAngle(ua, d * overhead));
      }
      const hinge = new Vector3().crossVectors(ua, fa);
      const bend = Math.asin(Math.min(1, hinge.length()));
      const straight = ua.dot(fa) > 0;
      const have = square(new Vector3(-1, 0, 0).addScaledVector(restUpper.clone().normalize(), restUpper.clone().normalize().x).applyQuaternion(loose), ua);
      let roll = 0;
      if (hinge.length() > 1e-3) roll = turnAbout(have, square(hinge, ua), ua) * (straight ? smooth(0.1, 0.5, bend) : 1);
      // Skin can only wring so far along the arm; the shoulder turns the rest.
      const wring = Math.min(ROLL_MAX, Math.max(-ROLL_MAX, roll));
      const armTurn = (k: number) => new Quaternion().setFromAxisAngle(ua, roll - wring + wring * k).multiply(loose);
      // The forearm follows on from the upper arm with nothing but the elbow's own bend.
      const last = armTurn(1);
      const carried = restFore.clone().normalize().applyQuaternion(last);
      const foreTurn = new Quaternion().setFromUnitVectors(carried, fa).multiply(last);
      // Hand direction; from the front, a hand bent at the wrist turns toward the camera.
      let handDir = handDir0.lengthSq() < 1e-6 ? foreAxis.clone() : handDir0.clone();
      handDir.normalize();
      let thumbWant: Vector3 | undefined;
      let gripThumb: Vector3 | undefined;
      let settled: Vector3 | undefined;
      if (grip?.push) {
        // Fingers out over the bar and a little down; palm on top of it; thumb along it.
        handDir = out3.clone().multiplyScalar(0.92).add(new Vector3(0, -0.4, 0)).normalize();
        const palmDown = new Vector3(0, -1, 0).addScaledVector(handDir, handDir.y).normalize();
        thumbWant = palmDown.clone().cross(handDir).multiplyScalar(s).normalize();
      } else if (hold === "flat" && !wide) {
        // A hand flat on the floor turns its fingers out a little, as real hands do.
        handDir.addScaledVector(out3, 0.24 * flat).normalize();
      } else if (grip?.at && (wide || grip.axis.y === 1)) {
        // Round a pole, or a bar running across the picture: the hand turns at the wrist to sit
        // across what it holds, with the thumb along it.
        const across = fa.clone().addScaledVector(grip.axis, -0.8 * fa.dot(grip.axis));
        if (grip.axis.x === 1) across.y += 0.35;
        handDir.lerp(across.normalize(), sure).normalize();
        gripThumb = grip.axis.clone();
      } else if (wide) {
        const fu = fa.clone();
        const along = handDir.dot(fu);
        const bent = Math.sqrt(Math.max(0, 1 - along ** 2));
        // With the arm overhead (a handstand from the front), the fingers point behind the body and
        // turn out a little. Any other bent hand turns toward the camera.
        const over = smooth(0.1, 0.5, wrist.clone().sub(gh).normalize().dot(upDir));
        const outward = handDir.clone().addScaledVector(fu, -along);
        if (outward.lengthSq() > 1e-6) outward.normalize();
        handDir = fu.multiplyScalar(Math.max(0, along)).addScaledVector(fwd, bent * (1 - 1.9 * over)).addScaledVector(outward, 0.42 * bent * over).normalize();
      }
      if (flat > 0) {
        // Flat on the floor means flat: fingers level, palm straight down.
        const level = handDir.clone().setY(handDir.y * (1 - flat));
        if (level.lengthSq() > 0.05) {
          handDir = level.normalize();
          settled = new Vector3(0, -1, 0).cross(handDir).multiplyScalar(s).normalize();
        }
      }
      // Thumb: with no twist it points where the forearm carries it; holding on, it turns inward.
      const thumbFree = restFwd.clone().applyQuaternion(foreTurn);
      if (gripThumb) {
        const inward = -out3.dot(gripThumb);
        // Thumb inward; on an upright pole held in front, thumb up.
        if ((Math.abs(inward) > 0.3 ? inward : wide ? thumbFree.dot(gripThumb) : gripThumb.y) < 0) gripThumb.negate();
        settled = square(gripThumb, handDir);
      }
      const toward = (v: Vector3) => {
        const x = turnAbout(square(thumbFree, fa), square(v, fa), fa);
        return Number.isFinite(x) ? x : 0;
      };
      let turn = toward(thumbWant ?? out3.clone().negate()) * (grip?.neutral ? 0 : hold === "grip" && !settled ? 1 : 0.35);
      let thumb = thumbWant ?? thumbFree.clone().applyAxisAngle(fa, turn);
      // On rings the thumb just goes with the wrist, however far it bends.
      if (grip?.neutral) thumb.applyQuaternion(new Quaternion().setFromUnitVectors(fa, handDir));
      if (settled) {
        // The hand turns into its place as it arrives.
        turn += (toward(settled) - turn) * sure;
        thumb = thumb.clone().lerp(settled, sure);
      }
      const handM = boneMatrix(new Matrix4(), restW, restT.clone().sub(restW), restFwd, wrist, handDir, thumb, S * HAND_K, S * HAND_K);
      const thumbN = thumb.clone().addScaledVector(handDir, -thumb.dot(handDir)).normalize();
      const palm = new Vector3().crossVectors(handDir, thumbN).multiplyScalar(s);
      return { fit, elbow, fa, armTurn, foreTurn, turn, handM, handDir, thumbN, palm };
    };
    let r = arm(wrist0);
    if (grip?.at) {
      // Slide the hand so what it holds sits against the palm, just behind the knuckles.
      const gp = mir(GRIP_AT, side).applyMatrix4(r.handM).addScaledVector(r.palm, grip.r + PALM_SKIN);
      const off = grip.at.clone().sub(gp);
      off.addScaledVector(grip.axis, -off.dot(grip.axis));
      if (off.length() < 14 || grip.axis.y === 1) r = arm(wrist0.clone().addScaledVector(off, sure));
    }
    const { fit, elbow, fa, armTurn, foreTurn, turn, handM, handDir, thumbN, palm } = r;
    const armShape = shapeOf(restUpper, (LEN.upperArm * fit) / restUpper.length(), S);
    const foreShape = shapeOf(restFore, (LEN.foreArm * fit) / restFore.length(), S);
    const upperAt = (k: number): Placed => ({ r0: restS, r1: gh, turn: armTurn(k), shape: armShape });
    const foreAt = (k: number): Placed => ({ r0: restE, r1: elbow, turn: new Quaternion().setFromAxisAngle(fa, turn * k).multiply(foreTurn), shape: foreShape });
    for (let k = 0; k < 4; k++) {
      put(sided(`arm${k}`, side), matrixOf(upperAt(k / 3)));
      put(sided(`fore${k}`, side), matrixOf(foreAt(k / 3)));
    }
    const girdle: Placed = { r0: vec(CHEST), r1: chest.clone().add(slide), turn: chestTurn, shape: chestShape };
    // Arms go up forward or out to the side, never round the back: past straight up, keep turning the same way.
    const rel = chestTurn.clone().invert().multiply(armTurn(0));
    if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);
    const longWay = rel.w < 0.35 && -rel.x + s * rel.z < 0;
    for (let k = 1; k < 4; k++) {
      put(sided(`sh${k}`, side), between(girdle, upperAt(0), restS, k / 4, longWay));
      put(sided(`pit${k}`, side), slack(between(girdle, upperAt(0), mir(ARMPIT, side), k / 4, longWay), matrixOf(girdle), matrixOf(upperAt(0)), k / 4));
      put(sided(`el${k}`, side), between(upperAt(1), foreAt(0), restE, k / 4));
    }
    put(sided("hand", side), handM);
    if (opts.hands) opts.hands[near ? 0 : 1] = { at: mir(GRIP_AT, side).applyMatrix4(handM).addScaledVector(palm, PALM_SKIN), palm, dir: handDir.clone() };
    // Fingers curl toward the palm round whatever they hold.
    const curl = ((24 + ((hold === "grip" ? (grip?.curl ?? 100) : hold === "flat" ? 4 : 24) - 24) * sure) * Math.PI) / 180;
    const fingDir = handDir.clone().multiplyScalar(Math.cos(curl)).addScaledVector(palm, Math.sin(curl));
    const knuckle = mir(KNUCKLE, side).applyMatrix4(handM);
    put(sided("fing", side), boneMatrix(M, mir(KNUCKLE, side), restT.clone().sub(restW), restFwd, knuckle, fingDir, thumbN, S * HAND_K, S * HAND_K));

    // Leg.
    const hipJ = P(j.h), knee = P(j.k), ankle = P(j.an);
    const restH = mir(REST.h, side), restK = mir(REST.knee, side), restA = mir(REST.ankle, side), restToe = mir(REST.toe, side);
    // A leg tucked up toward the camera keeps its width running across the body.
    const tucked = wide && Math.abs(near ? a.tT : a.tT2) > 20;
    const legRest = tucked ? restOut : restPlane;
    const legPlane = (inPlane: number) => (tucked ? out3.clone() : plane(inPlane, ang.spL));
    const restThigh = restK.clone().sub(restH), restShin = restA.clone().sub(restK);
    const thigh: Placed = {
      r0: restH, r1: hipJ,
      turn: turnOf(restThigh, legRest, knee.clone().sub(hipJ), legPlane(ang.th)),
      shape: shapeOf(restThigh, LEN.thigh / restThigh.length(), S),
    };
    const shin: Placed = {
      r0: restK, r1: knee,
      turn: turnOf(restShin, legRest, ankle.clone().sub(knee), legPlane(ang.sh)),
      shape: shapeOf(restShin, LEN.shin / restShin.length(), S),
    };
    put(sided("thigh", side), matrixOf(thigh));
    put(sided("shin", side), matrixOf(shin));
    for (let k = 1; k < 5; k++) put(sided(`hp${k}`, side), between(pelvis, thigh, restH, k / 5));
    for (let k = 1; k < 4; k++) put(sided(`kn${k}`, side), between(thigh, shin, restK, k / 4));
    let toeDir = P(j.toe).sub(ankle).normalize();
    const shinU = ankle.clone().sub(knee).normalize();
    if (wide) {
      // From the front, a foot at an angle to the shin points toward the camera.
      const bend = Math.sqrt(Math.max(0, 1 - toeDir.dot(shinU) ** 2));
      toeDir = shinU.clone().multiplyScalar(Math.max(0, toeDir.dot(shinU))).addScaledVector(fwd, bend).normalize();
    }
    // The foot's width runs across the body; if the foot points across, its top faces forward.
    let footRef = out3.clone().addScaledVector(toeDir, -out3.dot(toeDir));
    if (footRef.lengthSq() < 0.25) footRef = new Vector3().crossVectors(fwd.clone().negate(), toeDir).multiplyScalar(side === 0 ? 1 : -1);
    put(sided("foot", side), boneMatrix(M, restA, restToe.clone().sub(restA), restOut, ankle, toeDir, footRef, S * FOOT_K, S * FOOT_K));
  }
  return out;
}
