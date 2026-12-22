import { describe, expect, it } from "vitest";
import { almost, missedDays, nameFor, readPlan, type Word } from "./readPlan";

/** Lay text out as a photo would show it: one string per line, two or more spaces for a gap. */
const photo = (...lines: string[]): Word[] =>
  lines.flatMap((l, row) => [...l.matchAll(/\S+/g)].map((m) => ({ text: m[0], x0: m.index * 10, x1: (m.index + m[0].length) * 10, y0: row * 30, y1: row * 30 + 18 })));
const week = (...photos: Word[][]) => Object.fromEntries(readPlan(photos).workouts.flatMap((w) => w.days.map((d) => [d, w.muscles.join()])));

describe("reading a workout plan", () => {
  it("reads a list under each weekday", () => {
    const { workouts, guessedDays } = readPlan([photo("MONDAY - Chest & Triceps", "Bench Press 4x8", "Tricep pushdown 3 x 12", "Tuesday", "Rest", "Wednesday: Back and Biceps", "Lat Pulldown 4x10", "Barbell curls 3x10", "Friday", "Squats 5x5", "Leg press 3x12")]);
    expect(guessedDays).toBe(false);
    expect(workouts.map((w) => [w.days.join(), w.name, w.muscles.join()])).toEqual([
      ["Mon", "Chest & Triceps", "chest,triceps"], ["Wed", "Back and Biceps", "back,biceps"], ["Fri", "Legs", "legs"],
    ]);
    expect(workouts[0].exercises).toEqual(["Bench Press 4x8", "Tricep pushdown 3 x 12"]);
  });
  it("reads a table with a column for each day", () => {
    expect(week(photo(
      "MON           TUE           WED         THU           FRI",
      "Push          Pull          Rest        Legs          Upper",
      "Bench press   Barbell row               Squat         Incline press",
      "4x8           4x8                       5x5           3x10",
      "Overhead      Hammer                    Leg curl      Pull ups",
      "press 3x10    curl 3x12                 3x12          3x8",
    ))).toEqual({ Mon: "chest,shoulders,triceps", Tue: "back,biceps", Thu: "legs", Fri: "chest,shoulders,triceps,back,biceps" });
  });
  it("reads a table with a row for each day, even with the day beside the middle", () => {
    expect(week(photo(
      "           Bench press 4x8",
      "Monday     Incline press 3x10",
      "           Dips 3x10",
      "           Deadlift 3x5",
      "Thursday   Barbell row 4x8",
      "           Curl 3x12",
    ))).toEqual({ Mon: "chest,triceps", Thu: "back,biceps" });
  });
  it("copes with a tilted photo", () => {
    const table = photo("MON            TUE            THU            FRI", "Bench press    Barbell row    Squat          Lateral raise", "Dips 3x10      Curls 3x12     Leg curl 3x8   Shoulder press");
    for (const tilt of [-0.05, 0.05]) {
      expect(week(table.map((w) => ({ ...w, y0: w.y0 + w.x0 * tilt, y1: w.y1 + w.x0 * tilt }))), String(tilt)).toEqual({ Mon: "chest,triceps", Tue: "back,biceps", Thu: "legs", Fri: "shoulders" });
    }
  });
  it("knows when to look again for the days along the top of a table", () => {
    const rows = ["Push          Pull          Legs", "Bench press   Barbell row   Squat"];
    expect(missedDays(photo("              TUE", ...rows))).toMatchObject({ y0: 0 });
    expect(missedDays(photo("", ...rows))).toBeDefined();
    expect(missedDays(photo("MON           TUE           WED", ...rows))).toBeUndefined();
    expect(missedDays(photo("Monday", "Bench press 4x8", "Rows"))).toBeUndefined();
  });
  it("keeps a day and its workout together over a small dash", () => {
    const at = (text: string, x0: number, y0: number, x1: number, y1: number) => ({ text, x0, y0, x1, y1 });
    const r = readPlan([[at("Monday", 179, 342, 362, 395), at("-", 387, 368, 409, 374), at("Push", 435, 340, 539, 381), at("Rows", 180, 416, 317, 455)]]);
    expect(r.workouts[0]).toMatchObject({ days: ["Mon"], name: "Push" });
  });
  it("drops half-read amounts", () => {
    expect(readPlan([photo("Monday", "Squats 4 x", "Rows 3 x 8")]).workouts[0].exercises).toEqual(["Squats", "Rows 3 x 8"]);
  });
  it("keeps a workout whose day couldn't be read", () => {
    const r = readPlan([photo("PUSH PULL LEGS PLAN", "Wowday", "Bench press 4x8", "Tuesday", "Rows 4x8", "Wednesday", "Squats 5x5")]);
    expect(r.guessedDays).toBe(true);
    expect(r.workouts.map((w) => w.muscles.join()).sort()).toEqual(["back", "chest", "legs"]);
  });
  it("suggests days when the plan only counts them", () => {
    const r = readPlan([photo("Day 1: Push", "Bench 4x8", "Day 2: Pull", "Rows 4x8", "Day 3: Legs", "Squat 4x8")]);
    expect(r.guessedDays).toBe(true);
    expect(r.workouts.map((w) => [w.days.join(), w.muscles[0]])).toEqual([["Mon", "chest"], ["Wed", "back"], ["Fri", "legs"]]);
  });
  it("splits a plan with only workout names, and keeps muscle subheadings inside them", () => {
    expect(readPlan([photo("Upper Body", "Chest", "Bench press 3x8", "Back", "Cable rows 3x10", "Lower Body", "Squats 3x8", "Calf raises 3x15")]).workouts).toHaveLength(2);
    expect(readPlan([photo("Push Day", "Bench press", "Pull Day", "Rows", "Leg Day", "Lunges")]).workouts).toHaveLength(3);
  });
  it("puts several photos together, one workout each or one day over two", () => {
    expect(readPlan([photo("Leg day", "Squat 5x5"), photo("Chest day", "Bench press 5x5")]).workouts.map((w) => w.muscles.join()).sort()).toEqual(["chest", "legs"]);
    const r = readPlan([photo("Monday", "Bench press 3x8"), photo("Monday", "Bench press 3x8", "Lateral raises 3x15")]);
    expect(r.workouts).toHaveLength(1);
    expect(r.workouts[0]).toMatchObject({ muscles: ["chest", "shoulders"], exercises: ["Bench press 3x8", "Lateral raises 3x15"] });
  });
  it("understands one workout on two days, and a run of days", () => {
    expect(week(photo("Mon / Thu Push", "Bench press", "Tue & Fri Pull", "Rows"))).toEqual({ Mon: "chest,shoulders,triceps", Thu: "chest,shoulders,triceps", Tue: "back,biceps", Fri: "back,biceps" });
    expect(Object.keys(week(photo("Monday to Wednesday", "Running 5 km")))).toEqual(["Mon", "Tue", "Wed"]);
  });
  it("copes with a letter read wrong", () => {
    expect(week(photo("Mondav", "Bench pross 4x8", "Shoulder press 3x8", "Wednesdoy", "Deadlifl 3x5"))).toEqual({ Mon: "chest,shoulders", Wed: "back" });
    expect(almost("squat", "squet")).toBe(true);
    expect(almost("squat", "sqaut")).toBe(false);
  });
  it("keeps exercises it doesn't know, and tells look-alikes apart", () => {
    const r = readPlan([photo("Friday", "Zottman things 3x12", "Leg curl 3x10", "Hanging leg raise 3x10", "Upright row 3x10")]).workouts[0];
    expect(r.exercises[0]).toBe("Zottman things 3x12");
    expect(r.muscles).toEqual(["shoulders", "legs", "core"]);
  });
  it("finds nothing in a photo of something else", () => {
    expect(readPlan([photo("Milk 2 litres", "Total 14.50", "Thank you for shopping")]).workouts).toEqual([]);
    expect(readPlan([])).toEqual({ workouts: [], guessedDays: false });
  });
  it("names workouts by their muscles", () => {
    expect([nameFor(["chest", "shoulders", "triceps"]), nameFor(["legs"]), nameFor(["chest", "back"]), nameFor([])]).toEqual(["Push", "Legs", "Chest and back", "Workout"]);
  });
});
