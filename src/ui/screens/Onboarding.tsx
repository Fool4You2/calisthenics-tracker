import { useEffect, useState } from "react";
import { EQUIPMENT_LABELS } from "../../data/skills";
import { SCHEDULE_LABELS } from "../../data/templates";
import { db } from "../../db/db";
import { toDay } from "../../engine/dates";
import { isPassed } from "../../engine/progress";
import { DAYS, type Equipment, type Priority, type Settings, type Skill } from "../../engine/types";
import { activeStrengthSkills } from "../../engine/warnings";
import { clearOverride, logBodyweight, saveProfile, saveSettings, setOverride } from "../actions";
import { Button, cx, Field, Page, Panel } from "../components/ui";
import { useApp } from "../data";
import { navigate } from "../router";
import { hasEquipment } from "./Skills";

const STEPS = ["Welcome", "Equipment", "Your goal", "Numbers", "Levels", "Skills", "Schedule"];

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
  const [hspu, setHspu] = useState<Settings["hspuMeaning"]>(settings.hspuMeaning === "unconfirmed" ? "wall" : settings.hspuMeaning);
  const [nums, setNums] = useState({
    bodyweight: String(data.bodyweightKg ?? 62),
    pullUps: profile.pullUpMax !== undefined ? String(profile.pullUpMax) : "",
    dips: profile.dipMax !== undefined ? String(profile.dipMax) : "12",
    wallHs: profile.wallHandstandS !== undefined ? String(profile.wallHandstandS) : "",
    lean: profile.plancheLeanS !== undefined ? String(profile.plancheLeanS) : "",
  });
  const [levels, setLevels] = useState<Record<string, string>>(() => Object.fromEntries(skills.map((s) => [s.id, currentLevel(s, progress)])));
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [priorities, setPriorities] = useState<Record<string, Priority>>(() => Object.fromEntries(skills.map((s) => [s.id, s.priority])));
  const [schedule, setSchedule] = useState(settings.schedule);

  const n = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(",", ".")));
  const inferred: { stepId: string; why: string }[] = [];
  if ((n(nums.wallHs) ?? 0) >= 30) inferred.push({ stepId: "HSU2", why: "30 s wall handstand" });
  if ((n(nums.pullUps) ?? 0) >= 12) inferred.push({ stepId: "OAP1", why: "12 strict pull-ups" });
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
    const milestone = hspu === "freestanding" ? { ...settings.milestone, id: "HSU8", label: "Freestanding HSPU" } : { ...settings.milestone, id: "HSU5", label: "Full-range wall HSPU" };
    await saveSettings({ equipment, hspuMeaning: hspu, milestone, schedule, focusSkillId: focusId, onboarded: true });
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
        <div className="space-y-3 text-chalk/90">
          <p className="num text-3xl font-600 leading-tight text-chalk">Handstand push-up by the end of July. One-arm handstand after that.</p>
          <p>This app tracks every skill ladder you're climbing, tells you what to train next, checks readiness for harder skills, and warns you when you take on too much.</p>
          <p>Setup confirms your starting point. It's pre-filled from what you've said so far: crow 10-15 s, elbow lever 15-20 s, L-sit 10 s, dips 12/10/8.</p>
          <p className="text-sm text-mute">Training guidance only, not medical advice. Pain flags lead to conservative step-back suggestions; sharp pain means stop and see a doctor or physio.</p>
        </div>
      )}

      {i === 1 && (
        <Panel>
          <p className="mb-3 text-sm text-mute">You have parallettes, a pull-up bar and a wall. What else can you use?</p>
          {(["R", "V", "D"] as Equipment[]).map((k) => (
            <div key={k} className="flex min-h-14 items-center justify-between gap-2">
              <span>{EQUIPMENT_LABELS[k]}</span>
              <div className="flex overflow-hidden rounded-xl border border-line" role="radiogroup" aria-label={EQUIPMENT_LABELS[k]}>
                {([["Yes", true], ["No", false]] as const).map(([label, val]) => (
                  <button key={label} role="radio" aria-checked={equipment[k] === val} onClick={() => setEquipment({ ...equipment, [k]: val })} className={cx("min-h-11 w-16 font-600", equipment[k] === val ? "bg-amber text-bg" : "text-mute")}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p className="mt-2 text-sm text-mute">Rings or a straight bar make muscle-ups and levers easier to train. Human flag needs a vertical pole or wall bars.</p>
        </Panel>
      )}

      {i === 2 && (
        <div className="space-y-2">
          <p className="mb-2">Your near-term goal is a handstand push-up by about the end of July 2027. Which kind?</p>
          {([
            ["wall", "Full-range wall reps", "3-5 reps against the wall, head lightly touching the floor. Realistic in 8 months."],
            ["freestanding", "Freestanding reps", "No wall. This can take years for many people; the wall version comes first anyway."],
            ["both", "Both", "Wall reps as the milestone, freestanding as the stretch goal."],
          ] as const).map(([v, t, d]) => (
            <button key={v} onClick={() => setHspu(v)} aria-pressed={hspu === v} className={cx("block w-full rounded-2xl p-4 text-left", hspu === v ? "bg-amber/15 ring-2 ring-amber" : "bg-surface")}>
              <span className="block font-600">{t}</span>
              <span className="text-sm text-mute">{d}</span>
            </button>
          ))}
        </div>
      )}

      {i === 3 && (
        <Panel>
          <div className="grid grid-cols-2 gap-x-3">
            <Field label="Bodyweight (kg)"><input inputMode="decimal" value={nums.bodyweight} onChange={(e) => setNums({ ...nums, bodyweight: e.target.value })} /></Field>
            <Field label="Strict pull-up max"><input inputMode="numeric" value={nums.pullUps} placeholder="Unknown" onChange={(e) => setNums({ ...nums, pullUps: e.target.value })} /></Field>
            <Field label="Dip max"><input inputMode="numeric" value={nums.dips} placeholder="Unknown" onChange={(e) => setNums({ ...nums, dips: e.target.value })} /></Field>
            <Field label="Wall handstand hold (s)"><input inputMode="numeric" value={nums.wallHs} placeholder="Unknown" onChange={(e) => setNums({ ...nums, wallHs: e.target.value })} /></Field>
            <Field label="Planche lean hold (s)"><input inputMode="numeric" value={nums.lean} placeholder="Unknown" onChange={(e) => setNums({ ...nums, lean: e.target.value })} /></Field>
          </div>
          <p className="text-sm text-mute">Leave anything you haven't tested blank. Test it fresh next session and log it.</p>
          {inferredNew.length > 0 && (
            <p className="mt-3 text-sm text-sage">
              These numbers mean you'll start with {inferredNew.map((x) => `${x.stepId} (${x.why})`).join(", ")} marked achieved.
            </p>
          )}
        </Panel>
      )}

      {i === 4 && (
        <div>
          <p className="mb-3">For each skill: what's the hardest step you can do cleanly today? Everything below it is marked achieved.</p>
          <ul className="space-y-3">
            {skills.map((s) => (
              <li key={s.id}>
                <Field label={s.name}>
                  <select
                    value={levels[s.id]}
                    onChange={(e) => {
                      setLevels({ ...levels, [s.id]: e.target.value });
                      setTouched(new Set(touched).add(s.id));
                    }}
                  >
                    <option value="">None yet</option>
                    {s.steps.filter((st) => !st.optional).map((st) => (
                      <option key={st.id} value={st.id}>{st.id} {st.name}: {st.criterion}</option>
                    ))}
                  </select>
                </Field>
              </li>
            ))}
          </ul>
        </div>
      )}

      {i === 5 && (
        <div>
          <p className="mb-1">Pick one focus and which skills to train now. Park the rest; they stay visible and trackable.</p>
          <p className={cx("mb-3 text-sm", strengthCount > settings.maxActiveStrengthSkills ? "text-coral" : "text-mute")}>
            {strengthCount} of {settings.maxActiveStrengthSkills} strength skill slots used.
            {strengthCount > settings.maxActiveStrengthSkills && " More goals means slower progress on each."}
          </p>
          <ul className="space-y-2">
            {projected.map((s) => {
              const eq = hasEquipment(s, equipment);
              return (
                <li key={s.id} className="rounded-2xl bg-surface p-3">
                  <div className="mb-2 flex items-baseline justify-between">
                    <span className="font-600">{s.name}</span>
                    <span className="text-xs text-mute">{s.kind === "strength" ? "Strength" : s.kind === "technique" ? "Technique" : "Mixed"}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(["focus", "secondary", "parked"] as Priority[]).map((p) => (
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
                        {p === "focus" ? "Focus" : p === "secondary" ? "Train" : "Park"}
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

      {i === 6 && (
        <Panel>
          <p className="mb-3 text-sm text-mute">Your two calisthenics days sit between gym days. Change them if your week has moved.</p>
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
        <Button variant="primary" className="flex-1" onClick={() => (last ? finish() : setI(i + 1))}>{last ? "Finish setup" : "Next"}</Button>
      </div>
    </Page>
  );
}
