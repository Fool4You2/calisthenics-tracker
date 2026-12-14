// Hand-drawn, animated figure showing a move's form, with the worked muscles lit up.
import { useEffect, useId, useMemo, useRef, useState, type ReactElement } from "react";
import { MUSCLE_INFO, MUSCLE_MARKS, type Muscle, type Seg } from "../../form/muscles";
import { FORM, type FormAnim, type Prop } from "../../form/poses";
import { blend, dir, jointsOf, resolve, type Body, type Vec } from "../../form/skeleton";
import { cx } from "./ui";

const C = { chalk: "#ece8e1", fill: "#1b232e", farLine: "#8e98a5", farFill: "#161d27", prop: "#6f7a88", amber: "#ebb04b" };
const WIDTH: Record<string, number> = { torso: 21, neck: 9, ua: 11.5, fa: 9.5, hand: 7, th: 16, sh: 11.5, foot: 7.5, girdle: 13 };
const OUTLINE = 3.2;

// ---------- timeline ----------
interface Timeline {
  total: number;
  /** The body at time t (seconds, wraps). */
  at: (t: number) => Body;
  /** The pose shown when motion is off. */
  still: Body;
}

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

function timeline(anim: FormAnim): Timeline {
  const wide = anim.view === "front";
  const fr = anim.frames;
  const keyIdx = fr.reduce((best, f, i) => ((f.hold ?? 0) > (fr[best].hold ?? 0) ? i : best), 0);
  const still = resolve(fr[keyIdx].p, wide).body;
  if (fr.length === 1) {
    // A hold: breathe, with a tiny sway, so it doesn't look frozen.
    const p = fr[0].p;
    return {
      total: 4,
      still,
      at: (t) => resolve({ ...p, torso: p.torso + Math.sin((t / 4) * Math.PI * 2) * 0.9 }, wide).body,
    };
  }
  const segs: { start: number; hold: number; move: number; from: number; to: number }[] = [];
  let t = 0;
  fr.forEach((f, i) => {
    const next = (i + 1) % fr.length;
    const hold = f.hold ?? 0.3;
    const move = fr[next].move ?? 0.9;
    segs.push({ start: t, hold, move, from: i, to: next });
    t += hold + move;
  });
  return {
    total: t,
    still,
    at: (time) => {
      const x = ((time % t) + t) % t;
      const s = segs.find((g) => x < g.start + g.hold + g.move) ?? segs[segs.length - 1];
      const local = x - s.start;
      if (local <= s.hold) return resolve(fr[s.from].p, wide).body;
      return blend(fr[s.from].p, fr[s.to].p, ease((local - s.hold) / s.move), wide);
    },
  };
}

function boundsOf(anim: FormAnim, tl: Timeline): [number, number, number, number] {
  const pts: Vec[] = [];
  const steps = Math.max(24, Math.round(tl.total * 8));
  for (let i = 0; i <= steps; i++) pts.push(...jointsOf(tl.at((i / steps) * tl.total)));
  let minX = Math.min(...pts.map((p) => p[0])) - 16;
  let maxX = Math.max(...pts.map((p) => p[0])) + 16;
  let minY = Math.min(...pts.map((p) => p[1])) - 16;
  let maxY = Math.max(...pts.map((p) => p[1])) + 14;
  for (const pr of anim.props) {
    if (pr.kind === "floor") maxY = Math.max(maxY, 9);
    if (pr.kind === "wall" || pr.kind === "pole") { minX = Math.min(minX, pr.x - 12); maxX = Math.max(maxX, pr.x + 12); }
    if (pr.kind === "box") { minX = Math.min(minX, pr.x - 6); maxX = Math.max(maxX, pr.x + pr.w + 6); minY = Math.min(minY, -pr.h - 6); }
    if (pr.kind === "bar" || pr.kind === "rings") minY = Math.min(minY, pr.y - 14);
    if (pr.kind === "barFront") { minX = Math.min(minX, pr.x1 - 6); maxX = Math.max(maxX, pr.x2 + 6); minY = Math.min(minY, pr.y - 12); }
    if (pr.kind === "parallettes") maxY = Math.max(maxY, 9);
  }
  // Keep a pleasant shape: never narrower than 3:4.
  const w = maxX - minX;
  const h = maxY - minY;
  if (w < h * 0.75) {
    const extra = (h * 0.75 - w) / 2;
    minX -= extra;
    maxX += extra;
  }
  return [minX, minY, maxX - minX, maxY - minY];
}

// ---------- drawing helpers ----------
const line = (a: Vec, b: Vec, w: number, color: string, key: string) => (
  <line key={key} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={w} strokeLinecap="round" />
);

type SegDef = { a: Vec; b: Vec; w: number; ang: number; normal: number };

function segments(b: Body): Record<Seg, SegDef> {
  const A = b.angles;
  const s = (a: Vec, c: Vec, w: number, ang: number, normal: number): SegDef => ({ a, b: c, w, ang, normal });
  return {
    torso: s(b.hip, b.shoulder, WIDTH.torso, A.torso, A.torso + 90),
    ua: s(b.s1, b.elbow, WIDTH.ua, A.ua, A.ua - 90),
    fa: s(b.elbow, b.wrist, WIDTH.fa, A.fa, A.fa - 90),
    th: s(b.h1, b.knee, WIDTH.th, A.th, A.th - 90),
    sh: s(b.knee, b.ankle, WIDTH.sh, A.sh, A.sh - 90),
    ua2: s(b.s2, b.elbow2, WIDTH.ua, A.ua2, A.ua2 - 90),
    fa2: s(b.elbow2, b.wrist2, WIDTH.fa, A.fa2, A.fa2 - 90),
    th2: s(b.h2, b.knee2, WIDTH.th, A.th2, A.th2 - 90),
    sh2: s(b.knee2, b.ankle2, WIDTH.sh, A.sh2, A.sh2 - 90),
  };
}

function MuscleMarks({ body, muscles, layer, wide }: { body: Body; muscles: Muscle[]; layer: "far" | "body" | "arm"; wide: boolean }) {
  const segs = segments(body);
  const inLayer = (seg: Seg) =>
    layer === "far" ? seg.endsWith("2") : layer === "arm" ? seg === "ua" || seg === "fa" : seg === "torso" || seg === "th" || seg === "sh";
  const out: ReactElement[] = [];
  for (const m of muscles) {
    MUSCLE_MARKS[m].forEach((mk, i) => {
      if (!inLayer(mk.seg)) return;
      const sg = segs[mk.seg];
      const along = (k: number): Vec => [sg.a[0] + (sg.b[0] - sg.a[0]) * k, sg.a[1] + (sg.b[1] - sg.a[1]) * k];
      const side = wide ? 0 : mk.side;
      const off = dir(sg.normal);
      const shift = side * sg.w * 0.24;
      const p1 = along(mk.from);
      const p2 = along(mk.to);
      out.push(
        line(
          [p1[0] + off[0] * shift, p1[1] + off[1] * shift],
          [p2[0] + off[0] * shift, p2[1] + off[1] * shift],
          sg.w * mk.w,
          C.amber,
          `${m}-${i}`,
        ),
      );
    });
  }
  return <g className="muscle-glow" opacity={layer === "far" && !wide ? 0.55 : 0.95}>{out}</g>;
}

function Figure({ body, muscles, wide, weight }: { body: Body; muscles: Muscle[]; wide: boolean; weight: boolean }) {
  const A = body.angles;
  const neckEnd: Vec = [body.shoulder[0] + dir(A.head)[0] * (LEN_NECK + 3), body.shoulder[1] + dir(A.head)[1] * (LEN_NECK + 3)];
  const far = [
    { a: body.s2, b: body.elbow2, w: WIDTH.ua }, { a: body.elbow2, b: body.wrist2, w: WIDTH.fa }, { a: body.wrist2, b: body.handTip2, w: WIDTH.hand },
    { a: body.h2, b: body.knee2, w: WIDTH.th }, { a: body.knee2, b: body.ankle2, w: WIDTH.sh }, { a: body.ankle2, b: body.toe2, w: WIDTH.foot },
  ];
  const core = [
    { a: body.hip, b: body.shoulder, w: wide ? 30 : WIDTH.torso },
    { a: body.shoulder, b: neckEnd, w: WIDTH.neck },
    ...(wide ? [{ a: body.s1, b: body.s2, w: WIDTH.girdle }, { a: body.h1, b: body.h2, w: WIDTH.th }] : []),
    { a: body.h1, b: body.knee, w: WIDTH.th }, { a: body.knee, b: body.ankle, w: WIDTH.sh }, { a: body.ankle, b: body.toe, w: WIDTH.foot },
  ];
  const arm = [
    { a: body.s1, b: body.elbow, w: WIDTH.ua }, { a: body.elbow, b: body.wrist, w: WIDTH.fa }, { a: body.wrist, b: body.handTip, w: WIDTH.hand },
  ];
  const draw = (parts: typeof far, outline: string, fill: string, k: string) => (
    <>
      {parts.map((p, i) => line(p.a, p.b, p.w + OUTLINE, outline, `${k}o${i}`))}
      {parts.map((p, i) => line(p.a, p.b, p.w, fill, `${k}f${i}`))}
    </>
  );
  const eye = dir(A.head + 90);
  return (
    <g>
      {/* From the side the far arm and leg sit behind the body; from the front both sides are equally close. */}
      {wide ? draw(far, C.chalk, C.fill, "far") : draw(far, C.farLine, C.farFill, "far")}
      <MuscleMarks body={body} muscles={muscles} layer="far" wide={wide} />
      {draw(core, C.chalk, C.fill, "core")}
      <circle cx={body.head[0]} cy={body.head[1]} r={10.5 + OUTLINE / 2} fill={C.chalk} />
      <circle cx={body.head[0]} cy={body.head[1]} r={10.5 - OUTLINE / 2} fill={C.fill} />
      {!wide && <circle cx={body.head[0] + eye[0] * 5 + dir(A.head)[0] * 1.5} cy={body.head[1] + eye[1] * 5 + dir(A.head)[1] * 1.5} r={1.4} fill={C.chalk} />}
      <MuscleMarks body={body} muscles={muscles} layer="body" wide={wide} />
      {weight && <Weight body={body} />}
      {draw(arm, C.chalk, C.fill, "arm")}
      <MuscleMarks body={body} muscles={muscles} layer="arm" wide={wide} />
    </g>
  );
}
const LEN_NECK = 6;

function Weight({ body }: { body: Body }) {
  const [x, y] = body.hip;
  return (
    <g stroke={C.prop} fill="none" strokeWidth={1.6}>
      <path d={`M${x - 4} ${y + 3} Q ${x + 2} ${y + 22} ${x + 3} ${y + 28}`} />
      <circle cx={x + 3} cy={y + 36} r={8} fill={C.farFill} strokeWidth={2.4} />
      <circle cx={x + 3} cy={y + 36} r={2} fill={C.prop} />
    </g>
  );
}

/** Things the hands grip are drawn over the hands, so the grip reads clearly. */
const GRIPPED = new Set<Prop["kind"]>(["bar", "barFront", "rings", "pole"]);

function Props({ props, box, layer }: { props: Prop[]; box: [number, number, number, number]; layer: "back" | "front" }) {
  const [x0, y0, w, h] = box;
  const x1 = x0 + w;
  const y1 = y0 + h;
  const out: ReactElement[] = [];
  props.forEach((p, i) => {
    if (GRIPPED.has(p.kind) !== (layer === "front")) return;
    const k = `p${i}`;
    switch (p.kind) {
      case "floor": {
        out.push(<line key={k} x1={x0} y1={0} x2={x1} y2={0} stroke={C.prop} strokeWidth={2} strokeLinecap="round" />);
        for (let x = Math.ceil(x0 / 12) * 12; x < x1; x += 12) out.push(<line key={`${k}h${x}`} x1={x} y1={1.5} x2={x - 6} y2={8} stroke={C.prop} strokeWidth={1.1} opacity={0.6} />);
        break;
      }
      case "wall": {
        const s = p.room === "right" ? -1 : 1;
        out.push(<line key={k} x1={p.x} y1={0} x2={p.x} y2={y0} stroke={C.prop} strokeWidth={2} strokeLinecap="round" />);
        for (let y = -6; y > y0; y -= 12) out.push(<line key={`${k}h${y}`} x1={p.x + s * 1.5} y1={y} x2={p.x + s * 8} y2={y - 6} stroke={C.prop} strokeWidth={1.1} opacity={0.6} />);
        break;
      }
      case "wallBehind":
        out.push(<rect key={k} x={p.x1} y={p.top} width={p.x2 - p.x1} height={-p.top} fill={C.farFill} stroke={C.prop} strokeWidth={1} strokeDasharray="4 5" opacity={0.7} />);
        break;
      case "bar":
        if (p.y - 12 > y0) out.push(<line key={`${k}m`} x1={p.x} y1={p.y} x2={p.x} y2={y0} stroke={C.prop} strokeWidth={1.2} strokeDasharray="3 4" opacity={0.6} />);
        out.push(<circle key={k} cx={p.x} cy={p.y} r={5} fill={C.farLine} stroke={C.fill} strokeWidth={1.5} />);
        break;
      case "barFront":
        out.push(<line key={k} x1={p.x1} y1={p.y} x2={p.x2} y2={p.y} stroke={C.farLine} strokeWidth={5} strokeLinecap="round" />);
        break;
      case "parallettes":
        out.push(
          <g key={k} stroke={C.prop} strokeWidth={2} strokeLinecap="round" fill="none">
            <line x1={p.x} y1={-14} x2={p.x - 9} y2={0} />
            <line x1={p.x} y1={-14} x2={p.x + 9} y2={0} />
            <circle cx={p.x} cy={-14} r={3.6} fill={C.prop} />
          </g>,
        );
        break;
      case "box":
        out.push(
          <g key={k} stroke={C.prop} strokeWidth={2} fill={C.farFill}>
            <rect x={p.x} y={-p.h} width={p.w} height={p.h} rx={3} />
            <line x1={p.x + 6} y1={-p.h + 8} x2={p.x + p.w - 6} y2={-p.h + 8} strokeWidth={1} opacity={0.5} />
          </g>,
        );
        break;
      case "mats":
        for (let n = 0; n < p.n; n++) out.push(<rect key={`${k}${n}`} x={p.x} y={-(n + 1) * 5} width={p.w} height={5} rx={2} fill={C.farFill} stroke={C.prop} strokeWidth={1.2} />);
        break;
      case "pole":
        out.push(<line key={k} x1={p.x} y1={y1} x2={p.x} y2={y0} stroke={C.prop} strokeWidth={6} strokeLinecap="round" />);
        break;
      case "rings":
        out.push(
          <g key={k} stroke={C.prop} fill="none" strokeWidth={2.2}>
            <line x1={p.x} y1={y0} x2={p.x} y2={p.y - 7} strokeWidth={1.4} />
            <circle cx={p.x} cy={p.y} r={7} />
          </g>,
        );
        break;
      case "towel":
        out.push(<path key={k} d={`M${p.x} ${p.y1} q 4 ${(p.y2 - p.y1) / 4} 0 ${(p.y2 - p.y1) / 2} t 0 ${(p.y2 - p.y1) / 2}`} stroke={C.prop} strokeWidth={4} fill="none" strokeLinecap="round" />);
        break;
      case "weight":
        break;
    }
  });
  return <g>{out}</g>;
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

export function FormFigure({ stepId, label, muscles: only, playing = true, chosen = false, speed = 1, className }: {
  stepId: string;
  label: string;
  /** Muscles to light up; defaults to all the move works. */
  muscles?: Muscle[];
  playing?: boolean;
  /** The person pressed Play themselves, so it moves even when their device asks for less motion. */
  chosen?: boolean;
  speed?: number;
  className?: string;
}) {
  const anim = FORM[stepId];
  const reduced = usePrefersReducedMotion();
  const tl = useMemo(() => (anim ? timeline(anim) : undefined), [anim]);
  const box = useMemo(() => (anim && tl ? boundsOf(anim, tl) : ([0, 0, 1, 1] as [number, number, number, number])), [anim, tl]);
  const [time, setTime] = useState(0);
  const [seed, setSeed] = useState(1);
  const [visible, setVisible] = useState(false);
  const ref = useRef<SVGSVGElement>(null);
  const filterId = useId().replace(/:/g, "");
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

  useEffect(() => {
    if (!animate) return;
    let raf = 0;
    let last = performance.now();
    let boil = 0;
    // Redraw at most 30 times a second: smooth enough for a drawing, and easy on phone batteries.
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 32) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setTime((t) => t + dt * speed);
      boil += dt;
      if (boil > 0.16) {
        boil = 0;
        setSeed((s) => (s % 3) + 1);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate, speed]);

  if (!anim || !tl) return null;
  const body = still ? tl.still : tl.at(time);
  const muscles = only ?? anim.muscles;
  const names = muscles.map((m) => MUSCLE_INFO[m].name.toLowerCase()).join(", ");
  return (
    <svg
      ref={ref}
      viewBox={box.join(" ")}
      className={cx("block w-full", className)}
      role="img"
      aria-label={`${label}, drawn${animate ? " and moving" : ""}. Works: ${names}.`}
    >
      <defs>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves={1} seed={seed} />
          <feDisplacementMap in="SourceGraphic" scale={2.4} />
        </filter>
      </defs>
      <g filter={`url(#${filterId})`}>
        <Props props={anim.props} box={box} layer="back" />
        <Figure body={body} muscles={muscles} wide={anim.view === "front"} weight={anim.props.some((p) => p.kind === "weight")} />
        <Props props={anim.props} box={box} layer="front" />
      </g>
    </svg>
  );
}

/** The figure with play/pause, slow motion, and muscles you can tap to see on their own. */
export function FormViewer({ stepId, label, compact }: { stepId: string; label: string; compact?: boolean }) {
  const anim = FORM[stepId];
  const reduced = usePrefersReducedMotion();
  // With "reduce motion" on, start still and let the person press Play.
  const [playing, setPlaying] = useState(() => !reduced);
  const [chosen, setChosen] = useState(false);
  const [slow, setSlow] = useState(false);
  const [focus, setFocus] = useState<Muscle | null>(null);
  if (!anim) return null;
  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl bg-bg/70 ring-1 ring-line">
        <FormFigure stepId={stepId} label={label} playing={playing} chosen={chosen} speed={slow ? 0.45 : 1} muscles={focus ? [focus] : undefined} className={compact ? "max-h-56" : "max-h-80"} />
        <div className="absolute right-2 bottom-2 flex gap-1.5">
          <button type="button" onClick={() => setSlow((v) => !v)} aria-pressed={slow} className={cx("min-h-9 rounded-lg px-2.5 text-xs font-600", slow ? "bg-amber text-bg" : "bg-raised/90 text-mute")}>
            Slow
          </button>
          <button type="button" onClick={() => { setChosen(true); setPlaying((v) => !v); }} className="min-h-9 rounded-lg bg-raised/90 px-2.5 text-xs font-600 text-chalk" aria-label={playing ? "Pause the drawing" : "Play the drawing"}>
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      </div>
      <div className="mt-2">
        <p className="mb-1.5 text-xs text-mute">{focus ? MUSCLE_INFO[focus].where : "Muscles this works. Tap one to see just that one."}</p>
        <ul className="flex flex-wrap gap-1.5">
          {anim.muscles.map((m) => (
            <li key={m}>
              <button
                type="button"
                aria-pressed={focus === m}
                onClick={() => setFocus(focus === m ? null : m)}
                className={cx("min-h-9 rounded-full border px-3 text-sm", focus === m ? "border-amber bg-amber/20 text-amber" : "border-amber/40 text-chalk")}
              >
                <span aria-hidden="true" className="mr-1.5 inline-block h-2 w-2 rounded-full bg-amber align-middle" />
                {MUSCLE_INFO[m].name}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export const hasForm = (stepId: string) => !!FORM[stepId];

/** One key frame, drawn still (no wobble or motion). */
export function FormStill({ stepId, frame, className }: { stepId: string; frame: number; className?: string }) {
  const anim = FORM[stepId];
  const tl = useMemo(() => (anim ? timeline(anim) : undefined), [anim]);
  if (!anim || !tl) return null;
  const f = anim.frames[frame];
  if (!f) return null;
  const box = boundsOf(anim, tl);
  const body = resolve(f.p, anim.view === "front").body;
  return (
    <svg viewBox={box.join(" ")} className={cx("block w-full", className)} role="img" aria-label={`${stepId}, position ${frame + 1}`}>
      <Props props={anim.props} box={box} layer="back" />
      <Figure body={body} muscles={anim.muscles} wide={anim.view === "front"} weight={anim.props.some((p) => p.kind === "weight")} />
      <Props props={anim.props} box={box} layer="front" />
    </svg>
  );
}
