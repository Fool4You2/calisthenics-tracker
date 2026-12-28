// The week on Home: which days count, either only calisthenics or every workout the person does.
import { dayKeyOf, weekStart } from "./dates";
import { OTHER } from "./dayChoice";
import { weekCells, weekStreak, type WeekCell } from "./plain";
import { AUTO } from "./session";
import { DAYS, type Settings } from "./types";

/** A day with a workout of their own that isn't logged in this app, like the gym. */
const isOwn = (planned?: string) => planned === OTHER || !!planned?.startsWith("gym");
export const isOwnDay = (settings: Pick<Settings, "schedule">, day: string) => isOwn(settings.schedule[dayKeyOf(day)]);

/** How many days a week have each kind of workout. `plans`: ids of the calisthenics plans someone wrote themselves. */
export function countDays(settings: Pick<Settings, "schedule">, plans: string[]): { own: number; calisthenics: number } {
  const week = DAYS.map((d) => settings.schedule[d]);
  return { own: week.filter(isOwn).length, calisthenics: week.filter((v) => v === AUTO || plans.includes(v)).length };
}

/**
 * Nobody should finish setup and wait days for a workout: the first one is ready straight away.
 * Sunday is the exception. It's a rest day unless someone chose a workout for it.
 */
export function firstWorkoutNow({ settings, plans, trained, today }: { settings: Settings; plans: string[]; trained: boolean; today: string }): boolean {
  const key = dayKeyOf(today);
  const planned = settings.schedule[key];
  if (!settings.onboarded || trained || planned === OTHER || plans.includes(planned)) return false;
  return planned === AUTO || (key !== "Sun" && Object.values(settings.schedule).includes(AUTO));
}

export interface TrackedWeek {
  cells: WeekCell[];
  done: number;
  asked: number;
  left: number;
  met: boolean;
  /** Weeks in a row. */
  streak: number;
}

export function trackedWeek({ settings, plans, logged, ownDone, today }: {
  settings: Settings;
  plans: string[];
  /** Dates with calisthenics in the log. */
  logged: string[];
  /** Days (YYYY-MM-DD) the person ticked off their own workout. */
  ownDone: string[];
  today: string;
}): TrackedWeek {
  const { own, calisthenics } = countDays(settings, plans);
  const all = !!settings.trackAll;
  const thisWeek = weekStart(today);
  // Own workouts couldn't be ticked off before someone chose to count them, so those weeks go by calisthenics alone.
  const countsAll = (week: string) => all && (week === thisWeek || week > weekStart(settings.trackAllSince ?? today));
  const target = (week: string) => calisthenics + (countsAll(week) ? own : 0) || 2;
  const s = weekStreak([...logged, ...ownDone.filter((d) => countsAll(weekStart(d)))], today, target);

  // In the first week, days that were already over don't count.
  const isPlanned = (d: string) => {
    const v = settings.schedule[dayKeyOf(d)];
    return (v === AUTO || plans.includes(v) || (all && isOwn(v))) && d >= settings.programStartDate;
  };
  const cells = weekCells(today, new Set(s.thisWeek), isPlanned);
  const done = s.thisWeek.length;
  const asked = settings.programStartDate > thisWeek ? cells.filter((c) => isPlanned(c.day)).length : target(thisWeek);
  const left = Math.max(0, asked - done);
  return { cells, done, asked, left, met: s.metThisWeek || (asked > 0 && !left), streak: s.streak };
}
