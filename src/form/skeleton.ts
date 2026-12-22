// A 2D jointed figure for drawing exercise form. Pure geometry, no rendering.
//
// Angles are in degrees, measured like a compass on screen:
//   0 = straight up, 90 = right (the way a standing figure faces), 180 = down, 270 = left.
// Each segment's angle is absolute (not relative to its parent).
// Screen coordinates: x grows right, y grows down. The floor is y = 0, so the figure sits at negative y.
// The chest faces the torso angle + 90 (a standing figure faces right).
//
// Spine and shoulder blades: the torso bends at the bottom of the ribs (`bend`: + arches the
// back, - rounds it into a hollow), and the shoulder joints slide with the shoulder blades
// (`scap.pro`: + pushed forward round the ribs, - squeezed back; `scap.up`: + shrugged up,
// - pulled down away from the ears).
//
// Depth: in a side view every joint also has a depth z (toward the viewer is +z). The near arm
// and leg start at +z, the far ones at -z, and `spread` swings a limb out sideways (a straddle,
// an archer arm). Turning the camera (see `project`) then shows what a flat side view hides.

export type Vec = [number, number];

export const LEN = {
  torso: 50, // hip joint to shoulder
  /** Hip joint to the bend at the bottom of the ribs. */
  lowBack: 21,
  neck: 6,
  head: 10.5, // radius
  upperArm: 31,
  foreArm: 26,
  hand: 13,
  thigh: 43,
  shin: 43,
  foot: 16,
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
  | "hip" | "chest" | "shoulder" | "head" | "elbow" | "wrist" | "handTip" | "elbow2" | "wrist2" | "handTip2"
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
  /** Degrees each limb swings out sideways, away from the body's middle (side view only). */
  spread?: { arm?: number; arm2?: number; leg?: number; leg2?: number };
  /** Degrees the upper body bends back at the bottom of the ribs: + arched, - rounded/hollow. `torso` is the lower back's angle. */
  bend?: number;
  /** Shoulder blades, each -1 to 1: `pro` forward round the ribs (+) or squeezed back (-); `up` shrugged (+) or pulled down (-). */
  scap?: { pro?: number; up?: number };
  /**
   * Degrees a limb tips toward the camera, out of the drawing's flat plane: `arm` the forearm (and
   * hand), `upper` the upper arm, `leg` the thigh, `shin` the shin (and foot). Knees tucked to the
   * chest point at you from the front. Past 90, a part comes back the other way.
   */
  toward?: Partial<Record<"arm" | "arm2" | "upper" | "upper2" | "leg" | "leg2" | "shin" | "shin2", number>>;
}

export interface Angles {
  torso: number; head: number;
  ua: number; fa: number; hand: number; ua2: number; fa2: number; hand2: number;
  th: number; sh: number; foot: number; th2: number; sh2: number; foot2: number;
  /** Sideways spread of each limb, degrees. */
  spA: number; spA2: number; spL: number; spL2: number;
  /** Spine bend (degrees) and shoulder blades (-1 to 1). */
  bend: number; pro: number; up: number;
  /** Forearms, upper arms, thighs and shins tipped toward the camera, degrees. */
  tA: number; tA2: number; tU: number; tU2: number; tT: number; tT2: number; tS: number; tS2: number;
}

export type Root = "s1" | "s2" | "h1" | "h2";

export interface Body extends Record<Joint, Vec> {
  angles: Angles;
  /** Where the near/far arm and leg start (same as shoulder/hip in side view). */
  s1: Vec; s2: Vec; h1: Vec; h2: Vec;
  /** Depth of every joint (toward the viewer is +). All 0 in a front view. */
  z: Record<Joint | Root, number>;
}

const ANGLE_KEYS = ["torso", "head", "ua", "fa", "hand", "ua2", "fa2", "hand2", "th", "sh", "foot", "th2", "sh2", "foot2", "spA", "spA2", "spL", "spL2", "bend", "pro", "up", "tA", "tA2", "tU", "tU2", "tT", "tT2", "tS", "tS2"] as const;
/** Angles that are really amounts: blended straight, not the short way round a circle. */
const AMOUNTS = new Set<string>(["bend", "pro", "up", "spA", "spA2", "spL", "spL2", "tA", "tA2", "tU", "tU2", "tT", "tT2", "tS", "tS2"]);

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
    bend: p.bend ?? 0, pro: p.scap?.pro ?? 0, up: p.scap?.up ?? 0,
    tA: p.toward?.arm ?? 0, tA2: p.toward?.arm2 ?? p.toward?.arm ?? 0,
    tU: p.toward?.upper ?? 0, tU2: p.toward?.upper2 ?? p.toward?.upper ?? 0,
    tT: p.toward?.leg ?? 0, tT2: p.toward?.leg2 ?? p.toward?.leg ?? 0,
    tS: p.toward?.shin ?? 0, tS2: p.toward?.shin2 ?? p.toward?.shin ?? 0,
  };
}

/** The upper back's angle: the lower back's, bent at the ribs. */
export const upperAngle = (a: Pick<Angles, "torso" | "bend">) => a.torso - a.bend;
/** How far the shoulder blades move a shoulder joint: forward and up. */
const PRO_SHIFT = 3.6;
const UP_SHIFT = 4.5;

function roots(a: Pick<Angles, "torso" | "bend" | "pro" | "up">, hip: Vec, wide: boolean) {
  const up = upperAngle(a);
  const chest = add(hip, scale(dir(a.torso), LEN.lowBack));
  const shoulder = add(chest, scale(dir(up), LEN.torso - LEN.lowBack));
  const across = dir(up + 90);
  const acrossHip = dir(a.torso + 90);
  const lift = scale(dir(up), a.up * UP_SHIFT);
  // Side view: pushing the shoulder blades forward moves the shoulder joints toward the chest.
  // Front view: it brings them in toward the middle a little.
  const sw = wide ? SHOULDER_HALF - a.pro * 2.2 : 0;
  const fwd = wide ? [0, 0] as Vec : scale(across, a.pro * PRO_SHIFT);
  const hw = wide ? HIP_HALF : 0;
  return {
    chest,
    shoulder,
    s1: add(add(add(shoulder, scale(across, sw)), lift), fwd),
    s2: add(add(add(shoulder, scale(across, -sw)), lift), fwd),
    h1: add(hip, scale(acrossHip, hw)),
    h2: add(hip, scale(acrossHip, -hw)),
  };
}

/**
 * Joint positions for given angles, with the hip at `hip`.
 * `wide`: seen from the front, so the arms and legs start apart (near limbs on the torso's +90 side).
 */
export function layout(a: Angles, hip: Vec, wide = false): Body {
  const { chest, shoulder, s1, s2, h1, h2 } = roots(a, hip, wide);
  const head = add(shoulder, scale(dir(a.head), LEN.neck + LEN.head));
  // A spread limb is seen shortened in the side view, the rest of its length going sideways.
  const flat = (sp: number) => (wide ? 1 : Math.cos(sp * RAD));
  const out = (sp: number) => (wide ? 0 : Math.sin(sp * RAD));
  const kA = flat(a.spA), kA2 = flat(a.spA2), kL = flat(a.spL), kL2 = flat(a.spL2);
  // A part tipped toward the camera is seen shortened too, the rest of it coming at you.
  const cos = (t: number) => Math.cos(t * RAD), sin = (t: number) => Math.sin(t * RAD);
  const cT = cos(a.tA), cT2 = cos(a.tA2), sT = sin(a.tA), sT2 = sin(a.tA2);
  const uz = LEN.upperArm * sin(a.tU), uz2 = LEN.upperArm * sin(a.tU2);
  const tz = LEN.thigh * sin(a.tT), tz2 = LEN.thigh * sin(a.tT2);
  const sz = LEN.shin * sin(a.tS), sz2 = LEN.shin * sin(a.tS2);
  const elbow = add(s1, scale(dir(a.ua), LEN.upperArm * kA * cos(a.tU)));
  const wrist = add(elbow, scale(dir(a.fa), LEN.foreArm * kA * cT));
  const elbow2 = add(s2, scale(dir(a.ua2), LEN.upperArm * kA2 * cos(a.tU2)));
  const wrist2 = add(elbow2, scale(dir(a.fa2), LEN.foreArm * kA2 * cT2));
  const knee = add(h1, scale(dir(a.th), LEN.thigh * kL * cos(a.tT)));
  const ankle = add(knee, scale(dir(a.sh), LEN.shin * kL * cos(a.tS)));
  const knee2 = add(h2, scale(dir(a.th2), LEN.thigh * kL2 * cos(a.tT2)));
  const ankle2 = add(knee2, scale(dir(a.sh2), LEN.shin * kL2 * cos(a.tS2)));
  const zS = wide ? 0 : SHOULDER_HALF;
  const zH = wide ? 0 : HIP_HALF;
  const oA = out(a.spA), oA2 = -out(a.spA2), oL = out(a.spL), oL2 = -out(a.spL2);
  const z = {
    hip: 0, chest: 0, shoulder: 0, head: 0,
    s1: zS, s2: -zS, h1: zH, h2: -zH,
    elbow: zS + oA * LEN.upperArm + uz, wrist: zS + oA * ARM + uz + sT * LEN.foreArm, handTip: zS + oA * (ARM + LEN.hand) + uz + sT * (LEN.foreArm + LEN.hand),
    elbow2: -zS + oA2 * LEN.upperArm + uz2, wrist2: -zS + oA2 * ARM + uz2 + sT2 * LEN.foreArm, handTip2: -zS + oA2 * (ARM + LEN.hand) + uz2 + sT2 * (LEN.foreArm + LEN.hand),
    knee: zH + oL * LEN.thigh + tz, ankle: zH + oL * LEG + tz + sz, toe: zH + oL * (LEG + LEN.foot) + tz + sz + sin(a.tS) * LEN.foot,
    knee2: -zH + oL2 * LEN.thigh + tz2, ankle2: -zH + oL2 * LEG + tz2 + sz2, toe2: -zH + oL2 * (LEG + LEN.foot) + tz2 + sz2 + sin(a.tS2) * LEN.foot,
  };
  return {
    angles: a, hip, chest, shoulder, s1, s2, h1, h2, head, z,
    elbow, wrist, handTip: add(wrist, scale(dir(a.hand), LEN.hand * kA * cT)),
    elbow2, wrist2, handTip2: add(wrist2, scale(dir(a.hand2), LEN.hand * kA2 * cT2)),
    knee, ankle, toe: add(ankle, scale(dir(a.foot), LEN.foot * kL * cos(a.tS))),
    knee2, ankle2, toe2: add(ankle2, scale(dir(a.foot2), LEN.foot * kL2 * cos(a.tS2))),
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

/** Which way a joint folds, as the sign of (lower angle - upper angle) in a side view: elbows forward, knees back. */
export const ELBOW_FOLD = -1;
export const KNEE_FOLD = 1;

/**
 * Two-bone reach: angles for (upper, lower) so the end lands on `target`, the middle joint folding
 * the way `fold` says. Also returns the shortfall when the target is out of reach.
 */
export function reach(root: Vec, target: Vec, a: number, b: number, fold: 1 | -1): { upper: number; lower: number; short: number } {
  const d0 = dist(root, target);
  const d = Math.min(Math.max(d0, Math.abs(a - b) + 0.01), a + b - 0.01);
  const cosPhi = (a * a + d * d - b * b) / (2 * a * d);
  const phi = Math.acos(Math.max(-1, Math.min(1, cosPhi))) / RAD;
  const upper = norm(angleTo(root, target) - fold * phi);
  return { upper, lower: angleTo(add(root, scale(dir(upper), a)), target), short: Math.max(0, d0 - (a + b)) };
}

type Targets = Pick<Pose, "armTo" | "arm2To" | "legTo" | "leg2To">;

/**
 * Bend limbs to their reach targets. From the side, elbows and knees fold the one way they can.
 * From the front, they point out, away from the body's middle.
 */
function solveLimbs(a: Angles, hip: Vec, t: Targets, wide: boolean): { angles: Angles; short: number } {
  const out = { ...a };
  let short = 0;
  const { s1, s2, h1, h2 } = roots(a, hip, wide);
  const limb = (target: Vec | undefined, root: Vec, l1: number, l2: number, fold: 1 | -1, k1: keyof Angles, k2: keyof Angles, sp: number, outward: Vec) => {
    if (!target) return;
    // A limb spread sideways reaches with its side-view (shortened) length.
    const k = wide ? 1 : Math.cos(sp * RAD);
    // Folding +1 puts the middle joint to the left of the line from root to target.
    const line = sub(target, root);
    const side = wide ? (line[1] * outward[0] - line[0] * outward[1] >= 0 ? 1 : -1) : fold;
    const r = reach(root, target, l1 * k, l2 * k, side);
    out[k1] = r.upper;
    out[k2] = r.lower;
    short = Math.max(short, r.short);
  };
  const near = dir(upperAngle(a) + 90), nearHip = dir(a.torso + 90);
  limb(t.armTo, s1, LEN.upperArm, LEN.foreArm, ELBOW_FOLD, "ua", "fa", a.spA, near);
  limb(t.arm2To, s2, LEN.upperArm, LEN.foreArm, ELBOW_FOLD, "ua2", "fa2", a.spA2, scale(near, -1));
  limb(t.legTo, h1, LEN.thigh, LEN.shin, KNEE_FOLD, "th", "sh", a.spL, nearHip);
  limb(t.leg2To, h2, LEN.thigh, LEN.shin, KNEE_FOLD, "th2", "sh2", a.spL2, scale(nearHip, -1));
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
/** Turn from `x` to `y` the short way round, in degrees. */
const shortTurn = (x: number, y: number) => ((((y - x) % 360) + 540) % 360) - 180;
/** Shortest way round between two angles. */
export const lerpAngle = (x: number, y: number, t: number) => x + shortTurn(x, y) * t;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Slow in, slow out. */
export const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
/**
 * Overlapping timing, like a real body: the trunk and hips lead, the arms and legs follow a beat
 * later, and the head settles last. Each gets its own eased progress from the overall progress t.
 */
export const flow = (t: number) => ({
  core: ease(clamp01(t / 0.82)),
  limbs: ease(clamp01((t - 0.1) / 0.82)),
  head: ease(clamp01((t - 0.18) / 0.82)),
});
/**
 * Follow-through: a free-swinging arm or leg carries a little past where it is going and settles
 * back, and the head nods a little more. Only for angles, never for where a hand or foot is placed.
 */
export const swing = (x: number, amount: number) => {
  const u = clamp01((x - 0.7) / 0.3);
  return ease(clamp01(x / 0.82)) + amount * Math.sin(Math.PI * u) ** 2;
};
const LIMB_FOLLOW = 0.035;
const HEAD_FOLLOW = 0.06;
const CORE_KEYS = new Set<string>(["torso", "bend", "pro", "up"]);

/** `x` brought into the 360 degrees that start at `from`. */
const within = (x: number, from: number) => ((((x - from) % 360) + 360) % 360) + from;
/**
 * How far arms and legs turn between two positions seen from the side. The short way round
 * can lead straight through the body (a leg swinging up behind the back into a tuck), so the turn is
 * measured from the torso, over the range a real hip or shoulder has.
 */
function limbTurns(A: Angles, B: Angles): Partial<Angles> {
  const torso = shortTurn(A.torso, B.torso);
  // Thigh forward of the torso's line: a little behind it, to folded flat on the belly.
  const hip = (a: Angles, th: number) => within(a.torso + 180 - th, -90);
  // Upper arm from straight overhead, round by the front and down, to far behind the back.
  const shoulder = (a: Angles, ua: number) => within(ua - a.torso, -40);
  const th = torso - hip(B, B.th) + hip(A, A.th), th2 = torso - hip(B, B.th2) + hip(A, A.th2);
  const ua = torso + shoulder(B, B.ua) - shoulder(A, A.ua), ua2 = torso + shoulder(B, B.ua2) - shoulder(A, A.ua2);
  // Each part further out goes along with the one before it, bending only as far as its own joint does.
  const next = (turn: number, inner: keyof Angles, outer: keyof Angles) => turn + shortTurn(B[inner], B[outer]) - shortTurn(A[inner], A[outer]);
  const sh = next(th, "th", "sh"), sh2 = next(th2, "th2", "sh2"), fa = next(ua, "ua", "fa"), fa2 = next(ua2, "ua2", "fa2");
  return {
    th, th2, ua, ua2, sh, sh2, fa, fa2,
    foot: next(sh, "sh", "foot"), foot2: next(sh2, "sh2", "foot2"), hand: next(fa, "fa", "hand"), hand2: next(fa2, "fa2", "hand2"),
  };
}

/**
 * The figure part-way (t from 0 to 1) between two poses. Anchors, reach targets and any hand or
 * foot that is in the same place at both ends stay planted; everything else moves with
 * overlapping timing (see `flow`).
 */
export function blend(poseA: Pose, poseB: Pose, t: number, wide = false): Body {
  const pa = mirrored(poseA);
  const pb = mirrored(poseB);
  if (t <= 0) return resolve(pa, wide).body;
  if (t >= 1) return resolve(pb, wide).body;
  const A = resolve(pa, wide).body;
  const B = resolve(pb, wide).body;
  const k = flow(t);
  const limbAngle = swing(clamp01((t - 0.1) / 0.82), LIMB_FOLLOW);
  const headAngle = swing(clamp01((t - 0.18) / 0.82), HEAD_FOLLOW);
  const angles = {} as Angles;
  const turns = wide ? {} : limbTurns(A.angles, B.angles);
  for (const key of ANGLE_KEYS) {
    const kk = key === "head" ? headAngle : CORE_KEYS.has(key) ? k.core : AMOUNTS.has(key) ? k.limbs : limbAngle;
    angles[key] = AMOUNTS.has(key) ? lerp(A.angles[key], B.angles[key], kk) : A.angles[key] + (turns[key] ?? shortTurn(A.angles[key], B.angles[key])) * kk;
  }
  let hip = lerpV(A.hip, B.hip, k.core);
  if (pa.anchor === pb.anchor) {
    const probe = layout(angles, [0, 0], wide);
    hip = sub(lerpV(pa.at, pb.at, k.core), probe[pa.anchor]);
  }
  // Ends of limbs: explicit reach targets slide between their two spots; a hand or foot that
  // starts and ends in the same place stays exactly there (no skating).
  const end = (x: Vec | undefined, y: Vec | undefined, a: Vec, b: Vec): Vec | undefined => {
    if (x && y) return lerpV(x, y, k.limbs);
    if (dist(a, b) < 3) return lerpV(a, b, k.limbs);
    // On the floor at both ends: slide along it rather than dip through it.
    return a[1] > -12 && b[1] > -12 ? lerpV(a, b, k.limbs) : undefined;
  };
  const { angles: solved } = solveLimbs(angles, hip, {
    armTo: pa.anchor === "wrist" && pb.anchor === "wrist" ? undefined : end(pa.armTo, pb.armTo, A.wrist, B.wrist),
    arm2To: end(pa.arm2To, pb.arm2To, A.wrist2, B.wrist2),
    legTo: pa.anchor === "ankle" && pb.anchor === "ankle" ? undefined : end(pa.legTo, pb.legTo, A.ankle, B.ankle),
    leg2To: end(pa.leg2To, pb.leg2To, A.ankle2, B.ankle2),
  }, wide);
  // Hands and feet keep blending their own angles (they aren't part of the reach).
  return layout(solved, hip, wide);
}

/** Every joint position, for bounds and checks. */
export const jointsOf = (b: Body): Vec[] => [
  b.hip, b.chest, b.shoulder, b.head, b.elbow, b.wrist, b.handTip, b.elbow2, b.wrist2, b.handTip2,
  b.knee, b.ankle, b.toe, b.knee2, b.ankle2, b.toe2,
];
