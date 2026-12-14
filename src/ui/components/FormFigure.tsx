// An athlete acting out a move, drawn like an anatomy chart: a lit, rounded body with its
// muscles outlined, and the ones the move works filled in amber with their fibres showing.
// Moves a flat side view can't explain are shown from another angle.
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { anatomy, type Grip, type Group } from "../../form/anatomy";
import { shoutsFor, wrap } from "../../form/fun";
import { boundsOf, timeline, viewsFor, type Moment } from "../../form/motion";
import { MUSCLE_INFO, type Muscle } from "../../form/muscles";
import { FORM, type FormAnim, type Prop } from "../../form/poses";
import { camera, dir, project, resolve, type Body, type Projected, type Vec } from "../../form/skeleton";
import { cx } from "./ui";

const C = {
  ink: "#ece8e1",
  line: "#0c1016",
  farLine: "#0c1016",
  skin: "#8a95a3",
  skinFar: "#5d6775",
  shorts: "#27313d",
  shade: "#2c3440",
  shine: "#e6ecf2",
  /** Comic ink strokes for muscle definition and bones. */
  stroke: "#1a2029",
  bg: "#1b232e",
  prop: "#6f7a88",
  propHi: "#8e98a5",
  amber: "#e9a640",
  amberLine: "#8f5a19",
  /** Helping muscles: a paler, quieter amber. */
  amberSoft: "#c7a274",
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
/** One limb, or the torso: outline, flesh, ink lines, shorts, worked muscles, then light and shadow. */
function BodyGroup({ g, lit, help }: { g: Group; lit: Set<Muscle>; help: Set<Muscle> }) {
  const quiet = g.regions.filter((r) => !r.muscle || (!lit.has(r.muscle) && !help.has(r.muscle)));
  const loud = g.regions.filter((r) => r.muscle && lit.has(r.muscle));
  const soft = g.regions.filter((r) => r.muscle && !lit.has(r.muscle) && help.has(r.muscle));
  return (
    <g>
      {g.shapes.map((d, i) => <path key={`o${i}`} d={d} fill="none" stroke={g.far ? C.farLine : C.line} strokeWidth={2.2} strokeLinejoin="round" />)}
      {g.shapes.map((d, i) => <path key={`f${i}`} d={d} fill={g.far ? C.skinFar : C.skin} />)}
      <g opacity={g.far ? 0.5 : 0.8} fill="none" stroke={C.stroke} strokeWidth={0.85} strokeLinecap="round" strokeLinejoin="round">
        {quiet.flatMap((r, i) => r.ink.map((d, j) => <path key={`q${i}-${j}`} d={d} />))}
      </g>
      {g.shorts.map((d, i) => <path key={`p${i}`} d={d} fill={C.shorts} stroke={C.line} strokeWidth={1} strokeLinejoin="round" />)}
      {g.hem.map((d, i) => <path key={`m${i}`} d={d} fill="none" stroke={C.line} strokeWidth={1.4} strokeLinecap="round" />)}
      <g opacity={g.far ? 0.4 : 0.7}>
        {soft.map((r, i) => <path key={`s${i}`} data-m={r.muscle} data-w="help" d={r.d} fill={C.amberSoft} stroke={C.amberLine} strokeWidth={0.5} strokeLinejoin="round" />)}
      </g>
      <g className="muscle-pulse" opacity={g.far ? 0.55 : 1}>
        {loud.map((r, i) => <path key={`h${i}`} d={r.d} fill="none" stroke={C.amber} strokeWidth={3} strokeLinejoin="round" opacity={0.3} pointerEvents="none" />)}
        {loud.map((r, i) => (
          <g key={`l${i}`}>
            <path data-m={r.muscle} data-w="main" d={r.d} fill={C.amber} stroke={C.amberLine} strokeWidth={0.7} strokeLinejoin="round" />
            {r.lines.map((l, j) => <path key={j} d={l} fill="none" stroke={C.amberLine} strokeWidth={0.45} strokeLinecap="round" opacity={0.8} pointerEvents="none" />)}
          </g>
        ))}
      </g>
      <g pointerEvents="none">
        {g.shade.map((d, i) => <path key={`s${i}`} d={d} fill={C.shade} opacity={0.38} />)}
        {g.shine.map((d, i) => <path key={`h${i}`} d={d} fill={C.shine} opacity={0.16} />)}
      </g>
    </g>
  );
}

/** Points of an ellipse in the head's own frame (x toward the face, y toward the crown). */
const ellipse = (cx0: number, cy0: number, rx: number, ry: number, from = 0, to = 360, n = 28): Vec[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (from + ((to - from) * i) / n) * RAD;
    return [cx0 + rx * Math.cos(a), cy0 + ry * Math.sin(a)];
  });

/** A head with a real shape: skull, jaw, nose and ear in profile, an oval face from the front. */
function Head({ body, P, cam, wide, far }: { body: Body; P: Projected; cam: Cam; wide: boolean; far: boolean }) {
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
  const S = (pts: Vec[], squash = 1 - k) => pts.map(([x, y]) => addV(addV(H, fwd, x * squash + 0), up, y));
  const mk = (pts: Vec[]) => `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L")}Z`;
  // Profile pieces (scaled flat as the face turns toward us) and front pieces (grow as it does).
  const skull = S(ellipse(-1.8 * (1 - k), 2.2, 8.8 - 1.2 * k, 9.2), 1);
  const face = S([[-3, -1], [5.6, 6.2], [7.4, 3.6], [7.6, 1.2], [10.6, -2.6], [8, -3.6], [8.4, -5.6], [7.6, -6.6], [8, -8.6], [6.4, -10.6], [3, -11], [-1.6, -8.4], [-3.6, -5]]);
  const jaw = S(ellipse(0, -3.6, 6.2 * k, 7.6, 180, 360, 14), 1);
  const ear = S(ellipse(-2.2, -0.6, 1.5, 2.6, 300, 420, 8));
  // A small almond eye: in profile near the front of the face, from the front, centred.
  const eyes = k > 0.6 ? [-3.1, 3.1].map((x) => S(ellipse(x, 1.2, 1.3, 0.7, 0, 360, 10), 1)) : [S(ellipse(5.2 * (1 - k), 1.2, 1.5, 0.75, 0, 360, 10), 1)];
  const line = far ? C.farLine : C.line;
  const shapes = [mk(skull), mk(face), ...(k > 0.05 ? [mk(jaw)] : [])];
  return (
    <g>
      {shapes.map((d, i) => <path key={`o${i}`} d={d} fill="none" stroke={line} strokeWidth={2.4} strokeLinejoin="round" />)}
      {shapes.map((d, i) => <path key={`f${i}`} d={d} fill={far ? C.skinFar : C.skin} />)}
      {!away && k < 0.7 && <path d={`M${ear.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L")}`} fill="none" stroke={C.stroke} strokeWidth={0.85} strokeLinecap="round" />}
      {!away && eyes.map((e, i) => <path key={`e${i}`} d={mk(e)} fill={C.line} />)}
      <path d={mk(S(ellipse(-1.8 * (1 - k), 2.2, 8.8 - 1.2 * k, 9.2, 200, 330, 12), 1))} fill="none" stroke={C.shade} strokeWidth={2.6} opacity={0.3} />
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
function Figure({ m, muscles, help = [], view, wide, props, mid }: { m: Moment; muscles: Muscle[]; help?: Muscle[]; view: View3; wide: boolean; props: Prop[]; mid: ReactElement }) {
  const weight = props.some((p) => p.kind === "weight");
  const body = m.body;
  const { P, groups } = anatomy(body, view.yaw, view.pitch, wide, gripsOf(props));
  const cam = camera(view.yaw, view.pitch);
  const lit = new Set(muscles);
  const helping = new Set(help);
  // The head goes in just after the torso, or in front of a limb it sits clearly ahead of.
  const headDepth = wide ? 0.5 : P.depth.head + 4;
  const els: ReactElement[] = [];
  let headDrawn = false;
  const head = () => {
    headDrawn = true;
    els.push(<Head key="head" body={body} P={P} cam={cam} wide={wide} far={false} />);
  };
  let midDrawn = false;
  for (const g of groups) {
    if (!headDrawn && g.key !== "torso" && g.depth > headDepth && els.length > 0) head();
    if (!midDrawn && g.depth > 4) {
      midDrawn = true;
      els.push(<g key="mid">{mid}</g>);
    }
    els.push(<BodyGroup key={g.key} g={g} lit={lit} help={helping} />);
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
  return <g>{els}</g>;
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
        (across ? [-16, 16] : [0]).forEach((z, j) => {
          const [x, y] = at(p.x, 0, z);
          out.push(
            <g key={`${k}${j}`} stroke={C.prop} strokeWidth={2} strokeLinecap="round" fill="none">
              <line x1={x} y1={y + PAR_TOP} x2={x - 9} y2={y} />
              <line x1={x} y1={y + PAR_TOP} x2={x + 9} y2={y} />
              <circle cx={x} cy={y + PAR_TOP} r={PAR_R} fill={C.prop} />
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
const viewAt = (anim: FormAnim, k: number): View3 => (anim.view === "front" ? { yaw: 0, pitch: 0 } : { yaw: (anim.turn ?? 0) * k, pitch: (anim.tilt ?? 0) * k });

export function FormFigure({ stepId, label, muscles: only, playing = true, chosen = false, speed = 1, turned = true, chatty = false, className }: {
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
  /** Let the figure shout tips in speech bubbles. */
  chatty?: boolean;
  className?: string;
}) {
  const anim = FORM[stepId];
  const reduced = usePrefersReducedMotion();
  const tl = useMemo(() => (anim ? timeline(anim) : undefined), [anim]);
  const box = useMemo<Box>(() => (anim && tl ? boundsOf(anim, tl, viewsFor(anim)) : [0, 0, 1, 1]), [anim, tl]);
  const target = anim && hasAngle(anim) && turned ? 1 : 0;
  const [time, setTime] = useState(0);
  // 0 = plain side view, 1 = the move's other angle; eased in between.
  const [angle, setAngle] = useState(target);
  const [visible, setVisible] = useState(false);
  const ref = useRef<SVGSVGElement>(null);
  const targetRef = useRef(target);
  targetRef.current = target;
  const still = reduced && !chosen;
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
  const view = viewAt(anim, angle);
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
      <Figure m={m} muscles={muscles} help={help} view={view} wide={wide} props={anim.props} mid={<Props props={anim.props} box={box} layer="mid" view={view} />} />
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
  if (!anim) return null;
  const btn = "min-h-9 rounded-lg px-2.5 text-xs font-600";
  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl bg-bg/70 ring-1 ring-line">
        <FormFigure stepId={stepId} label={label} playing={playing} chosen={chosen} speed={slow ? 0.45 : 1} turned={turned} chatty muscles={focus ? [focus] : undefined} className={compact ? "max-h-56" : "max-h-80"} />
        <div className="absolute right-2 bottom-2 flex gap-1.5">
          {(anim.turn || anim.tilt) && (
            <button type="button" onClick={() => setTurned((v) => !v)} aria-pressed={!turned} className={cx(btn, "bg-raised/90 text-mute")}>
              {turned ? "Plain side view" : "Other angle"}
            </button>
          )}
          <button type="button" onClick={() => setSlow((v) => !v)} aria-pressed={slow} className={cx(btn, slow ? "bg-amber text-bg" : "bg-raised/90 text-mute")}>
            Slow
          </button>
          <button type="button" onClick={() => { setChosen(true); setPlaying((v) => !v); }} className={cx(btn, "bg-raised/90 text-chalk")} aria-label={playing ? "Pause the drawing" : "Play the drawing"}>
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      </div>
      {anim.note && turned && <p className="mt-2 text-xs text-mute">{anim.note}</p>}
      <div className="mt-2">
        <p className="mb-1.5 text-xs text-mute">{focus ? MUSCLE_INFO[focus].where : "Bright: doing most of the work. Pale: helping. Tap one to see just that one."}</p>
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
                  onClick={() => setFocus(focus === x ? null : x)}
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
      </div>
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
