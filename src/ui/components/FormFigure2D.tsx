// An athlete acting out a move, drawn like an anatomy chart with the skin off: every muscle red,
// rounded and lit, with its fibres and the pale tendons between, and the muscles the move works
// lit up in amber.
// Moves a flat side view can't explain are shown from another angle.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactElement } from "react";
import { anatomy, type Grip, type Group } from "../../form/anatomy";
import { shoutsFor, wrap } from "../../form/fun";
import { boundsOf, timeline, viewsFor, type Moment, type View } from "../../form/motion";
import { MUSCLE_INFO, type Muscle } from "../../form/muscles";
import { FORM, type FormAnim, type Prop } from "../../form/poses";
import { camera, dir, project, resolve, type Body, type Projected, type Vec } from "../../form/skeleton";
import { cx } from "./ui";

const C = {
  ink: "#ffffff",
  line: "#160406",
  farLine: "#160406",
  /** The head: pale, like bone. */
  skin: "#d9d3cc",
  skinFar: "#a09993",
  shorts: "#2e2e2e",
  shade: "#5b524c",
  shine: "#ffe6e2",
  /** Ink for the face. */
  stroke: "#3a2624",
  bg: "#141414",
  prop: "#7a7a7a",
  propHi: "#a3a3a3",
  amber: "#e9a640",
  amberLine: "#8f5a19",
  /** Helping muscles: a paler, quieter amber. */
  amberSoft: "#c7a274",
};
/** The skinned body: muscle reds and tendon whites. */
const M = {
  base: "#7a1b27",
  baseFar: "#4b1118",
  muscle: "#a8283a",
  muscleFar: "#6d1a24",
  belly: "#dc5c68",
  bellyFar: "#88303a",
  fibre: "#5a0d17",
  groove: "#43090f",
  tendon: "#e2d9d5",
  tendonFar: "#9e9893",
  tendonBelly: "#ffffff",
  tendonLine: "#aaa3a3",
  shade: "#1e0408",
  contour: "#2a070c",
  /** The face's muscles, sculpted in the head's own pale tone. */
  face: "#cbc2bb",
  faceLine: "#998f88",
  amberBelly: "#ffd788",
};
const HEAD_R = 11;
const RAD = Math.PI / 180;

type Box = [number, number, number, number];
type Cam = ReturnType<typeof camera>;
/** Where the camera is: turned (yaw) and raised to look down (pitch). */
interface View3 { yaw: number; pitch: number }

const addV = (p: Vec, q: Vec, k = 1): Vec => [p[0] + q[0] * k, p[1] + q[1] * k];
const unit = (v: Vec): Vec => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

// ---------- the figure ----------
/** One limb, or the torso: deep flesh, every muscle and tendon with its fibres, briefs, the
 * worked muscles in amber, tendons lying over them, then light and shadow. */
function BodyGroup({ g, lit, help, ids }: { g: Group; lit: Set<Muscle>; help: Set<Muscle>; ids: Fills }) {
  const far = g.far;
  const filled = g.regions.filter((r) => r.look !== "line");
  const creases = g.regions.filter((r) => r.look === "line" || r.ink.length);
  const loud = filled.filter((r) => r.muscle && lit.has(r.muscle));
  const soft = filled.filter((r) => r.muscle && !lit.has(r.muscle) && help.has(r.muscle));
  const layer = (rs: typeof filled, key: string) => {
    const muscles = rs.filter((r) => r.look === "muscle");
    const tendons = rs.filter((r) => r.look === "tendon");
    return (
      <g key={key} pointerEvents="none">
        {rs.map((r, i) => (
          <path key={`r${i}`} d={r.d} fill={`url(#${r.look === "tendon" ? (far ? ids.tendonFar : ids.tendon) : far ? ids.muscleFar : ids.muscle})`} stroke={M.groove} strokeWidth={0.45} strokeLinejoin="round" />
        ))}
        <g opacity={far ? 0.2 : 0.38}>
          {muscles.map((r, i) => r.belly && <path key={`b${i}`} d={r.belly} fill={far ? M.bellyFar : M.belly} />)}
        </g>
        <g opacity={far ? 0.15 : 0.35}>{tendons.map((r, i) => r.belly && <path key={`w${i}`} d={r.belly} fill={M.tendonBelly} />)}</g>
        <path d={muscles.flatMap((r) => r.lines).join("")} fill="none" stroke={M.fibre} strokeWidth={0.32} strokeLinecap="round" opacity={far ? 0.4 : 0.6} />
        <path d={tendons.flatMap((r) => r.lines).join("")} fill="none" stroke={M.tendonLine} strokeWidth={0.3} strokeLinecap="round" opacity={0.7} />
      </g>
    );
  };
  return (
    <g>
      {/* Thin line where this part overlaps the body behind it; the outer contour is drawn once, behind everything. */}
      {g.shapes.map((d, i) => <path key={`o${i}`} d={d} fill="none" stroke={M.groove} strokeWidth={0.9} strokeLinejoin="round" />)}
      {g.shapes.map((d, i) => <path key={`f${i}`} d={d} fill={far ? M.baseFar : M.base} />)}
      {layer(filled.filter((r) => !r.over), "under")}
      <g opacity={far ? 0.5 : 0.85} fill="none" stroke={M.groove} strokeWidth={0.7} strokeLinecap="round" strokeLinejoin="round">
        {creases.flatMap((r, i) => r.ink.map((d, j) => <path key={`q${i}-${j}`} d={d} />))}
      </g>
      {g.shorts.map((d, i) => <path key={`p${i}`} d={d} fill={C.shorts} stroke={C.shorts} strokeWidth={0.6} strokeLinejoin="round" />)}
      {g.hem.map((d, i) => <path key={`m${i}`} d={d} fill="none" stroke={M.groove} strokeWidth={0.7} strokeLinecap="round" />)}
      <g opacity={far ? 0.4 : 0.72}>
        {soft.map((r, i) => <path key={`s${i}`} data-m={r.muscle} data-w="help" d={r.d} fill={C.amberSoft} stroke={C.amberLine} strokeWidth={0.5} strokeLinejoin="round" />)}
        <path d={soft.flatMap((r) => r.lines).join("")} fill="none" stroke={C.amberLine} strokeWidth={0.3} opacity={0.6} pointerEvents="none" />
      </g>
      <g className="muscle-pulse" opacity={far ? 0.55 : 1}>
        {loud.map((r, i) => <path key={`h${i}`} d={r.d} fill="none" stroke={C.amber} strokeWidth={3} strokeLinejoin="round" opacity={0.3} pointerEvents="none" />)}
        {loud.map((r, i) => <path key={`l${i}`} data-m={r.muscle} data-w="main" d={r.d} fill={`url(#${ids.amber})`} stroke={C.amberLine} strokeWidth={0.7} strokeLinejoin="round" />)}
        <g opacity={0.55} pointerEvents="none">{loud.map((r, i) => r.belly && <path key={`y${i}`} d={r.belly} fill={M.amberBelly} />)}</g>
        <path d={loud.flatMap((r) => r.lines).join("")} fill="none" stroke={C.amberLine} strokeWidth={0.38} strokeLinecap="round" opacity={0.75} pointerEvents="none" />
      </g>
      {layer(filled.filter((r) => r.over), "over")}
      <g pointerEvents="none">
        {g.shade.map((d, i) => <path key={`s${i}`} d={d} fill={M.shade} opacity={0.5} />)}
        {g.shine.map((d, i) => <path key={`h${i}`} d={d} fill={C.shine} opacity={0.24} />)}
      </g>
    </g>
  );
}

/** Ids of the shading fills, unique to each drawing on the page. */
interface Fills { muscle: string; muscleFar: string; tendon: string; tendonFar: string; amber: string }
/** A fill lit at the upper left of each shape and darker round its edges, so every muscle looks rounded. */
function Shading({ ids }: { ids: Fills }) {
  const fill = (id: string, light: string, mid: string, dark: string) => (
    <radialGradient key={id} id={id} cx="0.4" cy="0.36" r="0.72" fx="0.36" fy="0.3">
      <stop offset="0" stopColor={light} />
      <stop offset="0.55" stopColor={mid} />
      <stop offset="1" stopColor={dark} />
    </radialGradient>
  );
  return (
    <defs>
      {fill(ids.muscle, "#d9505f", M.muscle, "#701623")}
      {fill(ids.muscleFar, "#8d2b36", M.muscleFar, "#43101a")}
      {fill(ids.tendon, "#ffffff", M.tendon, "#a89f9d")}
      {fill(ids.tendonFar, "#b9b3ae", M.tendonFar, "#6f6966")}
      {fill(ids.amber, "#ffd27a", C.amber, "#b8741f")}
    </defs>
  );
}

/** Points of an ellipse in the head's own frame (x toward the face, y toward the crown). */
const ellipse = (cx0: number, cy0: number, rx: number, ry: number, from = 0, to = 360, n = 28): Vec[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (from + ((to - from) * i) / n) * RAD;
    return [cx0 + rx * Math.cos(a), cy0 + ry * Math.sin(a)];
  });

// ---------- the head ----------
// Drawn in its own frame: x toward the face, y up the head, in body units (the skull is about
// 18 tall). The outline is a profile and a front view, blended as the face turns to the camera.
const HEAD_PROFILE: Vec[] = [
  [-5.2, -9.2], [-8, -5.6], [-9.1, -1.2], [-8.8, 3.2], [-6.8, 7], [-3, 9.3], [1.4, 9.6], [5.2, 7.8],
  [7.4, 4.6], [8.1, 2.4], [8.5, 1.6], [7.8, 0.7], [8.1, -0.4], [9.9, -2.8], [10.1, -3.4], [8.7, -3.8],
  [8.5, -4.5], [8.9, -4.9], [8.2, -5.4], [8.6, -6], [7.8, -6.9], [8.3, -8.3], [7.4, -9.7], [5, -10.4],
  [2.2, -10], [-1.6, -8.4],
];
const HEAD_FRONT: Vec[] = [
  [0, 9.6], [-4.2, 8.8], [-7, 6.4], [-7.9, 2.8], [-8.5, 1.4], [-8.7, -0.6], [-8.2, -3], [-7.4, -3.6],
  [-6.9, -5.8], [-5.2, -8.4], [-2.8, -10.1], [0, -10.6], [2.8, -10.1], [5.2, -8.4], [6.9, -5.8], [7.4, -3.6],
  [8.2, -3], [8.7, -0.6], [8.5, 1.4], [7.9, 2.8], [7, 6.4], [4.2, 8.8],
];
const HEAD_N = 72;
/** The distance from the head's centre to its outline, at evenly spaced angles. */
function radial(poly: Vec[]): number[] {
  return Array.from({ length: HEAD_N }, (_, i) => {
    const a = (i / HEAD_N) * 2 * Math.PI;
    const d: Vec = [Math.cos(a), Math.sin(a)];
    let best = 0;
    poly.forEach((p, k) => {
      const q = poly[(k + 1) % poly.length];
      const e: Vec = [q[0] - p[0], q[1] - p[1]];
      const den = d[0] * e[1] - d[1] * e[0];
      if (Math.abs(den) < 1e-9) return;
      const t = (p[0] * e[1] - p[1] * e[0]) / den;
      const u = (p[0] * d[1] - p[1] * d[0]) / den;
      if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t);
    });
    return best;
  });
}
const R_PROFILE = radial(HEAD_PROFILE);
const R_FRONT = radial(HEAD_FRONT);
const mixV = (a: Vec, b: Vec, k: number): Vec => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** Muscles of the face, in the head's frame, sliding from profile (k = 0) to front (k = 1) places. */
function faceMuscles(k: number): Vec[][] {
  // Cheek and jaw: from under the eye and in front of the ear down to the jaw, round the
  // mouth's corner. The forehead, nose and chin stay pale, like bone.
  const prof: Vec[] = [[0.8, -2.2], [4, -1.2], [6.9, -1.6], [7.7, -3.9], [7.4, -6.2], [5.6, -8.8], [2.2, -9.4], [-0.9, -7.6], [-0.4, -4.4]];
  const front: Vec[] = [[3.2, -1.4], [5.6, -1], [7.6, -1.6], [8, -4], [7.4, -6.8], [5.6, -8.6], [3.4, -8.3], [2.6, -6.2], [2.4, -3.6]];
  const near = prof.map((p, i) => mixV(p, front[i], k));
  if (k <= 0.45) return [near];
  const far = front.map(([x, y]) => [-x, y] as Vec);
  return [near, far];
}

/** A head with a real shape: brow, nose, lips and chin in profile, an oval face from the front. */
function Head({ body, P, cam, wide, far, fill }: { body: Body; P: Projected; cam: Cam; wide: boolean; far: boolean; fill: string }) {
  const H = P.head;
  const A = body.angles;
  const u2 = dir(A.head);
  const uC = cam(u2[0], u2[1], 0);
  const up = unit([uC[0], uC[1]]);
  const f2 = dir(A.head + 90);
  const fC = cam(f2[0], f2[1], 0);
  // How much the face points at the camera: 1 = straight at us, 0 = profile.
  const k = wide ? 1 : Math.min(1, Math.abs(fC[2]));
  const away = !wide && fC[2] < -0.35;
  let fwd: Vec = [fC[0], fC[1]];
  const fl = Math.hypot(fwd[0], fwd[1]);
  // Keep the face on the side it points to; from the front, any sideways axis will do.
  const side: Vec = [-up[1], up[0]];
  fwd = fl > 0.05 ? [fwd[0] / fl, fwd[1] / fl] : side[0] * fwd[0] + side[1] * fwd[1] < 0 ? [-side[0], -side[1]] : side;
  const T = ([x, y]: Vec): Vec => addV(addV(H, fwd, x), up, y);
  const str = (pts: Vec[]) => pts.map((p) => { const q = T(p); return `${q[0].toFixed(2)} ${q[1].toFixed(2)}`; }).join("L");
  const closed = (pts: Vec[]) => `M${str(pts)}Z`;
  const open = (pts: Vec[]) => `M${str(pts)}`;
  // Seen from behind there is no face: blend toward the plain front oval instead.
  const kk = away ? 1 : k;
  const outline: Vec[] = R_PROFILE.map((rp, i) => {
    const a = (i / HEAD_N) * 2 * Math.PI;
    const r = rp + (R_FRONT[i] - rp) * kk;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
  const line = M.contour;
  const dark: Vec = [0.5, 0.86]; // on screen: toward the lower right
  const sa = (Math.atan2(dark[0] * up[0] + dark[1] * up[1], dark[0] * fwd[0] + dark[1] * fwd[1]) * 180) / Math.PI;
  const rim = (deg: number, inset: number): Vec => {
    const i = Math.round(((((deg % 360) + 360) % 360) / 360) * HEAD_N) % HEAD_N;
    const [x, y] = outline[i];
    return [x * inset, y * inset];
  };
  const shadeArc: Vec[] = [
    ...Array.from({ length: 15 }, (_, i) => rim(sa - 75 + (150 * i) / 14, 0.99)),
    ...Array.from({ length: 15 }, (_, i) => rim(sa + 75 - (150 * i) / 14, 0.99 - 0.22 * Math.sin((Math.PI * i) / 14))),
  ];
  // Features slide from their profile place to their front place as the face turns.
  const at = (prof: Vec, front: Vec) => mixV(prof, front, k);
  const eye = (c: Vec, w: number) => ellipse(c[0], c[1], w, 0.62, 0, 360, 12);
  const near = at([6.1, 0.5], [3.1, 0.5]);
  const farEye = at([8.6, 0.5], [-3.1, 0.5]);
  const eyeW = 1.05 + 0.35 * k;
  const brow = (a: Vec, b: Vec): Vec[] => [a, mixV(a, b, 0.5).map((v, i) => v + (i ? 0.35 : 0)) as Vec, b];
  const mouth: Vec[] = [at([7.1, -5.35], [-2.1, -5.7]), at([7.6, -5.5], [0, -5.95]), at([8.3, -5.3], [2.1, -5.7])];
  const ink = { fill: "none", stroke: C.stroke, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <g>
      <path d={closed(outline)} fill="none" stroke={line} strokeWidth={1.5} strokeLinejoin="round" />
      <path d={closed(outline)} fill={far ? C.skinFar : C.skin} />
      {/* The face's own muscles: chewing muscle on the jaw, the fan at the temple, the cheek. */}
      {!away && (
        <g opacity={0.96}>
          {faceMuscles(k).map((m, i) => (
            <g key={i}>
              <path d={closed(m)} fill={fill} stroke={M.faceLine} strokeWidth={0.35} strokeLinejoin="round" />
              {/* Fibres, from the cheekbone down and back to the jaw. */}
              <path d={[0.25, 0.45, 0.65].map((f) => open([mixV(m[1], m[2], f), mixV(m[7], m[6], f)])).join("")} fill="none" stroke={M.faceLine} strokeWidth={0.28} opacity={0.7} />
            </g>
          ))}
        </g>
      )}
      {/* Shadow: a crescent on the side away from the light (which comes from the upper left). */}
      <path d={closed(shadeArc)} fill={C.shade} opacity={0.3} />
      {!away && (
        <g opacity={far ? 0.6 : 1}>
          {k < 0.75 && (
            // Ear: rim and inner fold, behind the jaw.
            <g {...ink} strokeWidth={0.8} opacity={1 - k}>
              <path d={open(ellipse(-2.4, -1.2, 1.9, 3, 70, 290, 12))} />
              <path d={open(ellipse(-2.2, -1.3, 0.8, 1.5, 90, 250, 8))} />
            </g>
          )}
          {k < 0.8 && <path d={open([[-0.8, -4.6], [1.6, -7.2], [4.6, -9.4]])} {...ink} strokeWidth={0.6} opacity={0.55 * (1 - k)} />}
          {/* Eye socket shade, eye, upper lid and brow. */}
          <path d={closed(ellipse(near[0] - 0.2, near[1] + 0.5, 1.9, 1.3, 0, 360, 12))} fill={C.shade} opacity={0.25} />
          <path d={closed(eye(near, eyeW))} fill={C.line} />
          <path d={open(brow(at([4.6, 2.3], [1.2, 2.3]), at([8.1, 2.1], [5, 2.1])))} {...ink} strokeWidth={0.95} />
          {k > 0.45 && (
            <g opacity={Math.min(1, (k - 0.45) * 3)}>
              <path d={closed(ellipse(farEye[0] + 0.2, farEye[1] + 0.5, 1.9, 1.3, 0, 360, 12))} fill={C.shade} opacity={0.25} />
              <path d={closed(eye(farEye, eyeW))} fill={C.line} />
              <path d={open(brow(at([8.4, 2.1], [-1.2, 2.3]), at([9, 2], [-5, 2.1])))} {...ink} strokeWidth={0.95} />
            </g>
          )}
          {/* Nose: the wing of the nostril in profile, the bridge and base from the front. */}
          {k < 0.6 ? (
            <path d={open(ellipse(8.3 + 0.0, -3.1, 0.9, 0.7, 100, 280, 8))} {...ink} strokeWidth={0.7} />
          ) : (
            <path d={open([[0.4, 0.4], [0.9, -2.6], [0.2, -3.5], [-1, -3.3]])} {...ink} strokeWidth={0.75} opacity={k} />
          )}
          <path d={open(mouth)} {...ink} strokeWidth={0.8} />
        </g>
      )}
    </g>
  );
}

/** Bar and parallette sizes, shared by the drawing of the prop and the hand closing round it. */
const BAR_R = 3.2;
const PAR_R = 3;
const PAR_TOP = -14;
const gripsOf = (props: Prop[]): Grip[] =>
  props.flatMap((p): Grip[] =>
    p.kind === "bar" ? [{ x: p.x, y: p.y, r: BAR_R }] : p.kind === "parallettes" ? [{ x: p.x, y: PAR_TOP, r: PAR_R }] : [],
  );

/** The body, with `mid` (whatever the hands hold) slotted in behind the near arm and in front of the far one. */
function Figure({ m, muscles, help = [], view, wide, props, mid, breath = 0 }: { m: Moment; muscles: Muscle[]; help?: Muscle[]; view: View3; wide: boolean; props: Prop[]; mid: ReactElement; breath?: number }) {
  const weight = props.some((p) => p.kind === "weight");
  const uid = useId().replace(/:/g, "");
  const ids: Fills = { muscle: `${uid}m`, muscleFar: `${uid}mf`, tendon: `${uid}t`, tendonFar: `${uid}tf`, amber: `${uid}a` };
  const body = m.body;
  const { P, groups } = anatomy(body, view.yaw, view.pitch, wide, gripsOf(props), breath);
  const cam = camera(view.yaw, view.pitch);
  const lit = new Set(muscles);
  const helping = new Set(help);
  // The head goes in just after the torso, or in front of a limb it sits clearly ahead of.
  const headDepth = wide ? 0.5 : P.depth.head + 4;
  const els: ReactElement[] = [];
  let headDrawn = false;
  const head = () => {
    headDrawn = true;
    els.push(<Head key="head" body={body} P={P} cam={cam} wide={wide} far={false} fill={M.face} />);
  };
  // Comic inking: one heavy line round the whole figure, drawn first so only the outside shows.
  els.push(
    <g key="contour" fill="none" stroke={M.contour} strokeWidth={1.4} strokeLinejoin="round" pointerEvents="none">
      {groups.flatMap((g) => g.shapes.map((d, i) => <path key={`${g.key}${i}`} d={d} />))}
    </g>,
  );
  let midDrawn = false;
  for (const g of groups) {
    if (!headDrawn && g.key !== "torso" && g.depth > headDepth && els.length > 0) head();
    if (!midDrawn && g.depth > 4) {
      midDrawn = true;
      els.push(<g key="mid">{mid}</g>);
    }
    els.push(<BodyGroup key={g.key} g={g} lit={lit} help={helping} ids={ids} />);
    if (g.key === "torso" && weight) els.push(<Weight key="weight" at={P.hip} />);
  }
  if (!headDrawn) head();
  if (!midDrawn) els.push(<g key="mid">{mid}</g>);
  // X-ray: main muscles on the near side show faintly through a leg or arm in front of them.
  const xray = groups.filter((g) => !g.far).flatMap((g) => g.regions.filter((r) => r.muscle && lit.has(r.muscle)));
  els.push(
    <g key="xray" className="muscle-pulse" fill={C.amber} fillOpacity={0.16} stroke={C.amber} strokeOpacity={0.75} strokeWidth={0.55} strokeDasharray="1.4 1.2" strokeLinejoin="round">
      {xray.map((r, i) => <path key={i} data-m={r.muscle} data-w="xray" d={r.d} />)}
    </g>,
  );
  return <g><Shading ids={ids} />{els}</g>;
}

function Weight({ at }: { at: Vec }) {
  const [x, y] = at;
  return (
    <g stroke={C.prop} fill="none" strokeWidth={1.6}>
      <path d={`M${x - 3} ${y + 2} Q ${x + 2} ${y + 20} ${x + 3} ${y + 27}`} />
      <circle cx={x + 3} cy={y + 35} r={8} fill={C.bg} strokeWidth={2.4} />
      <text x={x + 3} y={y + 38} fontSize={7} textAnchor="middle" fill={C.propHi} stroke="none" fontWeight={700}>kg</text>
    </g>
  );
}

/** Things the hands grip are drawn over the hands, so the grip reads clearly. */
const GRIPPED = new Set<Prop["kind"]>(["bar", "barFront", "rings", "pole", "parallettes"]);

function Props({ props, box, layer, view }: { props: Prop[]; box: Box; layer: "back" | "mid"; view: View3 }) {
  const [x0, y0, w, h] = box;
  const x1 = x0 + w;
  const y1 = y0 + h;
  const cam = camera(view.yaw, view.pitch);
  const at = (x: number, y = 0, z = 0): Vec => {
    const [X, Y] = cam(x, y, z);
    return [X, Y];
  };
  const tx = (x: number) => at(x)[0];
  const across = Math.hypot(...at(0, 0, 1)) > 0.08;
  const poly = (pts: Vec[]) => `M${pts.map((p) => p.join(" ")).join("L")}Z`;
  const out: ReactElement[] = [];
  props.forEach((p, i) => {
    if (GRIPPED.has(p.kind) !== (layer === "mid")) return;
    const k = `p${i}`;
    switch (p.kind) {
      case "floor": {
        if (view.pitch > 2) {
          // Seen from above: a patch of floor.
          const pts: Vec[] = [at(x0, 0, -40), at(x1, 0, -40), at(x1, 0, 40), at(x0, 0, 40)];
          out.push(<path key={k} d={poly(pts)} fill={C.prop} fillOpacity={0.06} stroke={C.prop} strokeWidth={1} strokeOpacity={0.7} />);
          for (let x = Math.ceil(x0 / 24) * 24; x < x1; x += 24) {
            const a = at(x, 0, -40);
            const b = at(x, 0, 40);
            out.push(<line key={`${k}g${x}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={C.prop} strokeWidth={0.8} opacity={0.4} />);
          }
          break;
        }
        out.push(<line key={k} x1={x0} y1={0} x2={x1} y2={0} stroke={C.prop} strokeWidth={2} strokeLinecap="round" />);
        for (let x = Math.ceil(x0 / 12) * 12; x < x1; x += 12) out.push(<line key={`${k}h${x}`} x1={x} y1={1.5} x2={x - 6} y2={8} stroke={C.prop} strokeWidth={1.1} opacity={0.6} />);
        break;
      }
      case "wall": {
        const s = p.room === "right" ? -1 : 1;
        const x = tx(p.x);
        out.push(<line key={k} x1={x} y1={0} x2={x} y2={y0} stroke={C.prop} strokeWidth={2} strokeLinecap="round" />);
        for (let y = -6; y > y0; y -= 12) out.push(<line key={`${k}h${y}`} x1={x + s * 1.5} y1={y} x2={x + s * 8} y2={y - 6} stroke={C.prop} strokeWidth={1.1} opacity={0.6} />);
        break;
      }
      case "wallBehind":
        out.push(<rect key={k} x={p.x1} y={p.top} width={p.x2 - p.x1} height={-p.top} fill="none" stroke={C.prop} strokeWidth={1} strokeDasharray="4 5" opacity={0.7} />);
        break;
      case "bar": {
        // The bar runs across the body, so it shows as a dot from the side and a line when turned.
        const a = at(p.x, p.y, -34);
        const b = at(p.x, p.y, 34);
        const c = at(p.x, p.y);
        if (c[1] - 12 > y0) out.push(<line key={`${k}m`} x1={c[0]} y1={c[1]} x2={c[0]} y2={y0} stroke={C.prop} strokeWidth={1.2} strokeDasharray="3 4" opacity={0.6} />);
        if (across) out.push(<line key={`${k}l`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={C.propHi} strokeWidth={BAR_R * 2} strokeLinecap="round" />);
        else out.push(<circle key={k} cx={c[0]} cy={c[1]} r={BAR_R} fill={C.propHi} stroke={C.bg} strokeWidth={1.2} />);
        break;
      }
      case "barFront":
        out.push(<line key={k} x1={p.x1} y1={p.y} x2={p.x2} y2={p.y} stroke={C.propHi} strokeWidth={5} strokeLinecap="round" />);
        break;
      case "parallettes": {
        // Two low bars running front to back, one under each hand, each on a foot at both ends.
        (across ? [-16, 16] : [0]).forEach((z, j) => {
          const [x0, y0] = at(p.x - 17, 0, z);
          const [x1, y1] = at(p.x + 17, 0, z);
          const leg = (x: number, y: number, d: number) => (
            <>
              <line x1={x + d} y1={y + PAR_TOP} x2={x + d} y2={y} />
              <line x1={x + d - 5} y1={y} x2={x + d + 5} y2={y} />
            </>
          );
          out.push(
            <g key={`${k}${j}`} stroke={C.prop} strokeWidth={2} strokeLinecap="round" fill="none">
              {leg(x0, y0, 3)}
              {leg(x1, y1, -3)}
              <line x1={x0} y1={y0 + PAR_TOP} x2={x1} y2={y1 + PAR_TOP} stroke={C.propHi} strokeWidth={PAR_R * 2} />
            </g>,
          );
        });
        break;
      }
      case "box": {
        const a = tx(p.x);
        const b = tx(p.x + p.w);
        out.push(
          <g key={k} stroke={C.prop} strokeWidth={2} fill={C.bg}>
            <rect x={Math.min(a, b)} y={-p.h} width={Math.abs(b - a)} height={p.h} rx={3} />
            <line x1={Math.min(a, b) + 6} y1={-p.h + 8} x2={Math.max(a, b) - 6} y2={-p.h + 8} strokeWidth={1} opacity={0.5} />
          </g>,
        );
        break;
      }
      case "mats":
        for (let n = 0; n < p.n; n++) out.push(<rect key={`${k}${n}`} x={tx(p.x)} y={-(n + 1) * 5} width={tx(p.x + p.w) - tx(p.x)} height={5} rx={2} fill={C.bg} stroke={C.prop} strokeWidth={1.2} />);
        break;
      case "pole":
        out.push(<line key={k} x1={tx(p.x)} y1={y1} x2={tx(p.x)} y2={y0} stroke={C.prop} strokeWidth={6} strokeLinecap="round" />);
        break;
      case "rings": {
        (across ? [-16, 16] : [0]).forEach((z, j) => {
          const [x, y] = at(p.x, p.y, z);
          out.push(
            <g key={`${k}${j}`} stroke={C.propHi} fill="none" strokeWidth={2.2}>
              <line x1={x} y1={y0} x2={x} y2={y - 7} strokeWidth={1.4} stroke={C.prop} />
              <circle cx={x} cy={y} r={7} />
            </g>,
          );
        });
        break;
      }
      case "towel":
        out.push(<path key={k} d={`M${p.x} ${p.y1} q 4 ${(p.y2 - p.y1) / 4} 0 ${(p.y2 - p.y1) / 2} t 0 ${(p.y2 - p.y1) / 2}`} stroke={C.prop} strokeWidth={4} fill="none" strokeLinecap="round" />);
        break;
      case "weight":
        break;
    }
  });
  return <g>{out}</g>;
}

/** A coaching tip near the head, kept inside the picture. */
function Bubble({ text, head, box, age }: { text: string; head: Vec; box: Box; age: number }) {
  const lines = wrap(text, 18);
  const fs = Math.max(7.5, box[3] / 26);
  const w = Math.max(...lines.map((l) => l.length)) * fs * 0.52 + fs * 1.2;
  const h = lines.length * fs * 1.2 + fs * 0.6;
  const roomRight = box[0] + box[2] - head[0];
  const side = roomRight > head[0] - box[0] ? 1 : -1;
  let bx = side > 0 ? head[0] + HEAD_R + 6 : head[0] - HEAD_R - 6 - w;
  let by = head[1] - HEAD_R - h - 2;
  bx = Math.min(Math.max(bx, box[0] + 2), box[0] + box[2] - w - 2);
  by = Math.min(Math.max(by, box[1] + 2), box[1] + box[3] - h - 2);
  const pop = Math.min(1, age / 0.2);
  return (
    <g opacity={pop} aria-hidden="true">
      <rect x={bx} y={by} width={w} height={h} rx={fs * 0.35} fill={C.bg} fillOpacity={0.92} stroke={C.amber} strokeWidth={0.8} />
      {lines.map((l, i) => (
        <text key={i} x={bx + fs * 0.6} y={by + fs * 0.25 + (i + 1) * fs * 1.15} fontSize={fs} fill={C.ink} fontWeight={600} fontFamily="'Barlow', sans-serif">
          {l}
        </text>
      ))}
    </g>
  );
}

// ---------- component ----------
function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

const SHOUT_EVERY = 4.6;
const SHOUT_FOR = 1.9;
const hasAngle = (anim: FormAnim) => !!(anim.turn || anim.tilt);
/** Seconds for one slow breath in and out. */
const BREATH_EVERY = 3.6;
/** How far a drag can turn the body either way, in degrees. */
const SPIN_MAX = 70;
const canSpin = (anim: FormAnim) => anim.view !== "front";
/** Every camera the figure might be seen from, so the frame fits all of them. */
const allViews = (anim: FormAnim): View[] =>
  canSpin(anim) ? viewsFor(anim).flatMap(([y, p]) => [-SPIN_MAX, -35, 0, 35, SPIN_MAX].map((d): View => [y + d, p])) : viewsFor(anim);

/** Area of a closed "M x y L x y ... Z" outline. */
function areaOf(d: string): number {
  const n = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  let a = 0;
  for (let i = 0; i + 3 < n.length; i += 2) a += n[i] * n[i + 3] - n[i + 2] * n[i + 1];
  if (n.length >= 4) a += n[n.length - 2] * n[1] - n[0] * n[n.length - 1];
  return Math.abs(a) / 2;
}

/** The turn (added to the move's own view) that shows a muscle best, preferring small turns. */
function bestSpinFor(body: Body, base: View3, muscle: Muscle, wide: boolean, grips: Grip[]): number {
  let best = 0;
  let bestScore = -1;
  for (let d = -SPIN_MAX; d <= SPIN_MAX; d += 10) {
    const { groups } = anatomy(body, base.yaw + d, base.pitch, wide, grips);
    const area = groups
      .filter((g) => !g.far)
      .flatMap((g) => g.regions)
      .filter((r) => r.muscle === muscle)
      .reduce((sum, r) => sum + areaOf(r.d), 0);
    const score = area * (1 - Math.abs(d) / 400);
    if (score > bestScore + 1e-6) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}
const viewAt = (anim: FormAnim, k: number): View3 => (anim.view === "front" ? { yaw: 0, pitch: 0 } : { yaw: (anim.turn ?? 0) * k, pitch: (anim.tilt ?? 0) * k });

export function FormFigure({ stepId, label, muscles: only, playing = true, chosen = false, speed = 1, turned = true, spin = 0, snap = false, chatty = false, className }: {
  stepId: string;
  label: string;
  /** Muscles to light up; defaults to all the move works. */
  muscles?: Muscle[];
  playing?: boolean;
  /** The person pressed Play themselves, so it moves even when their device asks for less motion. */
  chosen?: boolean;
  speed?: number;
  /** For moves that need it, look from the other angle (default) rather than straight from the side. */
  turned?: boolean;
  /** Extra turn of the body, in degrees (from dragging or a muscle tap). */
  spin?: number;
  /** Follow `spin` exactly (while dragging) instead of easing toward it. */
  snap?: boolean;
  /** Let the figure shout tips in speech bubbles. */
  chatty?: boolean;
  className?: string;
}) {
  const anim = FORM[stepId];
  const reduced = usePrefersReducedMotion();
  const tl = useMemo(() => (anim ? timeline(anim) : undefined), [anim]);
  const box = useMemo<Box>(() => (anim && tl ? boundsOf(anim, tl, allViews(anim)) : [0, 0, 1, 1]), [anim, tl]);
  const target = anim && hasAngle(anim) && turned ? 1 : 0;
  const [time, setTime] = useState(0);
  // 0 = plain side view, 1 = the move's other angle; eased in between.
  const [angle, setAngle] = useState(target);
  const [visible, setVisible] = useState(false);
  const ref = useRef<SVGSVGElement>(null);
  const targetRef = useRef(target);
  targetRef.current = target;
  const [spinNow, setSpinNow] = useState(spin);
  const spinRef = useRef(spin);
  spinRef.current = spin;
  const still = reduced && !chosen;

  // The body turns smoothly toward a new spin, or follows a finger exactly while dragging.
  useEffect(() => {
    if (snap || still) {
      setSpinNow(spin);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let done = false;
      setSpinNow((a) => {
        const next = a + (spinRef.current - a) * Math.min(1, dt * 6);
        done = Math.abs(spinRef.current - next) < 0.2;
        return done ? spinRef.current : next;
      });
      if (!done) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [spin, snap, still]);
  const animate = playing && !still && visible;

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "80px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // The camera swings round smoothly when the view is switched, even while paused.
  useEffect(() => {
    if (still) {
      setAngle(target);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const turn = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let done = false;
      setAngle((a) => {
        const next = a + (targetRef.current - a) * Math.min(1, dt * 5);
        done = Math.abs(targetRef.current - next) < 0.01;
        return done ? targetRef.current : next;
      });
      if (!done) raf = requestAnimationFrame(turn);
    };
    raf = requestAnimationFrame(turn);
    return () => cancelAnimationFrame(raf);
  }, [target, still]);

  useEffect(() => {
    if (!animate) return;
    let raf = 0;
    let last = performance.now();
    // Redraw at most 30 times a second: smooth enough for a drawing, and easy on phone batteries.
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 32) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setTime((t) => t + dt * speed);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate, speed]);

  if (!anim || !tl) return null;
  const m = still ? tl.still : tl.at(time);
  const muscles = only ?? anim.muscles;
  const help = only ? [] : anim.help;
  const names = muscles.map((x) => MUSCLE_INFO[x].name.toLowerCase()).join(", ");
  const helpNames = help.map((x) => MUSCLE_INFO[x].name.toLowerCase()).join(", ");
  const shouts = shoutsFor(stepId);
  const sinceShout = time % SHOUT_EVERY;
  const shout = chatty && !still && time > 1.2 && sinceShout < SHOUT_FOR && m.effort > 0.5 ? shouts[Math.floor(time / SHOUT_EVERY) % shouts.length] : undefined;
  const wide = anim.view === "front";
  const base = viewAt(anim, angle);
  const view = canSpin(anim) ? { ...base, yaw: base.yaw + spinNow } : base;
  const head = project(m.body, view.yaw, view.pitch).head;
  return (
    <svg
      ref={ref}
      viewBox={box.join(" ")}
      className={cx("block w-full", className)}
      role="img"
      aria-label={`${label}, drawn${animate ? " and moving" : ""}. Works: ${names}${helpNames ? `; helped by ${helpNames}` : ""}.`}
    >
      <Props props={anim.props} box={box} layer="back" view={view} />
      <Figure m={m} muscles={muscles} help={help} view={view} wide={wide} props={anim.props} breath={still ? 0 : (1 - Math.cos((time * 2 * Math.PI) / BREATH_EVERY)) / 2} mid={<Props props={anim.props} box={box} layer="mid" view={view} />} />
      {shout && <Bubble text={shout} head={head} box={box} age={sinceShout} />}
    </svg>
  );
}

/** The figure with play/pause, slow motion, a turn button where it helps, and muscles you can tap to see on their own. */
export function FormViewer({ stepId, label, compact }: { stepId: string; label: string; compact?: boolean }) {
  const anim = FORM[stepId];
  const reduced = usePrefersReducedMotion();
  // With "reduce motion" on, start still and let the person press Play.
  const [playing, setPlaying] = useState(() => !reduced);
  const [chosen, setChosen] = useState(false);
  const [slow, setSlow] = useState(false);
  const [turned, setTurned] = useState(true);
  const [focus, setFocus] = useState<Muscle | null>(null);
  const [spin, setSpin] = useState(0);
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const still = useMemo(() => (anim ? timeline(anim).still.body : undefined), [anim]);
  if (!anim) return null;
  const spinnable = canSpin(anim);
  const clampSpin = (v: number) => Math.max(-SPIN_MAX, Math.min(SPIN_MAX, v));
  const pick = (x: Muscle | null) => {
    setFocus(x);
    if (!x || !spinnable || !still) return;
    // Turn the body so the chosen muscle faces us.
    const base = viewAt(anim, hasAngle(anim) && turned ? 1 : 0);
    setSpin(bestSpinFor(still, base, x, false, gripsOf(anim.props)));
  };
  const btn = "min-h-9 rounded-lg px-2.5 text-xs font-600";
  return (
    <div>
      <div
        className={cx("relative overflow-hidden rounded-2xl bg-bg/70 ring-1 ring-line", spinnable && "cursor-grab touch-pan-y select-none focus-visible:outline-2 focus-visible:outline-amber", dragging && "cursor-grabbing")}
        {...(spinnable
          ? {
              tabIndex: 0,
              "aria-label": "Drawing. Use the left and right arrow keys to turn the body.",
              onKeyDown: (e: KeyboardEvent) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  setSpin((v) => clampSpin(v + (e.key === "ArrowLeft" ? -15 : 15)));
                }
              },
              onPointerDown: (e: PointerEvent) => {
                if ((e.target as HTMLElement).closest("button")) return;
                drag.current = { x: e.clientX, from: spin, moved: false };
              },
              onPointerMove: (e: PointerEvent) => {
                const d = drag.current;
                if (!d) return;
                const dx = e.clientX - d.x;
                if (!d.moved && Math.abs(dx) < 6) return;
                if (!d.moved) {
                  d.moved = true;
                  setDragging(true);
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                }
                setSpin(clampSpin(d.from + dx * 0.6));
              },
              onPointerUp: () => {
                drag.current = null;
                setDragging(false);
              },
              onPointerCancel: () => {
                drag.current = null;
                setDragging(false);
              },
            }
          : {})}
      >
        <FormFigure stepId={stepId} label={label} playing={playing} chosen={chosen} speed={slow ? 0.45 : 1} turned={turned} spin={spin} snap={dragging} chatty muscles={focus ? [focus] : undefined} className={compact ? "max-h-56" : "max-h-80"} />
      </div>
      <div className="mt-1.5 flex flex-wrap justify-end gap-1.5">
        {(anim.turn || anim.tilt) && (
          <button type="button" onClick={() => { setTurned((v) => !v); setSpin(0); }} aria-pressed={!turned} className={cx(btn, "bg-raised/90 text-mute")}>
            {turned ? "Plain side view" : "Other angle"}
          </button>
        )}
        {spinnable && spin !== 0 && !hasAngle(anim) && (
          <button type="button" onClick={() => setSpin(0)} className={cx(btn, "bg-raised/90 text-mute")}>
            Side view
          </button>
        )}
        <button type="button" onClick={() => setSlow((v) => !v)} aria-pressed={slow} className={cx(btn, slow ? "bg-amber text-bg" : "bg-raised/90 text-mute")}>
          Slow
        </button>
        <button type="button" onClick={() => { setChosen(true); setPlaying((v) => !v); }} className={cx(btn, "bg-raised/90 text-chalk")} aria-label={playing ? "Pause the drawing" : "Play the drawing"}>
          {playing ? "Pause" : "Play"}
        </button>
      </div>
      {anim.note && turned && <p className="mt-2 text-xs text-mute">{anim.note}</p>}
      {/* During a workout the muscles only get in the way of the instructions. */}
      {!compact && <div className="mt-2">
        <p className="mb-1.5 text-xs text-mute">
          {focus ? MUSCLE_INFO[focus].where : `Bright: doing most of the work. Pale: helping. Tap one to see just that one${spinnable ? ", or drag the drawing to turn it" : ""}.`}
        </p>
        {([["Main", anim.muscles, true], ["Helping", anim.help, false]] as const).map(([title, list, main]) =>
          list.length ? (
            <div key={title} className="mb-2">
              <p className="mb-1 text-xs text-mute">{title}</p>
              <div className="flex flex-wrap gap-1.5">
              {list.map((x) => (
                <button
                  key={x}
                  type="button"
                  aria-pressed={focus === x}
                  onClick={() => pick(focus === x ? null : x)}
                  className={cx(
                    "min-h-9 rounded-full border px-3 text-sm",
                    focus === x ? "border-amber bg-amber/20 text-amber" : main ? "border-amber/50 text-chalk" : "border-dashed border-line text-mute",
                  )}
                >
                  <span aria-hidden="true" className={cx("mr-1.5 inline-block h-2 w-2 rounded-full align-middle", main ? "bg-amber" : "bg-amber/45")} />
                  {MUSCLE_INFO[x].name}
                </button>
              ))}
              </div>
            </div>
          ) : null,
        )}
      </div>}
    </div>
  );
}

export const hasForm = (stepId: string) => !!FORM[stepId];

/** One key frame, drawn still, from the side or from the move's other angle (for reviewing drawings). */
export function FormStill({ stepId, frame, angled = true, className }: { stepId: string; frame: number; angled?: boolean; className?: string }) {
  const anim = FORM[stepId];
  const tl = useMemo(() => (anim ? timeline(anim) : undefined), [anim]);
  if (!anim || !tl || !anim.frames[frame]) return null;
  const box = boundsOf(anim, tl, viewsFor(anim));
  const wide = anim.view === "front";
  const view = viewAt(anim, angled ? 1 : 0);
  const body = resolve(anim.frames[frame].p, wide).body;
  const m: Moment = { body, effort: frame === 0 && anim.frames.length > 1 ? 0.25 : 1, strainFor: 1, phase: "hold" };
  return (
    <svg viewBox={box.join(" ")} className={cx("block w-full", className)} role="img" aria-label={`${stepId}, position ${frame + 1}`}>
      <Props props={anim.props} box={box} layer="back" view={view} />
      <Figure m={m} muscles={anim.muscles} help={anim.help} view={view} wide={wide} props={anim.props} mid={<Props props={anim.props} box={box} layer="mid" view={view} />} />
    </svg>
  );
}
