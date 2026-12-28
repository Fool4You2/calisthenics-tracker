// All writes go through here.
import { db, getKV, KV_GATE_MANUAL, KV_OWN_DONE, KV_PROFILE, KV_SETTINGS, setKV, updateSettings } from "../db/db";
import { toDay } from "../engine/dates";
import { trainingFor } from "../engine/session";
import type { DayKey, EndGoal, Entry, Feel, Intensity, Override, Priority, Profile, Settings, Skill, Status, Step, StepProgress } from "../engine/types";

export async function setSkillPriority(skill: Skill, priority: Priority, focusSkillId: string) {
  const active = priority !== "parked";
  const patch: Partial<Skill> = { priority, active };
  if (active && !skill.active) patch.activatedOn = toDay(new Date());
  await db.transaction("rw", db.skills, db.kv, async () => {
    if (priority === "focus") {
      // Only one focus (T2): demote the previous focus to secondary.
      const prev = await db.skills.where("id").notEqual(skill.id).filter((s) => s.priority === "focus").toArray();
      for (const p of prev) await db.skills.update(p.id, { priority: "secondary" });
      await updateSettings({ focusSkillId: skill.id });
    } else if (focusSkillId === skill.id) {
      await updateSettings({ focusSkillId: "" });
    }
    await db.skills.update(skill.id, patch);
  });
}

export async function setOverride(stepId: string, patch: { status?: Status | null; best?: number; skipped?: boolean }) {
  const cur: Override = (await db.overrides.get(stepId)) ?? { stepId };
  const next: Override = { ...cur };
  if (patch.status === null) delete next.status;
  else if (patch.status) next.status = patch.status;
  if (patch.best !== undefined) next.best = patch.best;
  if (patch.skipped !== undefined) {
    if (patch.skipped) next.skipped = true;
    else delete next.skipped;
  }
  if (!next.status && next.best === undefined && !next.skipped) await db.overrides.delete(stepId);
  else await db.overrides.put(next);
}

/** Everything up to `level` counts as done; anything above it that was only ticked by hand is cleared. */
export async function setLevel(skill: Skill, level: string, progress: Record<string, StepProgress>, overrides: Override[]) {
  const chosen = skill.steps.find((s) => s.id === level);
  for (const st of skill.steps) {
    if (st.optional) continue;
    if (chosen && st.order <= chosen.order) {
      if (progress[st.id]?.status !== "achieved" && progress[st.id]?.status !== "maintenance") await setOverride(st.id, { status: "achieved" });
    } else if (overrides.find((o) => o.stepId === st.id)?.status === "achieved") await clearOverride(st.id);
  }
}

export async function clearOverride(stepId: string) {
  await db.overrides.delete(stepId);
}

export async function updateStep(step: Step, patch: Partial<Step>) {
  const skill = await db.skills.get(step.skillId);
  if (!skill) return;
  const steps = skill.steps.map((s) => {
    if (s.id !== step.id) return s;
    const n = { ...s, ...patch };
    for (const k of Object.keys(n) as (keyof Step)[]) if (n[k] === undefined) delete n[k];
    return n;
  });
  await db.skills.update(skill.id, { steps });
}

export async function updateSkill(id: string, patch: Partial<Skill>) {
  await db.skills.update(id, patch);
}

export async function toggleHabit(habitId: string, day = toDay(new Date())) {
  const existing = await db.habitLogs.where("[habitId+day]").equals([habitId, day]).first();
  if (existing?.id !== undefined) await db.habitLogs.delete(existing.id);
  else await db.habitLogs.add({ habitId, day });
}

export async function markHabit(habitId: string, day = toDay(new Date())) {
  const existing = await db.habitLogs.where("[habitId+day]").equals([habitId, day]).first();
  if (!existing) await db.habitLogs.add({ habitId, day });
}

export async function logBodyweight(kg: number, date = toDay(new Date())) {
  await db.transaction("rw", db.body, db.kv, async () => {
    const same = await db.body.where("date").equals(date).first();
    if (same?.id !== undefined) await db.body.update(same.id, { kg });
    else await db.body.add({ date, kg });
    const profile = (await getKV<Profile>(KV_PROFILE)) ?? {};
    await setKV(KV_PROFILE, { ...profile, bodyweightKg: kg });
  });
}

export async function deleteBodyEntry(id: number) {
  await db.body.delete(id);
}

/** Save a finished workout. One that's already saved, from a double tap or another tab, isn't saved again. */
export async function saveEntries(entries: Entry[]) {
  await db.transaction("rw", db.entries, async () => {
    const id = entries[0]?.workoutId;
    if (id && (await db.entries.where("workoutId").equals(id).count())) return;
    await db.entries.bulkAdd(entries);
  });
}

/** Save the goal and start training for it: the goal becomes the main skill, and what leads to it joins in. */
export async function chooseGoal(goal: EndGoal, skills: Skill[], progress: Record<string, StepProgress>) {
  await saveSettings({ endGoal: goal });
  const t = trainingFor(goal, skills, progress);
  const main = skills.find((s) => s.id === t.focus);
  const cur = await getKV<Settings>(KV_SETTINGS);
  if (main && main.priority !== "focus") await setSkillPriority(main, "focus", cur?.focusSkillId ?? "");
  if (!main) return;
  for (const id of t.training) {
    const s = skills.find((x) => x.id === id);
    if (s?.priority === "parked") await setSkillPriority(s, "secondary", main.id);
  }
}

/** Hand every planned training day over to the app; gym and rest days stay as they are. */
export async function buildMySessions(settings: Settings, planIds: string[]) {
  const schedule = { ...settings.schedule };
  for (const d of Object.keys(schedule) as DayKey[]) if (planIds.includes(schedule[d])) schedule[d] = "auto";
  await saveSettings({ schedule });
}

export const setDayIntensity = (level: Intensity) => saveSettings({ dayIntensity: { day: toDay(new Date()), level } });

/** Note how a finished session felt on everything logged in it. */
export async function setFeel(workoutId: string, feel: Feel) {
  await db.entries.where("workoutId").equals(workoutId).modify({ feel });
}

export async function deleteEntry(id: number) {
  await db.entries.delete(id);
}

export async function setGateManual(key: string, value: boolean) {
  const cur = (await getKV<Record<string, boolean>>(KV_GATE_MANUAL)) ?? {};
  await setKV(KV_GATE_MANUAL, { ...cur, [key]: value });
}

export async function saveProfile(patch: Partial<Profile>) {
  const cur = (await getKV<Profile>(KV_PROFILE)) ?? {};
  await setKV(KV_PROFILE, { ...cur, ...patch });
}

export const saveSettings = (patch: Partial<Settings>) => updateSettings(patch);

/** Tick someone's own workout off for a day, or take the tick back. */
export async function toggleOwnDone(day: string) {
  await db.transaction("rw", db.kv, async () => {
    const days = (await getKV<string[]>(KV_OWN_DONE)) ?? [];
    await setKV(KV_OWN_DONE, days.includes(day) ? days.filter((d) => d !== day) : [...days, day]);
  });
}

/** Count every workout in the week, or only calisthenics. */
export async function setTrackAll(all: boolean, today = toDay(new Date())) {
  const cur = await getKV<Settings>(KV_SETTINGS);
  if (cur?.trackAll === all) return;
  await saveSettings({ trackAll: all, trackAllSince: all ? today : undefined });
}
