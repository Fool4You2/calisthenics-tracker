import { useState } from "react";
import { SCHEDULE_LABELS } from "../../data/templates";
import { STARTING_EASIER } from "../../data/coach";
import { STEP_PLAIN } from "../../data/plain";
import { addDays, dayKeyOf, toDay, weekStart } from "../../engine/dates";
import { goalView } from "../../engine/goal";
import { doseText, levelUpStatus, plainTarget, weekStreak } from "../../engine/plain";
import { isPassed, nextUp, skillCompletion } from "../../engine/progress";
import { deloadTarget } from "../../engine/warnings";
import { OTHER, workoutsOn } from "../../engine/dayChoice";
import { listText, MUSCLE_NAMES } from "../../engine/readPlan";
import { AUTO, changeText, easedText, habitWaits, leftOutText, restingText, SLOT_WORDS, whyText } from "../../engine/session";
import { buildMySessions, logBodyweight, saveSettings, setDayIntensity, toggleHabit } from "../actions";
import { EQUIPMENT_LABELS } from "../../data/skills";
import { GoalProgress } from "../components/GoalProgress";
import { HomeScreenNote } from "../components/HomeScreenNote";
import { Button, cx, fmtDate, fmtValue, IntensityPicker, isHoldMetric, LinkButton, lowerFirst, Page, Panel, PriorityTag, Section, WarningCard } from "../components/ui";
import { stepLabel, useApp } from "../data";
import { loadDraft, resume, toSave } from "../draft";
import { href } from "../router";

export function TodayScreen() {
  const data = useApp();
  const { settings, today, deload, skills, progress, templates } = data;
  const scheduled = settings.schedule[dayKeyOf(today)];
  const template = templates.find((t) => t.id === scheduled);
  const weekday = new Date().toLocaleDateString(undefined, { weekday: "long" });

  const planned = (v?: string) => v === AUTO || templates.some((t) => t.id === v);
  // Nobody should finish setup and be told to rest: the first workout is ready straight away.
  const firstTime = settings.onboarded && !template && scheduled !== OTHER && !data.entries.length && Object.values(settings.schedule).includes(AUTO);
  const nextDay = [1, 2, 3, 4, 5, 6, 7].map((k) => addDays(today, k)).find((d) => planned(settings.schedule[dayKeyOf(d)]));
  const goal = goalView(settings.endGoal, skills, progress);
  const active = skills
    .filter((s) => s.active)
    .sort((a, b) => (a.priority === "focus" ? -1 : b.priority === "focus" ? 1 : 0));

  return (
    <Page title={weekday} help="today">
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
      <HomeScreenNote canHide />

      {!settings.onboarded && (
        <Panel className="mb-5 border border-amber/40">
          <p className="font-600">Finish setting up</p>
          <p className="mb-3 text-sm text-mute">Tell the app your end goal, what equipment you have and what you can already do. It takes about two minutes.</p>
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
                title: `${stepLabel(data, r.stepId)} is too hard for now`,
                message: [
                  r.previousStepId && `Go back to ${stepLabel(data, r.previousStepId)} for a while.`,
                  !r.previousStepId && "The app asks for less of it until it works.",
                  (r.regression ?? STARTING_EASIER[r.stepId]) && `${r.previousStepId ? "Or try" : "Try"} an easier version: ${r.regression ?? STARTING_EASIER[r.stepId]}`,
                ].filter(Boolean).join(" "),
              }}
            />
          ))}
        </div>
      )}

      {scheduled === AUTO || data.session.items.length === 0 ? null : !settings.keepOwnPlans && settings.onboarded && Object.values(settings.schedule).some((v) => templates.some((t) => t.id === v)) && (
        <Panel className="mb-5 border border-amber/40">
          <p className="font-600">New: workouts built for you</p>
          <p className="mb-3 text-sm text-mute">The app can now choose your exercises from your goal, your level and your equipment, and do more or less as you go. Your own plans stay saved.</p>
          <div className="flex gap-2">
            <Button variant="primary" className="flex-1" onClick={() => buildMySessions(settings, templates.map((t) => t.id))}>Build mine</Button>
            <Button className="flex-1" onClick={() => saveSettings({ keepOwnPlans: true })}>Keep my plans</Button>
          </div>
        </Panel>
      )}

      {scheduled === AUTO || firstTime ? <BuiltForYou goal={goal?.label} first={firstTime} /> : scheduled === OTHER ? <OwnWorkout /> : (
        <Section title={template ? template.name : SCHEDULE_LABELS[scheduled] ?? "Free day"}>
          <Panel>
            {template ? (
              <>
                <p className="mb-3 text-sm text-mute">
                  {template.duration && `${template.duration}. `}{template.items.filter((i) => i.stepId).length} exercises to log.
                  {deload.isDeload && " Easy week: hold targets are halved so you can recover."}
                </p>
                <LinkButton to={`/log?template=${template.id}`} variant="primary" className="w-full !min-h-14 text-lg">
                  Start session
                </LinkButton>
              </>
            ) : (
              <>
                <p className="mb-3 text-sm text-mute">
                  {scheduled?.startsWith("gym") ? "This app doesn't track gym lifts." : "Nothing planned today. Rest is when your body gets stronger."}
                  {nextDay && ` Next workout: ${fmtDate(nextDay, { weekday: "long" })}.`}
                </p>
                <LinkButton to="/log" className="w-full">Train anyway</LinkButton>
              </>
            )}
          </Panel>
        </Section>
      )}

      {!!settings.otherWorkouts?.length && <ComingUp goal={goal?.label} />}

      <Habits />

      <Section title="Your next steps" aside={`${active.length} skills in training`}>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
          {active.map((skill) => {
            const step = nextUp(skill, progress);
            const p = step && progress[step.id];
            const dose = data.dose.find((d) => d.skillId === skill.id);
            const waits = !!step && (data.pain.barred(step) || data.pain.hurt(step).length > 0);
            return (
              <li key={skill.id} className="flex items-center gap-3 p-4">
                <a href={href(step ? `/skill/${skill.id}/${step.id}` : `/skill/${skill.id}`)} className="min-w-0 flex-1">
                  <span className="mb-0.5 flex items-center gap-2 text-sm text-mute">
                    {skill.name} {skill.priority !== "secondary" && <PriorityTag priority={skill.priority} />}
                  </span>
                  {step ? (
                    <>
                      <span className="block font-600">{step.name}</span>
                      <span className="block text-sm text-mute">{step.metric === "check" ? `To finish this step: ${plainTarget(step)}` : "To finish this step: " + lowerFirst(plainTarget(step, data.bodyweightKg, deload.isDeload ? deloadTarget(step) : step.target))}</span>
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
                  {waits && <span className="mt-1 block text-xs text-coral">Waiting until the pain has been gone for two weeks</span>}
                  {dose?.tooSoon && !waits && <span className="mt-1 block text-xs text-amber">{dose.hints[dose.hints.length - 1]}</span>}
                </a>
                {step && !waits && <LinkButton to={`/log?step=${step.id}`} className="shrink-0">Do it</LinkButton>}
              </li>
            );
          })}
        </ul>
      </Section>

      <QuickBodyweight />
    </Page>
  );
}

/** Today's workout, chosen by the app: what's in it, why, and how hard to make it. */
function BuiltForYou({ goal, first }: { goal?: string; first: boolean }) {
  const { session, intensity, deload, entries, today, skillById } = useApp();
  const doneToday = entries.some((e) => toDay(e.date) === today);
  const unfinished = loadDraft();
  const state = unfinished && resume(unfinished, new Date(), true);
  if (state === "continue") {
    return (
      <Section title="Today's workout">
        <Panel>
          <p className="mb-1 font-600">You're in the middle of a workout</p>
          <p className="mb-3 text-sm text-mute">What you did so far is kept: {toSave(unfinished!).map((i) => i.label).join(", ") || "your warm-up"}.</p>
          <LinkButton to="/log" variant="primary" className="w-full !min-h-14 text-lg">Continue workout</LinkButton>
        </Panel>
      </Section>
    );
  }
  if (doneToday) {
    return (
      <Section title="Today's workout">
        <Panel>
          <p className="mb-1 font-600 text-sage">Done for today</p>
          <p className="mb-3 text-sm text-mute">Nice work. Your next workout is already adjusted from what you logged.</p>
          <LinkButton to="/log" className="w-full">Do some more</LinkButton>
        </Panel>
      </Section>
    );
  }
  return (
    <Section title={first ? "Your first workout" : "Today's workout"} aside={session.items.length ? `About ${session.minutes} minutes` : undefined}>
      <Panel>
        <IntensityPicker value={intensity} onChange={setDayIntensity} />
        {state === "ask" && <p className="mt-2 text-sm text-amber">You didn't finish your workout from {fmtDate(toDay(unfinished!.startedAt), { weekday: "long", day: "numeric", month: "long" })}. You can save it when you start this one.</p>}
        {deload.isDeload && <p className="mt-2 text-sm text-steel">It's your easy week, so today is lighter whatever you pick.</p>}
        {session.lightDay && <p className="mt-2 text-sm text-steel">You trained yesterday, so the muscles that worked hard rest today.</p>}
        {session.spared.length > 0 && <p className="mt-2 text-sm text-steel">Your own workout yesterday trained your {listText(session.spared.map((s) => SLOT_WORDS[s]))}, so they rest today.</p>}
        {session.resting.length > 0 && <p className="mt-2 text-sm text-coral">{restingText(session.resting)}</p>}
        {session.leftOut.length > 0 && <p className="mt-2 text-sm text-coral">{leftOutText(session.leftOut)}</p>}
        <ol className="my-3 divide-y divide-line">
          {session.items.map((i) => (
            <li key={i.step.id}>
              <a href={href(`/skill/${skillById.get(i.step.skillId)!.id}/${i.step.id}`)} className="block py-3">
                <span className="block font-600">{i.step.name}</span>
                <span className="block text-sm">{doseText(i.step, i)}</span>
                <span className="block text-sm text-mute">{whyText(i, goal, EQUIPMENT_LABELS)}{changeText(i) && `. ${changeText(i)}`}{easedText(i) && `. ${easedText(i)}`}</span>
              </a>
            </li>
          ))}
        </ol>
        {session.items.length ? (
          <LinkButton to={`/log?template=${AUTO}`} variant="primary" className="w-full !min-h-14 text-lg">Start workout</LinkButton>
        ) : (
          <p className="text-sm text-mute">Nothing safe to suggest right now. Rest, and see a doctor or physiotherapist about the pain.</p>
        )}
      </Panel>
    </Section>
  );
}

/** A day with one of their other workouts: what it is, as read from their plan. */
function OwnWorkout() {
  const { settings, today } = useApp();
  const own = workoutsOn(dayKeyOf(today), settings.otherWorkouts);
  return (
    <Section title="Today: your own workout">
      <Panel>
        {own.map((w) => (
          <div key={w.id} className="mb-3">
            <p className="font-600">{w.name}</p>
            <p className="text-sm text-mute">{listText(w.muscles.map((m) => MUSCLE_NAMES[m]))}</p>
            {w.exercises.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{w.exercises.map((e) => <li key={e}>{e}</li>)}</ul>}
          </div>
        ))}
        <p className="mb-3 text-sm text-mute">Nothing to log here. Your next calisthenics day is planned around it.</p>
        <LinkButton to="/log" className="w-full">Do some calisthenics anyway</LinkButton>
      </Panel>
    </Section>
  );
}

/** The calisthenics days over the next week, each planned around the workouts beside it. */
function ComingUp({ goal }: { goal?: string }) {
  const { settings, today, sessionFor } = useApp();
  const days = [1, 2, 3, 4, 5, 6, 7].map((k) => addDays(today, k)).filter((d) => settings.schedule[dayKeyOf(d)] === AUTO);
  if (!days.length) return null;
  return (
    <Section title="Calisthenics coming up">
      <div className="space-y-2">
        {days.map((d, k) => {
          const s = sessionFor(d);
          const instead = workoutsOn(dayKeyOf(d), settings.otherWorkouts).map((w) => w.name);
          return (
            <details key={d} open={k === 0} className="rounded-2xl bg-surface p-4">
              <summary className="cursor-pointer">
                <span className="font-600">{fmtDate(d, { weekday: "long" })}</span>
                <span className="text-sm text-mute"> about {s.minutes} minutes{instead.length > 0 && `, instead of ${listText(instead)}`}</span>
              </summary>
              <ol className="mt-3 space-y-2">
                {s.items.map((i) => (
                  <li key={i.step.id} className="text-sm">
                    <span className="block font-600">{i.step.name}: {lowerFirst(doseText(i.step, i))}</span>
                    <span className="block text-mute">{whyText(i, goal, EQUIPMENT_LABELS)}{easedText(i) && `. ${easedText(i)}`}</span>
                  </li>
                ))}
              </ol>
              {s.spared.length > 0 && <p className="mt-3 text-sm text-steel">Your {listText(s.spared.map((x) => SLOT_WORDS[x]))} rest that day, as your own workout trains them the day before.</p>}
            </details>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-mute">The amounts change as you log. <a href={href("/onboarding")} className="text-amber">Change my days or plan</a></p>
    </Section>
  );
}

/** Small extra habits. Only the handstand one shows by itself, and only for people training handstands. */
function Habits() {
  const { habits: all, habitLogs, skills, today, progress, pain } = useApp();
  const habits = all.filter((h) => !habitWaits(h.id, pain, skills));
  const doneToday = new Set(habitLogs.filter((l) => l.day === today).map((l) => l.habitId));
  const wk = weekStart(today);
  const weekCount = (id: string) => habitLogs.filter((l) => l.habitId === id && l.day >= wk).length;
  const balance = skills.some((s) => s.id === "HS" && s.active) && isPassed(progress.HS1);
  const mine = habits.filter((h) => (h.id === "PREP2" && balance) || (h.id !== "PREP1" && habitLogs.some((l) => l.habitId === h.id)));
  const rest = habits.filter((h) => !mine.includes(h));
  const row = (h: (typeof habits)[number]) => {
    const done = doneToday.has(h.id);
    return (
      <button key={h.id} onClick={() => toggleHabit(h.id)} aria-pressed={done} className={cx("flex w-full items-center gap-3 rounded-2xl p-4 text-left", done ? "bg-sage/12 ring-1 ring-sage/50" : "bg-surface")}>
        <span className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-sm font-700", done ? "border-sage bg-sage text-bg" : "border-line")}>{done ? "✓" : ""}</span>
        <span className="min-w-0">
          <span className="block font-600">{h.name}{h.frequency === "weekly" && <span className="text-mute"> {weekCount(h.id)} of {h.weeklyTarget ?? 1} this week</span>}</span>
          <span className="block text-sm text-mute">{h.dose}</span>
        </span>
      </button>
    );
  };
  return (
    <div className="mb-6">
      {mine.length > 0 && <Section title="Small daily extras"><div className="space-y-2">{mine.map(row)}</div></Section>}
      <details>
        <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-600 text-mute">Optional extras: warm-ups and stretches</summary>
        <div className="mt-2 space-y-2">{rest.map(row)}</div>
      </details>
    </div>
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
  const templateIds = new Set([AUTO, ...templates.map((t) => t.id)]);
  const target = Object.values(settings.schedule).filter((v) => templateIds.has(v)).length || 2;
  const { streak, thisWeek, metThisWeek } = weekStreak(entries.map((e) => e.date), today, target);
  const monday = weekStart(today);
  const days = Array.from({ length: 7 }, (_, k) => addDays(monday, k));
  const trained = new Set(thisWeek);
  // In the first week, days that were already over don't count.
  const isPlanned = (d: string) => templateIds.has(settings.schedule[dayKeyOf(d)]) && d >= settings.programStartDate;
  const asked = settings.programStartDate > monday ? days.filter(isPlanned).length : target;
  const left = Math.max(0, asked - thisWeek.length);
  const met = metThisWeek || (asked > 0 && !left);
  return (
    <Panel className="mb-6">
      <ol className="grid grid-cols-7 gap-1.5" aria-label="This week">
        {days.map((d) => {
          const key = dayKeyOf(d);
          const planned = isPlanned(d);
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
          {met ? <span className="text-sage">Week done: {thisWeek.length} {thisWeek.length === 1 ? "session" : "sessions"}.</span>
            : asked ? <span>{thisWeek.length} of {asked} {asked === 1 ? "session" : "sessions"} this week, {left} to go.</span>
            : <span>Your first planned session is next week.</span>}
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
