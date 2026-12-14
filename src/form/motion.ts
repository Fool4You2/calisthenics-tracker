// Turns a move's key positions into motion over time: where the body is, how hard it's working,
// and how long it has been straining (for the sweat). Pure functions, no drawing.
import type { FormAnim, Prop } from "./poses";
import { blend, camera, jointsOf, LEN, project, resolve, type Body, type Vec } from "./skeleton";

export interface Moment {
  body: Body;
  /** 0 resting to 1 all-out. */
  effort: number;
  /** Seconds spent straining in the current hold (0 while moving or resting). */
  strainFor: number;
  /** "down": easing off after hard work, a good moment to look pleased. */
  phase: "hold" | "up" | "down";
}

export interface Timeline {
  total: number;
  at: (t: number) => Moment;
  /** The position shown when motion is off: the hardest, longest-held one. */
  still: Moment;
}

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

export function effortOf(anim: FormAnim, i: number): number {
  const f = anim.frames[i];
  if (f.e !== undefined) return f.e;
  if (anim.frames.length === 1) return 1;
  return i === 0 ? 0.25 : 1;
}

export function timeline(anim: FormAnim): Timeline {
  const wide = anim.view === "front";
  const fr = anim.frames;
  const keyIdx = fr.reduce((best, _f, i) => {
    const score = (g: number) => effortOf(anim, g) * 10 + (fr[g].hold ?? 0);
    return score(i) > score(best) ? i : best;
  }, 0);
  const still: Moment = { body: resolve(fr[keyIdx].p, wide).body, effort: effortOf(anim, keyIdx), strainFor: 2, phase: "hold" };
  if (fr.length === 1) {
    // A hold: breathe, with a tiny sway, so it doesn't look frozen.
    const p = fr[0].p;
    const e = effortOf(anim, 0);
    return {
      total: 4,
      still,
      at: (t) => ({
        body: resolve({ ...p, torso: p.torso + Math.sin((t / 4) * Math.PI * 2) * 0.9 }, wide).body,
        effort: e,
        strainFor: e >= 0.8 ? (t % 8) + 0.6 : 0,
        phase: "hold",
      }),
    };
  }
  const segs: { start: number; hold: number; move: number; from: number; to: number }[] = [];
  let total = 0;
  fr.forEach((f, i) => {
    const next = (i + 1) % fr.length;
    const hold = f.hold ?? 0.3;
    const move = fr[next].move ?? 0.9;
    segs.push({ start: total, hold, move, from: i, to: next });
    total += hold + move;
  });
  return {
    total,
    still,
    at: (time) => {
      const x = ((time % total) + total) % total;
      const s = segs.find((g) => x < g.start + g.hold + g.move) ?? segs[segs.length - 1];
      const local = x - s.start;
      const e0 = effortOf(anim, s.from);
      const e1 = effortOf(anim, s.to);
      if (local <= s.hold) {
        return { body: resolve(fr[s.from].p, wide).body, effort: e0, strainFor: e0 >= 0.8 ? local : 0, phase: "hold" };
      }
      const k = ease((local - s.hold) / s.move);
      return {
        body: blend(fr[s.from].p, fr[s.to].p, k, wide),
        effort: e0 + (e1 - e0) * k,
        strainFor: 0,
        phase: e1 < e0 ? "down" : e1 > e0 ? "up" : "hold",
      };
    },
  };
}

/** Camera angles: straight from the side, and the turned view if the move needs one. */
export type View = [yaw: number, pitch: number];
export const viewsFor = (anim: FormAnim): View[] => (anim.turn || anim.tilt ? [[0, 0], [anim.turn ?? 0, anim.tilt ?? 0]] : [[0, 0]]);

/** A view box that fits the whole move at every camera angle given, never narrower than 3:4. */
export function boundsOf(anim: FormAnim, tl: Timeline, views: View[] = [[0, 0]]): [number, number, number, number] {
  const pts: Vec[] = [];
  const steps = Math.max(24, Math.round(tl.total * 8));
  for (let i = 0; i <= steps; i++) {
    const b = tl.at((i / steps) * tl.total).body;
    for (const [yaw, pitch] of views) pts.push(...jointsOf(project(b, yaw, pitch) as unknown as Body));
  }
  const pad = LEN.head + 8; // head, hair and a bit of air
  let minX = Math.min(...pts.map((p) => p[0])) - pad;
  let maxX = Math.max(...pts.map((p) => p[0])) + pad;
  let minY = Math.min(...pts.map((p) => p[1])) - pad;
  let maxY = Math.max(...pts.map((p) => p[1])) + 12;
  const turned = (x: number) => views.map(([y, p]) => camera(y, p)(x, 0, 0)[0]);
  const floorDip = Math.max(...views.map(([, p]) => 45 * Math.sin((p * Math.PI) / 180)));
  const grow = (pr: Prop) => {
    if (pr.kind === "floor" || pr.kind === "parallettes") maxY = Math.max(maxY, 9 + floorDip);
    if (pr.kind === "wall" || pr.kind === "pole") for (const x of turned(pr.x)) { minX = Math.min(minX, x - 12); maxX = Math.max(maxX, x + 12); }
    if (pr.kind === "box") { minX = Math.min(minX, ...turned(pr.x).map((x) => x - 6)); maxX = Math.max(maxX, ...turned(pr.x + pr.w).map((x) => x + 6)); minY = Math.min(minY, -pr.h - 6); }
    if (pr.kind === "bar" || pr.kind === "rings") minY = Math.min(minY, pr.y - 14);
    if (pr.kind === "barFront") { minX = Math.min(minX, pr.x1 - 6); maxX = Math.max(maxX, pr.x2 + 6); minY = Math.min(minY, pr.y - 12); }
  };
  anim.props.forEach(grow);
  const w = maxX - minX;
  const h = maxY - minY;
  if (w < h * 0.75) {
    const extra = (h * 0.75 - w) / 2;
    minX -= extra;
    maxX += extra;
  }
  return [minX, minY, maxX - minX, maxY - minY];
}
