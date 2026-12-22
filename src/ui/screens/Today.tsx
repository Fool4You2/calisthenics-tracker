import { useState } from "react";
import { SCHEDULE_LABELS } from "../../data/templates";
import { STEP_PLAIN } from "../../data/plain";
import { addDays, dayKeyOf, weekStart } from "../../engine/dates";
import { goalView } from "../../engine/goal";
import { levelUpStatus, plainTarget, weekStreak } from "../../engine/plain";
import { nextUp, skillCompletion } from "../../engine/progress";
import { deloadTarget } from "../../engine/warnings";
import { logBodyweight, toggleHabit } from "../actions";
import { GoalProgress } from "../components/GoalProgress";
import { Button, cx, fmtDate, fmtValue, isHoldMetric, LinkButton, Page, Panel, PriorityTag, Section, WarningCard } from "../components/ui";
import { stepLabel, useApp } from "../data";
import { href } from "../router";

export function TodayScreen() {
  const data = useApp();
  const { settings, today, deload, skills, progress, habits, habitLogs, templates } = data;
  const scheduled = settings.schedule[dayKeyOf(today)];
  const template = templates.find((t) => t.id === scheduled);
  const weekday = new Date().toLocaleDateString(undefined, { weekday: "long" });

  const goal = goalView(settings.endGoal, skills, progress);
  const active = skills
    .filter((s) => s.active)
    .sort((a, b) => (a.priority === "focus" ? -1 : b.priority === "focus" ? 1 : 0));

  const doneToday = new Set(habitLogs.filter((l) => l.day === today).map((l) => l.habitId));
  const wk = weekStart(today);
  const weekCount = (id: string) => habitLogs.filter((l) => l.habitId === id && l.day >= wk).length;

  return (
    <Page title={weekday}>
      <p className="-mt-3 mb-4 text-mute">{fmtDate(today, { day: "numeric", month: "long" })}, week {deload.weekNumber} of your program</p>
      {goal ? (
        <a href={href("/goals")} className="mb-4 block rounded-2xl bg-surface p-4">
          <span className="text-sm text-mute">Your end goal</span>
          <span className="num mb-2 block break-words text-3xl font-700 leading-tight">{goal.label}</span>
          {goal.skill && <GoalProgress view={goal} />}
        </a>
      ) : settings.onboarded && (
        <Panel className="mb-4 border border-amber/40">
          <p className="font-600">What's your end goal?</p>
          <p className="mb-3 text-sm text-mute">Pick the big thing you want to be able to do one day, and it will show here.</p>
          <LinkButton to="/goals" variant="primary">Choose my goal</LinkButton>
        </Panel>
      )}
      <WeekStrip />

      {!settings.onboarded && (
        <Panel className="mb-5 border border-amber/40">
          <p className="font-600">Finish setting up</p>
          <p className="mb-3 text-sm text-mute">Tell the app your end goal, what equipment you have and what you can already do. It takes about three minutes.</p>
          <LinkButton to="/onboarding" variant="primary">Start setup</LinkButton>
        </Panel>
      )}

      {(data.warnings.length > 0 || data.regressions.length > 0) && (
        <div className="mb-6 space-y-2">
          {data.warnings.map((w) => (
            <WarningCard
              key={w.id}
              w={w}
              extra={w.stepIds?.length ? <p className="mt-1 text-xs text-mute">Moves involved: {w.stepIds.map((id) => stepLabel(data, id)).join(", ")}</p> : null}
            />
          ))}
          {data.regressions.map((r) => (
            <WarningCard
              key={`reg-${r.stepId}`}
              w={{
                id: r.stepId, rule: "E8", level: "warn",
                title: `${stepLabel(data, r.stepId)}: 3 sessions without a good-form set`,
                message: [
                  r.previousStepId && `Go back to ${stepLabel(data, r.previousStepId)} for a while.`,
                  r.regression && `Or try an easier version: ${r.regression}`,
                ].filter(Boolean).join(" "),
              }}
            />
          ))}
        </div>
      )}

      <Section title={template ? template.name : SCHEDULE_LABELS[scheduled] ?? "Free day"}>
        <Panel>
          {template ? (
            <>
              <p className="mb-3 text-sm text-mute">
                {template.duration}. {template.items.filter((i) => i.stepId).length} exercises to log.
                {deload.isDeload && " Easy week: hold targets are halved so you can recover."}
              </p>
              <LinkButton to={`/log?template=${template.id}`} variant="primary" className="w-full !min-h-14 text-lg">
                Start session
              </LinkButton>
            </>
          ) : (
            <>
              <p className="mb-3 text-sm text-mute">
                {scheduled?.startsWith("gym") ? "This app doesn't track gym lifts. Your daily handstand practice still counts." : "No bodyweight session planned today."}
              </p>
              <LinkButton to="/log" className="w-full">Log a free session</LinkButton>
            </>
          )}
        </Panel>
      </Section>

      <Section title="Every day">
        <div className="space-y-2">
          {habits.filter((h) => h.frequency === "daily").sort((a, b) => (a.id === "PREP2" ? -1 : b.id === "PREP2" ? 1 : 0)).map((h) => {
            const done = doneToday.has(h.id);
            return (
              <button
                key={h.id}
                onClick={() => toggleHabit(h.id)}
                aria-pressed={done}
                className={cx("flex w-full items-center gap-3 rounded-2xl p-4 text-left", done ? "bg-sage/12 ring-1 ring-sage/50" : "bg-surface")}
              >
                <span className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-sm font-700", done ? "border-sage bg-sage text-bg" : "border-line")}>{done ? "✓" : ""}</span>
                <span className="min-w-0">
                  <span className="block font-600">{h.name}</span>
                  <span className="block text-sm text-mute">{h.dose}</span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {habits.filter((h) => h.frequency === "weekly").map((h) => {
            const n = weekCount(h.id);
            const t = h.weeklyTarget ?? 1;
            const ticked = doneToday.has(h.id);
            return (
              <button key={h.id} onClick={() => toggleHabit(h.id)} aria-pressed={ticked} className={cx("rounded-xl p-3 text-left", ticked ? "bg-sage/12 ring-1 ring-sage/40" : "bg-surface")}>
                <span className="num block text-2xl font-600">
                  <span className={n >= t ? "text-sage" : ""}>{n}</span>
                  <span className="text-mute">/{t}</span>
                </span>
                <span className="block text-sm leading-tight">{h.name}</span>
                <span className="block text-xs text-mute">{ticked ? "Done today, tap to undo" : "Tap when done today"}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Next up" aside={`${active.length} skills in training`}>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
          {active.map((skill) => {
            const step = nextUp(skill, progress);
            const p = step && progress[step.id];
            const dose = data.dose.find((d) => d.skillId === skill.id);
            return (
              <li key={skill.id} className="flex items-center gap-3 p-4">
                <a href={href(step ? `/skill/${skill.id}/${step.id}` : `/skill/${skill.id}`)} className="min-w-0 flex-1">
                  <span className="mb-0.5 flex items-center gap-2 text-sm text-mute">
                    {skill.name} {skill.priority !== "secondary" && <PriorityTag priority={skill.priority} />}
                  </span>
                  {step ? (
                    <>
                      <span className="block font-600">{step.name}</span>
                      <span className="block text-sm text-mute">{step.metric === "check" ? `Checklist: ${STEP_PLAIN[step.id]?.look ?? step.criterion}` : plainTarget(step, data.bodyweightKg, deload.isDeload ? deloadTarget(step) : step.target)}</span>
                      {p && step.metric !== "check" && (
                        <span className="mt-2 flex items-center gap-2">
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                            <span className="block h-full rounded-full bg-amber" style={{ width: `${Math.min(100, (100 * p.best) / (deload.isDeload ? deloadTarget(step) : step.target))}%` }} />
                          </span>
                          <span className="num shrink-0 text-sm text-mute">{p.best > 0 ? `best ${fmtValue(step.metric, p.best)}` : isHoldMetric(step.metric) ? "no hold yet" : "no reps yet"}</span>
                        </span>
                      )}
                      {p && p.cleanSessionsAtTarget > 0 && (
                        <span className="mt-1 block text-xs text-amber">{levelUpStatus(p.cleanSessionsAtTarget, settings.achieveAfterCleanSessions)}</span>
                      )}
                      {p?.best === 0 && step.metric !== "check" && STEP_PLAIN[step.id] && <span className="mt-1 block text-xs text-mute">{STEP_PLAIN[step.id].look}</span>}
                    </>
                  ) : skillCompletion(skill, progress) === 1 ? (
                    <span className="block font-600 text-sage">Every step done</span>
                  ) : (
                    <span className="block text-sm text-mute">Build up other skills first</span>
                  )}
                  {dose?.tooSoon && <span className="mt-1 block text-xs text-amber">{dose.hints[dose.hints.length - 1]}</span>}
                </a>
                {step && <LinkButton to={`/log?step=${step.id}`} className="shrink-0">Log</LinkButton>}
              </li>
            );
          })}
        </ul>
      </Section>

      <QuickBodyweight />
    </Page>
  );
}

function QuickBodyweight() {
  const { bodyweightKg, settings } = useApp();
  const [kg, setKg] = useState("");
  const [saved, setSaved] = useState(false);
  return (
    <Section title="Bodyweight" aside={bodyweightKg ? `Latest ${bodyweightKg} kg${settings.targetWeightKg ? `, goal ${settings.targetWeightKg} kg` : ""}` : undefined}>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const n = Number(kg.replace(",", "."));
          if (!n || n < 25 || n > 250) return;
          await logBodyweight(n);
          setKg("");
          setSaved(true);
        }}
      >
        <input inputMode="decimal" placeholder="Today's weight in kg" value={kg} onChange={(e) => { setKg(e.target.value); setSaved(false); }} aria-label="Today's bodyweight in kg" />
        <Button type="submit" variant="quiet" className="shrink-0">Save weight</Button>
      </form>
      {saved && <p className="mt-1 text-sm text-sage">Weight saved.</p>}
    </Section>
  );
}

/** This week at a glance: which days you trained, and how many weeks in a row you've hit your sessions. */
function WeekStrip() {
  const { entries, settings, templates, today } = useApp();
  const templateIds = new Set(templates.map((t) => t.id));
  const target = Object.values(settings.schedule).filter((v) => templateIds.has(v)).length || 2;
  const { streak, thisWeek, metThisWeek } = weekStreak(entries.map((e) => e.date), today, target);
  const monday = weekStart(today);
  const days = Array.from({ length: 7 }, (_, k) => addDays(monday, k));
  const trained = new Set(thisWeek);
  const left = Math.max(0, target - thisWeek.length);
  return (
    <Panel className="mb-6">
      <ol className="grid grid-cols-7 gap-1.5" aria-label="This week">
        {days.map((d) => {
          const key = dayKeyOf(d);
          const planned = templateIds.has(settings.schedule[key]);
          const done = trained.has(d);
          return (
            <li key={d} className="flex flex-col items-center gap-1">
              <span className={cx("text-xs", d === today ? "font-700 text-chalk" : "text-mute")}>{key.slice(0, 2)}</span>
              <span
                className={cx(
                  "flex h-9 w-full items-center justify-center rounded-lg text-sm font-700",
                  done ? "bg-amber text-bg" : planned ? "border-2 border-dashed border-amber/50" : "bg-raised",
                  d === today && !done && "ring-2 ring-chalk/70",
                )}
                aria-label={`${key}${done ? ", trained" : planned ? ", session planned" : ""}`}
              >
                {done ? "✓" : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 flex items-baseline justify-between gap-2 text-sm">
        <span>
          {metThisWeek ? <span className="text-sage">Week done: {thisWeek.length} sessions.</span> : <span>{thisWeek.length} of {target} sessions this week{left ? `, ${left} to go` : ""}.</span>}
        </span>
        {streak > 0 && (
          <span className="shrink-0">
            <span className="num text-xl font-700 text-amber">{streak}</span>
            <span className="text-mute"> week{streak === 1 ? "" : "s"} in a row</span>
          </span>
        )}
      </p>
    </Panel>
  );
}
