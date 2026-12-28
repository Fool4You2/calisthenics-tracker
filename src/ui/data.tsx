// Live app data from IndexedDB plus everything the engine derives from it.
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { SKILLS } from "../data/skills";
import { db, KV_GATE_MANUAL, KV_OWN_DONE, KV_PROFILE, KV_SETTINGS } from "../db/db";
import { latestBodyweight, weightOn } from "../engine/body";
import { toDay } from "../engine/dates";
import { aroundDay } from "../engine/dayChoice";
import { doseHints, type DoseHint } from "../engine/dose";
import { computeProgress, type ProgressContext } from "../engine/progress";
import { buildSession, intensityFor, painRules, type PainRules, type Session } from "../engine/session";
import type {
  BodyEntry, Entry, Gate, Habit, HabitLog, Intensity, Metric, Override, Profile, SessionTemplate, Settings, Skill, Step, StepProgress,
} from "../engine/types";
import {
  capWarning, deloadInfo, deloadWarning, painWarnings, regressionSuggestions, straightArmWarning, tripleRaiseWarning,
  type DeloadInfo, type RegressionSuggestion, type Warning,
} from "../engine/warnings";

export interface AppData {
  skills: Skill[];
  entries: Entry[];
  overrides: Override[];
  habitLogs: HabitLog[];
  body: BodyEntry[];
  templates: SessionTemplate[];
  gates: Gate[];
  habits: Habit[];
  settings: Settings;
  profile: Profile;
  gateManual: Record<string, boolean>;
  /** Days a workout of their own was ticked off. */
  ownDone: string[];
  progress: Record<string, StepProgress>;
  /** What progress is worked out with. */
  rules: ProgressContext;
  stepById: Map<string, Step>;
  skillById: Map<string, Skill>;
  bodyweightKg?: number;
  deload: DeloadInfo;
  warnings: Warning[];
  regressions: RegressionSuggestion[];
  dose: DoseHint[];
  today: string;
  /** How hard today should be. */
  intensity: Intensity;
  /** What pain in the log rules out today. */
  pain: PainRules;
  /** Today's session, built for this person. */
  session: Session;
  /** The session for any other day (YYYY-MM-DD), going by what's logged so far. */
  sessionFor: (day: string) => Session;
}

const SEED_ORDER = new Map(SKILLS.map((s, i) => [s.id, i]));
const bySeedOrder = (a: Skill, b: Skill) => (SEED_ORDER.get(a.id) ?? 99) - (SEED_ORDER.get(b.id) ?? 99);

/** Today's date, which moves on by itself when the app stays open overnight or is opened again the next day. */
function useToday(): string {
  const [today, setToday] = useState(() => toDay(new Date()));
  useEffect(() => {
    const check = () => setToday(toDay(new Date()));
    const timer = setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return today;
}

function useAppDataRaw(): AppData | undefined {
  const skills = useLiveQuery(() => db.skills.toArray());
  const entries = useLiveQuery(() => db.entries.toArray());
  const overrides = useLiveQuery(() => db.overrides.toArray());
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray());
  const body = useLiveQuery(() => db.body.orderBy("date").toArray());
  const templates = useLiveQuery(() => db.templates.toArray());
  const gates = useLiveQuery(() => db.gates.toArray());
  const habits = useLiveQuery(() => db.habits.toArray());
  const kv = useLiveQuery(() => db.kv.toArray());
  const today = useToday();

  return useMemo(() => {
    if (!skills || !entries || !overrides || !habitLogs || !body || !templates || !gates || !habits || !kv) return undefined;
    const map = new Map(kv.map((r) => [r.key, r.value]));
    const settings = map.get(KV_SETTINGS) as Settings | undefined;
    if (!settings) return undefined;
    const profile = (map.get(KV_PROFILE) as Profile) ?? {};
    const gateManual = (map.get(KV_GATE_MANUAL) as Record<string, boolean>) ?? {};
    const ownDone = (map.get(KV_OWN_DONE) as string[]) ?? [];
    const sortedSkills = [...skills].sort(bySeedOrder);
    const bodyweightKg = latestBodyweight(body, profile.bodyweightKg);
    const rules: ProgressContext = {
      achieveAfterCleanSessions: settings.achieveAfterCleanSessions,
      bodyweightKg,
      weightOn: (day) => weightOn(body, day, profile.bodyweightKg),
    };
    const progress = computeProgress(sortedSkills, entries, overrides, rules);
    const deload = deloadInfo(settings, today);
    const warnings = [
      ...painWarnings(entries, today),
      capWarning(sortedSkills, settings.maxActiveStrengthSkills),
      straightArmWarning(sortedSkills, progress, today),
      tripleRaiseWarning(sortedSkills, entries, today),
      deloadWarning(deload),
    ].filter((w): w is Warning => !!w);
    const activeIds = new Set(sortedSkills.filter((s) => s.active).flatMap((s) => s.steps.map((st) => st.id)));
    const intensity = intensityFor(settings, today);
    const sessionFor = (day: string) => buildSession({
      skills: sortedSkills, progress, entries, settings, intensity: intensityFor(settings, day), today: day,
      easyWeek: deloadInfo(settings, day).isDeload, bodyweightKg, around: aroundDay(settings, day),
    });
    const session = sessionFor(today);
    const pain = painRules(sortedSkills, entries, today);
    const waits = (id: string) => { const s = sortedSkills.flatMap((k) => k.steps).find((x) => x.id === id); return !!s && (pain.barred(s) || pain.hurt(s).length > 0); };
    return {
      intensity,
      pain,
      session,
      sessionFor,
      skills: sortedSkills,
      entries: [...entries].sort((a, b) => a.date.localeCompare(b.date)),
      overrides,
      habitLogs,
      body,
      templates,
      gates,
      habits,
      settings,
      profile,
      gateManual,
      ownDone,
      progress,
      rules,
      stepById: new Map(sortedSkills.flatMap((s) => s.steps).map((s) => [s.id, s])),
      skillById: new Map(sortedSkills.map((s) => [s.id, s])),
      bodyweightKg,
      deload,
      warnings,
      regressions: regressionSuggestions(sortedSkills, entries, bodyweightKg).filter((r) => activeIds.has(r.stepId) && !waits(r.stepId)),
      dose: doseHints(sortedSkills, entries, progress, new Date()),
      today,
    };
  }, [skills, entries, overrides, habitLogs, body, templates, gates, habits, kv, today]);
}

const Ctx = createContext<AppData | undefined>(undefined);

export function AppDataProvider({ children }: { children: (data: AppData | undefined) => ReactNode }) {
  const data = useAppDataRaw();
  return <Ctx.Provider value={data}>{children(data)}</Ctx.Provider>;
}

export function useApp(): AppData {
  const d = useContext(Ctx);
  if (!d) throw new Error("App data not loaded");
  return d;
}

/** How a step or free exercise is measured. */
export function metricOf(data: Pick<AppData, "stepById" | "entries" | "templates">, stepId: string): Metric {
  return (
    data.stepById.get(stepId)?.metric ??
    data.entries.find((e) => e.stepId === stepId && e.metric)?.metric ??
    data.templates.flatMap((t) => t.items).find((i) => i.stepId === stepId)?.metric ??
    "reps"
  );
}

/** Everyday names for own exercises from the built-in session plans. Their ids stay the same, so history still lines up. */
const FREE_NAMES: Record<string, string> = {
  "Scapular pull-ups": "Shoulder pulls on the bar",
  "Dead hang": "Hang from the bar",
  "Australian rows": "Rows under a low bar",
  "Dragon flag negatives": "Dragon flag, slow lowering",
  "Parallette dips": "Dips on parallettes",
  "Face pulls": "Face pulls (cable)",
};

/** Display name for a step id, including free exercises ("free:Pull-ups"). */
export function stepLabel(data: Pick<AppData, "stepById">, stepId: string): string {
  if (stepId.startsWith("free:")) return FREE_NAMES[stepId.slice(5)] ?? stepId.slice(5);
  return data.stepById.get(stepId)?.name ?? stepId;
}
