// Where each worked muscle is on the model, and the body's colouring: muscle red, pale tendons,
// darker in the grooves between muscles. All measured on the model's rest pose (metres, y up,
// facing +z, right side at x < 0), mirrored for the left.
import { MUSCLE_INFO, type Muscle } from "../form/muscles";
import { placeOf } from "./rig";

export const MUSCLES = Object.keys(MUSCLE_INFO) as Muscle[];
export const NO_MUSCLE = 255;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 1 inside [a, b], easing out over `soft` either side. */
const band = (a: number, b: number, x: number, soft = 0.012) => smooth(a - soft, a + soft, x) * (1 - smooth(b - soft, b + soft, x));

type V3 = [number, number, number];
const GH: V3 = [-0.205, 0.535, -0.05];
const ELBOW: V3 = [-0.37, 0.28, -0.045];
const WRIST: V3 = [-0.49, 0.047, 0.03];
const HIP: V3 = [-0.095, -0.04, -0.005];
const KNEE: V3 = [-0.142, -0.43, -0.02];
const ANKLE: V3 = [-0.19, -0.855, -0.05];

/** Position along a limb bone (0 at `a`, 1 at `b`) and which way round it the point is: 0 front, 90 outside, 180 back. */
function limb(q: V3, a: V3, b: V3) {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = Math.hypot(...d);
  const u: V3 = [d[0] / L, d[1] / L, d[2] / L];
  const r: V3 = [q[0] - a[0], q[1] - a[1], q[2] - a[2]];
  const t = r[0] * u[0] + r[1] * u[1] + r[2] * u[2];
  const p: V3 = [r[0] - t * u[0], r[1] - t * u[1], r[2] - t * u[2]];
  // Front: +z with the limb's own line taken out; outside: away from the body (-x).
  const f: V3 = [-u[0] * u[2], -u[1] * u[2], 1 - u[2] * u[2]];
  const fl = Math.hypot(...f);
  const fn: V3 = [f[0] / fl, f[1] / fl, f[2] / fl];
  const o: V3 = [u[1] * fn[2] - u[2] * fn[1], u[2] * fn[0] - u[0] * fn[2], u[0] * fn[1] - u[1] * fn[0]];
  // o is u x front; make it point outward (-x).
  const sgn = o[0] > 0 ? -1 : 1;
  const pf = p[0] * fn[0] + p[1] * fn[1] + p[2] * fn[2];
  const po = sgn * (p[0] * o[0] + p[1] * o[1] + p[2] * o[2]);
  const around = (Math.atan2(po, pf) * 180) / Math.PI; // -180..180, 0 front, 90 outside
  return { t: t / L, around, r: Math.hypot(pf, po) };
}
/** How near an angle is to a range (degrees), wrapping round. */
const arc = (x: number, from: number, to: number, soft = 18) => {
  const mid = (from + to) / 2;
  const half = (to - from) / 2;
  let d = Math.abs(((x - mid + 540) % 360) - 180);
  d -= half;
  return 1 - smooth(-soft, soft, d);
};

export interface Zone {
  muscle: number;
  amount: number;
  /** 0 muscle, 1 tendon. */
  tendon: number;
}

/** The muscle (and how surely) and tendon at a rest-pose point. */
export function zoneOf(x: number, y: number, z: number): Zone {
  const { q, arm, leg } = placeOf(x, y, z);
  const ax = -q[0]; // distance out from the middle
  const cands: [Muscle, number][] = [];
  let tendon = 0;
  const add = (m: Muscle, w: number) => w > 0.02 && cands.push([m, w]);
  const torso = 1 - arm - leg;

  if (torso > 0.05 && y < 0.72) {
    const front = smooth(-0.01, 0.04, z - torsoMidZ(y));
    const back = 1 - front;
    // Chest: the two fans below the collarbones; the lower edge rises toward the armpit.
    const pecLow = 0.375 + 0.42 * Math.max(0, ax - 0.06);
    add("chest", torso * front * band(pecLow, 0.6, y, 0.015) * band(0.006, 0.215, ax, 0.012) * smooth(0.0, 0.05, z));
    // Stomach: the six-pack, from the ribs to the hips.
    add("core", torso * front * band(-0.12, 0.37 - 0.3 * Math.max(0, ax - 0.03), y, 0.015) * (1 - smooth(0.07, 0.095, ax)));
    // Sides of the waist.
    add("obliques", torso * band(-0.05, 0.33, y, 0.03) * band(0.085, 0.3, ax, 0.012) * smooth(-0.08, -0.03, z) * (1 - smooth(0.33, 0.4, y + 0.6 * Math.max(0, ax - 0.1))));
    // Side ribs, under the armpit.
    add("serratus", torso * band(0.27, 0.45, y, 0.02) * band(0.125, 0.3, ax, 0.01) * band(-0.06, 0.085, z, 0.015) * (1 - smooth(0.36, 0.42, y + 0.5 * Math.max(0, 0.15 - ax))));
    // Lats: the wide wings down the back.
    const latIn = 0.03 + 0.5 * Math.max(0, y - 0.15);
    add("lats", torso * back * band(0.06, 0.47, y, 0.025) * band(latIn, 0.3, ax, 0.015) * (1 - smooth(0.44, 0.5, y + 0.4 * Math.max(0, 0.12 - ax))));
    // Traps and the upper back: neck to mid-back, out over the shoulder blades and the shoulder tops.
    const trapOut = Math.min(0.175, 0.04 + 0.6 * Math.max(0, y - 0.3));
    add("traps", torso * band(0.3, 0.7, y, 0.02) * (1 - smooth(trapOut - 0.01, trapOut + 0.01, ax)) * (back + front * smooth(0.6, 0.63, y) * smooth(0.045, 0.07, ax)));
    // Lower back: either side of the spine, above the hips.
    add("lowerBack", torso * back * band(-0.04, 0.24, y, 0.02) * (1 - smooth(0.065, 0.085, ax)));
    // Glutes.
    add("glutes", torso * back * band(-0.21, 0.05, y, 0.02) * band(0.008, 0.2, ax, 0.012) * smooth(-0.04, -0.06, z - torsoMidZ(y)));
    // Pale sheets: down the middle of the stomach, the diamond at the base of the neck, the low back.
    tendon = Math.max(tendon, front * (1 - smooth(0.004, 0.008, ax)) * band(-0.1, 0.37, y));
    tendon = Math.max(tendon, back * band(0.52, 0.63, y) * (1 - smooth(0.018, 0.032, ax)) * 0.8);
    tendon = Math.max(tendon, back * band(0.0, 0.13, y, 0.02) * (1 - smooth(0.02 + 0.3 * Math.max(0, 0.13 - y), 0.035 + 0.3 * Math.max(0, 0.13 - y), ax)) * 0.55);
  }
  // Shoulder caps: front, side and back of the deltoid.
  {
    const d = Math.hypot(q[0] - GH[0], (q[1] - GH[1]) * 0.9, q[2] - GH[2]);
    const cap = (1 - smooth(0.085, 0.105, d)) * smooth(0.37, 0.42, y) * smooth(0.165, 0.19, ax);
    const rel = q[2] - GH[2];
    add("frontDelts", cap * smooth(0.008, 0.035, rel));
    add("rearDelts", cap * (1 - smooth(-0.045, -0.015, rel)));
    add("sideDelts", cap * band(-0.03, 0.02, rel, 0.012));
  }
  if (arm > 0.05) {
    const u = limb(q, GH, ELBOW);
    if (u.t > 0.25 && u.t < 1.02) {
      const len = band(0.3, 0.95, u.t, 0.06);
      add("biceps", arm * len * arc(u.around, -50, 45));
      add("triceps", arm * len * arc(u.around, 120, 250));
    }
    const f = limb(q, ELBOW, WRIST);
    if (f.t > -0.05) {
      add("forearms", arm * smooth(-0.05, 0.05, f.t) * (1 - smooth(1.12, 1.25, f.t)));
      // Wrist tendons and the point of the elbow.
      tendon = Math.max(tendon, band(0.8, 1.08, f.t, 0.06) * 0.55, f.t > 1.05 ? 0.3 : 0);
      if (Math.abs(f.t) < 0.07 && Math.abs(f.around) > 140) tendon = Math.max(tendon, 0.7);
    }
  }
  if (leg > 0.05) {
    const th = limb(q, HIP, KNEE);
    add("hipFlexors", leg * band(-0.25, 0.3, th.t, 0.08) * arc(th.around, -60, 55) * smooth(-0.15, -0.05, -y - 0.05) );
    add("quads", leg * band(0.15, 1.02, th.t, 0.07) * arc(th.around, -75, 95));
    add("hamstrings", leg * band(0.3, 0.98, th.t, 0.07) * arc(th.around, 125, 235));
    // Kneecap and its tendon; the band down the outside of the thigh.
    if (th.t > 0.9 && th.t < 1.25) tendon = Math.max(tendon, arc(th.around, -32, 32, 12) * band(0.92, 1.22, th.t, 0.03));
    tendon = Math.max(tendon, arc(th.around, 82, 100, 10) * band(0.25, 0.95, th.t, 0.06) * 0.75);
    const sh = limb(q, KNEE, ANKLE);
    add("calves", leg * band(0.04, 0.8, sh.t, 0.08) * arc(sh.around, 120, 245));
    // Heel cord, the front of the ankle and the top of the foot, the shin bone.
    tendon = Math.max(tendon, arc(sh.around, 150, 210, 14) * band(0.72, 1.06, sh.t, 0.05));
    tendon = Math.max(tendon, arc(sh.around, -40, 40, 14) * band(0.86, 1.3, sh.t, 0.05) * 0.8);
    tendon = Math.max(tendon, arc(sh.around, -14, 6, 7) * band(0.1, 0.8, sh.t, 0.06) * 0.6);
  }
  let best: [Muscle, number] | undefined;
  for (const c of cands) if (!best || c[1] > best[1]) best = c;
  return { muscle: best ? MUSCLES.indexOf(best[0]) : NO_MUSCLE, amount: best ? Math.min(1, best[1]) : 0, tendon: Math.min(1, tendon) };
}

/** Front-to-back middle of the torso at a height, so "front" and "back" split it fairly. */
function torsoMidZ(y: number) {
  if (y < 0.1) return -0.015;
  if (y < 0.35) return 0.02;
  if (y < 0.6) return -0.02;
  return -0.01;
}

export interface Colouring {
  muscle: Float32Array;
  amount: Float32Array;
  color: Float32Array;
}

// Linear colour (the renderer turns it back to screen colour): a deep muscle red and a bone-white tendon.
const RED: V3 = [0.36, 0.016, 0.03];
const TENDON: V3 = [0.72, 0.66, 0.62];

/** Muscle ids, how surely, and a base colour for every vertex, darkened in grooves. */
export function colourBody(positions: Float32Array, index: ArrayLike<number>, normals: Float32Array): Colouring {
  const n = positions.length / 3;
  const muscle = new Float32Array(n);
  const amount = new Float32Array(n);
  const tendon = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const z = zoneOf(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    muscle[i] = z.muscle;
    amount[i] = z.amount;
    tendon[i] = z.tendon;
  }
  // Grooves: how far a vertex's neighbours rise above its own surface.
  const cav = new Float32Array(n);
  const cnt = new Float32Array(n);
  const edge = (a: number, b: number) => {
    const dx = positions[b * 3] - positions[a * 3], dy = positions[b * 3 + 1] - positions[a * 3 + 1], dz = positions[b * 3 + 2] - positions[a * 3 + 2];
    const l = Math.hypot(dx, dy, dz) || 1;
    cav[a] += (normals[a * 3] * dx + normals[a * 3 + 1] * dy + normals[a * 3 + 2] * dz) / l;
    cnt[a]++;
  };
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    edge(a, b); edge(b, a); edge(b, c); edge(c, b); edge(c, a); edge(a, c);
  }
  for (let i = 0; i < n; i++) cav[i] = cnt[i] ? cav[i] / cnt[i] : 0;
  // Soften over the neighbours twice so the grooves read as shading, not noise.
  for (let pass = 0; pass < 2; pass++) {
    const sum = new Float32Array(n);
    const k = new Float32Array(n);
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t], b = index[t + 1], c = index[t + 2];
      sum[a] += cav[b] + cav[c]; k[a] += 2;
      sum[b] += cav[a] + cav[c]; k[b] += 2;
      sum[c] += cav[a] + cav[b]; k[c] += 2;
    }
    for (let i = 0; i < n; i++) cav[i] = (cav[i] + sum[i]) / (1 + k[i]);
  }
  const color = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const g = cav[i];
    const dark = 1 - 0.62 * smooth(0.0, 0.22, g);
    const lift = 1 + 0.22 * smooth(0.0, 0.2, -g);
    const k = dark * lift;
    const t = tendon[i];
    for (let c = 0; c < 3; c++) color[i * 3 + c] = (RED[c] * (1 - t) + TENDON[c] * t) * k;
  }
  return { muscle, amount, color };
}
