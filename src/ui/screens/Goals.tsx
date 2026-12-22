import { useState } from "react";
import { SKILL_PLAIN } from "../../data/plain";
import { evaluateGate, manualKey } from "../../engine/gates";
import { goalView } from "../../engine/goal";
import type { EndGoal } from "../../engine/types";
import { chooseGoal, setGateManual } from "../actions";
import { GoalPicker, isGoalSet } from "../components/GoalPicker";
import { GoalProgress } from "../components/GoalProgress";
import { Button, cx, LinkButton, Page, Panel, Section, StatusChip } from "../components/ui";
import { stepLabel, useApp } from "../data";
import { href } from "../router";

export function GoalsScreen() {
  const data = useApp();
  const { settings, progress } = data;
  const view = goalView(settings.endGoal, data.skills, progress);
  const [draft, setDraft] = useState<EndGoal>();
  const [choosing, setChoosing] = useState(false);
  const picking = choosing || !view;
  const shown = draft ?? settings.endGoal;

  return (
    <Page title="Goals" help="goals">
      {picking ? (
        <Section title="What's your end goal?">
          <p className="mb-3 text-sm text-mute">Pick the big thing you want to be able to do one day. Your workouts will be built to lead there.</p>
          <GoalPicker value={shown} onChange={setDraft} />
          <div className="mt-4 flex gap-2">
            {view && <Button className="flex-1" onClick={() => { setDraft(undefined); setChoosing(false); }}>Cancel</Button>}
            <Button
              variant="primary"
              className="flex-1"
              disabled={!isGoalSet(shown)}
              onClick={async () => {
                if (isGoalSet(shown)) await chooseGoal(shown, data.skills, progress);
                setDraft(undefined);
                setChoosing(false);
                window.scrollTo(0, 0);
              }}
            >
              Save goal
            </Button>
          </div>
        </Section>
      ) : (
        <Section title="Your end goal">
          <Panel>
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="num break-words text-3xl font-700 leading-tight">{view.label}</p>
                {view.skill && <p className="text-sm text-mute">{SKILL_PLAIN[view.skill.id]}</p>}
              </div>
              <Button className="shrink-0" onClick={() => setChoosing(true)}>Change</Button>
            </div>
            {view.skill ? (
              <>
                <GoalProgress view={view} />
                <ol className="mt-4 divide-y divide-line">
                  {view.steps.map((s, i) => (
                    <li key={s.id}>
                      <a href={href(`/skill/${view.skill!.id}/${s.id}`)} className="flex min-h-12 items-center gap-3 py-2">
                        <span className="num w-5 shrink-0 text-lg text-mute">{i + 1}</span>
                        <span className={cx("min-w-0 flex-1", view.next?.id === s.id && "font-600")}>{s.name}</span>
                        {progress[s.id] && <StatusChip status={progress[s.id].status} skipped={progress[s.id].skipped} />}
                      </a>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <p className="text-sm text-mute">This one's in your own words, so the app has no steps to track for it. Your training and progress still work as usual.</p>
            )}
          </Panel>
        </Section>
      )}

      <Section title="Ready for something harder?" aside="These advise; they never stop you">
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
                          {!c.met && <span className="ml-auto text-xs text-coral">not yet</span>}
                        </a>
                      ) : (
                        <label className="flex min-h-11 items-center gap-3">
                          <input type="checkbox" checked={c.met} onChange={(e) => setGateManual(manualKey(gate.id, c.label), e.target.checked)} />
                          <span>{c.label}</span>
                          {!c.met && <span className="ml-auto text-xs text-coral">not yet</span>}
                        </label>
                      )}
                    </li>
                  ))}
                </ul>
                {r.recommended.length > 0 && (
                  <p className="mt-2 text-sm text-mute">
                    Nice to have as well:{" "}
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
