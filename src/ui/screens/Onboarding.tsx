import { useEffect, useState } from "react";
import { SKILL_PLAIN } from "../../data/plain";
import { EQUIPMENT_LABELS } from "../../data/skills";
import { SCHEDULE_LABELS } from "../../data/templates";
import { db } from "../../db/db";
import { toDay } from "../../engine/dates";
import { typedNumber as n } from "../../engine/plain";
import { isPassed } from "../../engine/progress";
import { DAYS, type Equipment, type Priority, type Skill } from "../../engine/types";
import { activeStrengthSkills } from "../../engine/warnings";
import { clearOverride, logBodyweight, saveProfile, saveSettings, setOverride } from "../actions";
import { GoalPicker, isGoalSet } from "../components/GoalPicker";
import { Ladder, LevelFinder } from "../components/LevelFinder";
import { Button, cx, Field, lowerFirst, Page, Panel } from "../components/ui";
import { useApp } from "../data";
import { navigate } from "../router";
import { hasEquipment } from "./Skills";

const STEPS = ["What's your end goal?", "Equipment", "Your numbers", "What to train", "Where you are now", "Your week"];
/** Every piece of equipment, most common first, with what it is in everyday words. */
const EQUIPMENT_CHOICES: { k: Equipment; what: string }[] = [
  { k: "W", what: "A clear bit of wall to lean a handstand on." },
  { k: "B", what: "A bar you can hang from." },
  { k: "P", what: "Two short, low bars that stand on the floor." },
  { k: "D", what: "One bar at about waist height that you can push yourself up on." },
  { k: "R", what: "Two rings hanging on straps." },
  { k: "V", what: "Something upright and fixed that you can grip from the side." },
];
const PRIORITY_CHOICES: { p: Priority; label: string }[] = [
  { p: "focus", label: "Focus" },
  { p: "secondary", label: "Training" },
  { p: "parked", label: "On hold" },
];

/** Highest non-optional passed step per skill, or "" for none. */
function currentLevel(skill: Skill, progress: ReturnType<typeof useApp>["progress"]): string {
  const passed = skill.steps.filter((s) => !s.optional && isPassed(progress[s.id]) && progress[s.id].status !== "maintenance");
  return passed.sort((a, b) => b.order - a.order)[0]?.id ?? "";
}

export function OnboardingScreen() {
  const data = useApp();
  const { settings, profile, skills, progress } = data;
  const [i, setI] = useState(0);
  const [equipment, setEquipment] = useState(settings.equipment);
  const [goal, setGoal] = useState(settings.endGoal);
  const [nums, setNums] = useState({
    bodyweight: data.bodyweightKg !== undefined ? String(data.bodyweightKg) : "",
    pullUps: profile.pullUpMax !== undefined ? String(profile.pullUpMax) : "",
    dips: profile.dipMax !== undefined ? String(profile.dipMax) : "",
    wallHs: profile.wallHandstandS !== undefined ? String(profile.wallHandstandS) : "",
    lean: profile.plancheLeanS !== undefined ? String(profile.plancheLeanS) : "",
  });
  const [levels, setLevels] = useState<Record<string, string>>(() => Object.fromEntries(skills.map((s) => [s.id, currentLevel(s, progress)])));
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [priorities, setPriorities] = useState<Record<string, Priority>>(() => Object.fromEntries(skills.map((s) => [s.id, s.priority])));
  const [schedule, setSchedule] = useState(settings.schedule);
  const [finding, setFinding] = useState<string | null>(null);
  const [showOthers, setShowOthers] = useState(false);

  const inferred: { stepId: string; why: string }[] = [];
  if ((n(nums.wallHs) ?? 0) >= 30) inferred.push({ stepId: "HSU2", why: "a 30-second wall handstand" });
  if ((n(nums.pullUps) ?? 0) >= 12) inferred.push({ stepId: "OAP1", why: "12 pull-ups in a row" });
  if ((n(nums.pullUps) ?? 0) >= 10 && (n(nums.dips) ?? 0) >= 10) inferred.push({ stepId: "MU1", why: "10+ pull-ups and dips" });
  const inferredNew = inferred.filter((x) => !isPassed(progress[x.stepId]));

  const projected = skills.map((s) => ({ ...s, priority: priorities[s.id], active: priorities[s.id] !== "parked" }));
  const strengthCount = activeStrengthSkills(projected).length;
  const focusId = Object.entries(priorities).find(([, p]) => p === "focus")?.[0] ?? "";

  const finish = async () => {
    const today = toDay(new Date());
    // Levels: everything up to the chosen step is achieved; manual "achieved" above it is cleared.
    for (const skill of skills) {
      if (!touched.has(skill.id)) continue;
      const chosen = skill.steps.find((s) => s.id === levels[skill.id]);
      for (const st of skill.steps) {
        if (st.optional) continue;
        const ov = data.overrides.find((o) => o.stepId === st.id);
        if (chosen && st.order <= chosen.order) {
          if (!isPassed(progress[st.id])) await setOverride(st.id, { status: "achieved" });
        } else if (ov?.status === "achieved") {
          await clearOverride(st.id);
        }
      }
    }
    for (const x of inferredNew) await setOverride(x.stepId, { status: "achieved" });
    for (const skill of skills) {
      const p = priorities[skill.id];
      if (p === skill.priority) continue;
      const active = p !== "parked";
      await db.skills.update(skill.id, { priority: p, active, ...(active && !skill.active ? { activatedOn: today } : {}) });
    }
    const bw = n(nums.bodyweight);
    if (bw && bw !== data.bodyweightKg) await logBodyweight(bw);
    await saveProfile({ pullUpMax: n(nums.pullUps), dipMax: n(nums.dips), wallHandstandS: n(nums.wallHs), plancheLeanS: n(nums.lean) });
    await saveSettings({ equipment, endGoal: isGoalSet(goal) ? goal : undefined, schedule, focusSkillId: focusId, onboarded: true });
    navigate("/");
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [i]);
  const last = i === STEPS.length - 1;

  return (
    <Page title={STEPS[i]}>
      <ol className="mb-5 flex gap-1" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
        {STEPS.map((s, k) => (
          <li key={s} className={cx("h-1 flex-1 rounded-full", k <= i ? "bg-amber" : "bg-line")} />
        ))}
      </ol>

      {i === 0 && (
        <div>
          <p className="mb-4 text-chalk/90">Pick the big thing you want to be able to do one day. The app keeps it in front of you and shows how close you are. You can change it any time.</p>
          <GoalPicker value={goal} onChange={setGoal} />
          <p className="mt-5 text-sm text-mute">Setup takes about three minutes. Training guidance only, not medical advice. If you log pain, the app suggests going back to an easier step. Sharp pain means stop and see a doctor or physiotherapist.</p>
        </div>
      )}

      {i === 1 && (
        <Panel>
          <p className="mb-3 text-sm text-mute">What can you use, at home or anywhere else you train? It's fine to have none of these. Skip any you're not sure about.</p>
          {EQUIPMENT_CHOICES.map(({ k, what }) => (
            <div key={k} className="flex min-h-14 items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block leading-tight">{EQUIPMENT_LABELS[k]}</span>
                <span className="mt-0.5 block text-sm leading-snug text-mute">{what}</span>
              </span>
              <div className="flex shrink-0 overflow-hidden rounded-xl border border-line" role="radiogroup" aria-label={EQUIPMENT_LABELS[k]}>
                {([["Yes", true], ["No", false]] as const).map(([label, val]) => (
                  <button key={label} role="radio" aria-checked={equipment[k] === val} onClick={() => setEquipment({ ...equipment, [k]: val })} className={cx("min-h-11 w-16 font-600", equipment[k] === val ? "bg-amber text-bg" : "text-mute")}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p className="mt-2 text-sm text-mute">The human flag needs an upright pole or wall bars. You can change your answers any time in Settings.</p>
        </Panel>
      )}

      {i === 2 && (
        <Panel>
          <p className="mb-4 text-sm text-mute">Your best so far. A guess from memory is fine. Leave anything you don't know or haven't tried blank.</p>
          <Field label="Your body weight (kg)" hint="Used to work out how much extra weight to add on a few harder moves.">
            <input inputMode="decimal" value={nums.bodyweight} placeholder="Not filled in" onChange={(e) => setNums({ ...nums, bodyweight: e.target.value })} />
          </Field>
          <Field label="Most pull-ups in one go" hint="Start hanging with straight arms and pull until your chin is over the bar, with no swinging or kicking.">
            <input inputMode="numeric" value={nums.pullUps} placeholder="Not tested" onChange={(e) => setNums({ ...nums, pullUps: e.target.value })} />
          </Field>
          <Field label="Most dips in one go" hint="Holding yourself up on two bars, lower until your upper arms are level with the floor, then push back up.">
            <input inputMode="numeric" value={nums.dips} placeholder="Not tested" onChange={(e) => setNums({ ...nums, dips: e.target.value })} />
          </Field>
          <Field label="Longest handstand against a wall, in seconds" hint="Belly facing the wall, arms straight.">
            <input inputMode="numeric" value={nums.wallHs} placeholder="Not tested" onChange={(e) => setNums({ ...nums, wallHs: e.target.value })} />
          </Field>
          <Field label="Longest planche lean, in seconds" hint="Push-up position with straight arms, shoulders leaning forward past your hands.">
            <input inputMode="numeric" value={nums.lean} placeholder="Not tested" onChange={(e) => setNums({ ...nums, lean: e.target.value })} />
          </Field>
          {inferredNew.length > 0 && (
            <p className="mt-1 rounded-xl bg-sage/12 p-3 text-sm text-sage">
              Nice. With {inferredNew.map((x) => x.why).join(" and ")}, you'll start with {inferredNew.map((x) => lowerFirst(data.stepById.get(x.stepId)?.name ?? x.stepId)).join(" and ")} already done.
            </p>
          )}
        </Panel>
      )}

      {i === 3 && (
        <div>
          <p className="mb-3">Which skills do you want to work on now?</p>
          <dl className="mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-2xl bg-surface p-3 text-sm">
            <dt className="font-600 text-amber">Focus</dt><dd className="text-mute">Your main skill. Goes first in every session. Pick one.</dd>
            <dt className="font-600">Training</dt><dd className="text-mute">In your sessions now.</dd>
            <dt className="font-600 text-mute">On hold</dt><dd className="text-mute">Not now. You can start it any time.</dd>
          </dl>
          <p className={cx("mb-3 text-sm", strengthCount > settings.maxActiveStrengthSkills ? "text-coral" : "text-mute")}>
            {strengthCount > settings.maxActiveStrengthSkills
              ? `You've picked ${strengthCount} hard strength skills. Most people progress faster with ${settings.maxActiveStrengthSkills} or fewer at once.`
              : `${strengthCount} of up to ${settings.maxActiveStrengthSkills} hard strength skills picked.`}
          </p>
          <ul className="space-y-2">
            {projected.map((s) => {
              const eq = hasEquipment(s, equipment);
              return (
                <li key={s.id} className="rounded-2xl bg-surface p-3">
                  <div className="mb-2">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-600">{s.name}{goal && "skillId" in goal && goal.skillId === s.id && <span className="ml-2 text-xs text-amber">Your end goal</span>}</span>
                      <span className="shrink-0 text-xs text-mute">{s.kind === "strength" ? "Strength" : s.kind === "technique" ? "Balance and skill" : "Balance and strength"}</span>
                    </span>
                    <span className="block text-sm text-mute">{SKILL_PLAIN[s.id]}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {PRIORITY_CHOICES.map(({ p, label }) => (
                      <button
                        key={p}
                        disabled={!eq && p !== "parked"}
                        aria-pressed={priorities[s.id] === p}
                        onClick={() =>
                          setPriorities((prev) => {
                            const next = { ...prev };
                            if (p === "focus") for (const k of Object.keys(next)) if (next[k] === "focus") next[k] = "secondary";
                            next[s.id] = p;
                            return next;
                          })
                        }
                        className={cx("min-h-11 rounded-lg text-sm font-600 disabled:opacity-30", priorities[s.id] === p ? (p === "focus" ? "bg-amber text-bg" : "bg-raised text-chalk") : "text-mute")}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {!eq && <p className="mt-1 text-xs text-coral">Needs {s.requiresEquipment?.map((e) => EQUIPMENT_LABELS[e].toLowerCase()).join(" or ")}.</p>}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {i === 4 && (
        <div>
          <p className="mb-1">Let's find where you are on each skill.</p>
          <p className="mb-4 text-sm text-mute">Tap "Find my level" and answer yes or no for each move, easiest first. It stops at the first one you can't do yet.</p>
          <ul className="space-y-2">
            {skills.filter((s) => priorities[s.id] !== "parked").map((s) => (
              <LevelCard key={s.id} skill={s} level={levels[s.id]} checked={touched.has(s.id)} onFind={() => setFinding(s.id)} />
            ))}
          </ul>
          <div className="mt-5">
            {showOthers ? (
              <>
                <h2 className="num mb-2 text-xl font-600">Skills on hold</h2>
                <p className="mb-3 text-sm text-mute">Optional. Set these now so they're ready when you start them.</p>
                <ul className="space-y-2">
                  {skills.filter((s) => priorities[s.id] === "parked").map((s) => (
                    <LevelCard key={s.id} skill={s} level={levels[s.id]} checked={touched.has(s.id)} onFind={() => setFinding(s.id)} />
                  ))}
                </ul>
              </>
            ) : (
              <Button className="w-full" onClick={() => setShowOthers(true)}>Also set levels for skills on hold</Button>
            )}
          </div>
          {finding && (
            <LevelFinder
              skill={skills.find((s) => s.id === finding)!}
              initialLevel={touched.has(finding) ? "" : levels[finding]}
              bodyweightKg={n(nums.bodyweight)}
              onCancel={() => setFinding(null)}
              onDone={(level) => {
                setLevels({ ...levels, [finding]: level });
                setTouched(new Set(touched).add(finding));
                setFinding(null);
              }}
            />
          )}
        </div>
      )}

      {i === 5 && (
        <Panel>
          <p className="mb-3 text-sm text-mute">Choose what you do each day. Two sessions a week with rest days between them is a good start. Change any day to fit your week.</p>
          {DAYS.map((d) => (
            <div key={d} className="mb-2 flex items-center gap-3">
              <span className="num w-10 text-lg font-600">{d}</span>
              <select aria-label={`${d} session`} value={schedule[d]} onChange={(e) => setSchedule({ ...schedule, [d]: e.target.value })}>
                {data.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                {Object.entries(SCHEDULE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
          ))}
        </Panel>
      )}

      <div className="mt-6 flex gap-2">
        {i > 0 ? <Button className="flex-1" onClick={() => setI(i - 1)}>Back</Button> : <Button variant="ghost" className="flex-1" onClick={() => navigate("/")}>Skip for now</Button>}
        <Button variant="primary" className="flex-1" disabled={i === 0 && !isGoalSet(goal)} onClick={() => (last ? finish() : setI(i + 1))}>{last ? "Finish setup" : "Next"}</Button>
      </div>
    </Page>
  );
}

function LevelCard({ skill, level, checked, onFind }: { skill: Skill; level: string; checked: boolean; onFind: () => void }) {
  const steps = skill.steps.filter((s) => !s.optional).sort((a, b) => a.order - b.order);
  const idx = steps.findIndex((s) => s.id === level);
  const next = steps[idx + 1];
  return (
    <li className={cx("rounded-2xl bg-surface p-4", checked && "ring-1 ring-sage/40")}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="font-600">{skill.name}</span>
        {checked && <span className="shrink-0 text-xs font-600 text-sage">Checked</span>}
      </div>
      <Ladder steps={steps} levelIdx={idx} compact />
      <p className="mt-2 text-sm">
        {idx >= 0 ? <>You can do <span className="font-600">{lowerFirst(steps[idx].name)}</span>.</> : "Starting from the first step."}
        {next ? <span className="text-mute"> Next: {lowerFirst(next.name)}.</span> : <span className="text-sage"> That's the last step.</span>}
      </p>
      <Button variant={checked ? "quiet" : "primary"} className="mt-3 w-full" onClick={onFind}>{checked ? "Check again" : "Find my level"}</Button>
    </li>
  );
}
