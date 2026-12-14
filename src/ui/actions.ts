// All writes go through here.
import { db, getKV, KV_GATE_MANUAL, KV_PROFILE, setKV, updateSettings } from "../db/db";
import { toDay } from "../engine/dates";
import type { Entry, Override, Priority, Profile, Settings, Skill, Status, Step } from "../engine/types";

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
    const profile = (await getKV<Profile>(KV_PROFILE)) ?? { bodyweightKg: kg };
    await setKV(KV_PROFILE, { ...profile, bodyweightKg: kg });
  });
}

export async function deleteBodyEntry(id: number) {
  await db.body.delete(id);
}

export async function saveEntries(entries: Entry[]) {
  await db.entries.bulkAdd(entries);
}

export async function deleteEntry(id: number) {
  await db.entries.delete(id);
}

export async function setGateManual(key: string, value: boolean) {
  const cur = (await getKV<Record<string, boolean>>(KV_GATE_MANUAL)) ?? {};
  await setKV(KV_GATE_MANUAL, { ...cur, [key]: value });
}

export async function saveProfile(patch: Partial<Profile>) {
  const cur = (await getKV<Profile>(KV_PROFILE)) ?? { bodyweightKg: 62 };
  await setKV(KV_PROFILE, { ...cur, ...patch });
}

export const saveSettings = (patch: Partial<Settings>) => updateSettings(patch);
