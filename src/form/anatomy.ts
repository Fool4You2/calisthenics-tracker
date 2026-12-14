// The figure's flesh: a body with muscle shapes on it, built in 3D around the skeleton and
// seen through the camera. Pure geometry: returns SVG path strings, no drawing.
//
// Each body part is an oval tube along a bone. Its radius changes along the length and differs
// front, back and sideways, so chests, lats, biceps, quads and calves bulge where they should.
// A point on a tube is found by `t` (0 = start joint, 1 = end joint) and an angle `phi` around
// it: 0 = the part's front (chest, biceps, quads, palm, top of the foot), 90 = its outer side,
// 180 = its back. Only the side of each shape facing the camera is drawn, so turning the camera
// shows the right muscles.
//
// Muscles come in their real parts (three shoulder heads, a six-pack, two calf heads...), each
// with a comic-style ink stroke along its shadow side. Bony landmarks (collarbones, kneecaps,
// spine, shoulder blades) are ink strokes only. Shorts cover the hips.
import type { Muscle } from "./muscles";
import { camera, dir, LEN, project, type Angles, type Body, type Joint, type Projected, type Root, type Vec } from "./skeleton";

type P = Joint | Root;
type Cam = ReturnType<typeof camera>;
export type Kind = "torso" | "neck" | "ua" | "fa" | "hand" | "palm" | "finger" | "thumb" | "th" | "sh" | "foot";
type Prof = (t: number) => number;

const bump = (t: number, c: number, w: number) => Math.exp(-(((t - c) / w) ** 2));

/** Half-widths: [front, back, sideways]. */
const SHAPE: Record<Kind, [Prof, Prof, Prof]> = {
  torso: [
    (t) => 10 - 1.8 * bump(t, 0.36, 0.22) + 3.4 * bump(t, 0.8, 0.17),
    (t) => 10.4 - 1.2 * bump(t, 0.3, 0.2) + 2.6 * bump(t, 0.74, 0.2),
    (t) => 13.5 - 2.6 * bump(t, 0.35, 0.22) + 6 * bump(t, 0.86, 0.22),
  ],
  neck: [() => 4.7, () => 5.4, () => 5.4],
  ua: [
    (t) => 4 + 1.8 * bump(t, 0.6, 0.2) + 2.3 * bump(t, 0.03, 0.14),
    (t) => 4 + 2 * bump(t, 0.42, 0.25) + 2.3 * bump(t, 0.03, 0.14),
    (t) => 4.2 + 0.9 * bump(t, 0.5, 0.3) + 2.6 * bump(t, 0.05, 0.16),
  ],
  fa: [
    (t) => 3.1 + 1.6 * bump(t, 0.22, 0.24) - 0.6 * t,
    (t) => 3 + 1.3 * bump(t, 0.22, 0.24) - 0.5 * t,
    (t) => 3.4 + 1.8 * bump(t, 0.18, 0.22) - 0.9 * t,
  ],
  hand: [(t) => 2.1 - 0.7 * t + 0.25 * bump(t, 0.5, 0.15), (t) => 1.9 - 0.6 * t, (t) => 4 + 0.5 * bump(t, 0.4, 0.3) - 1.1 * t],
  thumb: [(t) => 1.7 - 0.4 * t, (t) => 1.6 - 0.4 * t, (t) => 1.7 - 0.4 * t],
  // A hand closed round a bar: the palm, then the four fingers together, curled.
  palm: [(t) => 2.2 - 0.2 * t, (t) => 2 - 0.2 * t, (t) => 4 + 0.3 * t],
  finger: [(t) => 1.75 - 0.4 * t, (t) => 1.6 - 0.35 * t, (t) => 4.1 - 0.6 * t],
  th: [
    (t) => 6.4 - 1.8 * t + 2.1 * bump(t, 0.45, 0.25),
    (t) => 6.4 - 1.8 * t + 3.2 * bump(t, 0.04, 0.15) + 1.4 * bump(t, 0.45, 0.25),
    (t) => 6.8 - 2.2 * t + 1.6 * bump(t, 0.3, 0.3),
  ],
  sh: [
    (t) => 3.6 - 0.9 * t,
    (t) => 3.4 - 0.9 * t + 2.7 * bump(t, 0.3, 0.18),
    (t) => 3.7 - 1.1 * t + 1.2 * bump(t, 0.3, 0.2),
  ],
  foot: [(t) => 3 - 1.5 * t, (t) => 2.1 - 0.7 * t, (t) => 3.3 + 1.2 * bump(t, 0.75, 0.3) - 0.7 * t],
};

/** Round joints that smooth where parts meet. */
const JOINT_R: Partial<Record<P, number>> = {
  hip: 8.6, shoulder: 8.4, s1: 6, s2: 6, elbow: 3.6, elbow2: 3.6, wrist: 2.4, wrist2: 2.4,
  h1: 7, h2: 7, knee: 4.3, knee2: 4.3, ankle: 2.9, ankle2: 2.9,
};

export interface RegionDef {
  /** The muscle this shape lights up for; none for a landmark (bone, joint) drawn in ink only. */
  muscle?: Muscle;
  kind: Kind;
  t: [number, number];
  /** Angles around the part, in degrees: 0 front, 90 outer side, 180 back (may run past 180). */
  phi: [number, number];
  /** How rounded the ends are: 0.6 a lens (default), small values a block. */
  round?: number;
  /** Where the shape is fullest along its length: below 1 nearer the start, above 1 nearer the end. */
  skew?: number;
  /** "line": a single ink line (constant t across, or constant phi along). "outline": the whole edge in ink. */
  ink?: "line" | "outline" | "slant";
  /** Moves with the shoulder blades: a blade itself, or the muscle between the two. */
  scap?: "blade" | "between";
}

/** Slide a shoulder-blade shape round the ribs and up or down to match the pose. */
function withScap(r: RegionDef, a: Angles): RegionDef {
  if (!r.scap) return r;
  const out = 24 * a.pro; // forward: blades slide away from the spine, round the ribs
  const dt = 0.05 * a.up;
  const t: [number, number] = [r.t[0] + dt, r.t[1] + dt];
  if (r.scap === "between") return { ...r, t, phi: [r.phi[0] - Math.max(0, out) * 0.6, r.phi[1] + Math.max(0, out) * 0.6] };
  const sgn = r.phi[0] >= 0 ? 1 : -1;
  return { ...r, t, phi: [r.phi[0] - sgn * out, r.phi[1] - sgn * out] };
}

const pair = (r: RegionDef): RegionDef[] => [r, { ...r, phi: [-r.phi[1], -r.phi[0]] }];
const ABS_ROWS: [number, number][] = [[0.45, 0.57], [0.32, 0.43], [0.19, 0.3]];

const REGIONS: RegionDef[] = [
  // Torso, front.
  ...pair({ muscle: "chest", kind: "torso", t: [0.66, 0.96], phi: [4, 80], round: 0.45, skew: 1.3 }),
  ...ABS_ROWS.flatMap((t) => pair({ muscle: "core", kind: "torso", t, phi: [3, 36], round: 0.22, ink: "outline" })),
  { muscle: "core", kind: "torso", t: [0.04, 0.17], phi: [-30, 30], round: 0.4, ink: "outline" },
  ...pair({ muscle: "obliques", kind: "torso", t: [0.08, 0.5], phi: [42, 98], skew: 0.8 }),
  ...[[0.57, 0.62], [0.64, 0.69], [0.71, 0.76]].flatMap((t) => pair({ muscle: "serratus", kind: "torso", t: t as [number, number], phi: [56, 86], round: 0.5, ink: "slant" })),
  ...pair({ kind: "torso", t: [0.975, 0.975], phi: [10, 78], ink: "line" }), // collarbones
  { kind: "torso", t: [0.27, 0.29], phi: [-4, 4], ink: "outline" }, // navel
  // Torso, back.
  // The lats wrap round the side of the ribs: from the front they show as "wings" under the arms.
  ...pair({ muscle: "lats", kind: "torso", t: [0.42, 0.92], phi: [72, 166], skew: 1.3 }),
  { muscle: "traps", kind: "torso", t: [0.82, 1.04], phi: [128, 232], round: 0.5 }, // upper traps
  { muscle: "traps", kind: "torso", t: [0.6, 0.86], phi: [160, 200], round: 0.4, scap: "between" }, // between the shoulder blades
  ...pair({ muscle: "lowerBack", kind: "torso", t: [0.05, 0.42], phi: [150, 177], round: 0.4 }),
  ...pair({ kind: "torso", t: [0.62, 0.9], phi: [120, 160], round: 0.5, scap: "blade" }), // shoulder blades: just the inner edge shows
  { kind: "torso", t: [0.06, 0.96], phi: [180, 180], ink: "line" }, // spine
  // Neck: traps running up the back of it.
  // Upper traps slope from the neck to the shoulders, so they show from the front too.
  { muscle: "traps", kind: "neck", t: [-0.05, 0.6], phi: [78, 282], skew: 0.7 },
  ...pair({ kind: "neck", t: [0.05, 0.9], phi: [40, 40], ink: "line" }),
  // Upper arm.
  { muscle: "frontDelts", kind: "ua", t: [-0.1, 0.4], phi: [-40, 45], skew: 0.8 },
  { muscle: "sideDelts", kind: "ua", t: [-0.12, 0.42], phi: [45, 125], skew: 0.8 },
  { muscle: "rearDelts", kind: "ua", t: [-0.1, 0.38], phi: [125, 205], skew: 0.8 },
  { muscle: "biceps", kind: "ua", t: [0.32, 0.92], phi: [-52, 42], skew: 1.15 },
  { muscle: "triceps", kind: "ua", t: [0.16, 0.72], phi: [108, 172] },
  { muscle: "triceps", kind: "ua", t: [0.22, 0.86], phi: [172, 245] },
  // Forearm.
  { kind: "fa", t: [-0.08, 0.06], phi: [160, 200], ink: "outline" }, // elbow point
  { muscle: "forearms", kind: "fa", t: [0.02, 0.7], phi: [-95, 25], skew: 0.7 },
  { muscle: "forearms", kind: "fa", t: [-0.05, 0.55], phi: [25, 100], skew: 0.7 },
  { muscle: "forearms", kind: "fa", t: [0.04, 0.65], phi: [100, 255], skew: 0.7 },
  // Hand: knuckle and finger lines on both faces.
  ...[-28, 0, 28, 152, 180, 208].map((p): RegionDef => ({ kind: "hand", t: [0.55, 0.98], phi: [p, p], ink: "line" })),
  // Thigh.
  { muscle: "glutes", kind: "th", t: [-0.12, 0.08], phi: [55, 110], round: 0.5 },
  { muscle: "glutes", kind: "th", t: [-0.1, 0.27], phi: [100, 265], round: 0.45 },
  { muscle: "hipFlexors", kind: "th", t: [-0.04, 0.28], phi: [-55, 40], skew: 0.8 },
  { muscle: "quads", kind: "th", t: [0.22, 0.88], phi: [-28, 30] },
  { muscle: "quads", kind: "th", t: [0.16, 0.86], phi: [30, 112] },
  { muscle: "quads", kind: "th", t: [0.56, 0.96], phi: [-82, -24], round: 0.45, skew: 1.6 },
  { muscle: "hamstrings", kind: "th", t: [0.26, 0.9], phi: [112, 180] },
  { muscle: "hamstrings", kind: "th", t: [0.3, 0.9], phi: [180, 248] },
  // Lower leg.
  { kind: "sh", t: [-0.12, 0.1], phi: [-38, 38], round: 0.5, ink: "outline" }, // kneecap
  { kind: "sh", t: [0.12, 0.88], phi: [4, 4], ink: "line" }, // shin bone
  { muscle: "calves", kind: "sh", t: [0.42, 0.76], phi: [92, 268], round: 0.7 },
  { muscle: "calves", kind: "sh", t: [0.03, 0.5], phi: [95, 182], skew: 0.85 },
  { muscle: "calves", kind: "sh", t: [0.02, 0.56], phi: [178, 265], skew: 0.85 },
  { kind: "sh", t: [0.9, 0.98], phi: [72, 108], ink: "outline" }, // ankle bone
  // Foot: toe lines on top.
  ...[-38, -14, 14, 38].map((p): RegionDef => ({ kind: "foot", t: [0.8, 0.99], phi: [p, p], ink: "line" })),
];

/** Every muscle has a shape somewhere on the body (whether it shows depends on the angle). */
export const regionsFor = (_wide = false) => REGIONS.filter((r) => r.muscle);

interface PartDef {
  kind: Kind;
  a: P;
  b: P;
  /** The part's side-view angle, to tell its front from its back. */
  angle: (A: Angles) => number;
  /** Which way is "front" relative to the angle: +90 for the torso, -90 for limbs. */
  turn: number;
}

const arm = (s: P, e: P, w: P, tip: P, ua: keyof Angles, fa: keyof Angles, hand: keyof Angles): PartDef[] => [
  { kind: "ua", a: s, b: e, angle: (A) => A[ua], turn: -90 },
  { kind: "fa", a: e, b: w, angle: (A) => A[fa], turn: -90 },
  { kind: "hand", a: w, b: tip, angle: (A) => A[hand], turn: -90 },
];
const leg = (h: P, k: P, an: P, toe: P, th: keyof Angles, sh: keyof Angles, foot: keyof Angles): PartDef[] => [
  { kind: "th", a: h, b: k, angle: (A) => A[th], turn: -90 },
  { kind: "sh", a: k, b: an, angle: (A) => A[sh], turn: -90 },
  { kind: "foot", a: an, b: toe, angle: (A) => A[foot], turn: 90 },
];

const GROUPS: { key: string; group: "torso" | "arm" | "leg"; parts: PartDef[]; joints: P[] }[] = [
  {
    key: "torso", group: "torso", joints: ["hip", "shoulder"],
    parts: [
      { kind: "torso", a: "hip", b: "shoulder", angle: (A) => A.torso, turn: 90 },
      { kind: "neck", a: "shoulder", b: "head", angle: (A) => A.head, turn: 90 },
    ],
  },
  { key: "arm", group: "arm", parts: arm("s1", "elbow", "wrist", "handTip", "ua", "fa", "hand"), joints: ["s1", "elbow", "wrist"] },
  { key: "arm2", group: "arm", parts: arm("s2", "elbow2", "wrist2", "handTip2", "ua2", "fa2", "hand2"), joints: ["s2", "elbow2", "wrist2"] },
  { key: "leg", group: "leg", parts: leg("h1", "knee", "ankle", "toe", "th", "sh", "foot"), joints: ["h1", "knee", "ankle"] },
  { key: "leg2", group: "leg", parts: leg("h2", "knee2", "ankle2", "toe2", "th2", "sh2", "foot2"), joints: ["h2", "knee2", "ankle2"] },
];

/** Shorts: where they sit on the torso and thighs. */
const SHORTS: Partial<Record<Kind, [number, number]>> = { torso: [-0.06, 0.13], th: [-0.14, 0.34] };

export interface Region {
  /** Undefined for a landmark. */
  muscle?: Muscle;
  /** The closed shape (empty for a line). */
  d: string;
  /** Fibre lines inside the shape, for when it is lit. */
  lines: string[];
  /** Ink strokes for when it is not lit: its shadow-side edge, or its outline. */
  ink: string[];
}

export interface Group {
  key: string;
  depth: number;
  /** Seen from the side and behind the body: drawn dimmer. */
  far: boolean;
  /** Closed outlines that together make this group's silhouette. */
  shapes: string[];
  regions: Region[];
  /** Shorts over the hips and thighs, with a hem line. */
  shorts: string[];
  hem: string[];
  /** The side of each part turned away from the light. */
  shade: string[];
  /** The bit of each part catching the light. */
  shine: string[];
}

export interface Anatomy {
  P: Projected;
  groups: Group[];
}

const f1 = (n: number) => (Math.round(n * 10) / 10).toString();
const pathOf = (pts: Vec[], close = true) => `M${pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join("L")}${close ? "Z" : ""}`;
/** The outline round two circles and the space between them (their convex hull). */
function hull2(c1: Vec, r1: number, c2: Vec, r2: number): string {
  const dx = c2[0] - c1[0];
  const dy = c2[1] - c1[1];
  const d = Math.hypot(dx, dy);
  if (d <= Math.abs(r1 - r2) + 0.01) return r1 >= r2 ? circle(c1, r1) : circle(c2, r2);
  const a = Math.atan2(dy, dx);
  const th = Math.acos((r1 - r2) / d);
  const pts: Vec[] = [];
  const arc = (c: Vec, r: number, from: number, to: number) => {
    for (let i = 0; i <= 10; i++) {
      const t = from + ((to - from) * i) / 10;
      pts.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]);
    }
  };
  arc(c1, r1, a + th, a + 2 * Math.PI - th);
  arc(c2, r2, a - th, a + th);
  return pathOf(pts);
}
const circle = (c: Vec, r: number) => `M${f1(c[0] - r)} ${f1(c[1])}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0Z`;
const N = 14;
const RAD = Math.PI / 180;

type V3 = [number, number, number];
const add3 = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a: V3) => Math.sqrt(dot3(a, a));
const norm3 = (a: V3): V3 => {
  const l = len3(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const LIGHT: V3 = norm3([-0.4, -0.7, 0.6]);

interface Surf {
  /** Screen offset across the part, and along it. */
  off: number;
  along: number;
  /** Above 0: this bit faces the camera. */
  facing: number;
  /** -1 in full shadow to 1 in full light. */
  lit: number;
}
type Tube = ReturnType<typeof tube>;

/** One part as a tube on screen, from 3D end points and a hint of which way its front faces. */
function tube(cam: Cam, A3: V3, B3: V3, front: V3, kind: Kind, wide: boolean, via?: { p: V3; t: number }, shape = SHAPE[kind]) {
  // The middle line: straight, or a smooth curve through `via` (the spine bending at the ribs).
  let ctrl: V3 | undefined;
  if (via) {
    const k = via.t;
    const a = (1 - k) ** 2;
    const c = k * k;
    const m = 2 * k * (1 - k);
    ctrl = [0, 1, 2].map((i) => (via.p[i] - a * A3[i] - c * B3[i]) / m) as V3;
  }
  const path = (t: number): V3 =>
    ctrl
      ? ([0, 1, 2].map((i) => (1 - t) ** 2 * A3[i] + 2 * t * (1 - t) * ctrl![i] + t * t * B3[i]) as V3)
      : ([0, 1, 2].map((i) => A3[i] + (B3[i] - A3[i]) * t) as V3);
  const straight = sub3(B3, A3);
  // A part with no length (it shouldn't happen) runs at right angles to its front.
  const u0: V3 = len3(straight) < 0.01 ? norm3([front[1], -front[0], 0]) : norm3(straight);

  const frames = new Map<number, ReturnType<typeof frameAt>>();
  function frameAt(t: number) {
    let u = ctrl ? sub3(path(Math.min(1, t + 0.01)), path(Math.max(0, t - 0.01))) : u0;
    u = len3(u) < 1e-4 ? u0 : norm3(u);
    let F: V3 = wide ? [0, 0, 1] : front;
    F = sub3(F, u.map((x) => x * dot3(F, u)) as V3);
    if (len3(F) < 0.05) F = Math.abs(u[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    F = norm3(F);
    let L = norm3(cross3(u, F));
    if (L[2] < 0 || (L[2] === 0 && L[0] < 0)) L = [-L[0], -L[1], -L[2]];
    const uc = cam(...u);
    let d: Vec = [uc[0], uc[1]];
    let len = Math.hypot(d[0], d[1]);
    if (len < 0.05) {
      // Pointing at the camera: use the part's front, on screen, to set the sideways direction.
      const c = cam(...F);
      d = [-c[1], c[0]];
      len = Math.hypot(d[0], d[1]) || 1;
    }
    const along: Vec = [d[0] / len, d[1] / len];
    const n: Vec = [-along[1], along[0]];
    const Fc = cam(...F);
    const Lc = cam(...L);
    return {
      u, F, L, Fc, Lc, n, along,
      fN: Fc[0] * n[0] + Fc[1] * n[1],
      lN: Lc[0] * n[0] + Lc[1] * n[1],
      fA: Fc[0] * along[0] + Fc[1] * along[1],
      lA: Lc[0] * along[0] + Lc[1] * along[1],
    };
  }
  const clamp = (t: number) => Math.max(0, Math.min(1, t));
  const frame = (t: number) => {
    const key = Math.round(clamp(t) * 400);
    let f = frames.get(key);
    if (!f) frames.set(key, (f = frameAt(key / 400)));
    return f;
  };

  const [pf, pbk, lat] = shape;
  const surf = (t: number, phi: number): Surf => {
    const tc = clamp(t);
    const { Fc, Lc, fN, lN, fA, lA } = frame(tc);
    const c = Math.cos(phi * RAD);
    const s = Math.sin(phi * RAD);
    const rf = c >= 0 ? pf(tc) : pbk(tc);
    const rl = lat(tc);
    const nx = Fc[0] * (c / rf) + Lc[0] * (s / rl);
    const ny = Fc[1] * (c / rf) + Lc[1] * (s / rl);
    const facing = Fc[2] * (c / rf) + Lc[2] * (s / rl);
    const nl = Math.hypot(nx, ny, facing) || 1;
    // Light comes from above, a little to the left and from the front.
    const lit = (nx * LIGHT[0] + ny * LIGHT[1] + facing * LIGHT[2]) / nl;
    return { off: fN * c * rf + lN * s * rl, along: fA * c * rf + lA * s * rl, facing, lit };
  };
  const at = (t: number, off: number, al = 0): Vec => {
    const { n, along } = frame(t);
    const c = cam(...path(t));
    return [c[0] + n[0] * off + along[0] * al, c[1] + n[1] * off + along[1] * al];
  };
  const f0 = frame(0);
  return { surf, at, u: f0.u, F: f0.F, L: f0.L, A3, B3 };
}

/** The visible extremes of a tube at one point along it, over a range of angles. */
function extremes(tb: Tube, t: number, phi0: number, phi1: number, step: number, keep: (q: Surf) => boolean = () => true) {
  let lo: Surf | undefined;
  let hi: Surf | undefined;
  const steps = Math.max(2, Math.round((phi1 - phi0) / step));
  for (let k = 0; k <= steps; k++) {
    const q = tb.surf(t, phi0 + ((phi1 - phi0) * k) / steps);
    if (q.facing < 0.002 || !keep(q)) continue;
    if (!lo || q.off < lo.off) lo = q;
    if (!hi || q.off > hi.off) hi = q;
  }
  return lo && hi && hi.off - lo.off > 0.3 ? { lo, hi } : undefined;
}

/** The whole outline of a tube between two points along it. */
function silhouette(tb: Tube, t0 = 0, t1 = 1): { d: string; low: Vec[]; high: Vec[] } {
  const high: Vec[] = [];
  const low: Vec[] = [];
  for (let i = 0; i <= N; i++) {
    const t = t0 + ((t1 - t0) * i) / N;
    let lo = Infinity;
    let hi = -Infinity;
    for (let phi = 0; phi < 360; phi += 10) {
      const { off } = tb.surf(t, phi);
      lo = Math.min(lo, off);
      hi = Math.max(hi, off);
    }
    high.push(tb.at(t, hi));
    low.push(tb.at(t, lo));
  }
  return { d: pathOf([...high, ...[...low].reverse()]), low, high };
}

/** The visible part of a tube where the light test holds, as one band along its length. */
function band(tb: Tube, keep: (lit: number) => boolean): string | undefined {
  const top: Vec[] = [];
  const bottom: Vec[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const e = extremes(tb, t, 0, 360, 6, (q) => keep(q.lit));
    if (!e) {
      if (top.length) break;
      continue;
    }
    top.push(tb.at(t, e.hi.off, e.hi.along));
    bottom.push(tb.at(t, e.lo.off, e.lo.along));
  }
  return top.length > 1 ? pathOf([...top, ...bottom.reverse()]) : undefined;
}

/** A single ink line: across the part at one point along it, or along it at one angle. */
function inkLine(tb: Tube, r: RegionDef): string[] {
  const runs: Vec[][] = [[]];
  const push = (q: Surf, t: number) => {
    if (q.facing < 0.05) {
      if (runs[runs.length - 1].length) runs.push([]);
      return;
    }
    runs[runs.length - 1].push(tb.at(t, q.off, q.along));
  };
  if (r.t[0] === r.t[1]) {
    for (let k = 0; k <= 12; k++) push(tb.surf(r.t[0], r.phi[0] + ((r.phi[1] - r.phi[0]) * k) / 12), r.t[0]);
  } else {
    for (let k = 0; k <= 12; k++) {
      const t = r.t[0] + ((r.t[1] - r.t[0]) * k) / 12;
      push(tb.surf(t, r.phi[0]), t);
    }
  }
  return runs.filter((run) => run.length > 1).map((run) => pathOf(run, false));
}

function regionPath(tb: Tube, r: RegionDef): Region | undefined {
  if (r.ink === "line") {
    const ink = inkLine(tb, r);
    return ink.length ? { muscle: r.muscle, d: "", lines: [], ink } : undefined;
  }
  const [t0, t1] = r.t;
  const span: { u: number; lo: Surf; hi: Surf }[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const e = extremes(tb, t0 + (t1 - t0) * u, r.phi[0], r.phi[1], 6);
    if (e && e.hi.off - e.lo.off > 0.5) span.push({ u, ...e });
  }
  if (span.length < 3) return undefined;
  const u0 = span[0].u;
  const u1 = span[span.length - 1].u;
  const round = r.round ?? 0.6;
  const skew = r.skew ?? 1;
  let litLo = 0;
  let litHi = 0;
  const shaped = span.map(({ u, lo, hi }) => {
    const k = Math.min(1, Math.max(0, (u - u0) / (u1 - u0 || 1)));
    const taper = Math.pow(Math.sin(Math.PI * Math.pow(k, skew)), round);
    const h = Math.max(0.1, taper) * 0.94;
    const m = (lo.off + hi.off) / 2;
    const ma = (lo.along + hi.along) / 2;
    litLo += lo.lit;
    litHi += hi.lit;
    return {
      t: t0 + (t1 - t0) * u,
      lo: m + (lo.off - m) * h,
      hi: m + (hi.off - m) * h,
      loA: ma + (lo.along - ma) * h,
      hiA: ma + (hi.along - ma) * h,
    };
  });
  const top = shaped.map((s) => tb.at(s.t, s.hi, s.hiA));
  const bottom = shaped.map((s) => tb.at(s.t, s.lo, s.loA));
  const d = pathOf([...top, ...[...bottom].reverse()]);
  const lines: string[] = [];
  const inner = shaped.slice(2, -2);
  if (inner.length > 1 && r.ink !== "outline") {
    for (const k of [0.2, 0.4, 0.6, 0.8]) lines.push(pathOf(inner.map((s) => tb.at(s.t, s.lo + (s.hi - s.lo) * k, s.loA + (s.hiA - s.loA) * k)), false));
  }
  // Comic-style definition: one stroke down the shadow side, short of the ends.
  const edge = (litLo < litHi ? bottom : top).slice(1, -1);
  let ink = r.ink === "outline" ? [d] : edge.length > 1 ? [pathOf(edge, false)] : [];
  if (r.ink === "slant") {
    // A finger of muscle over a rib: one short stroke slanting down and forward along it.
    const a = tb.surf(t1, r.phi[0] * 0.95 + r.phi[1] * 0.05);
    const b = tb.surf(t0, r.phi[1] * 0.9 + r.phi[0] * 0.1);
    ink = a.facing > 0 && b.facing > 0 ? [pathOf([tb.at(t1, a.off, a.along), tb.at(t0, b.off, b.along)], false)] : [];
  }
  return { muscle: r.muscle, d, lines, ink };
}

/** The body's outline and muscle shapes, grouped and sorted back to front for drawing. */
/** Something round a hand can close on (a bar, a parallette), seen from the side: its centre and radius. */
export interface Grip { x: number; y: number; r: number }

const rot2 = (v: Vec, deg: number): Vec => {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c];
};

/** The torso a little fuller as the chest fills with air (breath 0 = out, 1 = in). */
function breathing(breath: number): [Prof, Prof, Prof] {
  const [f, b, l] = SHAPE.torso;
  const k = Math.max(0, Math.min(1, breath));
  return [
    (t) => f(t) + 0.55 * k * bump(t, 0.72, 0.16) - 0.25 * k * bump(t, 0.3, 0.12),
    (t) => b(t) + 0.2 * k * bump(t, 0.7, 0.2),
    (t) => l(t) + 0.4 * k * bump(t, 0.7, 0.2),
  ];
}

export function anatomy(body: Body, yaw = 0, pitch = 0, wide = false, grips: Grip[] = [], breath = 0): Anatomy {
  const torsoShape = breath > 0.01 ? breathing(breath) : SHAPE.torso;
  const P = project(body, yaw, pitch);
  const cam = camera(yaw, pitch);
  const p3 = (j: P): V3 => [body[j][0], body[j][1], body.z[j]];
  const groups: Group[] = GROUPS.map((g) => {
    const shapes: string[] = [];
    const regions: Region[] = [];
    const shorts: string[] = [];
    const hem: string[] = [];
    const shade: string[] = [];
    const shine: string[] = [];
    const add = (tb: Tube, kind: Kind) => {
      const A = body.angles;
      shapes.push(silhouette(tb).d);
      const sh = band(tb, (l) => l < -0.12);
      if (sh) shade.push(sh);
      const hl = band(tb, (l) => l > 0.82);
      if (hl) shine.push(hl);
      for (const r of REGIONS) {
        if (r.kind !== kind) continue;
        const reg = regionPath(tb, withScap(r, A));
        if (reg) regions.push(reg);
      }
      const cover = SHORTS[kind];
      if (cover) {
        const s = silhouette(tb, cover[0], cover[1]);
        shorts.push(s.d);
        hem.push(pathOf([s.high[N], s.low[N]], false));
      }
    };
    for (const part of g.parts) {
      const fv = dir(part.angle(body.angles) + part.turn);
      const via = part.kind === "torso" ? { p: p3("chest"), t: LEN.lowBack / LEN.torso } : undefined;
      const tb = tube(cam, p3(part.a), p3(part.b), [fv[0], fv[1], 0], part.kind, wide, via, part.kind === "torso" ? torsoShape : SHAPE[part.kind]);
      if (part.kind === "hand") {
        const w: Vec = [body[part.a][0], body[part.a][1]];
        const gp = wide ? undefined : grips.find((q) => Math.hypot(w[0] - q.x, w[1] - q.y) < q.r + 8);
        if (gp) {
          // Closed round the bar: the palm on the near side, fingers over the top and down the
          // far side, the thumb round the other way to meet them. (The back of the hand faces F.)
          const z = tb.A3[2];
          const c: Vec = [gp.x, gp.y];
          const R = gp.r + 3; // finger thickness plus its ink line, so the bar shows inside the fist
          const fl = Math.hypot(tb.F[0], tb.F[1]) || 1;
          const back: Vec = [tb.F[0] / fl, tb.F[1] / fl];
          const toBar: Vec = [c[0] - w[0], c[1] - w[1]];
          const sgn = back[0] * toBar[1] - back[1] * toBar[0] >= 0 ? 1 : -1;
          const on = (deg: number, k = 1): V3 => {
            const v = rot2(back, sgn * deg);
            return [c[0] + v[0] * R * k, c[1] + v[1] * R * k, z];
          };
          const out = (deg: number): V3 => {
            const v = rot2(back, sgn * deg);
            return [v[0], v[1], 0];
          };
          const knuckle = on(-10);
          add(tube(cam, tb.A3, knuckle, tb.F, "palm", wide), "palm");
          add(tube(cam, knuckle, on(80), out(35), "finger", wide, { p: on(35, 1.04), t: 0.5 }), "finger");
          add(tube(cam, on(80), on(140), out(110), "finger", wide, { p: on(110, 1.04), t: 0.5 }), "finger");
          for (const d of [-10, 80]) {
            const q = cam(...on(d));
            shapes.push(circle([q[0], q[1]], 1.45));
          }
          const root = add3(add3(tb.A3, tb.u, 1.5), tb.L, -2.4);
          add(tube(cam, root, on(-150, 1.05), out(-110), "thumb", wide, { p: on(-95, 1.08), t: 0.5 }), "thumb");
          continue;
        }
      }
      add(tb, part.kind);
      if (part.kind === "hand") {
        // A thumb from the inner edge of the palm, angled forward the way a grip closes.
        const root = add3(add3(tb.A3, tb.u, 2), tb.L, -2.6);
        const tip = add3(root, norm3(add3(tb.u, tb.F, 0.8)), 7);
        add(tube(cam, root, tip, tb.F, "thumb", wide), "thumb");
      }
      if (part.kind === "foot") {
        // The heel sticks out behind the ankle, on the sole side.
        const heel = add3(add3(tb.A3, tb.u, -3), tb.F, -1.2);
        const h = cam(...heel);
        shapes.push(circle([h[0], h[1]], 2.9));
      }
    }
    for (const j of g.joints) shapes.push(circle(P[j], JOINT_R[j] ?? 3));
    if (g.key === "torso") {
      // Armpit folds: with the arm raised, the lats behind and the chest in front run smoothly
      // from the upper arm into the side of the ribs, instead of the arm sitting on the torso.
      const down = norm3(sub3(p3("hip"), p3("shoulder")));
      for (const [s, e] of [["s1", "elbow"], ["s2", "elbow2"]] as const) {
        const S = p3(s);
        const armDir = norm3(sub3(p3(e), S));
        const lift = (Math.acos(Math.max(-1, Math.min(1, dot3(armDir, down)))) * 180) / Math.PI;
        const k = Math.max(0, Math.min(1, (lift - 35) / 45));
        if (k <= 0) continue;
        const torsoPt = add3(add3(p3("shoulder"), down, 15), [0, 0, S[2] * 0.6]);
        const armPt = add3(S, armDir, 10 + 4 * k);
        const a2 = cam(...torsoPt);
        const b2 = cam(...armPt);
        shapes.push(hull2([a2[0], a2[1]], 4 + 3.5 * k, [b2[0], b2[1]], 4.6));
      }
    }
    const pts = [...g.joints, ...g.parts.map((p) => p.b)];
    const depth = wide ? (g.group === "leg" ? -1 : g.group === "torso" ? 0 : 1) : pts.reduce((sum, j) => sum + P.depth[j], 0) / pts.length;
    return { key: g.key, depth, far: !wide && depth < -4, shapes, regions, shorts, hem, shade, shine };
  });
  groups.sort((a, b) => a.depth - b.depth);
  return { P, groups };
}
