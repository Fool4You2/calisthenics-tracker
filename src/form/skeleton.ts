// A 2D jointed figure for drawing exercise form. Pure geometry, no rendering.
//
// Angles are in degrees, measured like a compass on screen:
//   0 = straight up, 90 = right (the way a standing figure faces), 180 = down, 270 = left.
// Each segment's angle is absolute (not relative to its parent).
// Screen coordinates: x grows right, y grows down. The floor is y = 0, so the figure sits at negative y.
// The chest faces the torso angle + 90 (a standing figure faces right).
//
// Depth: in a side view every joint also has a depth z (toward the viewer is +z). The near arm
// and leg start at +z, the far ones at -z, and `spread` swings a limb out sideways (a straddle,
// an archer arm). Turning the camera (see `project`) then shows what a flat side view hides.

export type Vec = [number, number];

export const LEN = {
  torso: 50, // hip joint to shoulder
  neck: 6,
  head: 10.5, // radius
  upperArm: 31,
  foreArm: 26,
  hand: 9,
  thigh: 43,
  shin: 43,
  foot: 12,
} as const;

export const ARM = LEN.upperArm + LEN.foreArm;
export const LEG = LEN.thigh + LEN.shin;
/** Half shoulder and hip widths, used when the figure is seen from the front. */
export const SHOULDER_HALF = 16;
export const HIP_HALF = 9;

const RAD = Math.PI / 180;
export const dir = (a: number): Vec => [Math.sin(a * RAD), -Math.cos(a * RAD)];
export const add = (p: Vec, q: Vec): Vec => [p[0] + q[0], p[1] + q[1]];
export const sub = (p: Vec, q: Vec): Vec => [p[0] - q[0], p[1] - q[1]];
export const scale = (p: Vec, k: number): Vec => [p[0] * k, p[1] * k];
export const dist = (p: Vec, q: Vec) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const norm = (a: number) => ((a % 360) + 360) % 360;
/** Angle of the vector from p to q, in the compass convention above. */
export const angleTo = (p: Vec, q: Vec) => norm(Math.atan2(q[0] - p[0], -(q[1] - p[1])) / RAD);

export type Joint =
  | "hip" | "shoulder" | "head" | "elbow" | "wrist" | "handTip" | "elbow2" | "wrist2" | "handTip2"
  | "knee" | "ankle" | "toe" | "knee2" | "ankle2" | "toe2";

/** One key position of the figure. */
export interface Pose {
  /** The joint pinned to `at`. Everything else hangs off it. */
  anchor: Joint;
  at: Vec;
  torso: number;
  head?: number; // defaults to the torso angle
  arm: [number, number]; // upper arm, forearm
  arm2?: [number, number]; // far arm; defaults to `arm`
  hand?: number; // defaults to the forearm angle
  hand2?: number;
  leg: [number, number]; // thigh, shin
  leg2?: [number, number];
  foot?: number; // defaults to the shin angle (pointed toes)
  foot2?: number;
  /** Reach targets: the limb bends to put its wrist/ankle here (overrides the limb's angles). */
  armTo?: Vec;
  arm2To?: Vec;
  legTo?: Vec;
  leg2To?: Vec;
  /** Which way bent elbows/knees point when reaching: toward the chest side ("front") or away ("back"). */
  elbows?: "front" | "back";
  knees?: "front" | "back";
  /** Degrees each limb swings out sideways, away from the body's middle (side view only). */
  spread?: { arm?: number; arm2?: number; leg?: number; leg2?: number };
}

export interface Angles {
  torso: number; head: number;
  ua: number; fa: number; hand: number; ua2: number; fa2: number; hand2: number;
  th: number; sh: number; foot: number; th2: number; sh2: number; foot2: number;
  /** Sideways spread of each limb, degrees. */
  spA: number; spA2: number; spL: number; spL2: number;
}

export type Root = "s1" | "s2" | "h1" | "h2";

export interface Body extends Record<Joint, Vec> {
  angles: Angles;
  /** Where the near/far arm and leg start (same as shoulder/hip in side view). */
  s1: Vec; s2: Vec; h1: Vec; h2: Vec;
  /** Depth of every joint (toward the viewer is +). All 0 in a front view. */
  z: Record<Joint | Root, number>;
}

const ANGLE_KEYS = ["torso", "head", "ua", "fa", "hand", "ua2", "fa2", "hand2", "th", "sh", "foot", "th2", "sh2", "foot2", "spA", "spA2", "spL", "spL2"] as const;

function anglesOf(p: Pose): Angles {
  const arm2 = p.arm2 ?? p.arm;
  const leg2 = p.leg2 ?? p.leg;
  const hand = p.hand ?? p.arm[1];
  const foot = p.foot ?? p.leg[1];
  return {
    torso: p.torso,
    head: p.head ?? p.torso,
    ua: p.arm[0], fa: p.arm[1], hand,
    ua2: arm2[0], fa2: arm2[1], hand2: p.hand2 ?? (p.arm2 ? arm2[1] : hand),
    th: p.leg[0], sh: p.leg[1], foot,
    th2: leg2[0], sh2: leg2[1], foot2: p.foot2 ?? (p.leg2 ? leg2[1] : foot),
    spA: p.spread?.arm ?? 0, spA2: p.spread?.arm2 ?? p.spread?.arm ?? 0,
    spL: p.spread?.leg ?? 0, spL2: p.spread?.leg2 ?? p.spread?.leg ?? 0,
  };
}

function roots(torso: number, hip: Vec, wide: boolean) {
  const shoulder = add(hip, scale(dir(torso), LEN.torso));
  const across = dir(torso + 90);
  const sw = wide ? SHOULDER_HALF : 0;
  const hw = wide ? HIP_HALF : 0;
  return {
    shoulder,
    s1: add(shoulder, scale(across, sw)),
    s2: add(shoulder, scale(across, -sw)),
    h1: add(hip, scale(across, hw)),
    h2: add(hip, scale(across, -hw)),
  };
}

/**
 * Joint positions for given angles, with the hip at `hip`.
 * `wide`: seen from the front, so the arms and legs start apart (near limbs on the torso's +90 side).
 */
export function layout(a: Angles, hip: Vec, wide = false): Body {
  const { shoulder, s1, s2, h1, h2 } = roots(a.torso, hip, wide);
  const head = add(shoulder, scale(dir(a.head), LEN.neck + LEN.head));
  // A spread limb is seen shortened in the side view, the rest of its length going sideways.
  const flat = (sp: number) => (wide ? 1 : Math.cos(sp * RAD));
  const out = (sp: number) => (wide ? 0 : Math.sin(sp * RAD));
  const kA = flat(a.spA), kA2 = flat(a.spA2), kL = flat(a.spL), kL2 = flat(a.spL2);
  const elbow = add(s1, scale(dir(a.ua), LEN.upperArm * kA));
  const wrist = add(elbow, scale(dir(a.fa), LEN.foreArm * kA));
  const elbow2 = add(s2, scale(dir(a.ua2), LEN.upperArm * kA2));
  const wrist2 = add(elbow2, scale(dir(a.fa2), LEN.foreArm * kA2));
  const knee = add(h1, scale(dir(a.th), LEN.thigh * kL));
  const ankle = add(knee, scale(dir(a.sh), LEN.shin * kL));
  const knee2 = add(h2, scale(dir(a.th2), LEN.thigh * kL2));
  const ankle2 = add(knee2, scale(dir(a.sh2), LEN.shin * kL2));
  const zS = wide ? 0 : SHOULDER_HALF;
  const zH = wide ? 0 : HIP_HALF;
  const oA = out(a.spA), oA2 = -out(a.spA2), oL = out(a.spL), oL2 = -out(a.spL2);
  const z = {
    hip: 0, shoulder: 0, head: 0,
    s1: zS, s2: -zS, h1: zH, h2: -zH,
    elbow: zS + oA * LEN.upperArm, wrist: zS + oA * ARM, handTip: zS + oA * (ARM + LEN.hand),
    elbow2: -zS + oA2 * LEN.upperArm, wrist2: -zS + oA2 * ARM, handTip2: -zS + oA2 * (ARM + LEN.hand),
    knee: zH + oL * LEN.thigh, ankle: zH + oL * LEG, toe: zH + oL * (LEG + LEN.foot),
    knee2: -zH + oL2 * LEN.thigh, ankle2: -zH + oL2 * LEG, toe2: -zH + oL2 * (LEG + LEN.foot),
  };
  return {
    angles: a, hip, shoulder, s1, s2, h1, h2, head, z,
    elbow, wrist, handTip: add(wrist, scale(dir(a.hand), LEN.hand * kA)),
    elbow2, wrist2, handTip2: add(wrist2, scale(dir(a.hand2), LEN.hand * kA2)),
    knee, ankle, toe: add(ankle, scale(dir(a.foot), LEN.foot * kL)),
    knee2, ankle2, toe2: add(ankle2, scale(dir(a.foot2), LEN.foot * kL2)),
  };
}

/** A body seen by a camera turned `yaw` degrees around the vertical axis and raised `pitch` degrees to look down. */
export interface Projected extends Record<Joint | Root, Vec> {
  /** Distance toward the camera; draw low values first. */
  depth: Record<Joint | Root, number>;
  angles: Angles;
}

/** A camera: maps a 3D point (or direction) to screen x, y and depth toward the camera. */
export function camera(yaw: number, pitch = 0) {
  const c = Math.cos(yaw * RAD);
  const s = Math.sin(yaw * RAD);
  const cp = Math.cos(pitch * RAD);
  const sp = Math.sin(pitch * RAD);
  return (x: number, y: number, z: number): [number, number, number] => {
    const d = z * c - x * s; // toward the camera before raising it
    return [x * c + z * s, y * cp + d * sp, d * cp - y * sp];
  };
}

export function project(b: Body, yaw: number, pitch = 0): Projected {
  const cam = camera(yaw, pitch);
  const out = { depth: {}, angles: b.angles } as Projected;
  for (const k of Object.keys(b.z) as (Joint | Root)[]) {
    const [x, y, d] = cam(b[k][0], b[k][1], b.z[k]);
    out[k] = [x, y];
    out.depth[k] = d;
  }
  return out;
}

/**
 * Two-bone reach: angles for (upper, lower) so the end lands on `target`.
 * `side` picks which way the middle joint points: +1 toward `normal`, -1 away from it.
 * Also returns the shortfall when the target is out of reach.
 */
export function reach(root: Vec, target: Vec, a: number, b: number, normal: Vec, side: 1 | -1): { upper: number; lower: number; short: number } {
  const d0 = dist(root, target);
  const d = Math.min(Math.max(d0, Math.abs(a - b) + 0.01), a + b - 0.01);
  const base = angleTo(root, target);
  const cosPhi = (a * a + d * d - b * b) / (2 * a * d);
  const phi = Math.acos(Math.max(-1, Math.min(1, cosPhi))) / RAD;
  const pick = [base + phi, base - phi].map((u) => {
    const j = add(root, scale(dir(u), a));
    const s = (j[0] - root[0]) * normal[0] + (j[1] - root[1]) * normal[1] - ((target[0] - root[0]) * normal[0] + (target[1] - root[1]) * normal[1]) / 2;
    return { u, s, j };
  });
  const best = side > 0 ? (pick[0].s >= pick[1].s ? pick[0] : pick[1]) : pick[0].s <= pick[1].s ? pick[0] : pick[1];
  return { upper: norm(best.u), lower: angleTo(best.j, target), short: Math.max(0, d0 - (a + b)) };
}

type Targets = Pick<Pose, "armTo" | "arm2To" | "legTo" | "leg2To" | "elbows" | "knees">;

/** Bend limbs to their reach targets. Knees bend toward the chest side, elbows away from it, unless told otherwise. */
function solveLimbs(a: Angles, hip: Vec, t: Targets, wide: boolean): { angles: Angles; short: number } {
  const out = { ...a };
  let short = 0;
  const front = dir(a.torso + 90);
  const { s1, s2, h1, h2 } = roots(a.torso, hip, wide);
  const elbow: 1 | -1 = t.elbows === "front" ? 1 : -1;
  const knee: 1 | -1 = t.knees === "back" ? -1 : 1;
  const limb = (target: Vec | undefined, root: Vec, l1: number, l2: number, side: 1 | -1, k1: keyof Angles, k2: keyof Angles, sp: number) => {
    if (!target) return;
    // A limb spread sideways reaches with its side-view (shortened) length.
    const k = wide ? 1 : Math.cos(sp * RAD);
    const r = reach(root, target, l1 * k, l2 * k, front, side);
    out[k1] = r.upper;
    out[k2] = r.lower;
    short = Math.max(short, r.short);
  };
  limb(t.armTo, s1, LEN.upperArm, LEN.foreArm, elbow, "ua", "fa", a.spA);
  limb(t.arm2To, s2, LEN.upperArm, LEN.foreArm, elbow, "ua2", "fa2", a.spA2);
  limb(t.legTo, h1, LEN.thigh, LEN.shin, knee, "th", "sh", a.spL);
  limb(t.leg2To, h2, LEN.thigh, LEN.shin, knee, "th2", "sh2", a.spL2);
  return { angles: out, short };
}

export interface Resolved {
  body: Body;
  /** How far the furthest reach target was out of range (0 = all reached). */
  short: number;
}

/** A far limb with no angles of its own follows the near limb, reach target included. */
function mirrored(p: Pose): Pose {
  const q = { ...p };
  if (!p.arm2 && !p.arm2To && p.armTo) {
    q.arm2To = p.armTo;
    q.hand2 ??= p.hand;
  }
  if (!p.leg2 && !p.leg2To && p.legTo) {
    q.leg2To = p.legTo;
    q.foot2 ??= p.foot;
  }
  return q;
}

export function resolve(pose: Pose, wide = false): Resolved {
  const p = mirrored(pose);
  const a0 = anglesOf(p);
  const probe = layout(a0, [0, 0], wide);
  const hip = sub(p.at, probe[p.anchor]);
  const { angles, short } = solveLimbs(a0, hip, p, wide);
  // A hand or foot that wasn't given an angle carries on the line of its bent limb.
  if (p.armTo && p.hand === undefined) angles.hand = angles.fa;
  if (p.arm2To && p.hand2 === undefined) angles.hand2 = angles.fa2;
  if (p.legTo && p.foot === undefined) angles.foot = angles.sh;
  if (p.leg2To && p.foot2 === undefined) angles.foot2 = angles.sh2;
  return { body: layout(angles, hip, wide), short };
}

const lerp = (x: number, y: number, t: number) => x + (y - x) * t;
const lerpV = (p: Vec, q: Vec, t: number): Vec => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
/** Shortest way round between two angles. */
export const lerpAngle = (x: number, y: number, t: number) => {
  const d = ((((y - x) % 360) + 540) % 360) - 180;
  return x + d * t;
};

/** The figure part-way (t from 0 to 1) between two poses, keeping shared anchors and reach targets fixed. */
export function blend(poseA: Pose, poseB: Pose, t: number, wide = false): Body {
  const pa = mirrored(poseA);
  const pb = mirrored(poseB);
  if (t <= 0) return resolve(pa, wide).body;
  if (t >= 1) return resolve(pb, wide).body;
  const A = resolve(pa, wide).body;
  const B = resolve(pb, wide).body;
  const angles = {} as Angles;
  for (const k of ANGLE_KEYS) angles[k] = lerpAngle(A.angles[k], B.angles[k], t);
  let hip = lerpV(A.hip, B.hip, t);
  if (pa.anchor === pb.anchor) {
    const probe = layout(angles, [0, 0], wide);
    hip = sub(lerpV(pa.at, pb.at, t), probe[pa.anchor]);
  }
  const both = (x?: Vec, y?: Vec) => (x && y ? lerpV(x, y, t) : undefined);
  const { angles: solved } = solveLimbs(angles, hip, {
    armTo: both(pa.armTo, pb.armTo),
    arm2To: both(pa.arm2To, pb.arm2To),
    legTo: both(pa.legTo, pb.legTo),
    leg2To: both(pa.leg2To, pb.leg2To),
    elbows: pb.elbows ?? pa.elbows,
    knees: pb.knees ?? pa.knees,
  }, wide);
  return layout(solved, hip, wide);
}

/** Every joint position, for bounds and checks. */
export const jointsOf = (b: Body): Vec[] => [
  b.hip, b.shoulder, b.head, b.elbow, b.wrist, b.handTip, b.elbow2, b.wrist2, b.handTip2,
  b.knee, b.ankle, b.toe, b.knee2, b.ankle2, b.toe2,
];
