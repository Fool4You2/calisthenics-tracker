// The figure's flesh: a body with muscle shapes on it, built in 3D around the skeleton and
// seen through the camera. Pure geometry: returns SVG path strings, no drawing.
//
// Each body part is an oval tube along a bone. Its radius changes along the length and differs
// front, back and sideways, so chests, lats, biceps, quads and calves bulge where they should.
// A point on a tube is found by `t` (0 = start joint, 1 = end joint) and an angle `phi` around
// it: 0 = the part's front (chest, biceps, quads), 90 = its outer side, 180 = its back. Only the
// side of each muscle facing the camera is drawn, so turning the camera shows the right ones.
import type { Muscle } from "./muscles";
import { camera, dir, project, type Angles, type Body, type Joint, type Projected, type Root, type Vec } from "./skeleton";

type P = Joint | Root;
type Cam = ReturnType<typeof camera>;
export type Kind = "torso" | "neck" | "ua" | "fa" | "hand" | "th" | "sh" | "foot";
type Prof = (t: number) => number;

const bump = (t: number, c: number, w: number) => Math.exp(-(((t - c) / w) ** 2));

/** Half-widths seen from the side: [front, back]. */
const SIDE: Record<Kind, [Prof, Prof]> = {
  torso: [(t) => 10 - 1.8 * bump(t, 0.36, 0.22) + 3.4 * bump(t, 0.8, 0.17), (t) => 10.4 - 1.2 * bump(t, 0.3, 0.2) + 2.6 * bump(t, 0.74, 0.2)],
  neck: [() => 4.9, () => 5.2],
  ua: [(t) => 4 + 1.7 * bump(t, 0.58, 0.22) + 2.3 * bump(t, 0.02, 0.14), (t) => 4 + 2 * bump(t, 0.45, 0.25) + 2.3 * bump(t, 0.02, 0.14)],
  fa: [(t) => 3.1 + 1.7 * bump(t, 0.24, 0.24) - 0.5 * t, (t) => 3.1 + 1.4 * bump(t, 0.24, 0.24) - 0.5 * t],
  hand: [(t) => 2.3 + 0.6 * bump(t, 0.45, 0.3) - 0.8 * t, (t) => 2.1 + 0.3 * bump(t, 0.45, 0.3) - 0.7 * t],
  th: [(t) => 6.4 - 1.8 * t + 2.1 * bump(t, 0.45, 0.25), (t) => 6.4 - 1.8 * t + 3.2 * bump(t, 0.04, 0.15) + 1.4 * bump(t, 0.45, 0.25)],
  sh: [(t) => 3.7 - 0.9 * t, (t) => 3.4 - 0.9 * t + 2.7 * bump(t, 0.3, 0.18)],
  foot: [(t) => 2.8 - 1.1 * t, (t) => 2.5 - 0.7 * t],
};
/** Torso half-width seen from the front: narrow waist, wide back and shoulders. */
const TORSO_FRONT: Prof = (t) => 13.5 - 2.4 * bump(t, 0.35, 0.22) + 6 * bump(t, 0.86, 0.22);

/** Round joints that smooth where parts meet. */
const JOINT_R: Partial<Record<P, number>> = {
  hip: 8.6, shoulder: 8.4, s1: 6, s2: 6, elbow: 3.6, elbow2: 3.6, wrist: 2.4, wrist2: 2.4,
  h1: 7, h2: 7, knee: 4.3, knee2: 4.3, ankle: 2.9, ankle2: 2.9,
};

export interface RegionDef {
  muscle: Muscle;
  kind: Kind;
  t: [number, number];
  /** Angles around the part, in degrees: 0 front, 90 outer side, 180 back (may run past 180). */
  phi: [number, number];
  /** Six-pack lines. */
  abs?: boolean;
}

const pair = (r: RegionDef): RegionDef[] => [r, { ...r, phi: [-r.phi[1], -r.phi[0]] }];

const REGIONS: RegionDef[] = [
  ...pair({ muscle: "chest", kind: "torso", t: [0.64, 0.97], phi: [6, 78] }),
  { muscle: "core", kind: "torso", t: [0.1, 0.6], phi: [-46, 46], abs: true },
  ...pair({ muscle: "obliques", kind: "torso", t: [0.12, 0.62], phi: [42, 104] }),
  ...pair({ muscle: "back", kind: "torso", t: [0.47, 0.98], phi: [100, 174] }),
  ...pair({ muscle: "lowerBack", kind: "torso", t: [0.04, 0.46], phi: [146, 178] }),
  { muscle: "shoulders", kind: "ua", t: [-0.06, 0.36], phi: [-180, 180] },
  { muscle: "biceps", kind: "ua", t: [0.32, 0.92], phi: [-55, 55] },
  { muscle: "triceps", kind: "ua", t: [0.2, 0.94], phi: [125, 235] },
  { muscle: "forearms", kind: "fa", t: [0.02, 0.68], phi: [-180, 180] },
  { muscle: "glutes", kind: "th", t: [-0.06, 0.3], phi: [95, 265] },
  { muscle: "hipFlexors", kind: "th", t: [-0.04, 0.3], phi: [-60, 60] },
  { muscle: "quads", kind: "th", t: [0.27, 0.95], phi: [-85, 85] },
  { muscle: "hamstrings", kind: "th", t: [0.3, 0.93], phi: [120, 240] },
  { muscle: "calves", kind: "sh", t: [0.05, 0.6], phi: [100, 260] },
];

/** Every muscle has a shape somewhere on the body (whether it shows depends on the angle). */
export const regionsFor = (_wide = false) => REGIONS;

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

export interface Region {
  muscle: Muscle;
  d: string;
  /** Fibre lines (or six-pack lines) inside the region. */
  lines: string[];
}

export interface Group {
  key: string;
  depth: number;
  /** Seen from the side and behind the body: drawn dimmer. */
  far: boolean;
  /** Closed outlines that together make this group's silhouette. */
  shapes: string[];
  regions: Region[];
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
const circle = (c: Vec, r: number) => `M${f1(c[0] - r)} ${f1(c[1])}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0Z`;
const N = 14;
const RAD = Math.PI / 180;

type V3 = [number, number, number];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a: V3) => Math.sqrt(dot3(a, a));
const norm3 = (a: V3): V3 => {
  const l = len3(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** One part as a tube on screen: where its middle line is, and how far its surface sits from it. */
function tube(body: Body, P: Projected, cam: Cam, part: PartDef, wide: boolean) {
  const p3 = (j: P): V3 => [body[j][0], body[j][1], body.z[j]];
  const A3 = p3(part.a);
  const B3 = p3(part.b);
  const side = dir(part.angle(body.angles));
  let u = sub3(B3, A3);
  u = len3(u) < 0.01 ? [side[0], side[1], 0] : norm3(u);
  const fv = dir(part.angle(body.angles) + part.turn);
  let F: V3 = wide ? [0, 0, 1] : [fv[0], fv[1], 0];
  F = sub3(F, u.map((x) => x * dot3(F, u)) as V3);
  if (len3(F) < 0.05) F = [0, 0, 1];
  F = norm3(F);
  let L = norm3(cross3(u, F));
  if (L[2] < 0 || (L[2] === 0 && L[0] < 0)) L = [-L[0], -L[1], -L[2]];

  const A = P[part.a];
  const B = P[part.b];
  let d: Vec = [B[0] - A[0], B[1] - A[1]];
  let len = Math.hypot(d[0], d[1]);
  if (len < 0.5) {
    // Pointing at the camera: use the part's front, on screen, to set the sideways direction.
    const c = cam(F[0], F[1], F[2]);
    d = [-c[1], c[0]];
    len = Math.hypot(d[0], d[1]) || 1;
  }
  const n: Vec = [-d[1] / len, d[0] / len];
  const Fc = cam(F[0], F[1], F[2]);
  const Lc = cam(L[0], L[1], L[2]);
  const fN = Fc[0] * n[0] + Fc[1] * n[1];
  const lN = Lc[0] * n[0] + Lc[1] * n[1];

  const [pf, pb] = SIDE[part.kind];
  const lat: Prof = part.kind === "torso" ? TORSO_FRONT : (t) => (pf(t) + pb(t)) / 2;
  const clamp = (t: number) => Math.max(0, Math.min(1, t));
  /** Screen offset of the surface at (t, phi), and whether that bit faces the camera. */
  const surf = (t: number, phi: number) => {
    const tc = clamp(t);
    const c = Math.cos(phi * RAD);
    const s = Math.sin(phi * RAD);
    const rf = c >= 0 ? pf(tc) : pb(tc);
    const rl = lat(tc);
    const off = fN * c * rf + lN * s * rl;
    const nx = Fc[0] * (c / rf) + Lc[0] * (s / rl);
    const ny = Fc[1] * (c / rf) + Lc[1] * (s / rl);
    const facing = Fc[2] * (c / rf) + Lc[2] * (s / rl);
    const nl = Math.hypot(nx, ny, facing) || 1;
    // Light comes from above, a little to the left and from the front.
    const lit = (nx * LIGHT[0] + ny * LIGHT[1] + facing * LIGHT[2]) / nl;
    return { off, facing, lit };
  };
  const mid = (t: number): Vec => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
  const at = (t: number, off: number): Vec => {
    const m = mid(t);
    return [m[0] + n[0] * off, m[1] + n[1] * off];
  };
  return { surf, at };
}

const PHI_ALL = Array.from({ length: 36 }, (_, i) => i * 10);
const LIGHT: V3 = norm3([-0.4, -0.7, 0.6]);

/** The visible part of a tube where `keep` holds, as one band along its length. */
function band(tb: ReturnType<typeof tube>, keep: (lit: number) => boolean): string | undefined {
  const top: Vec[] = [];
  const bottom: Vec[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let lo = Infinity;
    let hi = -Infinity;
    for (let phi = 0; phi < 360; phi += 6) {
      const q = tb.surf(t, phi);
      if (q.facing < 0.002 || !keep(q.lit)) continue;
      lo = Math.min(lo, q.off);
      hi = Math.max(hi, q.off);
    }
    if (hi - lo < 0.3) {
      if (top.length) break;
      continue;
    }
    top.push(tb.at(t, hi));
    bottom.push(tb.at(t, lo));
  }
  return top.length > 1 ? pathOf([...top, ...bottom.reverse()]) : undefined;
}

function regionPath(tb: ReturnType<typeof tube>, r: RegionDef): Region | undefined {
  const [t0, t1] = r.t;
  const span: { u: number; lo: number; hi: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const t = t0 + (t1 - t0) * u;
    let lo = Infinity;
    let hi = -Infinity;
    const steps = Math.max(2, Math.round((r.phi[1] - r.phi[0]) / 6));
    for (let k = 0; k <= steps; k++) {
      const { off, facing } = tb.surf(t, r.phi[0] + ((r.phi[1] - r.phi[0]) * k) / steps);
      if (facing < 0.002) continue;
      lo = Math.min(lo, off);
      hi = Math.max(hi, off);
    }
    if (hi - lo > 0.5) span.push({ u, lo, hi });
  }
  if (span.length < 3) return undefined;
  const u0 = span[0].u;
  const u1 = span[span.length - 1].u;
  const top: Vec[] = [];
  const bottom: Vec[] = [];
  const shaped = span.map(({ u, lo, hi }) => {
    const k = (u - u0) / (u1 - u0 || 1);
    const kk = Math.min(1, Math.max(0, k));
    const taper = Math.pow(Math.sin(Math.PI * Math.pow(kk, 0.85)), 0.6);
    const m = (lo + hi) / 2;
    const h = ((hi - lo) / 2) * Math.max(0.12, taper) * 0.94;
    return { t: t0 + (t1 - t0) * u, lo: m - h, hi: m + h };
  });
  for (const s of shaped) {
    top.push(tb.at(s.t, s.hi));
    bottom.push(tb.at(s.t, s.lo));
  }
  const lines: string[] = [];
  const inner = shaped.slice(2, -2);
  if (r.abs) {
    for (const k of [0.3, 0.55, 0.8]) {
      const s = shaped[Math.round(k * (shaped.length - 1))];
      const w = (s.hi - s.lo) * 0.42;
      const m = (s.hi + s.lo) / 2;
      lines.push(pathOf([tb.at(s.t, m - w), tb.at(s.t, m + w)], false));
    }
    if (inner.length > 1) lines.push(pathOf(inner.map((s) => tb.at(s.t, (s.hi + s.lo) / 2)), false));
  } else if (inner.length > 1) {
    for (const k of [0.2, 0.4, 0.6, 0.8]) lines.push(pathOf(inner.map((s) => tb.at(s.t, s.lo + (s.hi - s.lo) * k)), false));
  }
  return { muscle: r.muscle, d: pathOf([...top, ...bottom.reverse()]), lines };
}

/** The body's outline and muscle shapes, grouped and sorted back to front for drawing. */
export function anatomy(body: Body, yaw = 0, pitch = 0, wide = false): Anatomy {
  const P = project(body, yaw, pitch);
  const cam = camera(yaw, pitch);
  const groups: Group[] = GROUPS.map((g) => {
    const shapes: string[] = [];
    const regions: Region[] = [];
    const shade: string[] = [];
    const shine: string[] = [];
    for (const part of g.parts) {
      const tb = tube(body, P, cam, part, wide);
      const front: Vec[] = [];
      const back: Vec[] = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        let lo = Infinity;
        let hi = -Infinity;
        for (const phi of PHI_ALL) {
          const { off } = tb.surf(t, phi);
          lo = Math.min(lo, off);
          hi = Math.max(hi, off);
        }
        front.push(tb.at(t, hi));
        back.push(tb.at(t, lo));
      }
      shapes.push(pathOf([...front, ...back.reverse()]));
      const sh = band(tb, (l) => l < -0.12);
      if (sh) shade.push(sh);
      const hl = band(tb, (l) => l > 0.82);
      if (hl) shine.push(hl);
      for (const r of REGIONS) {
        if (r.kind !== part.kind) continue;
        const reg = regionPath(tb, r);
        if (reg) regions.push(reg);
      }
    }
    for (const j of g.joints) shapes.push(circle(P[j], JOINT_R[j] ?? 3));
    const pts = [...g.joints, ...g.parts.map((p) => p.b)];
    const depth = wide ? (g.group === "leg" ? -1 : g.group === "torso" ? 0 : 1) : pts.reduce((sum, j) => sum + P.depth[j], 0) / pts.length;
    return { key: g.key, depth, far: !wide && depth < -4, shapes, regions, shade, shine };
  });
  groups.sort((a, b) => a.depth - b.depth);
  return { P, groups };
}
