// Is a drawn hold physically possible? A body that isn't moving must have its centre of mass
// over whatever holds it up: between the hands and feet touching the floor, or straight under
// the bar it hangs from. Pure functions, used by the tests to check every drawing.
import type { FormAnim, Frame, Prop } from "./poses";
import { resolve, type Body, type Joint, type Pose, type Vec } from "./skeleton";

/** Share of body weight in each part (standard adult averages). */
const MASS = { head: 0.081, trunk: 0.497, upperArm: 0.028, foreArm: 0.016, hand: 0.006, thigh: 0.1, shin: 0.0465, foot: 0.0145 };

const mid = (a: Vec, b: Vec, k = 0.5): Vec => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** The body's centre of mass, on screen. */
export function centreOfMass(b: Body): Vec {
  const parts: [Vec, number][] = [
    [b.head, MASS.head],
    [mid(b.hip, b.shoulder, 0.55), MASS.trunk],
    [mid(b.s1, b.elbow, 0.44), MASS.upperArm], [mid(b.elbow, b.wrist, 0.43), MASS.foreArm], [mid(b.wrist, b.handTip), MASS.hand],
    [mid(b.s2, b.elbow2, 0.44), MASS.upperArm], [mid(b.elbow2, b.wrist2, 0.43), MASS.foreArm], [mid(b.wrist2, b.handTip2), MASS.hand],
    [mid(b.h1, b.knee, 0.43), MASS.thigh], [mid(b.knee, b.ankle, 0.43), MASS.shin], [mid(b.ankle, b.toe), MASS.foot],
    [mid(b.h2, b.knee2, 0.43), MASS.thigh], [mid(b.knee2, b.ankle2, 0.43), MASS.shin], [mid(b.ankle2, b.toe2), MASS.foot],
  ];
  const total = parts.reduce((s, [, m]) => s + m, 0);
  return [parts.reduce((s, [p, m]) => s + p[0] * m, 0) / total, parts.reduce((s, [p, m]) => s + p[1] * m, 0) / total];
}

export type Support =
  | { kind: "base"; lo: number; hi: number }
  | { kind: "hang"; x: number }
  /** Held up sideways (a wall, a pole, a towel): no simple balance rule. */
  | { kind: "braced" };

const ENDS: [Joint, Joint][] = [["wrist", "handTip"], ["wrist2", "handTip2"], ["ankle", "toe"], ["ankle2", "toe2"]];

/** The surface height under a point, if a prop or the floor is there. */
function surfaceAt(props: Prop[], x: number): number[] {
  const out: number[] = [];
  for (const p of props) {
    if (p.kind === "floor") out.push(0);
    if (p.kind === "parallettes" && Math.abs(x - p.x) < 17) out.push(-20);
    if (p.kind === "box" && x > p.x - 2 && x < p.x + p.w + 2) out.push(-p.h);
    if (p.kind === "mats") out.push(-p.n * 5);
  }
  return out;
}

/** What holds the body up in this position. */
export function supportOf(props: Prop[], b: Body): Support | undefined {
  if (props.some((p) => p.kind === "pole" || p.kind === "towel")) return { kind: "braced" };
  for (const p of props) {
    if (p.kind === "wall" && [b.ankle, b.toe, b.ankle2, b.toe2, b.knee, b.hip, b.shoulder].some((j) => Math.abs(j[0] - p.x) < 9)) return { kind: "braced" };
  }
  const grips = props.filter((p): p is Extract<Prop, { kind: "bar" | "rings" }> => p.kind === "bar" || p.kind === "rings");
  for (const g of grips) {
    const held = [b.wrist, b.wrist2].filter((w) => Math.hypot(w[0] - g.x, w[1] - g.y) < 12);
    if (held.length) return { kind: "hang", x: g.x };
  }
  // Points touching a surface: hands flat (wrist to fingertips), feet (heel to toes), or a forearm.
  const xs: number[] = [];
  for (const [a, c] of ENDS) {
    // The heel of the hand, or of the foot, sits a little behind the wrist or ankle.
    const heel: Vec = [b[a][0] - (b[c][0] - b[a][0]) * 0.3, b[a][1] - (b[c][1] - b[a][1]) * 0.3];
    for (const q of [b[a], b[c], heel]) {
      if (surfaceAt(props, q[0]).some((y) => Math.abs(q[1] - y) < 10)) xs.push(q[0]);
    }
  }
  for (const j of ["elbow", "elbow2", "knee", "knee2"] as const) {
    const q = b[j];
    if (surfaceAt(props, q[0]).some((y) => Math.abs(q[1] - y) < 10)) xs.push(q[0]);
  }
  // Lying on your back: the hips and the bottom of the ribs rest on the floor.
  const near = (q: Vec, d: number) => surfaceAt(props, q[0]).some((y) => Math.abs(q[1] - y) < d);
  if (near(b.hip, 16) && near(b.chest, 28)) xs.push(b.hip[0], b.chest[0]);
  if (!xs.length) return undefined;
  return { kind: "base", lo: Math.min(...xs), hi: Math.max(...xs) };
}

/** Signed distance from the centre of mass to where it would balance (0 = balanced). */
function balanceGap(props: Prop[], b: Body, margin: number): number | undefined {
  const s = supportOf(props, b);
  if (!s || s.kind === "braced") return undefined;
  const com = centreOfMass(b)[0];
  if (s.kind === "hang") return com - s.x;
  const lo = s.lo + margin;
  const hi = s.hi - margin;
  const aim = lo <= hi ? Math.max(lo, Math.min(hi, com)) : (s.lo + s.hi) / 2;
  return com - aim;
}

/**
 * Lean a still hold until it balances, the way a real body does: hanging from a bar or resting
 * on the hands, it tips about the hands (the arms change angle, the body keeps its shape and the
 * hands stay flat). A hold placed by its shoulder or hip slides sideways instead.
 */
export function settle(p: Pose, props: Prop[], wide = false): Pose {
  const first = resolve(p, wide).body;
  const g0 = balanceGap(props, first, 1);
  if (g0 === undefined || Math.abs(g0) < 0.3) return p;
  if (p.anchor === "wrist" && !p.armTo) {
    const A = first.angles;
    const both = Math.hypot(first.wrist2[0] - first.wrist[0], first.wrist2[1] - first.wrist[1]) < 4 && !p.arm2To;
    const lean = (d: number): Pose => ({
      ...p,
      arm: [A.ua + d, A.fa + d],
      hand: A.hand,
      ...(both ? { arm2: [A.ua2 + d, A.fa2 + d] as [number, number], hand2: A.hand2 } : {}),
    });
    // Secant search for the lean that puts the weight over the support.
    let d0 = 0;
    let e0 = g0;
    let d1 = g0 > 0 ? 4 : -4;
    let e1 = balanceGap(props, resolve(lean(d1), wide).body, 1) ?? 0;
    for (let i = 0; i < 12 && Math.abs(e1) > 0.2; i++) {
      if (Math.abs(e1 - e0) < 1e-6) break;
      const d2 = Math.max(-60, Math.min(60, d1 - (e1 * (d1 - d0)) / (e1 - e0)));
      d0 = d1;
      e0 = e1;
      d1 = d2;
      e1 = balanceGap(props, resolve(lean(d1), wide).body, 1) ?? 0;
    }
    return Math.abs(e1) < Math.abs(g0) ? lean(d1) : p;
  }
  let q = p;
  for (let i = 0; i < 4; i++) {
    const g = balanceGap(props, resolve(q, wide).body, 1);
    if (g === undefined || Math.abs(g) < 0.2) break;
    q = { ...q, at: [q.at[0] - g, q.at[1]] };
  }
  return q;
}

/**
 * Hands and feet rest on the floor rather than through it: a toe or fingertip that would end up
 * below the floor pivots at the ankle or wrist until it lies on it, the way a foot flattens.
 */
export function grounded(p: Pose, props: Prop[], wide = false): Pose {
  if (!props.some((q) => q.kind === "floor")) return p;
  const ends = [
    { key: "foot", tip: "toe", angle: "foot" },
    { key: "foot2", tip: "toe2", angle: "foot2" },
    { key: "hand", tip: "handTip", angle: "hand" },
    { key: "hand2", tip: "handTip2", angle: "hand2" },
  ] as const;
  let q = p;
  for (const e of ends) {
    const b = resolve(q, wide).body;
    if (b[e.tip][1] <= 0.3) continue;
    const a0 = b.angles[e.angle];
    const tipY = (d: number) => resolve({ ...q, [e.key]: a0 + d }, wide).body[e.tip][1];
    // The smallest turn either way that brings the tip up onto the floor.
    let best: number | undefined;
    for (const sgn of [1, -1]) {
      let lo = 0;
      let hi = 0;
      for (let d = 2; d <= 90; d += 2) {
        if (tipY(sgn * d) <= 0) {
          hi = d;
          break;
        }
        lo = d;
      }
      if (!hi) continue;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (tipY(sgn * mid) <= 0) hi = mid;
        else lo = mid;
      }
      if (best === undefined || hi < Math.abs(best)) best = sgn * hi;
    }
    if (best !== undefined) q = { ...q, [e.key]: a0 + best };
  }
  return q;
}

/** Rest hands and feet on the floor in every frame, then settle the still ones (see `settle`). */
export function settleFrames(frames: Frame[], props: Prop[], wide = false): Frame[] {
  return frames
    .map((f) => ({ ...f, p: grounded(f.p, props, wide) }))
    .map((f) => (frames.length === 1 || (f.hold ?? 0) >= 0.8 ? { ...f, p: settle(f.p, props, wide) } : f));
}

/** How far the centre of mass sits outside what holds it up (0 = balanced), for each held frame. */
export function balanceErrors(anim: FormAnim): { frame: number; off: number; com: Vec; support?: Support }[] {
  const wide = anim.view === "front";
  const out: { frame: number; off: number; com: Vec; support?: Support }[] = [];
  anim.frames.forEach((f, i) => {
    const held = anim.frames.length === 1 || (f.hold ?? 0) >= 0.8;
    if (!held) return;
    const b = resolve(f.p, wide).body;
    const com = centreOfMass(b);
    const s = supportOf(anim.props, b);
    let off = 0;
    if (!s) off = Infinity;
    else if (s.kind === "base") off = Math.max(0, s.lo - 2 - com[0], com[0] - s.hi - 2);
    else if (s.kind === "hang") off = Math.max(0, Math.abs(com[0] - s.x) - 4);
    out.push({ frame: i, off, com, support: s });
  });
  return out;
}
