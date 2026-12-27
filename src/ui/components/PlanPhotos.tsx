// Setup screens for people who already work out: add photos of their plan, check what was read,
// and pick the days to give to calisthenics.
import { useEffect, useRef, useState } from "react";
import { bestDays, scheduleWith, weighDay, workoutsOn, type ChoiceContext, type DayChoice } from "../../engine/dayChoice";
import { listText, MUSCLE_NAMES, MUSCLES, nameFor, type Word } from "../../engine/readPlan";
import { AUTO } from "../../engine/session";
import { DAYS, type DayKey, type OtherWorkout } from "../../engine/types";
import { Button, cx, Panel } from "./ui";

export const DAY_NAMES: Record<DayKey, string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };

export interface Photo { id: number; url: string; file: File; state: "waiting" | "reading" | "done" | "failed"; words: Word[] }
let nextId = 1;

/** Pick photos of the plan; each is read as soon as it's added. */
export function PhotoPicker({ photos, setPhotos }: { photos: Photo[]; setPhotos: (fn: (p: Photo[]) => Photo[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState(0);
  const now = photos.find((p) => p.state === "reading") ?? photos.find((p) => p.state === "waiting");
  const busy = useRef(false);

  // One at a time: reading a photo is heavy work for a phone.
  useEffect(() => {
    if (!now || busy.current) return;
    busy.current = true;
    const set = (patch: Partial<Photo>) => setPhotos((list) => list.map((p) => (p.id === now.id ? { ...p, ...patch } : p)));
    setProgress(0);
    set({ state: "reading" });
    import("../readPhotos")
      .then((m) => m.readPhoto(now.file, setProgress))
      .then((words) => { busy.current = false; set({ state: "done", words }); }, () => { busy.current = false; set({ state: "failed" }); });
  }, [now, setPhotos]);

  const failed = photos.filter((p) => p.state === "failed").length;
  const at = now ? photos.indexOf(now) + 1 : 0;
  return (
    <div>
      <input
        ref={input} type="file" accept="image/*" multiple className="hidden" aria-label="Photos of your workout plan"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          setPhotos((list) => [...list, ...files.map((file): Photo => ({ id: nextId++, url: URL.createObjectURL(file), file, state: "waiting", words: [] }))]);
        }}
      />
      {photos.length > 0 && (
        <ul className="mb-3 grid grid-cols-3 gap-2">
          {photos.map((p, i) => (
            <li key={p.id} className="relative overflow-hidden rounded-xl bg-surface">
              <img src={p.url} alt={`Photo ${i + 1}`} className={cx("aspect-square w-full object-cover", p.state !== "done" && "opacity-50")} />
              <button
                type="button" aria-label={`Remove photo ${i + 1}`} disabled={p.state === "reading"}
                onClick={() => { URL.revokeObjectURL(p.url); setPhotos((list) => list.filter((x) => x.id !== p.id)); }}
                className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-bl-xl bg-black/70 text-xl disabled:opacity-0"
              >
                ×
              </button>
              <span className="absolute inset-x-0 bottom-0 bg-black/70 px-2 py-1 text-center text-xs">{{ waiting: "Waiting", reading: "Reading", done: "Read", failed: "Couldn't read" }[p.state]}</span>
            </li>
          ))}
        </ul>
      )}
      <Button variant={photos.length ? "quiet" : "primary"} size="lg" className="w-full" onClick={() => input.current?.click()}>{photos.length ? "Add more photos" : "Add photos of my plan"}</Button>
      {now && (
        <div className="mt-4" role="status">
          <p className="mb-1.5 text-sm text-mute">Reading photo {at} of {photos.length}. The first one takes a little longer.</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-amber transition-[width]" style={{ width: `${Math.max(4, progress * 100)}%` }} /></div>
        </div>
      )}
      {failed > 0 && !now && (
        <div className="mt-3 rounded-2xl bg-surface p-4 text-sm">
          <p className="mb-3">{failed === 1 ? "One photo" : `${failed} photos`} couldn't be read. The first time, this needs an internet connection.</p>
          <Button onClick={() => setPhotos((list) => list.map((p) => (p.state === "failed" ? { ...p, state: "waiting" } : p)))}>Try again</Button>
        </div>
      )}
      <p className="mt-4 text-sm text-mute">Works best with typed plans and screenshots. Handwriting is hit and miss, and you can fix anything on the next screen. Photos are read on this device. They're not sent anywhere, and not kept.</p>
    </div>
  );
}

const chip = (on: boolean) => cx("min-h-11 rounded-lg px-3 text-sm font-600", on ? "bg-amber text-bg" : "bg-raised text-mute");

/** An empty workout to fill in, on the first day that has none. */
export function blankWorkout(workouts: OtherWorkout[]): OtherWorkout {
  const free = DAYS.find((d) => !workoutsOn(d, workouts).length);
  return { id: `own${Date.now()}`, name: nameFor([]), days: free ? [free] : [], muscles: [], exercises: [] };
}
/** Enough is filled in to plan around it. */
export const isComplete = (w: OtherWorkout) => w.days.length > 0 && w.muscles.length > 0;

/** The workouts that were read, to check and correct. Also how to fill a plan in by hand. */
export function PlanEditor({ workouts, onChange, guessedDays, unread }: { workouts: OtherWorkout[]; onChange: (w: OtherWorkout[]) => void; guessedDays: boolean; unread: DayKey[] }) {
  const missing = unread.filter((d) => !workoutsOn(d, workouts).length);
  const set = (id: string, patch: Partial<OtherWorkout>) => onChange(workouts.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  return (
    <div>
      {guessedDays && <p className="mb-3 rounded-2xl border border-amber/40 bg-surface p-4 text-sm">Your plan didn't give a weekday for every workout, so some of these days are a guess. Tap the days you really do each one.</p>}
      {missing.length > 0 && <p className="mb-3 rounded-2xl border border-amber/40 bg-surface p-4 text-sm">I couldn't read what you do on {listText(missing.map((d) => DAY_NAMES[d]))}. If you train then, tap Add a workout below. If it's a rest day, leave it.</p>}
      <div className="space-y-3">
        {workouts.map((w, i) => (
          <Panel key={w.id}>
            <div className="mb-3 flex items-center gap-2">
              <input value={w.name} aria-label={`Name of workout ${i + 1}`} onChange={(e) => set(w.id, { name: e.target.value })} className="min-w-0 flex-1 font-600" />
              <button type="button" aria-label={`Remove ${w.name || "workout"}`} onClick={() => onChange(workouts.filter((x) => x.id !== w.id))} className="h-11 w-11 shrink-0 text-xl text-mute">×</button>
            </div>
            <div className="grid grid-cols-7 gap-1" role="group" aria-label={`Days for ${w.name}`}>
              {DAYS.map((d) => {
                const on = w.days.includes(d);
                return <button key={d} type="button" aria-pressed={on} onClick={() => set(w.id, { days: DAYS.filter((x) => (x === d ? !on : w.days.includes(x))) })} className={cx("min-h-11 rounded-lg text-sm font-600", on ? "bg-amber text-bg" : "bg-raised text-mute")}>{d}</button>;
              })}
            </div>
            {!w.days.length && <p className="mt-2 text-sm text-coral">Pick at least one day, or remove this workout.</p>}
            <p className={cx("mb-1.5 mt-3 text-sm", w.muscles.length ? "text-mute" : "text-coral")}>{w.muscles.length ? "What it trains" : "What does it train? Tap all that fit."}</p>
            <div className="flex flex-wrap gap-1.5">
              {MUSCLES.map((m) => {
                const on = w.muscles.includes(m);
                return (
                  <button
                    key={m} type="button" aria-pressed={on} className={chip(on)}
                    onClick={() => {
                      const muscles = MUSCLES.filter((x) => (x === m ? !on : w.muscles.includes(x)));
                      // Keep a name the app made up in step with the muscles.
                      set(w.id, { muscles, ...(w.name === nameFor(w.muscles) && { name: nameFor(muscles) }) });
                    }}
                  >
                    {MUSCLE_NAMES[m]}
                  </button>
                );
              })}
            </div>
            <details className="mt-2">
              <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-600 text-amber">{w.exercises.length ? `${w.exercises.length} ${w.exercises.length === 1 ? "exercise" : "exercises"}: check or change` : "Add the exercises (optional)"}</summary>
              <textarea
                rows={Math.max(3, w.exercises.length + 1)} defaultValue={w.exercises.join("\n")} aria-label={`Exercises in ${w.name}, one on each line`}
                onBlur={(e) => set(w.id, { exercises: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean) })}
              />
            </details>
          </Panel>
        ))}
      </div>
      <Button
        className="mt-3 w-full"
        onClick={() => onChange([...workouts, blankWorkout(workouts)])}
      >
        Add a workout
      </Button>
    </div>
  );
}

const VERDICT = { good: { text: "Good pick", tone: "bg-sage/15 text-sage" }, fine: { text: "Okay", tone: "bg-raised text-chalk" }, costly: { text: "Costs you the most", tone: "bg-coral/15 text-coral" } };

function ChoiceCard({ c, onRemove }: { c: DayChoice; onRemove: () => void }) {
  const names = listText(c.workouts.map((w) => w.name));
  return (
    <Panel>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <p className="num text-2xl font-700 leading-tight">{DAY_NAMES[c.day]}</p>
          <p className="text-sm text-mute">{names ? `Calisthenics instead of ${names}` : "Calisthenics on a rest day"}</p>
        </div>
        <span className={cx("shrink-0 rounded-lg px-2 py-1 text-sm font-600", VERDICT[c.verdict].tone)}>{VERDICT[c.verdict].text}</span>
      </div>
      <p className="text-sm font-600 text-sage">What you gain</p>
      <ul className="mb-3 mt-1 space-y-1.5 text-sm">{c.pros.map((t) => <li key={t} className="flex gap-2"><span aria-hidden="true" className="text-sage">+</span><span>{t}</span></li>)}</ul>
      <p className="text-sm font-600 text-coral">What you give up</p>
      <ul className="mb-3 mt-1 space-y-1.5 text-sm">{c.cons.map((t) => <li key={t} className="flex gap-2"><span aria-hidden="true" className="text-coral">–</span><span>{t}</span></li>)}</ul>
      <Button className="w-full" onClick={onRemove}>{names ? `Keep ${names} on ${DAY_NAMES[c.day]}` : `Keep ${DAY_NAMES[c.day]} as a rest day`}</Button>
    </Panel>
  );
}

/** Pick the days for calisthenics, with what each one gains and costs. */
export function DayPicker({ chosen, onChange, context }: { chosen: DayKey[]; onChange: (d: DayKey[]) => void; context: Omit<ChoiceContext, "chosen"> }) {
  const { workouts } = context;
  const best = bestDays(2, context);
  const toggle = (d: DayKey) => onChange(DAYS.filter((x) => (x === d ? !chosen.includes(d) : chosen.includes(x))));
  const usingBest = best.join() === chosen.join();
  const week = scheduleWith(chosen, workouts);
  return (
    <div>
      <ul className="mb-3 space-y-1.5" aria-label="Days for calisthenics">
        {DAYS.map((d) => {
          const on = chosen.includes(d);
          const names = listText(workoutsOn(d, workouts).map((w) => w.name));
          return (
            <li key={d}>
              <button type="button" aria-pressed={on} onClick={() => toggle(d)} className={cx("flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-2 text-left", on ? "bg-amber/15 ring-2 ring-amber" : "bg-surface")}>
                <span className="w-12 shrink-0 font-600">{d}</span>
                <span className="min-w-0 flex-1 text-sm text-mute">{on ? <><span className="font-600 text-chalk">Calisthenics</span>{names && <> instead of {names}</>}</> : names || "Rest"}</span>
                <span aria-hidden="true" className={cx("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-xs font-700", on ? "border-amber bg-amber text-bg" : "border-line")}>{on ? "✓" : ""}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {!usingBest && (
        <Panel className="mb-4 border border-amber/40">
          <p className="mb-3 text-sm">Not sure? <span className="font-600">{listText(best.map((d) => DAY_NAMES[d]))}</span> would cost you the least.</p>
          <Button onClick={() => onChange(best)}>Use these days</Button>
        </Panel>
      )}
      {chosen.length > 0 && (
        <div className="mb-4 space-y-3">
          {chosen.map((d) => <ChoiceCard key={d} c={weighDay(d, { ...context, chosen })} onRemove={() => toggle(d)} />)}
          <p className="text-sm text-mute">
            Your new week: {DAYS.filter((d) => week[d] === AUTO).length} calisthenics, {DAYS.filter((d) => week[d] !== AUTO && workoutsOn(d, workouts).length).length} of your own workouts, {DAYS.filter((d) => week[d] === "rest").length} rest.
          </p>
        </div>
      )}
    </div>
  );
}
