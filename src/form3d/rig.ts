// A skeleton for the anatomy model, driven by the same stick figure that acts out every move.
//
// The model stands in an A pose, in metres, y up, facing +z; its right side is at x < 0.
// The stick figure is drawn from the side, in its own units, y down, with z toward the camera,
// facing +x (or, for a front view, with x across the body and facing the camera).
// Each bone maps the model's rest pose onto the figure's joints. Torso, arms and legs stretch
// along their length to the figure's proportions; head, hands and feet only scale.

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
  "spine", "chest", "neck", "head",
  ...([0, 1] as const).flatMap((s) => ["clav", "arm", "fore0", "fore1", "fore2", "fore3", "hand", "fing", "thigh", "shin", "foot"].map((b) => `${b}${s}`)),
] as const;
export type BoneName = (typeof BONES)[number];
const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;
const sided = (name: string, side: Side) => B[`${name}${side}` as BoneName];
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

/** Up to four bones and weights for every vertex, from its rest position. */
export function skinWeights(positions: Float32Array): { index: Uint16Array; weight: Float32Array } {
  const n = positions.length / 3;
  const index = new Uint16Array(n * 4);
  const weight = new Float32Array(n * 4);
  const w = new Float32Array(BONES.length);
  for (let i = 0; i < n; i++) {
    w.fill(0);
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const { side, q, arm, leg } = placeOf(x, y, z);
    const torso = 1 - arm - leg;
    if (torso > 0) {
      // Head on its neck, then the chest over the lower back.
      const head = smooth(-0.02, 0.022, y - 0.715 + 0.25 * z);
      const central = 1 - smooth(0.075, 0.13, -q[0]);
      const neck = (1 - head) * smooth(0.585, 0.64, y) * central;
      const body = 1 - head - neck;
      const upper = smooth(CHEST[1] - 0.075, CHEST[1] + 0.075, y);
      // The shoulder girdle slides with the shoulder blades.
      const gir = (1 - smooth(0.07, 0.17, len3(sub3(q, REST.s)))) * smooth(0.3, 0.42, y) * (1 - head);
      w[B.head] += torso * head;
      w[B.neck] += torso * neck;
      w[B.spine] += torso * body * (1 - upper);
      w[B.chest] += torso * body * upper * (1 - gir);
      w[sided("clav", side)] += torso * body * upper * gir;
    }
    if (arm > 0) {
      const e = dot3(sub3(q, REST.elbow), N_ELBOW);
      const upperArm = 1 - smooth(-0.03, 0.035, e);
      const wr = dot3(sub3(q, REST.wrist), N_WRIST);
      const hand = smooth(-0.012, 0.02, wr);
      const fore = 1 - upperArm - hand > 0 ? 1 - upperArm - hand : 0;
      // Near the shoulder the arm shares a little with the shoulder girdle.
      const root = smooth(0.05, -0.03, dot3(sub3(q, REST.s), U_ARM));
      w[sided("arm", side)] += arm * upperArm * (1 - 0.5 * root);
      w[sided("clav", side)] += arm * upperArm * 0.5 * root;
      if (fore > 0) {
        // The forearm twists a little more toward the wrist: four bones share the turn.
        const t = Math.min(1, Math.max(0, dot3(sub3(q, REST.elbow), U_FORE) / FORE_LEN)) * 3;
        for (let k = 0; k < 4; k++) w[sided(`fore${k}`, side)] += arm * fore * Math.max(0, 1 - Math.abs(t - k));
      }
      if (hand > 0) {
        const kn = dot3(sub3(q, KNUCKLE), U_HAND);
        // The thumb stays with the palm; the web between it and the fingers shares.
        const thumb = smooth(0.018, 0.036, dot3(sub3(q, REST.wrist), [0, 0, 1])) * (1 - smooth(0.04, 0.07, kn));
        const fing = smooth(-0.01, 0.014, kn) * (1 - thumb);
        w[sided("hand", side)] += arm * hand * (1 - fing);
        w[sided("fing", side)] += arm * hand * fing;
      }
    }
    if (leg > 0) {
      const k = dot3(sub3(q, REST.knee), N_KNEE);
      const thigh = 1 - smooth(-0.045, 0.04, k);
      const a = dot3(sub3(q, REST.ankle), N_ANKLE);
      const foot = smooth(-0.02, 0.022, a);
      const shin = Math.max(0, 1 - thigh - foot);
      w[sided("thigh", side)] += leg * thigh;
      w[sided("shin", side)] += leg * shin;
      w[sided("foot", side)] += leg * foot;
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

/** Bone matrix: rest frame (root, axis, ref) onto posed frame, stretched `along` the bone and scaled `across`. */
function boneMatrix(out: Matrix4, r0: Vector3, a0: Vector3, ref0: Vector3, r1: Vector3, a1: Vector3, ref1: Vector3, along: number, across: number) {
  const rest = basis(new Matrix4(), a0, ref0);
  const posed = basis(new Matrix4(), a1, ref1);
  const scale = new Matrix4().makeScale(along, across, across);
  out.makeTranslation(r1.x, r1.y, r1.z).multiply(posed).multiply(scale).multiply(rest.transpose()).multiply(new Matrix4().makeTranslation(-r0.x, -r0.y, -r0.z));
  return out;
}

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
  const breath = 1 + 0.018 * (opts.breath ?? 0);
  const chestM = boneMatrix(new Matrix4(), vec(CHEST), vec(REST.shoulder).sub(vec(CHEST)), restRight, chest, upDir, right, torsoAlong, S * breath);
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
    const hold = opts.hold?.[near ? 0 : 1] ?? "free";
    const grip = opts.grips?.[near ? 0 : 1];
    let wrist0 = P(j.w);
    if (!wide) wrist0 = wrist0.clone().addScaledVector(lateral, gh.clone().sub(s1).dot(lateral));
    const elbowPole = P(j.e).add(gh.clone().sub(s1));
    let handDir0 = P(j.t).sub(P(j.w));
    const arm = (wrist: Vector3) => {
      const elbow = reach(gh, wrist, elbowPole, LEN.upperArm, LEN.foreArm);
      const foreAxis = wrist.clone().sub(elbow);
      const foreRef = plane(ang.fa, ang.spA);
      const foreRest = restW.clone().sub(restE);
      // Hand direction; from the front, a hand bent at the wrist turns toward the camera.
      let handDir = handDir0.lengthSq() < 1e-6 ? foreAxis.clone() : handDir0.clone();
      handDir.normalize();
      const s = side === 0 ? -1 : 1;
      let thumbWant: Vector3 | undefined;
      if (grip?.push) {
        // Fingers out over the bar and a little down; palm on top of it; thumb along it.
        handDir = out3.clone().multiplyScalar(0.92).add(new Vector3(0, -0.4, 0)).normalize();
        const palmDown = new Vector3(0, -1, 0).addScaledVector(handDir, handDir.y).normalize();
        thumbWant = palmDown.clone().cross(handDir).multiplyScalar(s).normalize();
      } else if (hold === "flat" && !wide) {
        // A hand flat on the floor turns its fingers out a little, as real hands do.
        handDir.addScaledVector(out3, 0.24).normalize();
      } else if (wide) {
        const fu = foreAxis.clone().normalize();
        const along = handDir.dot(fu);
        const bend = Math.sqrt(Math.max(0, 1 - along ** 2));
        // Upside down on the floor (a handstand from the front), the fingers point behind the
        // body and turn out a little. Any other bent hand turns toward the camera.
        const overhead = wrist.clone().sub(gh).normalize().dot(upDir) > 0.3;
        if (hold === "flat" && overhead) {
          const outward = handDir.clone().addScaledVector(fu, -along);
          if (outward.lengthSq() > 1e-6) outward.normalize();
          handDir = fu.multiplyScalar(Math.max(0, along)).addScaledVector(fwd, -0.9 * bend).addScaledVector(outward, 0.42 * bend).normalize();
        } else {
          handDir = fu.multiplyScalar(Math.max(0, along)).addScaledVector(fwd, bend).normalize();
        }
      }
      if (hold === "flat") {
        // Flat on the floor means flat: fingers level, palm straight down.
        const level = handDir.clone().setY(0);
        if (level.lengthSq() > 0.05) {
          handDir = level.normalize();
          thumbWant = new Vector3(0, -1, 0).cross(handDir).multiplyScalar(s).normalize();
        }
      }
      // Thumb: with no twist it points where the forearm carries it; holding on, it turns inward.
      const foreBase = basis(new Matrix4(), foreAxis, foreRef).multiply(basis(new Matrix4(), foreRest, restPlane).transpose());
      const thumbFree = restFwd.clone().transformDirection(foreBase);
      const fa = foreAxis.clone().normalize();
      const proj = (v: Vector3) => v.clone().addScaledVector(fa, -v.dot(fa)).normalize();
      const t0 = proj(thumbFree);
      const t1 = proj(thumbWant ?? out3.clone().negate());
      let twist = Math.atan2(new Vector3().crossVectors(t0, t1).dot(fa), t0.dot(t1));
      if (!Number.isFinite(twist)) twist = 0;
      twist *= grip?.neutral ? 0 : hold === "free" ? 0.35 : 1;
      const thumb = thumbWant ?? thumbFree.clone().applyAxisAngle(fa, twist);
      const handM = boneMatrix(new Matrix4(), restW, restT.clone().sub(restW), restFwd, wrist, handDir, thumb, S * HAND_K, S * HAND_K);
      const thumbN = thumb.clone().addScaledVector(handDir, -thumb.dot(handDir)).normalize();
      const palm = new Vector3().crossVectors(handDir, thumbN).multiplyScalar(s);
      return { elbow, foreAxis, foreRef, foreRest, fa, twist, handM, handDir, thumbN, palm };
    };
    let r = arm(wrist0);
    if (grip?.at) {
      // Slide the hand so what it holds sits against the palm, just behind the knuckles.
      const gp = mir(GRIP_AT, side).applyMatrix4(r.handM).addScaledVector(r.palm, grip.r + PALM_SKIN);
      const off = grip.at.clone().sub(gp);
      off.addScaledVector(grip.axis, -off.dot(grip.axis));
      if (off.length() < 14) r = arm(wrist0.clone().add(off));
    }
    const { elbow, foreAxis, foreRef, foreRest, fa, twist, handM, handDir, thumbN, palm } = r;
    put(sided("arm", side), boneMatrix(M, restS, restE.clone().sub(restS), restPlane, gh, elbow.clone().sub(gh), plane(ang.ua, ang.spA), LEN.upperArm / restE.distanceTo(restS), S));
    const foreAlong = LEN.foreArm / restW.distanceTo(restE);
    for (let k = 0; k < 4; k++) {
      const q = new Quaternion().setFromAxisAngle(fa, (twist * k) / 3);
      put(sided(`fore${k}`, side), boneMatrix(M, restE, foreRest, restPlane, elbow, foreAxis, foreRef.clone().applyQuaternion(q), foreAlong, S));
    }
    put(sided("hand", side), handM);
    if (opts.hands) opts.hands[near ? 0 : 1] = { at: mir(GRIP_AT, side).applyMatrix4(handM).addScaledVector(palm, PALM_SKIN), palm, dir: handDir.clone() };
    // Fingers curl toward the palm round whatever they hold.
    const curl = ((hold === "grip" ? (grip?.curl ?? 100) : hold === "flat" ? 4 : 24) * Math.PI) / 180;
    const fingDir = handDir.clone().multiplyScalar(Math.cos(curl)).addScaledVector(palm, Math.sin(curl));
    const knuckle = mir(KNUCKLE, side).applyMatrix4(handM);
    put(sided("fing", side), boneMatrix(M, mir(KNUCKLE, side), restT.clone().sub(restW), restFwd, knuckle, fingDir, thumbN, S * HAND_K, S * HAND_K));

    // Leg.
    const hipJ = P(j.h), knee = P(j.k), ankle = P(j.an);
    const restH = mir(REST.h, side), restK = mir(REST.knee, side), restA = mir(REST.ankle, side), restToe = mir(REST.toe, side);
    put(sided("thigh", side), boneMatrix(M, restH, restK.clone().sub(restH), restPlane, hipJ, knee.clone().sub(hipJ), plane(ang.th, ang.spL), LEN.thigh / restK.distanceTo(restH), S));
    put(sided("shin", side), boneMatrix(M, restK, restA.clone().sub(restK), restPlane, knee, ankle.clone().sub(knee), plane(ang.sh, ang.spL), LEN.shin / restA.distanceTo(restK), S));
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
