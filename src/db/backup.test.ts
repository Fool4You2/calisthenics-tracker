import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { SKILLS } from "../data/skills";
import { exportData, importData } from "./backup";
import { ensureSeeded, getKV, KV_SETTINGS, TrackerDB } from "./db";
import type { Settings } from "../engine/types";

describe("storage and backup", () => {
  it("seeds once, applying the starting state", async () => {
    const d = new TrackerDB("seed-test");
    await ensureSeeded(d, "2026-12-14");
    await ensureSeeded(d, "2026-12-15");
    expect(await d.skills.count()).toBe(SKILLS.length);
    expect((await d.overrides.get("AB4"))?.status).toBe("maintenance");
    expect(await d.body.count()).toBe(1);
    expect((await getKV<Settings>(KV_SETTINGS, d))?.programStartDate).toBe("2026-12-14");
  });

  it("export then import restores all data on a fresh install (acceptance)", async () => {
    const a = new TrackerDB("export-src");
    await ensureSeeded(a, "2026-12-14");
    await a.entries.add({ stepId: "CP2", date: "2026-12-15T10:00:00", sets: [{ value: 22, clean: true }], pain: [{ joint: "wrist", level: 1 }] });
    await a.habitLogs.add({ habitId: "PREP2", day: "2026-12-15" });
    await a.body.add({ date: "2026-12-15", kg: 62.4 });
    await a.skills.update("FL", { active: true, priority: "secondary" });
    const json = JSON.parse(JSON.stringify(await exportData(a)));

    const b = new TrackerDB("export-dst");
    await ensureSeeded(b, "2027-03-01"); // fresh install with its own defaults
    await importData(b, json);

    expect(await b.entries.toArray()).toEqual(await a.entries.toArray());
    expect(await b.body.toArray()).toEqual(await a.body.toArray());
    expect(await b.habitLogs.toArray()).toEqual(await a.habitLogs.toArray());
    expect((await b.skills.get("FL"))?.active).toBe(true);
    expect((await getKV<Settings>(KV_SETTINGS, b))?.programStartDate).toBe("2026-12-14");
  });

  it("rejects files that are not backups, leaving data intact", async () => {
    const d = new TrackerDB("reject-test");
    await ensureSeeded(d, "2026-12-14");
    await expect(importData(d, { hello: 1 })).rejects.toThrow(/not a Calisthenics Tracker backup/);
    expect(await d.skills.count()).toBe(SKILLS.length);
  });
});
