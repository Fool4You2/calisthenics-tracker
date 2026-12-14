// Local-calendar date helpers. Days are "YYYY-MM-DD" in the device's time zone.

const pad = (n: number) => String(n).padStart(2, "0");

export function toDay(d: string | Date): string {
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const date = typeof d === "string" ? new Date(d) : d;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(day: string, n: number): string {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  const ms = parseDay(toDay(b)).getTime() - parseDay(toDay(a)).getTime();
  return Math.round(ms / 86_400_000);
}

/** Monday of the week containing `day`. */
export function weekStart(day: string): string {
  const d = parseDay(toDay(day));
  const dow = (d.getDay() + 6) % 7; // Mon=0
  return addDays(toDay(d), -dow);
}

export function sameWeek(a: string, b: string): boolean {
  return weekStart(a) === weekStart(b);
}

const DAY_KEYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export function dayKeyOf(day: string): (typeof DAY_KEYS)[number] {
  return DAY_KEYS[parseDay(toDay(day)).getDay()];
}
