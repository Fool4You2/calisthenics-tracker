import { useEffect, useRef, useState } from "react";
import { cx } from "./ui";

// ---------- sound (you can't see the screen while upside down) ----------

let audio: AudioContext | undefined;
export function beep(freq = 880, ms = 160, times = 1) {
  if (localStorage.getItem("calis.sound") === "off") return;
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    for (let i = 0; i < times; i++) {
      const t = ctx.currentTime + i * (ms / 1000 + 0.08);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + ms / 1000 + 0.02);
    }
  } catch {
    /* audio unavailable */
  }
  navigator.vibrate?.(ms);
}
/** iOS only plays audio after a user gesture: call this from a tap. */
export function unlockAudio() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    /* ignore */
  }
}

function useTicker(active: boolean) {
  const [, setT] = useState(0);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const loop = () => {
      setT((x) => x + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

// ---------- hold timer: the column rises toward the target line ----------

type Phase = { kind: "idle" } | { kind: "leadin"; at: number } | { kind: "running"; at: number };

export function HoldTimer({ target, onDone, leadIn }: { target: number; onDone: (seconds: number) => void; leadIn: number }) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const hitTarget = useRef(false);
  useTicker(phase.kind !== "idle");
  const now = performance.now();

  let elapsed = 0;
  let countdown = 0;
  if (phase.kind === "leadin") countdown = Math.max(1, Math.ceil((phase.at - now) / 1000));
  if (phase.kind === "running") elapsed = (now - phase.at) / 1000;

  useEffect(() => {
    if (phase.kind !== "leadin") return;
    const id = setTimeout(() => {
      beep(1040, 120);
      hitTarget.current = false;
      setPhase({ kind: "running", at: performance.now() });
    }, Math.max(0, phase.at - performance.now()));
    return () => clearTimeout(id);
  }, [phase]);

  useEffect(() => {
    if (phase.kind === "running" && !hitTarget.current && target > 0 && elapsed >= target) {
      hitTarget.current = true;
      beep(1320, 140, 2);
    }
  });

  const tap = () => {
    unlockAudio();
    if (phase.kind === "idle") {
      if (leadIn > 0) setPhase({ kind: "leadin", at: performance.now() + leadIn * 1000 });
      else {
        hitTarget.current = false;
        setPhase({ kind: "running", at: performance.now() });
      }
    } else if (phase.kind === "leadin") {
      setPhase({ kind: "idle" });
    } else {
      onDone(Math.round(elapsed * 10) / 10);
      setPhase({ kind: "idle" });
    }
  };

  // Target line sits at 80% of the column so you can see when you pass it.
  const scale = Math.max(1, target) * 1.25;
  const fill = Math.min(1, elapsed / scale);
  const reached = target > 0 && elapsed >= target;
  const label =
    phase.kind === "idle" ? "Start hold" : phase.kind === "leadin" ? `Starting in ${countdown}, tap to cancel` : `${elapsed.toFixed(0)} seconds, tap to stop`;

  return (
    <button
      type="button"
      onClick={tap}
      aria-label={label}
      className="relative block h-64 w-full touch-manipulation select-none overflow-hidden rounded-3xl bg-raised"
    >
      <span aria-hidden="true" className={cx("absolute inset-x-0 bottom-0", reached ? "bg-sage/35" : "bg-amber/30")} style={{ height: `${fill * 100}%` }} />
      {target > 0 && (
        <span aria-hidden="true" className="absolute inset-x-0 border-t-2 border-dashed border-chalk/50" style={{ bottom: "80%" }}>
          <span className="absolute right-3 -top-6 text-xs font-600 text-chalk/70">{target} s</span>
        </span>
      )}
      <span className="relative flex h-full flex-col items-center justify-center">
        {phase.kind === "idle" && (
          <>
            <span className="num text-5xl font-700">Start</span>
            <span className="mt-1 text-sm text-mute">{leadIn > 0 ? `${leadIn} s to get into position` : "Tap to start, tap to stop"}</span>
          </>
        )}
        {phase.kind === "leadin" && <span className="num text-8xl font-700 text-mute">{countdown}</span>}
        {phase.kind === "running" && (
          <>
            <span className={cx("num text-8xl font-700 leading-none", reached && "text-sage")}>{elapsed.toFixed(elapsed < 10 ? 1 : 0)}</span>
            <span className="mt-2 text-sm text-chalk/80">Tap anywhere to stop</span>
          </>
        )}
      </span>
    </button>
  );
}

// ---------- rest timer ----------

export function RestBar({ endsAt, total, onAdd, onClose }: { endsAt: number; total: number; onAdd: (s: number) => void; onClose: () => void }) {
  useTicker(true);
  const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  const fired = useRef(false);
  useEffect(() => {
    if (left === 0 && !fired.current) {
      fired.current = true;
      beep(880, 200, 3);
    }
    if (left > 0) fired.current = false;
  }, [left]);
  const pct = total ? (1 - left / total) * 100 : 100;
  return (
    <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4rem)] z-30 mx-auto max-w-[480px] px-3">
      <div className="relative overflow-hidden rounded-2xl bg-steel/20 ring-1 ring-steel/40 backdrop-blur" role="timer" aria-live="off">
        <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-steel/25" style={{ width: `${pct}%` }} />
        <div className="relative flex items-center gap-2 p-2 pl-4">
          <span className="text-sm text-chalk/80">{left ? "Rest" : "Rest done"}</span>
          <span className="num flex-1 text-3xl font-700">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </span>
          <button className="min-h-11 rounded-xl px-3 font-600 text-chalk" onClick={() => onAdd(15)}>+15 s</button>
          <button className="min-h-11 rounded-xl px-3 font-600 text-mute" onClick={onClose}>{left ? "Skip" : "Close"}</button>
        </div>
      </div>
    </div>
  );
}

/** Keep the screen awake during a session where supported. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    const req = () => navigator.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
    void req();
    const vis = () => document.visibilityState === "visible" && void req();
    document.addEventListener("visibilitychange", vis);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      void lock?.release();
    };
  }, [on]);
}
