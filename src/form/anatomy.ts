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
  /** For shapes with no `muscle`: drawn as a muscle (red, never lit up) or a tendon (pale). */
  look?: "muscle" | "tendon";
  /** Drawn after the lit-up muscles, like a tendon lying over them (the band down the outer thigh). */
  over?: boolean;
  /** Degrees the shape turns round the part from one end to the other: a strap that winds round. */
  twist?: number;
  /** Which way the fibres run. along: end to end; across: side to side. conv: how much they
   * gather toward the far end (negative: the near end); slant: how much they lean. */
  fibre?: { dir?: "along" | "across"; conv?: number; slant?: number };
  /** Set on the mirrored copy made by `pair`, so fibres gather toward the same real end. */
  flip?: boolean;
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

const pair = (r: RegionDef): RegionDef[] => [r, { ...r, phi: [-r.phi[1], -r.phi[0]], twist: r.twist && -r.twist, flip: !r.flip }];
const tendon = (r: Omit<RegionDef, "look">): RegionDef => ({ ...r, look: "tendon" });
const ABS_ROWS: [number, number][] = [[0.445, 0.575], [0.315, 0.435], [0.185, 0.305]];

const REGIONS: RegionDef[] = [
  // Torso, front. Drawn in order, so tendon sheets go first and show in the gaps between muscles.
  tendon({ kind: "torso", t: [0.17, 0.6], phi: [-36, 36], round: 0.3 }), // sheath round the six-pack, with the white line down it
  tendon({ kind: "torso", t: [0.62, 0.97], phi: [-4.5, 4.5], round: 0.45 }), // breastbone
  ...pair({ muscle: "chest", kind: "torso", t: [0.64, 0.965], phi: [2, 84], round: 0.32, skew: 1.15, fibre: { dir: "across", conv: 0.75 } }),
  ...ABS_ROWS.flatMap((t) => pair({ muscle: "core", kind: "torso", t, phi: [2.5, 35], round: 0.2 })),
  { muscle: "core", kind: "torso", t: [0.04, 0.17], phi: [-30, 30], round: 0.4 },
  ...pair({ muscle: "obliques", kind: "torso", t: [0.08, 0.5], phi: [40, 98], skew: 0.8, fibre: { slant: -0.35 } }),
  ...[[0.57, 0.62], [0.64, 0.69], [0.71, 0.76]].flatMap((t) => pair({ muscle: "serratus", kind: "torso", t: t as [number, number], phi: [56, 86], round: 0.5, fibre: { dir: "across" } })),
  ...pair(tendon({ kind: "torso", t: [0.955, 0.995], phi: [10, 80], round: 0.2 })), // collarbones
  // Torso, back.
  // The lats wrap round the side of the ribs: from the front they show as "wings" under the arms.
  ...pair({ muscle: "lats", kind: "torso", t: [0.42, 0.92], phi: [72, 166], skew: 1.3, fibre: { conv: 0.6, slant: 0.25 } }),
  ...pair({ kind: "torso", t: [0.6, 0.9], phi: [118, 162], round: 0.5, scap: "blade", look: "muscle", fibre: { slant: 0.3 } }), // muscles on the shoulder blades
  { muscle: "traps", kind: "torso", t: [0.82, 1.04], phi: [128, 232], round: 0.5, fibre: { dir: "across", conv: -0.5 } }, // upper traps
  { muscle: "traps", kind: "torso", t: [0.6, 0.86], phi: [160, 200], round: 0.4, scap: "between", fibre: { dir: "across" } }, // between the shoulder blades
  tendon({ kind: "torso", t: [0.72, 1.0], phi: [171, 189], round: 0.7, over: true }), // the diamond of tendon at the base of the neck
  ...pair({ muscle: "lowerBack", kind: "torso", t: [0.05, 0.42], phi: [150, 177], round: 0.4 }),
  // The buttocks hang from the pelvis, below the hips, over the top of the thighs.
  ...pair({ muscle: "glutes", kind: "torso", t: [-0.32, 0.05], phi: [104, 179], round: 0.6, skew: 1.2, fibre: { slant: 0.45 } }),
  tendon({ kind: "torso", t: [-0.02, 0.44], phi: [158, 202], round: 0.55 }), // the sheet of tendon over the low back
  // Neck: traps running up the back of it, and the strap from behind the ear to the breastbone.
  // Upper traps slope from the neck to the shoulders, so they show from the front too.
  { muscle: "traps", kind: "neck", t: [-0.05, 0.6], phi: [78, 282], skew: 0.7 },
  ...pair({ kind: "neck", t: [-0.02, 0.98], phi: [4, 34], twist: 70, look: "muscle", round: 0.4 }),
  // Upper arm.
  { muscle: "frontDelts", kind: "ua", t: [-0.16, 0.38], phi: [-42, 47], round: 0.36, skew: 0.62, fibre: { conv: 0.85 } },
  { muscle: "sideDelts", kind: "ua", t: [-0.18, 0.42], phi: [43, 127], round: 0.36, skew: 0.62, fibre: { conv: 0.85 } },
  { muscle: "rearDelts", kind: "ua", t: [-0.16, 0.36], phi: [123, 207], round: 0.36, skew: 0.62, fibre: { conv: 0.85 } },
  { kind: "ua", t: [0.38, 0.95], phi: [40, 112], look: "muscle", round: 0.5 }, // brachialis, between biceps and triceps
  { muscle: "biceps", kind: "ua", t: [0.32, 0.92], phi: [-52, 42], skew: 1.15, fibre: { conv: 0.4 } },
  { muscle: "triceps", kind: "ua", t: [0.16, 0.72], phi: [108, 172] },
  { muscle: "triceps", kind: "ua", t: [0.22, 0.86], phi: [172, 245] },
  tendon({ kind: "ua", t: [0.76, 1.02], phi: [158, 206], round: 0.3, over: true }), // triceps tendon to the elbow
  // Forearm.
  tendon({ kind: "fa", t: [-0.08, 0.08], phi: [150, 210], round: 0.5 }), // elbow point
  { muscle: "forearms", kind: "fa", t: [0.02, 0.7], phi: [-95, 25], skew: 0.7, fibre: { conv: 0.5, slant: 0.15 } },
  { muscle: "forearms", kind: "fa", t: [-0.05, 0.55], phi: [25, 100], skew: 0.7, fibre: { conv: 0.5 } },
  { muscle: "forearms", kind: "fa", t: [0.04, 0.65], phi: [100, 255], skew: 0.7, fibre: { conv: 0.5, slant: -0.15 } },
  ...[-40, 0, 160, 200].map((p) => tendon({ kind: "fa", t: [0.6, 1.03], phi: [p - 14, p + 14], round: 0.35, over: true })), // the wrist's tendons
  // Hand: red with pale tendons on the back, and knuckle and finger lines on both faces.
  { kind: "hand", t: [-0.05, 1.05], phi: [-180, 180], round: 0.15, look: "muscle" },
  tendon({ kind: "hand", t: [0.04, 0.5], phi: [165, 195], round: 0.4 }),
  ...[-28, 0, 28, 152, 180, 208].map((p): RegionDef => ({ kind: "hand", t: [0.55, 0.98], phi: [p, p], ink: "line" })),
  { kind: "palm", t: [-0.05, 1.05], phi: [-180, 180], round: 0.15, look: "muscle" },
  { kind: "finger", t: [-0.05, 1.05], phi: [-180, 180], round: 0.15, look: "muscle" },
  { kind: "thumb", t: [-0.05, 1.05], phi: [-180, 180], round: 0.2, look: "muscle" },
  // Thigh.
  { muscle: "glutes", kind: "th", t: [-0.12, 0.08], phi: [55, 110], round: 0.5, fibre: { slant: 0.3 } },
  { muscle: "glutes", kind: "th", t: [-0.1, 0.27], phi: [100, 265], round: 0.45, fibre: { slant: 0.4 } },
  { kind: "th", t: [0.04, 0.62], phi: [-150, -82], look: "muscle", skew: 0.8, fibre: { conv: 0.5 } }, // inner thigh
  { muscle: "hipFlexors", kind: "th", t: [-0.04, 0.28], phi: [-55, 40], skew: 0.8 },
  { muscle: "quads", kind: "th", t: [0.22, 0.88], phi: [-28, 30], fibre: { conv: 0.6 } },
  { muscle: "quads", kind: "th", t: [0.16, 0.86], phi: [30, 112], fibre: { conv: 0.5, slant: -0.15 } },
  { muscle: "quads", kind: "th", t: [0.56, 0.96], phi: [-82, -24], round: 0.45, skew: 1.6, fibre: { conv: 0.5, slant: 0.2 } },
  { muscle: "hamstrings", kind: "th", t: [0.26, 0.9], phi: [112, 180], fibre: { conv: 0.5 } },
  { muscle: "hamstrings", kind: "th", t: [0.3, 0.9], phi: [180, 248], fibre: { conv: 0.5 } },
  { kind: "th", t: [0.02, 0.95], phi: [22, 36], twist: -125, look: "muscle", round: 0.25 }, // the long strap across the thigh
  tendon({ kind: "th", t: [0.1, 1.0], phi: [82, 100], round: 0.25, over: true }), // the band down the outer thigh
  tendon({ kind: "th", t: [0.86, 1.04], phi: [-34, 34], round: 0.5, over: true }), // quad tendon above the kneecap
  // Lower leg.
  tendon({ kind: "sh", t: [-0.12, 0.24], phi: [-38, 38], round: 0.5 }), // kneecap and its tendon
  tendon({ kind: "sh", t: [0.12, 0.92], phi: [-12, 6], round: 0.3 }), // shin bone
  { kind: "sh", t: [0.1, 0.78], phi: [8, 78], look: "muscle", skew: 0.8, fibre: { conv: 0.6 } }, // front of the shin
  { kind: "sh", t: [0.12, 0.8], phi: [78, 112], look: "muscle", fibre: { conv: 0.6 } }, // outside of the shin
  { muscle: "calves", kind: "sh", t: [0.42, 0.76], phi: [92, 268], round: 0.7 },
  { muscle: "calves", kind: "sh", t: [0.03, 0.5], phi: [95, 182], skew: 0.85, fibre: { conv: 0.5 } },
  { muscle: "calves", kind: "sh", t: [0.02, 0.56], phi: [178, 265], skew: 0.85, fibre: { conv: 0.5 } },
  tendon({ kind: "sh", t: [0.58, 1.02], phi: [160, 200], round: 0.3, over: true }), // heel cord
  tendon({ kind: "sh", t: [0.8, 1.03], phi: [-60, 60], round: 0.3, over: true }), // tendons over the front of the ankle
  tendon({ kind: "sh", t: [0.88, 0.99], phi: [72, 108], round: 0.6, over: true }), // ankle bone
  // Foot: red sides, pale tendons on top, toe lines.
  { kind: "foot", t: [-0.05, 1.05], phi: [-180, 180], round: 0.15, look: "muscle" },
  tendon({ kind: "foot", t: [0.02, 0.85], phi: [-55, 55], round: 0.3 }),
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

/** Briefs: where they sit on the torso and thighs. */
const SHORTS: Partial<Record<Kind, [number, number]>> = { torso: [-0.17, 0.03], th: [-0.14, 0.05] };

export interface Region {
  /** Undefined for a landmark. */
  muscle?: Muscle;
  /** How it is drawn: a muscle (red), a tendon (pale), or a line only (a crease). */
  look: "muscle" | "tendon" | "line";
  /** Drawn on top of the lit-up muscles. */
  over: boolean;
  /** The closed shape (empty for a line). */
  d: string;
  /** Fibre lines inside the shape, one path. */
  lines: string[];
  /** The fullest, best-lit part of the shape: where it bulges toward the light. */
  belly?: string;
  /** Ink strokes: creases, or the outline of a landmark. */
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
  /** The angle round the part this point is at. */
  phi?: number;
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
    const phi = phi0 + ((phi1 - phi0) * k) / steps;
    const q = { ...tb.surf(t, phi), phi };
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
  const look: Region["look"] = r.ink === "line" ? "line" : r.muscle ? "muscle" : r.look ?? "line";
  const over = !!r.over;
  if (r.ink === "line") {
    const ink = inkLine(tb, r);
    return ink.length ? { muscle: r.muscle, look, over, d: "", lines: [], ink } : undefined;
  }
  const [t0, t1] = r.t;
  const tw = r.twist ?? 0;
  const span: { u: number; lo: Surf; hi: Surf }[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const e = extremes(tb, t0 + (t1 - t0) * u, r.phi[0] + tw * u, r.phi[1] + tw * u, 6);
    if (e && e.hi.off - e.lo.off > 0.5) span.push({ u, ...e });
  }
  if (span.length < 3) return undefined;
  const u0 = span[0].u;
  const u1 = span[span.length - 1].u;
  const round = r.round ?? 0.42;
  const skew = r.skew ?? 1;
  let litLo = 0;
  let litHi = 0;
  let width = 0;
  // Which screen edge is at the shape's second angle (phi[1]): fibres running across start at phi[0].
  let hiAtEnd = 0;
  const shaped = span.map(({ u, lo, hi }) => {
    const k = Math.min(1, Math.max(0, (u - u0) / (u1 - u0 || 1)));
    const taper = Math.pow(Math.sin(Math.PI * Math.pow(k, skew)), round);
    const h = Math.max(round < 0.3 ? 0.62 : 0.1, taper) * 0.94;
    const m = (lo.off + hi.off) / 2;
    const ma = (lo.along + hi.along) / 2;
    litLo += lo.lit;
    litHi += hi.lit;
    width += Math.abs(hi.off - lo.off) * h;
    hiAtEnd += (hi.phi ?? 0) - (lo.phi ?? 0);
    return {
      t: t0 + (t1 - t0) * u,
      lo: m + (lo.off - m) * h,
      hi: m + (hi.off - m) * h,
      loA: ma + (lo.along - ma) * h,
      hiA: ma + (hi.along - ma) * h,
    };
  });
  width /= shaped.length;
  const top = shaped.map((s) => tb.at(s.t, s.hi, s.hiA));
  const bottom = shaped.map((s) => tb.at(s.t, s.lo, s.loA));
  const d = pathOf([...top, ...[...bottom].reverse()]);
  // A point inside the shape: `i` along it (may be fractional), `f` across it (0 = low edge, 1 = high).
  const M = shaped.length - 1;
  const inside = (i: number, f: number): Vec => {
    const a = Math.max(0, Math.min(M, i));
    const i0 = Math.min(M - 1, Math.floor(a));
    const w = a - i0;
    const A = shaped[i0];
    const B = shaped[i0 + 1];
    const mix = (x: number, y: number) => x + (y - x) * w;
    const lo = mix(A.lo, B.lo);
    const hi = mix(A.hi, B.hi);
    const loA = mix(A.loA, B.loA);
    const hiA = mix(A.hiA, B.hiA);
    return tb.at(mix(A.t, B.t), lo + (hi - lo) * f, loA + (hiA - loA) * f);
  };
  const lines: string[] = [];
  if (look !== "line" && M >= 3) {
    const fb = r.fibre ?? {};
    const conv = (fb.conv ?? 0) * (r.flip && fb.dir === "across" ? -1 : 1);
    const slant = fb.slant ?? 0;
    const n = look === "tendon" ? 2 : Math.max(2, Math.min(8, Math.round(width / 1.5)));
    const seg: Vec[][] = [];
    for (let j = 1; j <= n; j++) {
      const fj = j / (n + 1);
      const pts: Vec[] = [];
      if (fb.dir === "across") {
        // Side to side, at one place along the shape, gathering toward one side.
        const mid = M / 2;
        const ij = 1 + ((M - 2) * j) / (n + 1);
        for (let q = 0; q <= 8; q++) {
          const sgo = q / 8;
          const sReal = hiAtEnd >= 0 ? sgo : 1 - sgo; // 0 at phi[0], 1 at phi[1]
          const g = conv >= 0 ? sReal : 1 - sReal;
          const i = mid + (ij - mid) * (1 - Math.abs(conv) * g) + slant * (sReal - 0.5) * M;
          pts.push(inside(i, 0.06 + 0.88 * sgo));
        }
      } else {
        for (let i = 1; i < M; i++) {
          const u = i / M;
          const g = conv >= 0 ? u : 1 - u;
          const f = Math.max(0.06, Math.min(0.94, 0.5 + (fj - 0.5) * (1 - Math.abs(conv) * g) + slant * (u - 0.5)));
          pts.push(inside(i, f));
        }
      }
      seg.push(pts);
    }
    lines.push(seg.map((pts) => pathOf(pts, false)).join(""));
  }
  // The bulge: a smaller shape in the middle, pushed toward the lit edge.
  let belly: string | undefined;
  if (look !== "line" && M >= 4) {
    const toward = litHi >= litLo ? 1 : -1;
    const c = 0.5 + 0.13 * toward;
    const half = 0.24;
    const a = Math.round(M * 0.18);
    const b = Math.round(M * 0.82);
    const up: Vec[] = [];
    const down: Vec[] = [];
    for (let i = a; i <= b; i++) {
      const k = Math.sin((Math.PI * (i - a)) / Math.max(1, b - a)) ** 0.7;
      up.push(inside(i, c + half * k));
      down.push(inside(i, c - half * k));
    }
    belly = pathOf([...up, ...down.reverse()]);
  }
  const ink = r.ink === "outline" ? [d] : [];
  return { muscle: r.muscle, look, over, d, lines, belly, ink };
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
