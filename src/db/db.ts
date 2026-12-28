// Local-only storage (IndexedDB via Dexie). No network, no accounts.
import Dexie, { type Table } from "dexie";
import { GATES, HABITS, SKILLS } from "../data/skills";
import { defaultSettings } from "../data/startingState";
import { toDay } from "../engine/dates";
import { refreshLibrary } from "./library";
import { refreshWording } from "./wording";
import type {
  BodyEntry, Entry, Gate, Habit, HabitLog, Override, SessionTemplate, Settings, Skill,
} from "../engine/types";

interface KV {
  key: string;
  value: unknown;
}

export class TrackerDB extends Dexie {
  skills!: Table<Skill, string>;
  entries!: Table<Entry, number>;
  overrides!: Table<Override, string>;
  habitLogs!: Table<HabitLog, number>;
  body!: Table<BodyEntry, number>;
  templates!: Table<SessionTemplate, string>;
  gates!: Table<Gate, string>;
  habits!: Table<Habit, string>;
  kv!: Table<KV, string>;

  constructor(name = "calisthenics-tracker") {
    super(name);
    this.version(1).stores({
      skills: "id",
      entries: "++id, stepId, date, workoutId",
      overrides: "stepId",
      habitLogs: "++id, habitId, day, [habitId+day]",
      body: "++id, date",
      templates: "id",
      gates: "id",
      habits: "id",
      kv: "key",
    });
  }
}

export const db = new TrackerDB();

export const KV_SETTINGS = "settings";
export const KV_PROFILE = "profile";
export const KV_GATE_MANUAL = "gateManual";
/** Days (YYYY-MM-DD) someone ticked off a workout of their own. */
export const KV_OWN_DONE = "ownDone";

export async function getKV<T>(key: string, d: TrackerDB = db): Promise<T | undefined> {
  return (await d.kv.get(key))?.value as T | undefined;
}
export async function setKV<T>(key: string, value: T, d: TrackerDB = db): Promise<void> {
  await d.kv.put({ key, value });
}

/** Seed the library and blank settings on first launch (no fixed plans: the app builds the sessions); later launches add new built-in steps and refresh the wording. Idempotent. */
export async function ensureSeeded(d: TrackerDB = db, today = toDay(new Date())): Promise<void> {
  await d.transaction("rw", d.tables, async () => {
    if (await d.kv.get(KV_SETTINGS)) {
      await refreshLibrary(d);
      await refreshWording(d);
      return;
    }
    await d.skills.bulkPut(structuredClone(SKILLS));
    await d.gates.bulkPut(structuredClone(GATES));
    await d.habits.bulkPut(structuredClone(HABITS));
    await d.kv.bulkPut([
      { key: KV_SETTINGS, value: defaultSettings(today) },
      { key: KV_PROFILE, value: {} },
      { key: KV_GATE_MANUAL, value: {} },
    ]);
  });
}

export async function resetAll(d: TrackerDB = db): Promise<void> {
  await d.transaction("rw", d.tables, async () => {
    await Promise.all(d.tables.map((t) => t.clear()));
  });
  await ensureSeeded(d);
}

export async function updateSettings(patch: Partial<Settings>, d: TrackerDB = db): Promise<void> {
  const cur = (await getKV<Settings>(KV_SETTINGS, d))!;
  await setKV(KV_SETTINGS, { ...cur, ...patch }, d);
}
