// Turns the words found in photos of a workout plan into workouts: which day, which exercises, which muscles.
// It handles lists, tables with a column or a row for each day, and plans that only say "Day 1" or "Push day".
// Reading photos is never perfect, so whatever comes out of here is shown to the person to check.
import { DAY_SPREAD } from "./session";
import { DAYS, type DayKey, type Muscle, type OtherWorkout } from "./types";

/** A word and where it sits in the photo. */
export interface Word { text: string; x0: number; y0: number; x1: number; y1: number }

// ---------- what the words mean ----------

/** Exercise names and the muscles they mainly work. The first match wins, so the exact ones come first. */
const EXERCISES: [string, Muscle[]][] = [
  ["leg press", ["legs"]], ["leg extension", ["legs"]], ["leg curl", ["legs"]], ["hamstring curl", ["legs"]], ["nordic curl", ["legs"]], ["lying curl", ["legs"]],
  ["calf", ["legs"]], ["calves", ["legs"]], ["leg raise", ["core"]], ["knee raise", ["core"]], ["jump rope", ["cardio"]], ["skipping", ["cardio"]],
  ["glute bridge", ["legs"]], ["hip thrust", ["legs"]], ["hip abduction", ["legs"]], ["hip adduction", ["legs"]], ["step up", ["legs"]], ["good morning", ["legs"]],
  ["romanian deadlift", ["legs"]], ["stiff leg deadlift", ["legs"]], ["rdl", ["legs"]], ["deadlift", ["back"]], ["squat", ["legs"]], ["lunge", ["legs"]],
  ["rear delt", ["shoulders"]], ["reverse fly", ["shoulders"]], ["lateral raise", ["shoulders"]], ["side raise", ["shoulders"]], ["front raise", ["shoulders"]],
  ["upright row", ["shoulders"]], ["shoulder press", ["shoulders"]], ["overhead press", ["shoulders"]], ["military press", ["shoulders"]], ["arnold press", ["shoulders"]], ["ohp", ["shoulders"]],
  ["overhead extension", ["triceps"]], ["skull crusher", ["triceps"]], ["skullcrusher", ["triceps"]], ["pushdown", ["triceps"]], ["push down", ["triceps"]], ["pressdown", ["triceps"]], ["kickback", ["triceps"]], ["close grip bench", ["triceps"]], ["tricep", ["triceps"]],
  ["bench dip", ["triceps"]], ["dip", ["chest", "triceps"]],
  ["bench press", ["chest"]], ["incline press", ["chest"]], ["decline press", ["chest"]], ["chest press", ["chest"]], ["dumbbell press", ["chest"]], ["db press", ["chest"]], ["push up", ["chest"]], ["pushup", ["chest"]], ["pec deck", ["chest"]], ["cable crossover", ["chest"]], ["crossover", ["chest"]], ["cable fly", ["chest"]], ["flyes", ["chest"]], ["flys", ["chest"]], ["flies", ["chest"]], ["fly", ["chest"]], ["incline bench", ["chest"]], ["flat bench", ["chest"]], ["bench", ["chest"]],
  ["rowing machine", ["cardio"]], ["pulldown", ["back"]], ["pull down", ["back"]], ["pull up", ["back"]], ["pullup", ["back"]], ["chin up", ["back"]], ["chinup", ["back"]], ["pullover", ["back"]], ["face pull", ["shoulders"]], ["shrug", ["back"]], ["back extension", ["back"]], ["hyperextension", ["back"]], ["row", ["back"]], ["rows", ["back"]],
  ["hammer curl", ["biceps"]], ["preacher", ["biceps"]], ["bicep", ["biceps"]], ["curl", ["biceps"]], ["curls", ["biceps"]],
  ["plank", ["core"]], ["crunch", ["core"]], ["sit up", ["core"]], ["situp", ["core"]], ["russian twist", ["core"]], ["woodchop", ["core"]], ["mountain climber", ["core"]], ["ab wheel", ["core"]], ["hollow hold", ["core"]],
  ["treadmill", ["cardio"]], ["running", ["cardio"]], ["run", ["cardio"]], ["jog", ["cardio"]], ["cycling", ["cardio"]], ["bike", ["cardio"]], ["elliptical", ["cardio"]], ["stairmaster", ["cardio"]], ["swimming", ["cardio"]], ["swim", ["cardio"]], ["hiit", ["cardio"]], ["burpee", ["cardio"]],
];

const UPPER: Muscle[] = ["chest", "shoulders", "triceps", "back", "biceps"];
/** Names of whole workouts. */
const SPLITS: [string, Muscle[]][] = [
  ["full body", ["chest", "shoulders", "back", "legs", "core"]], ["whole body", ["chest", "shoulders", "back", "legs", "core"]], ["total body", ["chest", "shoulders", "back", "legs", "core"]],
  ["fullbody", ["chest", "shoulders", "back", "legs", "core"]], ["fbw", ["chest", "shoulders", "back", "legs", "core"]],
  ["push", ["chest", "shoulders", "triceps"]], ["pull", ["back", "biceps"]], ["upper", UPPER], ["lower", ["legs"]], ["legs", ["legs"]], ["leg", ["legs"]],
];
/** Names of body parts. */
const PARTS: [string, Muscle[]][] = [
  ["chest", ["chest"]], ["pecs", ["chest"]], ["shoulders", ["shoulders"]], ["shoulder", ["shoulders"]], ["delts", ["shoulders"]], ["triceps", ["triceps"]], ["tricep", ["triceps"]], ["back", ["back"]], ["lats", ["back"]], ["traps", ["back"]],
  ["biceps", ["biceps"]], ["bicep", ["biceps"]], ["arms", ["biceps", "triceps"]], ["glutes", ["legs"]], ["quads", ["legs"]], ["hamstrings", ["legs"]], ["calves", ["legs"]], ["abs", ["core"]], ["core", ["core"]], ["cardio", ["cardio"]], ["conditioning", ["cardio"]],
  // The short forms people write on their plans.
  ["pec", ["chest"]], ["delt", ["shoulders"]], ["tri", ["triceps"]], ["bi", ["biceps"]], ["lat", ["back"]], ["trap", ["back"]], ["arm", ["biceps", "triceps"]],
  ["glute", ["legs"]], ["quad", ["legs"]], ["hamstring", ["legs"]], ["ham", ["legs"]], ["calf", ["legs"]], ["ab", ["core"]],
];
const FILLER = new Set(["day", "workout", "session", "body", "and", "a", "b", "c", "the", "training", "focus", "heavy", "light", "strength", "hypertrophy", "routine", "split", "or",
  "power", "volume", "emphasis", "min", "mins", "minute", "minutes", "hour", "hours", "hr", "hrs", "am", "pm"]);
/** Words that make a line mean a day off, when there's nothing else in it. */
const OFF = new Set(["rest", "off", "recovery"]);
const OFF_FILLER = new Set(["day", "days", "active", "complete", "full", "total"]);
const isOff = (line: string[]) => line.some((w) => OFF.has(w)) && line.every((w) => OFF.has(w) || OFF_FILLER.has(w));

const DAY_WORDS: Record<DayKey, string[]> = {
  Mon: ["mon", "monday", "mondays"], Tue: ["tue", "tues", "tuesday", "tuesdays"], Wed: ["wed", "weds", "wednesday", "wednesdays"], Thu: ["thu", "thur", "thurs", "thursday", "thursdays"],
  Fri: ["fri", "friday", "fridays"], Sat: ["sat", "saturday", "saturdays"], Sun: ["sun", "sunday", "sundays"],
};
const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, i: 1, l: 1 };

/** True when at most one letter differs, which is how photos usually go wrong. */
export function almost(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y;
}
const same = (seen: string, known: string) => seen === known || seen === `${known}s` || seen === `${known}es` || (known.length >= 6 && almost(seen, known));
const tokens = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
/** Whether the words of a name follow each other in a line. */
const has = (line: string[], name: string) => {
  const parts = name.split(" ");
  return line.some((_, i) => parts.every((p, k) => line[i + k] !== undefined && same(line[i + k], p)));
};

const exerciseIn = (line: string[]) => EXERCISES.find(([name]) => has(line, name));
/**
 * Muscles named by a heading such as "Chest and triceps" or "Leg day", or nothing if the line says anything else.
 * Right beside a day (`beside`) a word it doesn't know is fine: "Legs (quad focus)", "Chest + sauna".
 */
function heading(line: string[], beside = false): { muscles: Muscle[]; split: boolean } | undefined {
  const words = line.filter((w) => !FILLER.has(w) && !/^\d+(m|min|mins|h|hr|hrs)?$/.test(w));
  if (!words.length || words.length > 6) return undefined;
  const split = SPLITS.filter(([n]) => has(line, n));
  const parts = PARTS.filter(([n]) => has(line, n));
  const known = new Set([...split, ...parts].flatMap(([n]) => n.split(" ")));
  if (!known.size || !beside && words.some((w) => ![...known].some((k) => same(w, k)))) return undefined;
  return { muscles: [...new Set([...split, ...parts].flatMap(([, m]) => m))], split: split.length > 0 || line.includes("day") || line.includes("workout") };
}

interface Label { days: DayKey[]; number?: number; x0: number; x: number; words: number }

const dayOf = (word: string): DayKey | undefined => {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  return DAYS.find((d) => DAY_WORDS[d].some((k) => k === w || (k.length >= 6 && w.length >= 5 && almost(w, k))));
};

/** The day labels in a line, left to right. "Mon / Thu" is one label for two days; "Mon - Fri" covers the days between. */
function labelsIn(line: Word[]): Label[] {
  const out: (Label & { end: number; last: number })[] = [];
  line.forEach((w, i) => {
    const mid = (w.x0 + w.x1) / 2, tall = w.y1 - w.y0;
    // "Mon/Thu" can come through as one word.
    const pieces = w.text.split(/([/&,+–-])/).filter(Boolean);
    const inWord = pieces.map(dayOf).filter((d): d is DayKey => !!d);
    if (inWord.length) {
      const days = inWord.length === 2 && /[–-]/.test(w.text) ? between(inWord[0], inWord[1]) : inWord;
      const prev = out.at(-1);
      const linking = prev && !prev.number ? line.slice(prev.last + 1, i).map((x) => x.text.toLowerCase()) : undefined;
      if (prev && linking && linking.every((t) => /^(and|&|to|[/,+–-])$/.test(t)) && (linking.length > 0 || w.x0 - prev.end < tall * 0.8)) {
        prev.days = linking.some((t) => /^(to|[–-])$/.test(t)) ? between(prev.days.at(-1)!, days[0]) : [...prev.days, ...days];
        prev.end = w.x1;
        prev.last = i;
        prev.words = i + 1;
      } else out.push({ days, x0: w.x0, x: mid, words: i + 1, end: w.x1, last: i });
      return;
    }
    const joined = /^day[-#.:]?([1-7])\b/i.exec(w.text);
    const next = line[i + 1]?.text.toLowerCase().replace(/[^a-z0-9]/g, "");
    const n = joined ? Number(joined[1]) : /^day[-#.:]?$/i.test(w.text) && next ? (/^[1-7]$/.test(next) ? Number(next) : NUMBER_WORDS[next]) : undefined;
    // "Day 1 (Monday)": the weekday that follows wins.
    if (n) out.push({ days: [], number: n, x0: w.x0, x: mid, words: i + (joined ? 1 : 2), end: (joined ? w : line[i + 1]).x1, last: i + (joined ? 0 : 1) });
  });
  return out.filter((l, i) => !(l.number && out[i + 1]?.days.length && out[i + 1].x - l.end < 6 * (line[0].y1 - line[0].y0)));
}
function between(a: DayKey, b: DayKey): DayKey[] {
  const [i, j] = [DAYS.indexOf(a), DAYS.indexOf(b)];
  return i < j ? DAYS.slice(i, j + 1) : [a, b];
}

/** Undo a photo's tilt: of all small tilts, the one that lines the most words up. */
export function straighten(words: Word[]): Word[] {
  const real = words.filter((w) => /[A-Za-z0-9]{2}/.test(w.text)).slice(0, 200);
  if (real.length < 6) return words;
  // Where each word stands. Letters with tails reach below the line the others stand on.
  const feet = real.map((w) => ({ x: (w.x0 + w.x1) / 2, y: /[gjpqyQ,;()]/.test(w.text) ? w.y1 - (w.y1 - w.y0) * 0.22 : w.y1 }));
  const slack = real.map((w) => w.y1 - w.y0).sort((a, b) => a - b)[real.length >> 1] * 0.12;
  const lined = (t: number) => {
    const ys = feet.map((f) => f.y - t * f.x).sort((a, b) => a - b);
    let n = 0;
    for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] < slack) n++;
    return n;
  };
  let tilt = 0, best = lined(0) + 1; // straight unless a tilt is clearly better
  for (let k = 1; k <= 50; k++) for (const t of [k * 0.0025, k * -0.0025]) {
    const n = lined(t);
    if (n > best) [tilt, best] = [t, n];
  }
  if (!tilt) return words;
  return words.map((w) => {
    const [mx, my] = [(w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2];
    const dy = -tilt * mx, dx = tilt * my;
    return { ...w, x0: w.x0 + dx, x1: w.x1 + dx, y0: w.y0 + dy, y1: w.y1 + dy };
  });
}

/** Group words into lines by how high they sit, whatever order they were read in. */
export function linesOf(words: Word[]): Word[][] {
  const lines: Word[][] = [];
  // Dashes and the like are too small to line others up by, so they join last.
  const small = (w: Word) => (/[A-Za-z0-9]/.test(w.text) ? 0 : 1);
  for (const w of [...words].sort((a, b) => small(a) - small(b) || a.y0 + a.y1 - b.y0 - b.y1)) {
    const mid = (w.y0 + w.y1) / 2;
    const line = [...lines].reverse().find((l) => {
      const top = Math.min(...l.map((x) => x.y0)), bottom = Math.max(...l.map((x) => x.y1));
      return mid > top && mid < bottom && (small(w) === 1 || ((l[0].y0 + l[0].y1) / 2 > w.y0 && (l[0].y0 + l[0].y1) / 2 < w.y1));
    });
    if (line) line.push(w);
    else lines.push([w]);
  }
  return lines.map((l) => l.sort((a, b) => a.x0 - b.x0)).sort((a, b) => a[0].y0 + a[0].y1 - b[0].y0 - b[0].y1);
}

/** Split a line where there's a wide gap, as between the cells of a table. */
function phrases(line: Word[]): Word[][] {
  const out: Word[][] = [];
  for (const w of line) {
    const prev = out.at(-1)?.at(-1);
    if (prev && w.x0 - prev.x1 < w.y1 - w.y0) out.at(-1)!.push(w);
    else out.push([w]);
  }
  return out;
}

/**
 * Short day names on their own along the top of a table are easily missed. When the photo looks like a table
 * but has fewer than two days along the top, this is the strip to read again, more carefully.
 */
export function missedDays(words: Word[]): { y0: number; y1: number } | undefined {
  const lines = linesOf(words.filter((w) => /[A-Za-z0-9]{2}/.test(w.text)));
  const wide = lines.filter((l) => phrases(l).length >= 3);
  if (wide.length < 2 || lines.some((l) => labelsIn(l).length >= 2)) return undefined;
  const tall = wide[0][0].y1 - wide[0][0].y0;
  const day = lines.find((l) => labelsIn(l).length === 1 && l.length <= 2 && l[0].y0 < wide[0][0].y0);
  if (day) return { y0: Math.max(0, day[0].y0 - tall), y1: day[0].y1 + tall };
  const top = Math.min(...wide[0].map((w) => w.y0));
  return top > tall * 1.5 ? { y0: Math.max(0, top - tall * 5), y1: top - tall * 0.2 } : undefined;
}

interface Block { days: DayKey[]; number?: number; name?: string; /** Text for this day that made no sense, to use as its name if nothing else does. */ odd?: string; muscles: Set<Muscle>; exercises: string[]; rest: boolean }
const block = (days: DayKey[] = [], number?: number): Block => ({ days, number, muscles: new Set(), exercises: [], rest: false });

/** "60 min", "(1 hour)": how long it takes, not what it is. */
const TIME = /[-–,]?\s*\(?\b\d+\s*(m|mins?|minutes?|h|hrs?|hours?)\b\.?\)?/gi;
const tidy = (text: string) => text.replace(/^[^A-Za-z0-9]+/, "").replace(/^\d{1,2}[.):]\s*/, "").replace(/[|_~•]+/g, " ").replace(/\s+/g, " ").replace(/[^\w)%]+$/, "")
  .replace(/\s+\d{1,2}\s*[x×]$/i, "").trim().slice(0, 60); // "4 x" with the second number unread says nothing

/** Add one line of text to a workout. `beside`: it's right next to the day, or in the day's own column. */
function take(b: Block, words: Word[], beside = false) {
  const text = words.map((w) => w.text).join(" ");
  const line = tokens(text);
  if (!line.length) return;
  if (isOff(line)) {
    b.rest = true;
    return;
  }
  const amounts = /\d\s*[x×*]\s*\d/i.test(text);
  const title = heading(line, beside && !amounts && !exerciseIn(line));
  if (title) {
    title.muscles.forEach((m) => b.muscles.add(m));
    if (!b.name && !b.exercises.length) b.name = tidy(text.replace(TIME, " "));
    return;
  }
  const known = exerciseIn(line);
  if (known) known[1].forEach((m) => b.muscles.add(m));
  // Something with sets and reps is an exercise even when its name is new to the app.
  if (known || (amounts && /[a-z]{4}/i.test(text))) {
    const name = tidy(text);
    if (name && !b.exercises.includes(name)) b.exercises.push(name);
  } else if (beside && /[a-z]{3}/i.test(text)) b.odd ??= tidy(text);
}

function readPhoto(words: Word[]): Block[] {
  const lines = linesOf(straighten(words.filter((w) => /[A-Za-z0-9]/.test(w.text) || /^[/&,+–-]$/.test(w.text))));
  const labels = lines.map(labelsIn);

  // A table with a column for each day: hand every bit of text below the days to the column it lines up with.
  const top = labels.findIndex((l) => l.length >= 2);
  if (top >= 0) {
    const out: Block[] = [];
    let cols: { b: Block; x0: number; x: number }[] = [];
    let below: Word[] = [];
    const flush = () => {
      const mine = cols.map((): Word[] => []);
      for (const p of below.length ? linesOf(below).flatMap(phrases) : []) {
        const [x0, mid] = [p[0].x0, (p[0].x0 + p.at(-1)!.x1) / 2];
        // Cells may be centred or start at the left edge.
        const off = cols.map((c) => Math.min(Math.abs(c.x0 - x0), Math.abs(c.x - mid)));
        mine[off.indexOf(Math.min(...off))].push(...p);
      }
      cols.forEach((c, k) => linesOf(mine[k]).forEach((l) => take(c.b, l, true)));
      below = [];
    };
    lines.forEach((l, i) => {
      if (labels[i].length >= 2 || (cols.length && labels[i].length === 1 && labels[i][0].words >= l.length)) {
        flush();
        cols = labels[i].map((x) => ({ b: block(x.days, x.number), x0: x.x0, x: x.x }));
        out.push(...cols.map((c) => c.b));
      } else if (cols.length) below.push(...l);
    });
    flush();
    return out;
  }

  const labelled = lines.flatMap((l, i) => (labels[i].length ? [{ i, l, label: labels[i][0], y: (l[0].y0 + l[0].y1) / 2 }] : []));
  if (labelled.length) {
    // A table with a row for each day, where the day sits beside the middle of its exercises:
    // then some exercises come before the first day, further to the right.
    const early = lines.slice(0, labelled[0].i).filter((l) => exerciseIn(tokens(l.map((w) => w.text).join(" "))));
    const beside = early.length > 0 && labelled.length > 1 && early.every((l) => l[0].x0 > labelled[0].l[0].x1);
    // Otherwise a day above them was missed: they're still a workout, on a day to be guessed.
    const missed = block();
    const out = labelled.map(({ label }) => block(label.days, label.number));
    lines.forEach((l, i) => {
      const y = (l[0].y0 + l[0].y1) / 2;
      const own = labelled.findIndex((x) => x.i === i);
      const at = own >= 0 ? own : beside ? nearest(labelled.map((x) => x.y), y) : labelled.filter((x) => x.i < i).length - 1;
      take(out[at] ?? missed, own >= 0 ? l.slice(labelled[own].label.words) : l, own >= 0);
    });
    if (!missed.exercises.length) return out;
    // The name of the whole plan isn't this workout's name.
    missed.name = undefined;
    missed.muscles = new Set(missed.exercises.flatMap((e) => exerciseIn(tokens(e))?.[1] ?? []));
    return [missed, ...out];
  }

  // No days at all: start a new workout at each "Push day" style heading.
  const heads = lines.map((l) => heading(tokens(l.map((w) => w.text).join(" "))));
  const splits = heads.some((h) => h?.split);
  const out: Block[] = [];
  lines.forEach((l, i) => {
    if (heads[i] && (heads[i]!.split || !splits)) out.push(block());
    if (!out.length) out.push(block());
    take(out.at(-1)!, l);
  });
  return out;
}

function nearest(points: number[], at: number): number {
  let best = 0;
  points.forEach((p, i) => {
    if (Math.abs(p - at) < Math.abs(points[best] - at)) best = i;
  });
  return best;
}

export const MUSCLE_NAMES: Record<Muscle, string> = { chest: "Chest", shoulders: "Shoulders", triceps: "Triceps", back: "Back", biceps: "Biceps", legs: "Legs", core: "Core", cardio: "Cardio" };
export const MUSCLES = Object.keys(MUSCLE_NAMES) as Muscle[];

/** "chest", "chest and back", "chest, back and legs". */
export const listText = (list: string[]) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);

/** A short name for a workout, from its muscles. */
export function nameFor(muscles: Muscle[]): string {
  const is = (list: Muscle[]) => list.length === muscles.length && list.every((m) => muscles.includes(m));
  if (!muscles.length) return "Workout";
  if (is(["chest", "shoulders", "triceps"])) return "Push";
  if (is(["back", "biceps"])) return "Pull";
  if (["chest", "back", "legs"].every((m) => muscles.includes(m as Muscle))) return "Full body";
  if (UPPER.every((m) => muscles.includes(m)) && !muscles.includes("legs")) return "Upper body";
  const text = listText(muscles.slice(0, 3).map((m) => MUSCLE_NAMES[m].toLowerCase()));
  return text[0].toUpperCase() + text.slice(1);
}

export interface ReadResult {
  workouts: OtherWorkout[];
  /** The plan didn't say which weekdays, so these are only a suggestion. */
  guessedDays: boolean;
  /** Days that are on the plan but had nothing under them that could be read, and don't say "rest". */
  unread: DayKey[];
}

/** Everything found in a set of photos, put together into one week. */
export function readPlan(photos: Word[][]): ReadResult {
  const all = photos.flatMap(readPhoto);
  // A day with only words the app doesn't know, like "Yoga", is still a workout, for the person to say what it trains.
  for (const b of all) if (b.days.length && !b.rest && !b.exercises.length && !b.muscles.size) b.name = b.odd;
  const found = all.filter((b) => !(b.rest && !b.exercises.length) && (b.exercises.length || b.muscles.size || b.name));
  const merged: Block[] = [];
  for (const b of found) {
    // The same day in two photos is one workout.
    const twin = merged.find((m) => (b.days.length ? m.days.join() === b.days.join() : b.number !== undefined && !m.days.length && m.number === b.number));
    if (!twin) {
      merged.push(b);
      continue;
    }
    b.muscles.forEach((m) => twin.muscles.add(m));
    b.exercises.filter((e) => !twin.exercises.includes(e)).forEach((e) => twin.exercises.push(e));
    twin.name ??= b.name;
  }
  const loose = merged.filter((b) => !b.days.length);
  loose.sort((a, b) => (a.number ?? 99) - (b.number ?? 99));
  const taken = new Set(merged.flatMap((b) => b.days));
  const spread = DAY_SPREAD[Math.min(7, Math.max(1, loose.length))].filter((d) => !taken.has(d));
  const free = [...spread, ...DAYS.filter((d) => !taken.has(d) && !spread.includes(d))];
  loose.forEach((b, i) => { if (free[i]) b.days = [free[i]]; });
  const workouts = merged.filter((b) => b.days.length).map((b, i) => {
    const muscles = MUSCLES.filter((m) => b.muscles.has(m));
    return { id: `w${i + 1}`, name: b.name || nameFor(muscles), days: DAYS.filter((d) => b.days.includes(d)), muscles, exercises: b.exercises.slice(0, 20) };
  });
  workouts.sort((a, b) => DAYS.indexOf(a.days[0]) - DAYS.indexOf(b.days[0]));
  const known = new Set([...workouts, ...all.filter((b) => b.rest)].flatMap((b) => b.days));
  const unread = DAYS.filter((d) => !known.has(d) && all.some((b) => b.days.includes(d)));
  return { workouts, guessedDays: loose.length > 0, unread };
}
