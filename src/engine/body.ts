// Rule E10: bodyweight readouts use the latest bodyweight entry.
import { addDays, toDay } from "./dates";
import type { BodyEntry } from "./types";

export function latestBodyweight(entries: BodyEntry[], fallback?: number): number | undefined {
  if (!entries.length) return fallback;
  return [...entries].sort((a, b) => b.date.localeCompare(a.date))[0].kg;
}

export function sevenDayAverage(entries: BodyEntry[], today: string): number | undefined {
  const from = addDays(toDay(today), -6);
  const win = entries.filter((e) => e.date >= from && e.date <= toDay(today));
  if (!win.length) return undefined;
  return win.reduce((a, e) => a + e.kg, 0) / win.length;
}

/** Percent of the way from start to target weight, clamped 0-100. */
export function progressToTarget(startKg: number, currentKg: number, targetKg: number): number {
  if (targetKg === startKg) return 100;
  const pct = ((currentKg - startKg) / (targetKg - startKg)) * 100;
  return Math.max(0, Math.min(100, pct));
}

/** Kilograms left to the goal weight, whether gaining or losing; 0 once it's reached. */
export function kgToGoal(startKg: number, currentKg: number, targetKg: number): number {
  return Math.max(0, targetKg >= startKg ? targetKg - currentKg : currentKg - targetKg);
}

export function pctOfBodyweight(addedKg: number, bodyweightKg: number | undefined): number | undefined {
  if (!bodyweightKg) return undefined;
  return (addedKg / bodyweightKg) * 100;
}
