// Calisthenics alongside workouts someone already does: what giving a day to calisthenics gains and costs,
// and what the workouts around a day mean for that day's calisthenics.
import { listText, MUSCLE_NAMES } from "./readPlan";
import { AUTO, slotOf, type Slot } from "./session";
import { addDays, dayKeyOf } from "./dates";
import { DAYS, type DayKey, type Muscle, type OtherWorkout, type Settings, type Skill } from "./types";

/** Schedule value for a day with one of their other workouts. */
export const OTHER = "other";

const MUSCLE_SLOT: Partial<Record<Muscle, Slot>> = { chest: "push", shoulders: "push", triceps: "push", back: "pull", biceps: "pull", legs: "legs", core: "core" };
export const slotsOf = (muscles: Muscle[]): Slot[] => [...new Set(muscles.flatMap((m) => MUSCLE_SLOT[m] ?? []))];
export const workoutsOn = (day: DayKey, workouts: OtherWorkout[] = []) => workouts.filter((w) => w.days.includes(day));
const musclesOn = (day: DayKey, workouts: OtherWorkout[]) => [...new Set(workoutsOn(day, workouts).flatMap((w) => w.muscles))];
const next = (day: DayKey, n: number) => DAYS[(DAYS.indexOf(day) + n + 7) % 7];

export interface DayChoice {
  day: DayKey;
  /** The workouts this day has now. */
  workouts: OtherWorkout[];
  pros: string[];
  cons: string[];
  /** How much is given up: higher is worse. */
  cost: number;
  verdict: "good" | "fine" | "costly";
}

export interface ChoiceContext {
  workouts: OtherWorkout[];
  /** Days already given to calisthenics. The day being weighed may be one of them. */
  chosen: DayKey[];
  /** The goal's name, and the muscles training for it leans on. */
  goal?: { label: string; slots: Slot[] };
  hasBar?: boolean;
}

/** The muscle groups that training for a goal leans on: the goal's own, and those of the skills that lead there. */
export function goalSlots(focus: string, training: string[], skills: Skill[]): Slot[] {
  const own = slotOf(focus);
  // Balancing on the hands is mostly shoulder work.
  const slots: Slot[] = own === "balance" ? ["balance", "push"] : [own];
  for (const s of skills) if (training.includes(s.id) && !s.basic) slots.push(slotOf(s.id));
  return [...new Set(slots)];
}

const names = (list: Muscle[]) => {
  const t = listText(list.map((m) => MUSCLE_NAMES[m].toLowerCase()));
  return t[0].toUpperCase() + t.slice(1);
};
const times = (n: number) => (n === 1 ? "1 day" : `${n} days`);
const plural = (list: Muscle[]) => list.length > 1 || ["shoulders", "triceps", "biceps", "legs"].includes(list[0]);

/** What giving one day to calisthenics gains and costs. */
export function weighDay(day: DayKey, c: ChoiceContext): DayChoice {
  const others = c.chosen.filter((d) => d !== day);
  const here = workoutsOn(day, c.workouts);
  const muscles = musclesOn(day, c.workouts);
  // Workout days that would be left, and how often each muscle is trained before and after giving this day up.
  const left = DAYS.filter((d) => !others.includes(d) && workoutsOn(d, c.workouts).length);
  const count = (m: Muscle, days: DayKey[]) => days.filter((d) => musclesOn(d, c.workouts).includes(m)).length;
  const after = left.filter((d) => d !== day);
  const pros: string[] = [], cons: string[] = [];
  let cost = 0;

  if (!here.length) {
    const rest = DAYS.length - new Set([...left, ...others, day]).size;
    pros.push("You keep all of your own workouts.");
    if (rest === 0) cons.push("You'd have no rest day left. Muscles grow and recover on rest days, so this isn't worth it.");
    else cons.push(`You'd rest 1 day less, with ${times(rest)} of rest left each week.`);
    cost += rest === 0 ? 6 : rest === 1 ? 3 : 0.5;
  } else {
    pros.push("You train as many days as before, so it's no more tiring.");
    const slots = slotsOf(muscles);
    const covered = muscles.filter((m) => m !== "legs" && m !== "cardio" && !(m === "back" && !c.hasBar));
    if (covered.length) pros.push(`Calisthenics works your ${listText(covered.map((m) => MUSCLE_NAMES[m].toLowerCase()))} too, so ${covered.length > 1 ? "they still get" : `${plural(covered) ? "they still get" : "it still gets"}`} trained that day.`);
    if (c.goal && c.goal.slots.some((s) => slots.includes(s))) pros.push(`It uses the same muscles as your goal, ${c.goal.label}, so you swap like for like.`);

    const gone = muscles.filter((m) => m !== "cardio" && !count(m, after));
    const fewer = muscles.filter((m) => m !== "cardio" && count(m, after));
    if (gone.includes("legs")) {
      cons.push("It's your only leg workout. Squats without weights can't fully replace heavy ones, so your legs would slowly lose strength.");
      cost += 4;
    }
    if (gone.includes("back") && !c.hasBar) {
      cons.push("It's your only back workout, and without a pull-up bar calisthenics has little to train your back with.");
      cost += 3;
    }
    const upper = gone.filter((m) => m !== "legs" && !(m === "back" && !c.hasBar));
    if (upper.length) {
      cons.push(`${names(upper)} would have no other workout with weights. You'd keep most of your strength, but build size more slowly.`);
      cost += 1 + 0.5 * upper.length;
    }
    // Muscles that keep a workout, grouped by how many.
    for (const n of [...new Set(fewer.map((m) => count(m, after)))].sort()) {
      const list = fewer.filter((m) => count(m, after) === n);
      cons.push(`${names(list)} ${plural(list) ? "go" : "goes"} from ${times(n + 1)} of your own workouts a week to ${n}. That's enough to keep what you have, but slower for growing.`);
      cost += 0.4 * list.length;
    }
    if (muscles.includes("cardio")) {
      cons.push("You'd miss that day's cardio. A brisk walk on another day makes up for some of it.");
      cost += 0.5;
    }
    if (!muscles.length) {
      cons.push("You'd miss that workout. The app doesn't know which muscles it trains, so it can't say more.");
      cost += 1.5;
    }
  }

  // How fresh they'd be: skills are learnt best when the muscles they need aren't sore.
  const before = next(day, -1);
  const yesterday = others.includes(before) ? [] : musclesOn(before, c.workouts);
  const need = c.goal?.slots ?? [];
  const sore = yesterday.filter((m) => MUSCLE_SLOT[m] && need.includes(MUSCLE_SLOT[m]!));
  if (others.includes(before)) {
    cons.push("It comes right after another calisthenics day, so it would be a lighter one.");
    cost += 2;
  } else if (others.includes(next(day, 1))) {
    cons.push("You have calisthenics the day after too, so that one would be lighter.");
    cost += 2;
  } else if (sore.length) {
    cons.push(`You train ${listText(sore.map((m) => MUSCLE_NAMES[m].toLowerCase()))} the day before, so ${c.goal ? `practising for your goal` : "training"} would start tired.`);
    cost += 1;
  } else if (!workoutsOn(before, c.workouts).length) {
    pros.push("You rest the day before, so you'd start fresh. That's the best time to learn a new skill.");
    cost -= 0.5;
  } else if (need.length) {
    pros.push("The day before trains other muscles, so the ones your goal needs are fresh.");
    cost -= 0.25;
  }
  const verdict = cost <= 2 ? "good" : cost < 3.5 ? "fine" : "costly";
  return { day, workouts: here, pros, cons, cost, verdict };
}

/** The best days to give up, one at a time, so each choice counts the ones before it. */
export function bestDays(n: number, c: Omit<ChoiceContext, "chosen">): DayKey[] {
  const chosen: DayKey[] = [];
  while (chosen.length < n) {
    const options = DAYS.filter((d) => !chosen.includes(d)).map((d) => weighDay(d, { ...c, chosen }));
    chosen.push(options.reduce((a, b) => (b.cost < a.cost ? b : a)).day);
  }
  return DAYS.filter((d) => chosen.includes(d));
}

/** The week that comes out of a choice of calisthenics days. */
export function scheduleWith(chosen: DayKey[], workouts: OtherWorkout[]): Settings["schedule"] {
  return Object.fromEntries(DAYS.map((d) => [d, chosen.includes(d) ? AUTO : workoutsOn(d, workouts).length ? OTHER : "rest"])) as Settings["schedule"];
}

/** What the other workouts mean for one day's calisthenics. */
export interface Around {
  /** Muscle groups their own workout trained yesterday, or trains tomorrow. */
  yesterday: Slot[];
  tomorrow: Slot[];
  /** Muscle groups of the workout this day gave up. */
  replaced: Slot[];
  /** Muscle groups their other workouts still train every week. */
  covered: Slot[];
}

export function aroundDay(settings: Pick<Settings, "schedule" | "otherWorkouts">, today: string): Around | undefined {
  const workouts = settings.otherWorkouts;
  if (!workouts?.length) return undefined;
  const still = (d: DayKey) => (settings.schedule[d] === OTHER ? slotsOf(musclesOn(d, workouts)) : []);
  const key = dayKeyOf(today);
  return {
    yesterday: still(dayKeyOf(addDays(today, -1))),
    tomorrow: still(dayKeyOf(addDays(today, 1))),
    replaced: settings.schedule[key] === AUTO ? slotsOf(musclesOn(key, workouts)) : [],
    covered: [...new Set(DAYS.flatMap(still))],
  };
}
