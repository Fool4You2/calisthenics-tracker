import { daysBetween, parseDay, toDay } from "../../engine/dates";
import { evaluateGate, manualKey } from "../../engine/gates";
import { isPassed } from "../../engine/progress";
import { setGateManual } from "../actions";
import { cx, fmtDate, LinkButton, Page, Panel, Section, StatusChip } from "../components/ui";
import { stepLabel, useApp } from "../data";
import { href } from "../router";

/** HSPU roadmap (spec §4). Default [D] phases; step ids mark what "done" means for each. */
const PHASES = [
  { months: [0, 2], goal: "Freestanding handstand 20-30 s with a wall as backup", detail: "Daily short balance practice on a chest-to-wall base.", steps: ["HS2", "HS3", "HS4", "HS5"] },
  { months: [2, 4], goal: "Freestanding 45-60 s; wall HSPU negatives start", detail: "Negatives with a 5 s descent.", steps: ["HS6", "HSU1", "HSU2"] },
  { months: [4, 6], goal: "Full-range wall negatives (6-8 s), partial presses", detail: "Remove one mat at a time.", steps: ["HSU3", "HSU4"] },
  { months: [6, 8], goal: "Wall HSPU 3-5 reps; low-volume freestanding attempts", detail: "Milestone.", steps: ["HSU5"] },
];

function addMonths(day: string, n: number): string {
  const d = parseDay(day);
  d.setMonth(d.getMonth() + n);
  return toDay(d);
}

const MEANING = {
  wall: "full-range wall-supported reps",
  freestanding: "freestanding reps",
  both: "wall reps first, then freestanding",
  unconfirmed: "full-range wall reps (default, not yet confirmed)",
};

export function GoalsScreen() {
  const data = useApp();
  const { settings, progress, today } = data;
  const ms = settings.milestone;
  const daysLeft = daysBetween(today, ms.targetDate);
  const milestoneDone = isPassed(progress[ms.id]);
  const timePhase = PHASES.findIndex((p) => today < addMonths(ms.startDate, p.months[1]));
  const firstOpen = PHASES.findIndex((p) => !p.steps.every((s) => isPassed(progress[s])));
  const pace =
    milestoneDone ? "Milestone reached" :
    timePhase === -1 ? "Past the target date" :
    firstOpen === -1 || firstOpen > timePhase ? "Ahead of plan" :
    firstOpen === timePhase ? "On track" : `Behind: still on phase ${firstOpen + 1}`;

  return (
    <Page title="Goals">
      <Section title="Handstand push-up">
        <Panel>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="font-600">
                <span className="num mr-1.5 text-mute">{ms.id}</span>
                {ms.label}
              </p>
              <p className="text-sm text-mute">Meaning: {MEANING[settings.hspuMeaning]}</p>
            </div>
            <div className="text-right">
              <p className={cx("num text-4xl font-700 leading-none", milestoneDone ? "text-sage" : "text-amber")}>{milestoneDone ? "Done" : Math.max(0, daysLeft)}</p>
              {!milestoneDone && <p className="text-xs text-mute">days to {fmtDate(ms.targetDate, { day: "numeric", month: "short", year: "numeric" })}</p>}
            </div>
          </div>
          <p className={cx("mb-4 text-sm font-600", pace.startsWith("Behind") || pace.startsWith("Past") ? "text-coral" : "text-sage")}>{pace}</p>
          {settings.hspuMeaning === "unconfirmed" && (
            <p className="mb-4 rounded-xl bg-amber/10 p-3 text-sm">
              Does "handstand push-up" mean wall reps, freestanding, or both? <a className="underline" href={href("/settings/goals")}>Confirm in Settings</a>. Freestanding HSPU can take years for many people.
            </p>
          )}
          <ol className="space-y-3">
            {PHASES.map((ph, i) => {
              const from = addMonths(ms.startDate, ph.months[0]);
              const to = addMonths(ms.startDate, ph.months[1]);
              const done = ph.steps.every((s) => isPassed(progress[s]));
              const now = i === timePhase;
              return (
                <li key={i} className={cx("rounded-xl p-3", now ? "bg-raised ring-1 ring-amber/50" : "bg-bg/40")}>
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <span className="num text-lg font-600">
                      Phase {i + 1}
                      {done && <span className="ml-2 text-sm text-sage">complete</span>}
                      {now && !done && <span className="ml-2 text-sm text-amber">now</span>}
                    </span>
                    <span className="text-xs text-mute">{fmtDate(from)} to {fmtDate(to)}</span>
                  </div>
                  <p className="text-sm">{ph.goal}</p>
                  <p className="mb-2 text-xs text-mute">{ph.detail}</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {ph.steps.map((s) => {
                      const st = data.stepById.get(s);
                      return (
                        <li key={s}>
                          <a href={href(`/skill/${st?.skillId}/${s}`)} className="flex items-center gap-1.5 rounded-lg bg-surface px-2 py-1 text-xs">
                            <span className="num">{s}</span>
                            {progress[s] && <StatusChip status={progress[s].status} skipped={progress[s].skipped} />}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ol>
        </Panel>
      </Section>

      <Section title="One-arm handstand">
        <p className="text-sm text-chalk/90">
          The ultimate goal. Handstand Factory puts a first straddle one-arm at 1.5-3 years for the average person, even with good preparation. Use the readiness gate below before starting one-arm training.
        </p>
      </Section>

      <Section title="Readiness gates" aside="They inform, never block">
        <div className="space-y-3">
          {data.gates.map((gate) => {
            const r = evaluateGate(gate, progress, (id) => stepLabel(data, id), data.gateManual);
            return (
              <Panel key={gate.id}>
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="num text-xl font-600">{gate.name}</h3>
                    <p className="text-sm text-mute">{gate.description}</p>
                  </div>
                  <span className={cx("num text-4xl font-700", r.passed ? "text-sage" : "text-amber")}>{r.percent}%</span>
                </div>
                <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                  <div className={cx("h-full", r.passed ? "bg-sage" : "bg-amber")} style={{ width: `${r.percent}%` }} />
                </div>
                <ul className="space-y-1">
                  {r.conditions.map((c) => (
                    <li key={c.label}>
                      {c.kind === "step" ? (
                        <a href={href(`/skill/${data.stepById.get(c.stepId!)?.skillId}/${c.stepId}`)} className="flex min-h-11 items-center gap-3">
                          <Mark met={c.met} />
                          <span className={c.met ? "" : "text-chalk"}>{c.label}</span>
                          {!c.met && <span className="ml-auto text-xs text-coral">missing</span>}
                        </a>
                      ) : (
                        <label className="flex min-h-11 items-center gap-3">
                          <input type="checkbox" checked={c.met} onChange={(e) => setGateManual(manualKey(gate.id, c.label), e.target.checked)} />
                          <span>{c.label}</span>
                          {!c.met && <span className="ml-auto text-xs text-coral">missing</span>}
                        </label>
                      )}
                    </li>
                  ))}
                </ul>
                {r.recommended.length > 0 && (
                  <p className="mt-2 text-sm text-mute">
                    Ideal, not counted:{" "}
                    {r.recommended.map((c, i) => (
                      <span key={c.label} className={c.met ? "text-sage" : ""}>{i > 0 && ", "}{c.label}</span>
                    ))}
                  </p>
                )}
              </Panel>
            );
          })}
        </div>
      </Section>
      <LinkButton to="/progress" className="w-full">See progress charts</LinkButton>
    </Page>
  );
}

function Mark({ met }: { met: boolean }) {
  return (
    <span aria-label={met ? "met" : "not met"} className={cx("flex h-[1.35rem] w-[1.35rem] shrink-0 items-center justify-center rounded-md text-xs font-700", met ? "bg-sage text-bg" : "border-2 border-line")}>
      {met ? "✓" : ""}
    </span>
  );
}
