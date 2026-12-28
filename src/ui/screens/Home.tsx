import { useState } from "react";
import { SCHEDULE_LABELS } from "../../data/templates";
import { STARTING_EASIER } from "../../data/coach";
import { SKILL_PLAIN, STEP_PLAIN } from "../../data/plain";
import { addDays, dayKeyOf, toDay, weekStart } from "../../engine/dates";
import { countDays, firstWorkoutNow, isOwnDay, trackedWeek } from "../../engine/week";
import { goalView } from "../../engine/goal";
import { doseText, levelUpStatus, plainTarget } from "../../engine/plain";
import { isPassed, nextUp, skillCompletion } from "../../engine/progress";
import { deloadTarget } from "../../engine/warnings";
import { OTHER, workoutsOn } from "../../engine/dayChoice";
import { listText, MUSCLE_NAMES } from "../../engine/readPlan";
import { AUTO, changeText, easedText, habitWaits, leftOutText, restingText, SLOT_WORDS, timeText, whyText } from "../../engine/session";
import type { Skill } from "../../engine/types";
import { buildMySessions, saveSettings, setDayIntensity, setTrackAll, toggleHabit, toggleOwnDone } from "../actions";
import { EQUIPMENT_LABELS } from "../../data/skills";
import { GoalProgress } from "../components/GoalProgress";
import { TrackChoice } from "../components/TrackChoice";
import { HomeScreenNote } from "../components/HomeScreenNote";
import { Button, cx, fmtDate, fmtValue, IntensityPicker, isHoldMetric, LinkButton, lowerFirst, Page, Panel, PriorityTag, Section, WarningCard } from "../components/ui";
import { stepLabel, useApp } from "../data";
import { loadDraft, resume, toSave } from "../draft";
import { href } from "../router";

export function HomePage() {
  const data = useApp();
  const { settings, today, deload, skills, progress, templates } = data;
  const scheduled = settings.schedule[dayKeyOf(today)];
  const template = templates.find((t) => t.id === scheduled);

  const planned = (v?: string) => v === AUTO || templates.some((t) => t.id === v);
  const firstTime = firstWorkoutNow({ settings, plans: templates.map((t) => t.id), trained: data.entries.length > 0, today });
  const resting = !scheduled || scheduled === "rest";
  // Someone who trains on a rest day anyway can still pick up where they were, and sees when they're done.
  const draft = resting ? loadDraft() : undefined;
  const trainsAnyway = resting && (data.entries.some((e) => toDay(e.date) === today) || (!!draft && resume(draft, new Date(), true) === "continue"));
  const nextDay = [1, 2, 3, 4, 5, 6, 7].map((k) => addDays(today, k)).find((d) => planned(settings.schedule[dayKeyOf(d)]));
  const goal = goalView(settings.endGoal, skills, progress);
  const active = skills
    .filter((s) => s.active)
    .sort((a, b) => (a.priority === "focus" ? -1 : b.priority === "focus" ? 1 : 0));

  return (
    <Page title="Home" help="home">
      <DayCard />
      {settings.onboarded && settings.trackAll === undefined && countDays(settings, []).own > 0 && (
        <Panel className="mb-4 border border-amber/40">
          <p className="mb-3 font-600">Which workouts should your week count?</p>
          <TrackChoice schedule={settings.schedule} plans={templates.map((t) => t.id)} onChange={setTrackAll} />
          <p className="mt-3 text-sm text-mute">You can change this any time in Settings.</p>
        </Panel>
      )}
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
      <HomeScreenNote canHide />

      {!settings.onboarded && !settings.setupHidden && (
        <Panel className="mb-5 border border-amber/40">
          <p className="font-600">Finish setting up</p>
          <p className="mb-3 text-sm text-mute">Tell the app your end goal, what equipment you have and what you can already do. It takes about two minutes. If you hide this, you'll still find it under More, then Setup.</p>
          <div className="flex gap-2">
            <LinkButton to="/onboarding" variant="primary" className="flex-1">Start setup</LinkButton>
            <Button className="flex-1" onClick={() => saveSettings({ setupHidden: true })}>Hide this</Button>
          </div>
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

      {scheduled === AUTO || firstTime || trainsAnyway ? <BuiltForYou goal={goal?.label} first={firstTime} /> : scheduled === OTHER ? <OwnWorkout /> : (
        <Section title={template ? template.name : resting ? "Today's workout" : SCHEDULE_LABELS[scheduled]}>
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
                {resting && <p className="num mb-1 text-3xl font-700 leading-tight">Rest day</p>}
                <p className="mb-3 text-sm text-mute">
                  {resting ? "Rest is when your body gets stronger." : "This app doesn't track gym lifts."}
                  {nextDay && ` ${data.entries.length ? "Next" : "First"} workout: ${fmtDate(nextDay, { weekday: "long" })}.`}
                </p>
                {settings.trackAll && isOwnDay(settings, today) && <OwnDone />}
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
          {active.map((skill) => <NextStep key={skill.id} skill={skill} />)}
        </ul>
      </Section>
    </Page>
  );
}

/** One skill in training: its next step and how far along it is. A tap opens what the step is and what finishes it. */
function NextStep({ skill }: { skill: Skill }) {
  const { progress, settings, deload, pain, bodyweightKg, dose: doses } = useApp();
  const [open, setOpen] = useState(false);
  const step = nextUp(skill, progress);
  const p = step && progress[step.id];
  const dose = doses.find((d) => d.skillId === skill.id);
  const waits = !!step && (pain.barred(step) || pain.hurt(step).length > 0);
  const target = step && (deload.isDeload ? deloadTarget(step) : step.target);
  const about = step ? STEP_PLAIN[step.id]?.look : SKILL_PLAIN[skill.id];
  const id = `next-${skill.id}`;
  return (
    <li className="p-4">
      <div className="flex items-center gap-3">
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-left">
          <span className="mb-0.5 flex items-center gap-2 text-sm text-mute">
            {skill.name} {skill.priority !== "secondary" && <PriorityTag priority={skill.priority} />}
          </span>
          <span className={cx("flex items-center gap-2 font-600", !step && skillCompletion(skill, progress) === 1 && "text-sage")}>
            <span className="min-w-0">{step ? step.name : skillCompletion(skill, progress) === 1 ? "Every step done" : "Build up other skills first"}</span>
            <svg viewBox="0 0 24 24" className={cx("h-4 w-4 shrink-0 text-mute transition-transform", open && "rotate-180")} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </span>
          {step && p && step.metric !== "check" && (
            <span className="mt-2 flex items-center gap-2">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                <span className="block h-full rounded-full bg-amber" style={{ width: `${Math.min(100, (100 * p.best) / target!)}%` }} />
              </span>
              <span className="num shrink-0 text-sm text-mute">{p.best > 0 ? `best ${fmtValue(step.metric, p.best)}` : isHoldMetric(step.metric) ? "no hold yet" : "no reps yet"}</span>
            </span>
          )}
          {waits && <span className="mt-1 block text-xs text-coral">Waiting until the pain has been gone for two weeks</span>}
        </button>
        {step && !waits && <LinkButton to={`/log?step=${step.id}`} className="shrink-0">Do it</LinkButton>}
      </div>
      <div id={id} hidden={!open} className="mt-3 space-y-2 text-sm">
        {about && <p className="text-chalk/90">{about}</p>}
        {step && <p className="text-mute">To finish this step: {step.metric === "check" ? plainTarget(step) : lowerFirst(plainTarget(step, bodyweightKg, target))}</p>}
        {p && p.cleanSessionsAtTarget > 0 && <p className="text-amber">{levelUpStatus(p.cleanSessionsAtTarget, settings.achieveAfterCleanSessions)}</p>}
        {dose?.tooSoon && !waits && <p className="text-amber">{dose.hints[dose.hints.length - 1]}</p>}
        <LinkButton to={step ? `/skill/${skill.id}/${step.id}` : `/skill/${skill.id}`} className="w-full">{step ? "See how to do it" : "Open this skill"}</LinkButton>
      </div>
    </li>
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
        {session.items.length > 0 && <p className="mt-2 text-sm text-mute">{timeText(session.time)}.</p>}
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

/** Tick today's own workout off, for people who count every workout. */
function OwnDone() {
  const { ownDone, today } = useApp();
  const done = ownDone.includes(today);
  return done ? (
    <div className="mb-3 flex items-center justify-between gap-2">
      <p className="font-600 text-sage">✓ Done for today</p>
      <Button variant="ghost" onClick={() => toggleOwnDone(today)}>Undo</Button>
    </div>
  ) : <Button variant="primary" size="lg" className="mb-3 w-full" onClick={() => toggleOwnDone(today)}>I did this workout</Button>;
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
        {settings.trackAll && <OwnDone />}
        <p className="mb-3 text-sm text-mute">{settings.trackAll ? "Nothing else to log here." : "Nothing to log here."} Your next calisthenics day is planned around it.</p>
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
    <Section title="Coming up Calisthenic session">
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

/** What day it is, and the week around it: where you trained, what's planned, and how many weeks in a row you've hit your sessions. */
function DayCard() {
  const { entries, settings, templates, today, deload, ownDone } = useApp();
  const logged = entries.map((e) => e.date);
  const { cells, done, asked, left, met, streak } = trackedWeek({ settings, plans: templates.map((t) => t.id), logged, ownDone, today });
  const trained = new Set(logged.map((d) => toDay(d)));
  // A workout of their own that's behind them can be ticked off here, also a few days late.
  const canTick = (d: string) => !!settings.trackAll && d <= today && isOwnDay(settings, d) && !trained.has(d);
  return (
    <Panel className="mb-4">
      <p className="text-sm font-600 text-amber">Today is</p>
      <h2 className="num text-5xl font-700 leading-none">{fmtDate(today, { weekday: "long" })}</h2>
      <p className="mb-4 mt-1.5 text-mute">{fmtDate(today, { day: "numeric", month: "long" })}, week {deload.weekNumber} of your program</p>
      <ol className="-mx-2 grid grid-cols-7" aria-label="This week">
        {cells.map((c) => {
          const label = `${fmtDate(c.day, { weekday: "long", day: "numeric", month: "long" })}${c.state === "done" ? ", trained" : c.state === "planned" ? ", workout planned" : ""}`;
          const look = cx("flex w-full flex-col items-center rounded-xl py-2", c.isToday ? "bg-amber text-bg" : "text-chalk");
          const inside = (
            <>
              <span className={cx("text-xs font-600", !c.isToday && "text-mute")}>{c.key}</span>
              <span className="num text-2xl font-700 leading-tight">{c.date}</span>
              <span className={cx("mt-0.5 flex h-4 items-center justify-center text-sm font-700", !c.isToday && "text-sage")} aria-hidden="true">
                {c.state === "done" ? "✓" : c.state === "planned" && <span className={cx("h-2 w-2 rounded-full border-2", c.isToday ? "border-bg" : "border-mute")} />}
              </span>
            </>
          );
          return (
            <li key={c.day} aria-current={c.isToday ? "date" : undefined} aria-label={canTick(c.day) ? undefined : label}>
              {canTick(c.day)
                ? <button type="button" className={look} aria-pressed={c.state === "done"} aria-label={`${label}. Tap to tick your own workout on or off.`} onClick={() => toggleOwnDone(c.day)}>{inside}</button>
                : <div className={look}>{inside}</div>}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 flex items-baseline justify-between gap-2 text-sm">
        <span>
          {met ? <span className="text-sage">Week done: {done} {done === 1 ? "session" : "sessions"}.</span>
            : asked ? <span>{done} of {asked} {asked === 1 ? "session" : "sessions"} this week, {left} to go.</span>
            : <span>Your first planned session is next week.</span>}
        </span>
        {streak > 0 && (
          <span className="shrink-0">
            <span className="num text-xl font-700 text-amber">{streak}</span>
            <span className="text-mute"> week{streak === 1 ? "" : "s"} in a row</span>
          </span>
        )}
      </p>
      {settings.trackAll !== undefined && countDays(settings, []).own > 0 && (
        <p className="mt-1 text-sm text-mute">
          {settings.trackAll ? "Counting all your workouts." : "Counting only calisthenics."} <a href={href("/settings/week")} className="inline-block py-2 text-amber">Change</a>
          {cells.some((c) => canTick(c.day) && c.state !== "done") && <span className="block">Did a workout of your own? Tap its day to tick it off.</span>}
        </p>
      )}
    </Panel>
  );
}
