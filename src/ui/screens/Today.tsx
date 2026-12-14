import { useState } from "react";
import { SCHEDULE_LABELS } from "../../data/templates";
import { dayKeyOf, weekStart } from "../../engine/dates";
import { nextUp } from "../../engine/progress";
import { deloadTarget } from "../../engine/warnings";
import { logBodyweight, toggleHabit } from "../actions";
import { Button, cx, fmtDate, fmtTarget, fmtValue, LinkButton, Page, Panel, PriorityTag, Section, WarningCard } from "../components/ui";
import { stepLabel, useApp } from "../data";
import { href } from "../router";

export function TodayScreen() {
  const data = useApp();
  const { settings, today, deload, skills, progress, habits, habitLogs, templates } = data;
  const scheduled = settings.schedule[dayKeyOf(today)];
  const template = templates.find((t) => t.id === scheduled);
  const weekday = new Date().toLocaleDateString(undefined, { weekday: "long" });

  const active = skills
    .filter((s) => s.active)
    .sort((a, b) => (a.priority === "focus" ? -1 : b.priority === "focus" ? 1 : 0));

  const doneToday = new Set(habitLogs.filter((l) => l.day === today).map((l) => l.habitId));
  const wk = weekStart(today);
  const weekCount = (id: string) => habitLogs.filter((l) => l.habitId === id && l.day >= wk).length;

  return (
    <Page title={weekday}>
      <p className="-mt-3 mb-5 text-mute">{fmtDate(today, { day: "numeric", month: "long" })}, week {deload.weekNumber} of your program</p>

      {!settings.onboarded && (
        <Panel className="mb-5 border border-amber/40">
          <p className="font-600">Finish setting up</p>
          <p className="mb-3 text-sm text-mute">Confirm your current levels, equipment and what "handstand push-up" means to you. It takes about two minutes.</p>
          <LinkButton to="/onboarding" variant="primary">Start setup</LinkButton>
        </Panel>
      )}

      {(data.warnings.length > 0 || data.regressions.length > 0) && (
        <div className="mb-6 space-y-2">
          {data.warnings.map((w) => (
            <WarningCard
              key={w.id}
              w={w}
              extra={w.stepIds?.length ? <p className="mt-1 text-xs text-mute">Involved: {w.stepIds.map((id) => stepLabel(data, id)).join(", ")}</p> : null}
            />
          ))}
          {data.regressions.map((r) => (
            <WarningCard
              key={`reg-${r.stepId}`}
              w={{
                id: r.stepId, rule: "E8", level: "warn",
                title: `${stepLabel(data, r.stepId)}: 3 sessions without a clean set`,
                message: [
                  r.previousStepId && `Go back to ${r.previousStepId} ${stepLabel(data, r.previousStepId)} for a while.`,
                  r.regression && `Or regress: ${r.regression}`,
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
                {template.duration}. {template.items.filter((i) => i.stepId).length} logged exercises.
                {deload.isDeload && " Deload week: hold targets are halved."}
              </p>
              <LinkButton to={`/log?template=${template.id}`} variant="primary" className="w-full !min-h-14 text-lg">
                Start session
              </LinkButton>
            </>
          ) : (
            <>
              <p className="mb-3 text-sm text-mute">
                {scheduled?.startsWith("gym") ? "Gym lifts are tracked in your notes app. Your daily handstand dose still counts." : "No calisthenics session scheduled."}
              </p>
              <LinkButton to="/log" className="w-full">Log a free session</LinkButton>
            </>
          )}
        </Panel>
      </Section>

      <Section title="Daily habits">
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

      <Section title="Next up" aside={`${active.length} active skills`}>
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
                      <span className="block font-600">
                        <span className="num text-mute">{step.id}</span> {step.name}
                      </span>
                      <span className="block text-sm text-mute">
                        Target {fmtTarget(step, deload.isDeload ? deloadTarget(step) : step.target)}
                        {p && p.best > 0 && `. Best ${fmtValue(step.metric, p.best)}`}
                        {p && p.cleanSessionsAtTarget > 0 && `. ${p.cleanSessionsAtTarget}/${settings.achieveAfterCleanSessions} clean sessions`}
                      </span>
                    </>
                  ) : (
                    <span className="block font-600 text-sage">Ladder complete</span>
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
    <Section title="Bodyweight" aside={bodyweightKg ? `Latest ${bodyweightKg} kg, goal ${settings.targetWeightKg} kg` : undefined}>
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
