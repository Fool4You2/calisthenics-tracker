import { describe, expect, it } from "vitest";
import { defaultSettings } from "../data/startingState";
import type { Settings } from "./types";
import { countDays, firstWorkoutNow, isOwnDay, trackedWeek } from "./week";

// 2026-12-14 is a Monday. Four own workouts (one of them an older "gym" day) and two calisthenics days.
const settings = (extra: Partial<Settings> = {}): Settings => ({
  ...defaultSettings("2026-11-30"),
  schedule: { Mon: "other", Tue: "auto", Wed: "other", Thu: "gym_legs", Fri: "auto", Sat: "other", Sun: "rest" },
  ...extra,
});
const all = (since = "2026-11-30") => settings({ trackAll: true, trackAllSince: since });
const week = (s: Settings, logged: string[], ownDone: string[], today = "2026-12-16") => trackedWeek({ settings: s, plans: [], logged, ownDone, today });
const states = (w: ReturnType<typeof week>) => w.cells.map((c) => c.state ?? "-").join(" ");

describe("choosing what the week counts", () => {
  it("knows how many of each kind there are", () => {
    expect(countDays(settings(), [])).toEqual({ own: 4, calisthenics: 2 });
    expect(countDays(settings({ schedule: { ...settings().schedule, Tue: "my_plan" } }), ["my_plan"])).toEqual({ own: 4, calisthenics: 2 });
    expect([isOwnDay(settings(), "2026-12-17"), isOwnDay(settings(), "2026-12-15"), isOwnDay(settings(), "2026-12-20")]).toEqual([true, false, false]);
  });
  it("counts only calisthenics until someone picks everything", () => {
    for (const s of [settings(), settings({ trackAll: false })]) {
      const w = week(s, ["2026-12-15T09:00:00"], ["2026-12-14"]);
      expect(states(w)).toBe("- done - - planned - -");
      expect([w.done, w.asked, w.left]).toEqual([1, 2, 1]);
    }
  });
  it("counts all six when asked to", () => {
    const w = week(all(), ["2026-12-15T09:00:00"], ["2026-12-14"]);
    expect(states(w)).toBe("done done planned planned planned planned -");
    expect([w.done, w.asked, w.left, w.met]).toEqual([2, 6, 4, false]);
  });
  it("counts a day once when both were done", () => {
    expect(week(all(), ["2026-12-14T09:00:00"], ["2026-12-14"]).done).toBe(1);
  });
  it("is met once everything is ticked", () => {
    const w = week(all(), ["2026-12-15", "2026-12-18"], ["2026-12-14", "2026-12-16", "2026-12-17", "2026-12-19"], "2026-12-19");
    expect([w.done, w.left, w.met]).toEqual([6, 0, true]);
  });
  it("doesn't ask for days before the person started", () => {
    const w = week({ ...all("2026-12-16"), programStartDate: "2026-12-16" }, [], []);
    expect([w.asked, states(w)]).toEqual([4, "- - planned planned planned planned -"]);
  });
});

describe("weeks in a row", () => {
  const cal = ["2026-12-01", "2026-12-04", "2026-12-08", "2026-12-11"];
  const own = ["2026-12-07", "2026-12-09", "2026-12-10", "2026-12-12"];
  it("keeps the weeks from before someone switched to counting everything", () => {
    expect(week(settings(), cal, []).streak).toBe(2);
    expect(week(all("2026-12-14"), cal, []).streak).toBe(2);
    expect(week(all("2026-12-10"), cal, []).streak).toBe(2); // switched halfway through a week
  });
  it("asks for everything in the weeks after that", () => {
    expect(week(all("2026-12-01"), cal, []).streak).toBe(0);
    expect(week(all("2026-12-01"), cal, own).streak).toBe(2);
  });
  it("counts this week as soon as it's met, and one that isn't over never breaks it", () => {
    expect(week(settings(), [...cal, "2026-12-15", "2026-12-18"], [], "2026-12-18").streak).toBe(3);
    expect(week(settings(), [...cal, "2026-12-15"], [], "2026-12-18").streak).toBe(2);
  });
});

describe("the first workout, right after setup", () => {
  const SUN = "2026-12-27", TUE = "2026-12-29";
  const s = (days: Partial<Settings["schedule"]> = {}): Settings => ({ ...defaultSettings(SUN), onboarded: true, schedule: { ...defaultSettings(SUN).schedule, ...days } });
  const now = (x: Settings, today: string, trained = false) => firstWorkoutNow({ settings: x, plans: ["my_plan"], trained, today });
  it("leaves Sunday as a rest day", () => {
    expect(now(s(), SUN)).toBe(false);
  });
  it("shows on a Sunday someone chose for training", () => {
    expect(now(s({ Sun: "auto" }), SUN)).toBe(true);
  });
  it("is still ready straight away on another day without a workout", () => {
    expect(now(s(), TUE)).toBe(true);
  });
  it("doesn't push aside a workout chosen for that day, and stops after the first one", () => {
    expect(now(s({ Sun: "my_plan" }), SUN)).toBe(false);
    expect(now(s({ Tue: "my_plan" }), TUE)).toBe(false);
    expect(now(s({ Tue: "other" }), TUE)).toBe(false);
    expect(now(s(), TUE, true)).toBe(false);
    expect(now({ ...s(), onboarded: false }, TUE)).toBe(false);
  });
});
