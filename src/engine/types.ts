// Core data model (spec §9.3), with small additions noted inline.

export type Kind = "technique" | "strength" | "mixed" | "habit";
export type Metric = "hold_s" | "hold_s_each_side" | "reps" | "reps_each_side" | "check";
export type Priority = "focus" | "secondary" | "maintenance" | "parked";
/** P parallettes, B pull-up bar, W wall, R rings, V vertical pole / wall bars, D straight bar for dips */
export type Equipment = "P" | "B" | "W" | "R" | "V" | "D";
export type Joint = "wrist" | "elbow" | "shoulder" | "other";
export type Side = "L" | "R";

export interface Skill {
  id: string;
  name: string;
  kind: Kind;
  /** Equipment that can be used. */
  equipment: Equipment[];
  /** If set, the skill needs at least one of these and stays inactive until confirmed (§7 equipment key). */
  requiresEquipment?: Equipment[];
  active: boolean;
  priority: Priority;
  straightArm: boolean;
  optionalSkill?: boolean;
  /** YYYY-MM-DD the user activated this skill (rule E5b "newly started"). */
  activatedOn?: string;
  steps: Step[];
  notes: string;
}

export interface Step {
  id: string;
  skillId: string;
  order: number;
  name: string;
  /** Human-readable pass criterion, shown in the UI. */
  criterion: string;
  metric: Metric;
  /** Number of qualifying sets needed (default 1). */
  sets?: number;
  /** Seconds or reps per set (1 for "check"). */
  target: number;
  /** Alternative pass: a single clean set at or above this value. */
  altTarget?: number;
  /** Weighted steps: added load as % of bodyweight that a set needs to count. */
  minAddedPctBW?: number;
  optional?: boolean;
  /** Step-level override of the skill's straightArm flag. */
  straightArm?: boolean;
  requires: string[];
  cues: string[];
  regression?: string;
  src: string;
}

export interface SetRecord {
  value: number;
  clean: boolean;
  assisted?: boolean;
  /** For *_each_side metrics. A set with no side counts toward both sides. */
  side?: Side;
  /** Added load in kg (weighted pull-ups etc). */
  addedKg?: number;
}

export interface PainFlag {
  joint: Joint;
  level: 0 | 1 | 2 | 3;
}

export interface Entry {
  id?: number;
  /** A step id, or "free:<name>" for exercises not in the skill library. */
  stepId: string;
  /** ISO date-time. */
  date: string;
  sets: SetRecord[];
  /** Spec has a single pain object; an array allows several joints per entry. */
  pain?: PainFlag[];
  /** Logged during a deload week: never counts toward "clean sessions at target" (E6). */
  deload?: boolean;
  /** Workout this entry belongs to. */
  workoutId?: string;
  /** Metric for free exercises (library steps carry their own). */
  metric?: Metric;
  note?: string;
}

export type Status = "locked" | "available" | "in_progress" | "achieved" | "maintenance" | "unknown";

export interface StepProgress {
  stepId: string;
  status: Status;
  best: number;
  achievedOn?: string;
  cleanSessionsAtTarget: number;
  /** True when every non-optional requirement is achieved/maintained. */
  prereqsMet: boolean;
  /** Marked skipped by the user (rule T8). Counts as passed for unlocking. */
  skipped?: boolean;
}

/** Manual status set at onboarding ("I can already do this") or in skill detail. */
export interface Override {
  stepId: string;
  status?: Status;
  best?: number;
  skipped?: boolean;
}

export interface Gate {
  id: string;
  name: string;
  description: string;
  requires: string[];
  /** Shown as "ideal", not counted in the percentage. */
  recommended?: string[];
  manualChecks: string[];
}

/** What the person is training toward in the end: a step of a skill, or something in their own words. */
export type EndGoal = { skillId: string; stepId: string } | { text: string };

export interface Settings {
  focusSkillId: string;
  maxActiveStrengthSkills: number;
  deloadEveryWeeks: number;
  restTimerSec: number;
  achieveAfterCleanSessions: number;
  schedule: Record<DayKey, string>;
  /** Not set until the person chooses one. */
  targetWeightKg?: number;
  /** Anchor for the deload cycle (YYYY-MM-DD). */
  programStartDate: string;
  equipment: Partial<Record<Equipment, boolean | null>>;
  /** Not set until the person chooses one. */
  endGoal?: EndGoal;
  onboarded: boolean;
}

export type DayKey = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";
export const DAYS: DayKey[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export interface Habit {
  id: string;
  name: string;
  dose: string;
  frequency: "daily" | "weekly";
  /** Times per week for weekly habits. */
  weeklyTarget?: number;
  src: string;
}

export interface HabitLog {
  id?: number;
  habitId: string;
  /** YYYY-MM-DD */
  day: string;
}

export interface BodyEntry {
  id?: number;
  date: string; // YYYY-MM-DD
  kg: number;
}

export interface TemplateItem {
  block: "Warm-up" | "Skills" | "Strength" | "Core" | "Mobility";
  exercise: string;
  prescription: string;
  /** Habit ticked when this item is done (e.g. PREP1 wrist warm-up). */
  habitId?: string;
  /** Linked library step, or a "free:<name>" id, or undefined for not-logged items (stretches). */
  stepId?: string;
  metric?: Metric;
}

export interface SessionTemplate {
  id: string;
  name: string;
  duration: string;
  items: TemplateItem[];
}

export interface Profile {
  /** Not set until the person saves a weight. */
  bodyweightKg?: number;
  pullUpMax?: number;
  dipMax?: number;
  wallHandstandS?: number;
  plancheLeanS?: number;
}
