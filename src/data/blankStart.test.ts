// What a brand-new device starts with: nothing about any particular person.
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { ensureSeeded, getKV, KV_PROFILE, KV_SETTINGS, resetAll, TrackerDB } from "../db/db";
import { exportData } from "../db/backup";
import { computeProgress, isPassed, nextUp } from "../engine/progress";
import type { Equipment, Profile, Settings, Skill } from "../engine/types";
import { EQUIPMENT_LABELS, SKILLS } from "./skills";
import { SCHEDULE_LABELS, TEMPLATES } from "./templates";

async function newDevice(name: string) {
  const d = new TrackerDB(name);
  await ensureSeeded(d, "2026-12-14");
  return { d, settings: (await getKV<Settings>(KV_SETTINGS, d))!, profile: await getKV<Profile>(KV_PROFILE, d) };
}

describe("a brand-new device", () => {
  it("has no body weight and no goal weight", async () => {
    const { d, settings, profile } = await newDevice("blank-weight");
    expect(await d.body.count()).toBe(0);
    expect(profile?.bodyweightKg).toBeUndefined();
    expect(settings.targetWeightKg).toBeUndefined();
  });

  it("has no progress on any move, and each skill in training starts at its first step", async () => {
    const { d } = await newDevice("blank-progress");
    expect(await d.overrides.count()).toBe(0);
    const p = computeProgress(SKILLS, [], await d.overrides.toArray(), { achieveAfterCleanSessions: 2 });
    for (const step of Object.values(p)) {
      expect(isPassed(step), step.stepId).toBe(false);
      expect(step.best, step.stepId).toBe(0);
    }
    for (const s of SKILLS.filter((x) => x.active)) expect(nextUp(s, p)?.order, s.id).toBe(1);
  });

  it("assumes no equipment", async () => {
    const { settings } = await newDevice("blank-equipment");
    for (const k of Object.keys(EQUIPMENT_LABELS) as Equipment[]) expect(settings.equipment[k], k).toBeNull();
  });

  it("plans two sessions with rest between them, and no gym days", async () => {
    const { d, settings } = await newDevice("blank-week");
    expect(await d.templates.count()).toBe(0); // no fixed plans: the app builds each session
    const week = Object.values(settings.schedule);
    const sessions = week.flatMap((v, i) => (v === "auto" ? [i] : []));
    expect(sessions).toHaveLength(2);
    expect(sessions[1] - sessions[0]).toBeGreaterThan(1);
    expect(sessions[0] + 7 - sessions[1]).toBeGreaterThan(1);
    expect(week.filter((v) => v.startsWith("gym"))).toEqual([]);
    for (const v of week) expect(v in SCHEDULE_LABELS, v).toBe(true);
  });

  it("doesn't tell anyone they can already do the elbow lever", async () => {
    const { d } = await newDevice("blank-words");
    const text = JSON.stringify([await d.skills.toArray(), await d.templates.toArray()]);
    expect(text).not.toMatch(/you can already do this|keeping it up/i);
  });

  it("is blank again after Reset everything", async () => {
    const { d } = await newDevice("blank-reset");
    await d.body.add({ date: "2026-12-15", kg: 80 });
    await d.overrides.put({ stepId: "AB4", status: "maintenance" });
    await resetAll(d);
    expect(await d.body.count()).toBe(0);
    expect(await d.overrides.count()).toBe(0);
  });
});

describe("a device that already has data", () => {
  it("keeps everything the person has, and only refreshes old built-in wording", async () => {
    const { d, settings } = await newDevice("existing-device");
    await d.templates.bulkPut(structuredClone(TEMPLATES)); // the fixed plans it came with
    // What the app used to fill in on first launch.
    await d.body.add({ date: "2026-12-14", kg: 62 });
    await d.overrides.bulkPut([{ stepId: "AB4", status: "maintenance", best: 20 }, { stepId: "CP1", status: "achieved" }]);
    await d.kv.put({ key: KV_PROFILE, value: { bodyweightKg: 62, dipMax: 12 } });
    await d.kv.put({
      key: KV_SETTINGS,
      value: {
        ...settings, targetWeightKg: 70, equipment: { P: true, W: true, B: true, R: null, V: null, D: null },
        schedule: { Mon: "gym_upper", Tue: "cal_day1", Wed: "gym_legs", Thu: "cal_day2", Fri: "gym_upper_arms", Sat: "rest", Sun: "rest" },
      },
    });
    const ab = (await d.skills.get("AB"))!;
    await d.skills.update("AB", { steps: ab.steps.map((s) => (s.id === "AB4" ? { ...s, cues: ["You can already do this. Just keep it up."] } : s)) });
    const before = (await exportData(d)).data;
    await ensureSeeded(d, "2026-12-22");
    // The old built-in tip is replaced with today's; nothing else moves.
    (before.skills as Skill[]).find((s) => s.id === "AB")!.steps.find((s) => s.id === "AB4")!.cues = SKILLS.find((s) => s.id === "AB")!.steps.find((s) => s.id === "AB4")!.cues;
    expect((await exportData(d)).data).toEqual(before);
  });
});
