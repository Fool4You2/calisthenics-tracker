import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { HELP, type HelpKey } from "../../data/help";
import { INTENSITY_PLAIN } from "../../data/plain";
import type { Intensity, Metric, Priority, Status, Step } from "../../engine/types";
import type { Warning } from "../../engine/warnings";
import { href } from "../router";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

// ---------- formatting ----------

export const isHoldMetric = (m?: Metric) => m === "hold_s" || m === "hold_s_each_side";
export const isSideMetric = (m?: Metric) => m === "hold_s_each_side" || m === "reps_each_side";

export function fmtValue(metric: Metric | undefined, v: number): string {
  if (metric === "check") return v >= 1 ? "Met" : "Not yet";
  if (isHoldMetric(metric)) return `${Math.round(v * 10) / 10} s`;
  return `${v} rep${v === 1 ? "" : "s"}`;
}

export function fmtTarget(step: Step, target = step.target): string {
  if (step.metric === "check") return "Checklist done";
  const hold = isHoldMetric(step.metric);
  const sets = step.sets && step.sets > 1 ? step.sets : 0;
  const amount = hold
    ? sets ? `${sets} holds of ${target} s` : `${target} s hold`
    : sets ? `${sets} sets of ${target}` : `${target} rep${target === 1 ? "" : "s"}`;
  const side = isSideMetric(step.metric) ? " each side" : "";
  const weighted = step.minAddedPctBW ? `, with ${step.minAddedPctBW}% of your body weight added` : "";
  return `${amount}${side}${weighted}`;
}

/** Drop the spec's source codes like "(T8)" from text shown to the user. */
export const stripRefs = (s: string) => s.replace(/\s*\(T\d+\)/g, "");

/** Lower-case a name for use mid-sentence, leaving initials like "L-sit" alone. */
export const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return d.toLocaleDateString(undefined, opts);
}

// ---------- layout ----------

export function Page({ title, back, action, help, children }: { title: string; back?: string; action?: ReactNode; help?: HelpKey; children: ReactNode }) {
  const [helping, setHelping] = useState(false);
  return (
    <div className="mx-auto max-w-[480px] px-4 pb-28">
      <header className="pt-safe sticky top-0 z-10 -mx-4 mb-3 flex items-end gap-2 bg-bg/95 px-4 pb-2 backdrop-blur">
        {back && (
          <a href={href(back)} className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-2xl text-mute" aria-label="Back">
            ‹
          </a>
        )}
        <h1 className="num min-w-0 flex-1 text-[2rem] font-700 leading-[1.05] tracking-tight">{title}</h1>
        {action}
        {help && (
          <button type="button" onClick={() => setHelping(true)} aria-label={`Help: ${HELP[help].title}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised text-lg font-700">
            ?
          </button>
        )}
      </header>
      {children}
      {help && helping && <HelpSheet topic={help} onClose={() => setHelping(false)} />}
    </div>
  );
}

function HelpSheet({ topic, onClose }: { topic: HelpKey; onClose: () => void }) {
  const { title, points } = HELP[topic];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="pb-safe max-h-[85vh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-surface p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="num mb-3 text-2xl font-700">{title}</h2>
        <ul className="mb-4 list-disc space-y-2 pl-5 text-chalk/90">
          {points.map((p) => <li key={p}>{p}</li>)}
        </ul>
        <a href={href("/words")} className="mb-3 flex min-h-11 items-center font-600 text-amber">What do the training words mean?</a>
        <Button variant="primary" size="lg" className="w-full" onClick={onClose}>Got it</Button>
      </div>
    </div>
  );
}

export function Section({ title, aside, children, className }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("mb-6", className)}>
      {title && (
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className="num text-xl font-600 text-chalk">{title}</h2>
          {aside && <div className="text-sm text-mute">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-2xl bg-surface p-4", className)}>{children}</div>;
}

// ---------- controls ----------

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" | "ghost"; size?: "md" | "lg" };

export function Button({ variant = "quiet", size = "md", className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-600 transition-colors disabled:opacity-40",
        size === "lg" ? "min-h-14 px-5 text-lg" : "min-h-11 px-4",
        variant === "primary" && "bg-amber text-bg active:bg-amber/80",
        variant === "quiet" && "bg-raised text-chalk active:bg-line",
        variant === "danger" && "bg-coral/15 text-coral active:bg-coral/25",
        variant === "ghost" && "text-mute active:text-chalk",
        className,
      )}
    />
  );
}

export function LinkButton({ to, children, variant = "quiet", className }: { to: string; children: ReactNode; variant?: "primary" | "quiet"; className?: string }) {
  return (
    <a
      href={href(to)}
      className={cx(
        "inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-600",
        variant === "primary" ? "bg-amber text-bg" : "bg-raised text-chalk",
        className,
      )}
    >
      {children}
    </a>
  );
}

export function Stepper({ value, onChange, min = 0, step = 1, label }: { value: number; onChange: (v: number) => void; min?: number; step?: number; label: string }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" className="h-14 w-14 rounded-xl bg-raised text-2xl font-600 active:bg-line" aria-label={`Decrease ${label}`} onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))}>
        −
      </button>
      <input
        inputMode="decimal"
        className="num h-14 !w-20 text-center !text-3xl font-600"
        value={value}
        aria-label={label}
        onChange={(e) => {
          const n = Number(e.target.value.replace(",", "."));
          if (!Number.isNaN(n)) onChange(n);
        }}
      />
      <button type="button" className="h-14 w-14 rounded-xl bg-raised text-2xl font-600 active:bg-line" aria-label={`Increase ${label}`} onClick={() => onChange(+(value + step).toFixed(2))}>
        +
      </button>
    </div>
  );
}

export function Toggle({ on, onChange, children, tone = "amber" }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode; tone?: "amber" | "coral" | "sage" }) {
  const onCls = { amber: "border-amber bg-amber/15 text-amber", coral: "border-coral bg-coral/15 text-coral", sage: "border-sage bg-sage/15 text-sage" }[tone];
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={cx("min-h-11 rounded-xl border px-3 text-sm font-600", on ? onCls : "border-line text-mute")}
    >
      {children}
    </button>
  );
}

/** Easy, medium or hard. */
export function IntensityPicker({ value, onChange }: { value: Intensity; onChange: (l: Intensity) => void }) {
  return (
    <div>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-bg p-1" role="radiogroup" aria-label="How hard">
        {INTENSITY_PLAIN.map(({ level, name }) => (
          <button key={level} type="button" role="radio" aria-checked={value === level} onClick={() => onChange(level)} className={cx("min-h-11 rounded-lg font-600", value === level ? "bg-raised text-chalk ring-1 ring-amber" : "text-mute")}>
            {name}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-mute">{INTENSITY_PLAIN.find((i) => i.level === value)!.what}</p>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-sm font-500 text-mute">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-mute">{hint}</span>}
    </label>
  );
}

// ---------- status ----------

const STATUS_STYLE: Record<Status | "skipped", string> = {
  locked: "text-mute border-line",
  available: "text-chalk border-chalk/40",
  in_progress: "text-amber border-amber/60",
  achieved: "text-sage border-sage/60 bg-sage/10",
  maintenance: "text-steel border-steel/60 bg-steel/10",
  unknown: "text-mute border-mute/50 border-dashed",
  skipped: "text-mute border-line line-through",
};
const STATUS_TEXT: Record<Status | "skipped", string> = {
  locked: "Locked", available: "Ready to start", in_progress: "Working on it", achieved: "Done",
  maintenance: "Keeping it", unknown: "Not tested yet", skipped: "Skipped",
};

export function StatusChip({ status, skipped }: { status: Status; skipped?: boolean }) {
  const k = skipped && status !== "achieved" && status !== "maintenance" ? "skipped" : status;
  return <span className={cx("inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-600", STATUS_STYLE[k])}>{STATUS_TEXT[k]}</span>;
}

const PRIORITY_STYLE: Record<Priority, string> = {
  focus: "bg-amber text-bg",
  secondary: "bg-raised text-chalk",
  maintenance: "bg-steel/15 text-steel",
  parked: "bg-transparent text-mute border border-line",
};
const PRIORITY_TEXT: Record<Priority, string> = { focus: "Focus", secondary: "Training", maintenance: "Keeping it", parked: "On hold" };

export function PriorityTag({ priority }: { priority: Priority }) {
  return <span className={cx("rounded-md px-2 py-0.5 text-xs font-600", PRIORITY_STYLE[priority])}>{PRIORITY_TEXT[priority]}</span>;
}

export function Bar({ value, tone = "amber", label }: { value: number; tone?: "amber" | "sage" | "steel"; label: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  const bg = { amber: "bg-amber", sage: "bg-sage", steel: "bg-steel" }[tone];
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line" role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx("h-full rounded-full", bg)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function WarningCard({ w, extra }: { w: Warning; extra?: ReactNode }) {
  const tone = { info: "border-steel/50 bg-steel/10", warn: "border-amber/50 bg-amber/10", stop: "border-coral/60 bg-coral/15" }[w.level];
  const title = { info: "text-steel", warn: "text-amber", stop: "text-coral" }[w.level];
  return (
    <div className={cx("rounded-xl border p-3", tone)} role={w.level === "stop" ? "alert" : "status"}>
      <p className={cx("font-600", title)}>{w.title}</p>
      <p className="mt-0.5 text-sm text-chalk/90">{w.message}</p>
      {extra}
    </div>
  );
}

export function ConfirmSheet({ open, title, body, confirm, onConfirm, onCancel, danger }: { open: boolean; title: string; body: ReactNode; confirm: string; onConfirm: () => void; onCancel: () => void; danger?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label={title} className="pb-safe w-full max-w-[480px] rounded-t-3xl bg-surface p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="num mb-2 text-2xl font-700">{title}</h2>
        <div className="mb-5 text-chalk/90">{body}</div>
        <div className="flex gap-3">
          <Button className="flex-1" onClick={onCancel}>
            Cancel
          </Button>
          <Button className="flex-1" variant={danger ? "danger" : "primary"} onClick={onConfirm}>
            {confirm}
          </Button>
        </div>
      </div>
    </div>
  );
}
