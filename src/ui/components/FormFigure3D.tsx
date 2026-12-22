// An athlete acting out a move: a 3D anatomy model with the skin off, every muscle red and the
// tendons pale, posed by the same stick figure that times each move. The muscles the move works
// light up in amber. Drag it round to see it from any side.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { shoutsFor, wrap } from "../../form/fun";
import { boundsOf, timeline, viewsFor, type Timeline, type View } from "../../form/motion";
import { MUSCLE_INFO, type Muscle } from "../../form/muscles";
import { FORM, type FormAnim } from "../../form/poses";
import { project } from "../../form/skeleton";
import type { Box, Engine } from "../../form3d/engine";
import { cx } from "./ui";

const INK = "#ffffff";
const BG = "#141414";
const AMBER = "#e9a640";

/** Where the camera is: turned (yaw) and raised to look down (pitch). */
interface View3 { yaw: number; pitch: number }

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

/** The shared 3D renderer, once it has loaded. */
function useEngine() {
  const [state, setState] = useState<{ engine?: Engine; failed?: boolean }>({});
  useEffect(() => {
    let live = true;
    // The 3D code loads on first use, so the rest of the app opens fast.
    import("../../form3d/engine")
      .then((m) => m.getEngine())
      .then(
      (engine) => live && setState({ engine }),
      () => live && setState({ failed: true }),
    );
    return () => {
      live = false;
    };
  }, []);
  return state;
}

const SHOUT_EVERY = 4.6;
const SHOUT_FOR = 1.9;
const hasAngle = (anim: FormAnim) => !!(anim.turn || anim.tilt);
/** Seconds for one slow breath in and out. */
const BREATH_EVERY = 3.6;
/** How far a drag can turn the body either way, in degrees: all the way round. */
const SPIN_MAX = 180;
/** Every camera the figure might be seen from, so the frame fits all of them; all the way round if it can be turned. */
const allViews = (anim: FormAnim, spins = true): View[] =>
  spins ? viewsFor(anim).flatMap(([y, p]) => [-180, -135, -90, -45, 0, 45, 90, 135].map((d): View => [y + d, p])) : viewsFor(anim);
const viewAt = (anim: FormAnim, k: number): View3 => ({ yaw: (anim.turn ?? 0) * k, pitch: (anim.tilt ?? 0) * k });

/** The box the camera frames, widened to the canvas shape the same way the renderer does. */
function fitted(box: Box, aspect: number): Box {
  let [x0, y0, w, h] = box;
  if (w / h < aspect) {
    const nw = h * aspect;
    x0 -= (nw - w) / 2;
    w = nw;
  } else {
    const nh = w / aspect;
    y0 -= (nh - h) / 2;
    h = nh;
  }
  return [x0, y0, w, h];
}

/** A coaching tip near the head, kept inside the picture. */
function drawBubble(ctx: CanvasRenderingContext2D, text: string, head: [number, number], box: Box, scale: number, age: number) {
  const lines = wrap(text, 18);
  const px = ctx.canvas.width / Math.max(1, ctx.canvas.clientWidth);
  const fs = 13 * px;
  ctx.font = `600 ${fs}px 'Barlow', sans-serif`;
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + fs * 1.2;
  const h = lines.length * fs * 1.2 + fs * 0.6;
  const hx = (head[0] - box[0]) * scale;
  const hy = (head[1] - box[1]) * scale;
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const side = cw - hx > hx ? 1 : -1;
  let bx = side > 0 ? hx + 18 * scale : hx - 18 * scale - w;
  let by = hy - 16 * scale - h;
  bx = Math.min(Math.max(bx, 4), cw - w - 4);
  by = Math.min(Math.max(by, 4), ch - h - 4);
  const pop = Math.min(1, age / 0.2);
  ctx.fillStyle = BG;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.2 * px;
  ctx.beginPath();
  ctx.roundRect(bx, by, w, h, fs * 0.4);
  ctx.globalAlpha = pop * 0.92;
  ctx.fill();
  ctx.globalAlpha = pop;
  ctx.stroke();
  ctx.fillStyle = INK;
  lines.forEach((l, i) => ctx.fillText(l, bx + fs * 0.6, by + fs * 0.2 + (i + 1) * fs * 1.15));
  ctx.globalAlpha = 1;
}

interface Live {
  anim: FormAnim;
  tl: Timeline;
  box: Box;
  muscles: Muscle[];
  help: Muscle[];
  playing: boolean;
  still: boolean;
  speed: number;
  target: number;
  spin: number;
  snap: boolean;
  chatty: boolean;
  shouts: string[];
  fps: number;
}

export function FormFigure({ stepId, label, muscles: only, playing = true, chosen = false, speed = 1, turned = true, spin = 0, snap = false, chatty = false, fps = 20, spins = false, className }: {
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
  /** Most pictures a second: lower for small pictures in a list. */
  fps?: number;
  /** It can be turned all the way round, so frame every side. */
  spins?: boolean;
  className?: string;
}) {
  const anim = FORM[stepId];
  const reduced = usePrefersReducedMotion();
  const { engine, failed } = useEngine();
  const tl = useMemo(() => (anim ? timeline(anim) : undefined), [anim]);
  const box = useMemo<Box>(() => (anim && tl ? boundsOf(anim, tl, allViews(anim, spins)) : [0, 0, 1, 1]), [anim, tl, spins]);
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live | null>(null);
  const dirty = useRef(true);
  const still = reduced && !chosen;
  const muscles = useMemo(() => (anim ? only ?? anim.muscles : []), [anim, only]);
  const help = useMemo(() => (anim && !only ? anim.help : []), [anim, only]);

  useEffect(() => {
    if (!anim || !tl) return;
    live.current = {
      anim,
      tl,
      box,
      muscles,
      help,
      playing,
      still,
      speed,
      target: hasAngle(anim) && turned ? 1 : 0,
      spin,
      snap,
      chatty,
      shouts: shoutsFor(stepId),
      fps,
    };
    dirty.current = true;
  }, [anim, tl, box, muscles, help, playing, still, speed, turned, spin, snap, chatty, stepId, fps]);

  useEffect(() => {
    const el = ref.current;
    if (!engine || !el) return;
    let visible = typeof IntersectionObserver === "undefined";
    const io =
      typeof IntersectionObserver === "undefined"
        ? undefined
        : new IntersectionObserver(
            ([e]) => {
              visible = e.isIntersecting;
              dirty.current = true;
            },
            { rootMargin: "80px" },
          );
    io?.observe(el);
    const ro = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(() => (dirty.current = true));
    ro?.observe(el);
    let raf = 0;
    let last = performance.now();
    let lastDraw = 0;
    let time = 0;
    let angle = live.current?.target ?? 0;
    let spinNow = live.current?.spin ?? 0;
    const ctx = el.getContext("2d");
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const L = live.current;
      if (!L || !ctx) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // The camera swings round smoothly when the view is switched or the body is turned.
      const turning = Math.abs(L.target - angle) > 0.002 || Math.abs(L.spin - spinNow) > 0.1;
      angle = L.still ? L.target : angle + (L.target - angle) * Math.min(1, dt * 5);
      spinNow = L.snap || L.still ? L.spin : spinNow + (L.spin - spinNow) * Math.min(1, dt * 6);
      const animate = L.playing && !L.still && visible;
      if (animate) time += dt * L.speed;
      if (!visible || (!animate && !turning && !dirty.current)) return;
      if (!dirty.current && now - lastDraw < 1000 / L.fps - 2) return;
      lastDraw = now;
      dirty.current = false;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(el.clientWidth * dpr));
      const h = Math.max(1, Math.round(el.clientHeight * dpr));
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      const m = L.still ? L.tl.still : L.tl.at(time);
      const base = viewAt(L.anim, angle);
      const view = { yaw: base.yaw + spinNow, pitch: base.pitch };
      engine.draw(ctx, w, h, {
        anim: L.anim,
        body: m.body,
        yaw: view.yaw,
        pitch: view.pitch,
        box: L.box,
        lit: L.muscles,
        help: L.help,
        pulse: L.still ? 0.5 : 0.5 + 0.5 * Math.sin(time * 3.2),
        breath: L.still ? 0 : (1 - Math.cos((time * 2 * Math.PI) / BREATH_EVERY)) / 2,
        shadows: L.fps > 20,
      });
      const sinceShout = time % SHOUT_EVERY;
      const shout = L.chatty && !L.still && time > 1.2 && sinceShout < SHOUT_FOR && m.effort > 0.5 ? L.shouts[Math.floor(time / SHOUT_EVERY) % L.shouts.length] : undefined;
      if (shout) {
        const fb = fitted(L.box, w / h);
        drawBubble(ctx, shout, project(m.body, view.yaw, view.pitch).head, fb, w / fb[2], sinceShout);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      ro?.disconnect();
    };
  }, [engine]);

  if (!anim || !tl) return null;
  const names = muscles.map((x) => MUSCLE_INFO[x].name.toLowerCase()).join(", ");
  const helpNames = help.map((x) => MUSCLE_INFO[x].name.toLowerCase()).join(", ");
  return (
    <div className={cx("relative w-full", className)} style={{ aspectRatio: `${box[2]} / ${box[3]}` }}>
      <canvas
        ref={ref}
        className="absolute inset-0 block h-full w-full"
        role="img"
        aria-label={`${label}, shown on a 3D body${playing && !still ? " that moves" : ""}. Works: ${names}${helpNames ? `; helped by ${helpNames}` : ""}.`}
      />
      {!engine && (
        <div className="absolute inset-0 grid place-items-center text-xs text-mute" aria-hidden="true">
          {failed ? "Couldn't load the 3D body." : <span className="animate-pulse">Loading the 3D body…</span>}
        </div>
      )}
    </div>
  );
}

/** The figure with play/pause, slow motion, a turn button where it helps, and muscles you can tap to see on their own. */
export function FormViewer({ stepId, label, compact }: { stepId: string; label: string; compact?: boolean }) {
  const anim = FORM[stepId];
  const reduced = usePrefersReducedMotion();
  const { engine } = useEngine();
  // With "reduce motion" on, start still and let the person press Play.
  const [playing, setPlaying] = useState(() => !reduced);
  const [chosen, setChosen] = useState(false);
  const [slow, setSlow] = useState(false);
  const [turned, setTurned] = useState(true);
  const [focus, setFocus] = useState<Muscle | null>(null);
  const [spin, setSpin] = useState(0);
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const tl = useMemo(() => (anim ? timeline(anim) : undefined), [anim]);
  if (!anim || !tl) return null;
  const clampSpin = (v: number) => Math.max(-SPIN_MAX, Math.min(SPIN_MAX, v));
  const pick = (x: Muscle | null) => {
    setFocus(x);
    if (!x || !engine) return;
    // Turn the body so the chosen muscle faces us, preferring small turns.
    const base = viewAt(anim, hasAngle(anim) && turned ? 1 : 0);
    const box = boundsOf(anim, tl, allViews(anim));
    let best = 0;
    let bestScore = -1;
    for (let d = -160; d <= 180; d += 20) {
      const seen = engine.visible({ anim, body: tl.still.body, yaw: base.yaw + d, pitch: base.pitch, box, lit: [x], help: [] }, x);
      const score = seen * (1 - Math.abs(d) / 400);
      if (score > bestScore + 1e-6) {
        bestScore = score;
        best = d;
      }
    }
    setSpin(best);
  };
  const btn = "min-h-9 rounded-lg px-2.5 text-xs font-600";
  return (
    <div>
      <div
        className={cx("relative cursor-grab touch-pan-y select-none overflow-hidden rounded-2xl bg-bg/70 ring-1 ring-line focus-visible:outline-2 focus-visible:outline-amber", dragging && "cursor-grabbing")}
        tabIndex={0}
        aria-label="3D body. Use the left and right arrow keys to turn it."
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            setSpin((v) => clampSpin(v + (e.key === "ArrowLeft" ? -20 : 20)));
          }
        }}
        onPointerDown={(e: PointerEvent) => {
          if ((e.target as HTMLElement).closest("button")) return;
          drag.current = { x: e.clientX, from: spin, moved: false };
        }}
        onPointerMove={(e: PointerEvent) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          if (!d.moved && Math.abs(dx) < 6) return;
          if (!d.moved) {
            d.moved = true;
            setDragging(true);
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }
          setSpin(clampSpin(d.from + dx * 0.7));
        }}
        onPointerUp={() => {
          drag.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
      >
        <FormFigure stepId={stepId} label={label} playing={playing} chosen={chosen} speed={slow ? 0.45 : 1} turned={turned} spin={spin} snap={dragging} chatty fps={30} spins muscles={focus ? [focus] : undefined} className={compact ? "max-h-56" : "max-h-80"} />
      </div>
      <div className="mt-1.5 flex flex-wrap justify-end gap-1.5">
        {hasAngle(anim) && (
          <button type="button" onClick={() => { setTurned((v) => !v); setSpin(0); }} aria-pressed={!turned} className={cx(btn, "bg-raised/90 text-mute")}>
            {turned ? "Plain side view" : "Other angle"}
          </button>
        )}
        {spin !== 0 && (
          <button type="button" onClick={() => setSpin(0)} className={cx(btn, "bg-raised/90 text-mute")}>
            {anim.view === "front" ? "Front view" : "Side view"}
          </button>
        )}
        <button type="button" onClick={() => setSlow((v) => !v)} aria-pressed={slow} className={cx(btn, slow ? "bg-amber text-bg" : "bg-raised/90 text-mute")}>
          Slow
        </button>
        <button type="button" onClick={() => { setChosen(true); setPlaying((v) => !v); }} className={cx(btn, "bg-raised/90 text-chalk")} aria-label={playing ? "Pause the figure" : "Play the figure"}>
          {playing ? "Pause" : "Play"}
        </button>
      </div>
      {anim.note && turned && <p className="mt-2 text-xs text-mute">{anim.note}</p>}
      {/* During a workout the muscles only get in the way of the instructions. */}
      {!compact && <div className="mt-2">
        <p className="mb-1.5 text-xs text-mute">
          {focus ? MUSCLE_INFO[focus].where : "Bright: doing most of the work. Pale: helping. Tap one to see just that one, or drag the body to turn it."}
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
