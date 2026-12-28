// Setup: a few short screens, plus three about their own plan for people who already work out.
// Skills and levels are chosen from the answers; both can be changed later in Skills.
import { useCallback, useEffect, useState } from "react";
import { EQUIPMENT_LABELS } from "../../data/skills";
import { db } from "../../db/db";
import { toDay } from "../../engine/dates";
import { goalSlots, OTHER, scheduleWith } from "../../engine/dayChoice";
import { goalView } from "../../engine/goal";
import { typedNumber as n } from "../../engine/plain";
import { readPlan } from "../../engine/readPlan";
import { computeProgress, isPassed } from "../../engine/progress";
import { AUTO, DAY_SPREAD, levelsFrom, trainingFor } from "../../engine/session";
import { DAYS, type DayKey, type Equipment, type Override, type Priority, type Profile } from "../../engine/types";
import { chooseGoal, clearOverride, logBodyweight, saveProfile, saveSettings, setOverride, setTrackAll } from "../actions";
import { countDays } from "../../engine/week";
import { TrackChoice } from "../components/TrackChoice";
import { GoalPicker, isGoalSet } from "../components/GoalPicker";
import { blankWorkout, DayPicker, isComplete, PhotoPicker, PlanEditor, type Photo } from "../components/PlanPhotos";
import { Button, cx, Field, IntensityPicker, Page, Panel } from "../components/ui";
import { useApp } from "../data";
import { askToKeep } from "../keepSafe";
import { navigate } from "../router";

const TITLES = {
  works: "Do you already work out?", photos: "Show me your plan", check: "Did I read it right?",
  goal: "What's your goal?", equipment: "What do you have?", numbers: "What can you do now?", week: "Your week", days: "Your calisthenics days",
};
type StepName = keyof typeof TITLES;
/** Every piece of equipment, most common first, with what it is in everyday words. A wall is taken for granted. */
const EQUIPMENT_CHOICES: { k: Equipment; what: string }[] = [
  { k: "B", what: "A bar you can hang from, like one in a doorway or a park." },
  { k: "P", what: "Two short, low bars that stand on the floor." },
  { k: "D", what: "One bar at about waist height that you can push yourself up on." },
  { k: "R", what: "Two rings hanging on straps." },
  { k: "V", what: "Something upright and fixed that you can grip from the side." },
];
const NUMBERS: { k: keyof typeof KEYS; label: string; hint: string; more?: boolean }[] = [
  { k: "pushUps", label: "Most push-ups in one go", hint: "Hands and toes on the floor, chest nearly touching it each time." },
  { k: "squats", label: "Most squats in one go", hint: "Down until your thighs are level with the floor, then up." },
  { k: "plank", label: "Longest plank, in seconds", hint: "On your forearms and toes, body in a straight line." },
  { k: "pullUps", label: "Most pull-ups in one go", hint: "From straight arms until your chin is over the bar, no swinging." },
  { k: "dips", label: "Most dips in one go", hint: "Held up on two bars, lower until your upper arms are level with the floor, then push up.", more: true },
  { k: "wallHs", label: "Longest handstand against a wall, in seconds", hint: "Belly facing the wall, arms straight.", more: true },
  { k: "lean", label: "Longest planche lean, in seconds", hint: "Push-up position with straight arms, shoulders leaning forward past your hands.", more: true },
];
const KEYS = { pushUps: "pushUpMax", squats: "squatMax", plank: "plankS", pullUps: "pullUpMax", dips: "dipMax", wallHs: "wallHandstandS", lean: "plancheLeanS" } as const satisfies Record<string, keyof Profile>;
type Numbers = Partial<Record<keyof typeof KEYS, number>>;
const levelsOf = (v: Numbers) => levelsFrom({ ...v, plankS: v.plank, wallHandstandS: v.wallHs, leanS: v.lean });
/** The step each number is a record for, so the first session starts at the right amount. */
const RECORD_FOR: [keyof typeof KEYS, string[]][] = [
  ["pushUps", ["PU4", "PU5", "PU6"]], ["squats", ["SQ2"]], ["plank", ["CO2"]], ["pullUps", ["PB5", "PB6", "PB7", "OAP1"]], ["wallHs", ["HS2"]], ["lean", ["PL1"]],
];

export function OnboardingScreen() {
  const data = useApp();
  const { settings, profile, skills } = data;
  const [i, setI] = useState(0);
  const [works, setWorks] = useState(settings.worksOut);
  const [photos, setAllPhotos] = useState<Photo[]>([]);
  const setPhotos = useCallback((fn: (p: Photo[]) => Photo[]) => setAllPhotos(fn), []);
  const [readFrom, setReadFrom] = useState("");
  const [workouts, setWorkouts] = useState(settings.otherWorkouts ?? []);
  const [found, setFound] = useState<boolean>(); // whether the photos had workouts in them
  const [guessedDays, setGuessedDays] = useState(false);
  const [trackAll, setTrack] = useState(settings.trackAll);
  const [unread, setUnread] = useState<DayKey[]>([]);
  /** Days for calisthenics, for people with other workouts. Nothing is picked for them. */
  const [chosen, setChosen] = useState<DayKey[]>(settings.otherWorkouts?.length ? DAYS.filter((d) => settings.schedule[d] === AUTO) : []);
  const [equipment, setEquipment] = useState(settings.equipment);
  const [goal, setGoal] = useState(settings.endGoal);
  const [weight, setWeight] = useState(data.bodyweightKg !== undefined ? String(data.bodyweightKg) : "");
  const before = Object.fromEntries(NUMBERS.map(({ k }) => [k, profile[KEYS[k]]])) as Numbers;
  const [nums, setNums] = useState(() => Object.fromEntries(NUMBERS.map(({ k }) => [k, before[k] !== undefined ? String(before[k]) : ""])) as Record<keyof typeof KEYS, string>);
  const [intensity, setIntensity] = useState(settings.intensity ?? "medium");
  const [schedule, setSchedule] = useState(settings.schedule);
  const [saving, setSaving] = useState(false);

  /** A day the app or one of the person's own plans fills. */
  const trains = (d: DayKey) => schedule[d] === AUTO || data.templates.some((t) => t.id === schedule[d]);
  const days = DAYS.filter(trains);
  const toggleDay = (d: DayKey) => setSchedule({ ...schedule, [d]: trains(d) ? "rest" : AUTO });

  /** Their workouts as they'll be saved: only those that are on a day. */
  const others = works ? workouts.filter((w) => w.days.length).map((w) => ({ ...w, name: w.name.trim() || "Workout" })) : [];
  const steps: StepName[] = ["works", ...(works ? ["photos", "check"] as const : []), "goal", "equipment", "numbers", others.length ? "days" : "week"];
  const step = steps[i];

  // What the day choice needs to know, going by the answers so far.
  const context = () => {
    const passed = levelsOf(Object.fromEntries(NUMBERS.map(({ k }) => [k, n(nums[k])])) as Numbers);
    const progress = computeProgress(skills, data.entries, [...data.overrides, ...passed.map((stepId): Override => ({ stepId, status: "achieved" }))], { achieveAfterCleanSessions: settings.achieveAfterCleanSessions, bodyweightKg: n(weight) });
    const picked = isGoalSet(goal) ? goal : undefined;
    const t = trainingFor(picked, skills, progress);
    const label = goalView(picked, skills, progress)?.label;
    return { workouts: others, hasBar: equipment.B === true, goal: label && t.focus ? { label, slots: goalSlots(t.focus, t.training, skills) } : undefined };
  };

  const forward = () => {
    // New photos replace what was there; otherwise corrections made earlier stay.
    if (step === "photos") {
      const read = photos.filter((p) => p.state === "done");
      const key = read.map((p) => p.id).join();
      if (key && key !== readFrom) {
        const r = readPlan(read.map((p) => p.words));
        setFound(r.workouts.length > 0);
        setWorkouts(r.workouts.length ? r.workouts : [blankWorkout([])]);
        setGuessedDays(r.guessedDays);
        setUnread(r.unread);
        setReadFrom(key);
      } else if (!workouts.length) setWorkouts([blankWorkout([])]);
      import("../readPhotos").then((m) => m.closeReader());
    }
    setI(i + 1);
  };

  const finish = async () => {
    setSaving(true);
    const values = Object.fromEntries(NUMBERS.map(({ k }) => [k, n(nums[k])])) as Numbers;
    // Levels from the numbers. A number that went down takes back what the old one had ticked.
    const now = levelsOf(values);
    const old = levelsOf(before).filter((id) => !now.includes(id));
    for (const id of old) if (data.overrides.find((o) => o.stepId === id)?.status === "achieved") await clearOverride(id);
    for (const id of now) if (!isPassed(data.progress[id])) await setOverride(id, { status: "achieved" });
    for (const [k, ids] of RECORD_FOR) {
      const id = ids.find((x) => !now.includes(x));
      if (id && values[k] && values[k] > (data.progress[id]?.best ?? 0)) await setOverride(id, { best: values[k] });
    }
    const bw = n(weight);
    if (bw && bw !== data.bodyweightKg) await logBodyweight(bw);
    await saveProfile(Object.fromEntries(NUMBERS.map(({ k }) => [KEYS[k], values[k]])));
    // Own plans kept in the app stay on days that remain calisthenics days.
    const own = others.length ? scheduleWith(chosen, others) : schedule;
    const saved = Object.fromEntries(DAYS.map((d) => [d,
      others.length ? (own[d] === AUTO && data.templates.some((t) => t.id === schedule[d]) ? schedule[d] : own[d]) : own[d] === OTHER ? "rest" : own[d]])) as typeof schedule;
    await saveSettings({ equipment, schedule: saved, intensity, dayIntensity: undefined, worksOut: !!works, otherWorkouts: others });
    if (others.length && trackAll !== undefined) await setTrackAll(trackAll);

    const overrides: Override[] = await db.overrides.toArray();
    const progress = computeProgress(skills, data.entries, overrides, { achieveAfterCleanSessions: settings.achieveAfterCleanSessions, bodyweightKg: bw });
    const newGoal = isGoalSet(goal) ? goal : undefined;
    if (!settings.onboarded) {
      // First time: train the goal, what leads to it, and the basics. Everything else waits.
      const t = trainingFor(newGoal, skills, progress);
      const today = toDay(new Date());
      for (const s of skills) {
        const priority: Priority = s.id === t.focus ? "focus" : t.training.includes(s.id) ? "secondary" : "parked";
        const active = priority !== "parked";
        if (priority !== s.priority) await db.skills.update(s.id, { priority, active, ...(active && !s.active ? { activatedOn: today } : {}) });
      }
      await saveSettings({ endGoal: newGoal, focusSkillId: t.focus });
    } else if (newGoal && JSON.stringify(newGoal) !== JSON.stringify(settings.endGoal)) {
      await chooseGoal(newGoal, skills, progress);
    }
    await saveSettings({ onboarded: true });
    void askToKeep(navigator.storage);
    navigate("/");
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [i]);
  // Leaving setup frees the pictures and the photo reader.
  useEffect(() => () => {
    setAllPhotos((list) => { list.forEach((p) => URL.revokeObjectURL(p.url)); return list; });
  }, []);
  const last = i === steps.length - 1;
  const reading = photos.some((p) => p.state === "waiting" || p.state === "reading");
  const stuck = {
    works: works === undefined, photos: reading, check: !workouts.length || !workouts.every(isComplete), goal: !isGoalSet(goal), equipment: false, numbers: false,
    week: !days.length, days: !chosen.length,
  }[step];
  const number = ({ k, label, hint }: (typeof NUMBERS)[number]) => (
    <Field key={k} label={label} hint={hint}>
      <input inputMode="numeric" value={nums[k]} placeholder="Not sure" onChange={(e) => setNums({ ...nums, [k]: e.target.value })} />
    </Field>
  );

  return (
    <Page title={step === "check" && !found ? "Your workouts" : TITLES[step]}>
      <ol className="mb-5 flex gap-1" aria-label={`Step ${i + 1} of ${steps.length}`}>
        {steps.map((s, k) => (
          <li key={s} className={cx("h-1 flex-1 rounded-full", k <= i ? "bg-amber" : "bg-line")} />
        ))}
      </ol>

      {step === "works" && (
        <div>
          <p className="mb-4 text-chalk/90">Gym, home workouts, classes or a sport all count. If you do, your calisthenics will be planned to fit around it.</p>
          <div className="space-y-2" role="radiogroup" aria-label={TITLES.works}>
            {([[true, "Yes, I follow a plan", "Next, add photos of it. The app reads which days you train and what."], [false, "No, I'm starting fresh", "The app builds your whole week."]] as const).map(([v, name, what]) => (
              <button key={name} type="button" role="radio" aria-checked={works === v} onClick={() => setWorks(v)} className={cx("block w-full rounded-2xl p-4 text-left", works === v ? "bg-amber/15 ring-2 ring-amber" : "bg-surface")}>
                <span className="block text-lg font-600">{name}</span>
                <span className="block text-sm text-mute">{what}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === "photos" && (
        <div>
          <p className="mb-4 text-chalk/90">Add a photo or screenshot of your workout plan. If it's on several pages, add them all.</p>
          <PhotoPicker photos={photos} setPhotos={setPhotos} />
        </div>
      )}

      {step === "check" && (
        <div>
          <p className="mb-4 text-chalk/90">
            {found ? "This is the week I found. Fix anything that's wrong, as your calisthenics is planned around it."
              : found === false ? "I couldn't find any workouts in the photos. Add them here, or go back and try a clearer, straight-on photo."
              : settings.otherWorkouts?.length ? "These are the workouts you gave last time. Change anything that's different now."
              : "Add each workout you do in a normal week, with its days and what it trains."}
          </p>
          <PlanEditor workouts={workouts} onChange={setWorkouts} guessedDays={guessedDays} unread={unread} />
        </div>
      )}

      {step === "days" && (
        <div>
          <p className="mb-4 text-chalk/90">Which days would you like to do calisthenics? It takes the place of that day's workout. Tap a day to see what you'd gain and give up.</p>
          <DayPicker chosen={chosen} onChange={setChosen} context={context()} />
          <Panel>
            <p className="mb-2 font-600">How hard should calisthenics be?</p>
            <IntensityPicker value={intensity} onChange={setIntensity} />
          </Panel>
          {countDays({ schedule: scheduleWith(chosen, workouts) }, []).own > 0 && (
            <Panel className="mt-4">
              <p className="mb-3 font-600">Which workouts should your week count?</p>
              <TrackChoice schedule={scheduleWith(chosen, workouts)} plans={[]} value={trackAll} onChange={setTrack} />
            </Panel>
          )}
          <p className="mt-4 text-sm text-mute">Training guidance only, not medical advice. Sharp pain means stop and see a doctor or physiotherapist.</p>
        </div>
      )}

      {step === "goal" && (
        <div>
          <p className="mb-4 text-chalk/90">Pick one thing you'd love to be able to do. Your workouts will be built to lead there, starting from where you are now. You can change it any time.</p>
          <GoalPicker value={goal} onChange={setGoal} />
        </div>
      )}

      {step === "equipment" && (
        <div>
          <p className="mb-3 text-chalk/90">Tap everything you can use, at home or in a park. None of it is needed to start.</p>
          <ul className="space-y-2">
            {EQUIPMENT_CHOICES.map(({ k, what }) => {
              const on = equipment[k] === true;
              return (
                <li key={k}>
                  <button type="button" aria-pressed={on} onClick={() => setEquipment({ ...equipment, [k]: !on })} className={cx("flex w-full items-center gap-3 rounded-2xl p-4 text-left", on ? "bg-amber/15 ring-2 ring-amber" : "bg-surface")}>
                    <span className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-sm font-700", on ? "border-amber bg-amber text-bg" : "border-line")}>{on ? "✓" : ""}</span>
                    <span className="min-w-0">
                      <span className="block font-600">{EQUIPMENT_LABELS[k]}</span>
                      <span className="block text-sm text-mute">{what}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {step === "numbers" && (
        <Panel>
          <p className="mb-4 text-chalk/90">A guess is fine. Never tried, or can't do one yet? Leave it blank, and you'll start with the easiest version.</p>
          {NUMBERS.filter((x) => !x.more).map(number)}
          <details>
            <summary className="min-h-11 cursor-pointer py-2.5 font-600 text-amber">I've trained before: add more</summary>
            <div className="mt-2">
              {NUMBERS.filter((x) => x.more).map(number)}
              <Field label="Your body weight (kg)" hint="Only used to work out extra weight on a few harder moves.">
                <input inputMode="decimal" value={weight} placeholder="Not filled in" onChange={(e) => setWeight(e.target.value)} />
              </Field>
            </div>
          </details>
        </Panel>
      )}

      {step === "week" && (
        <div>
          <Panel className="mb-3">
            <p className="mb-1 font-600">How many days a week?</p>
            <p className="mb-3 text-sm text-mute">Two or three is best to start with. Rest days between them make you stronger.</p>
            <div className="mb-4 grid grid-cols-5 gap-1" role="group" aria-label="Days a week">
              {[2, 3, 4, 5, 6].map((c) => (
                <button key={c} type="button" aria-pressed={days.length === c} onClick={() => setSchedule(Object.fromEntries(DAYS.map((d) => [d, DAY_SPREAD[c].includes(d) ? (trains(d) ? schedule[d] : AUTO) : trains(d) ? "rest" : schedule[d]])) as typeof schedule)} className={cx("num min-h-12 rounded-lg text-xl font-600", days.length === c ? "bg-amber text-bg" : "bg-raised")}>
                  {c}
                </button>
              ))}
            </div>
            <p className="mb-2 text-sm text-mute">Tap a day to change it.</p>
            <div className="grid grid-cols-7 gap-1" role="group" aria-label="Training days">
              {DAYS.map((d) => (
                <button key={d} type="button" aria-pressed={trains(d)} aria-label={d} onClick={() => toggleDay(d)} className={cx("min-h-12 rounded-lg text-sm font-600", trains(d) ? "bg-amber text-bg" : "bg-raised text-mute")}>
                  {d}
                </button>
              ))}
            </div>
          </Panel>
          <Panel>
            <p className="mb-2 font-600">How hard?</p>
            <IntensityPicker value={intensity} onChange={setIntensity} />
            <p className="mt-2 text-sm text-mute">You can change this for any single day on Home. Whatever you pick, the app goes up or down with how you do.</p>
          </Panel>
          <p className="mt-4 text-sm text-mute">Training guidance only, not medical advice. Sharp pain means stop and see a doctor or physiotherapist.</p>
        </div>
      )}

      <div className="mt-6 flex gap-2">
        {i > 0 ? <Button className="flex-1" onClick={() => setI(i - 1)}>Back</Button> : <Button variant="ghost" className="flex-1" onClick={() => navigate("/")}>Skip for now</Button>}
        <Button variant="primary" className="flex-1" disabled={saving || stuck} onClick={() => (last ? finish() : forward())}>{last ? (others.length ? "Plan my calisthenics" : "Show my workout") : step === "photos" && !photos.length ? "Fill it in by hand" : "Next"}</Button>
      </div>
    </Page>
  );
}
