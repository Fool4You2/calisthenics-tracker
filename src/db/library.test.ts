import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { SKILLS } from "../data/skills";
import { exportData } from "./backup";
import { ensureSeeded, TrackerDB } from "./db";

const BASICS = ["PU", "PB", "DP", "SQ", "CO"];
const ADDED = ["HS0", "HS0b", "HS2b", "CP0", "CP1b"];

/** A device from before the beginner steps were added. */
async function oldDevice(name: string) {
  const d = new TrackerDB(name);
  await ensureSeeded(d, "2026-12-14");
  await d.skills.bulkDelete(BASICS);
  for (const s of await d.skills.toArray()) {
    const steps = s.steps.filter((t) => !ADDED.includes(t.id)).map((t, i) => {
      const { implied: _i, needs: _n, ...rest } = t;
      return { ...rest, order: i + 1, requires: t.requires.filter((r) => !ADDED.includes(r) && !/^(PU|PB|DP|SQ|CO)/.test(r)) };
    });
    await d.skills.put({ ...s, steps });
  }
  return d;
}

describe("new built-in steps on a device that already has data", () => {
  it("adds the new skills on hold and the new steps in place", async () => {
    const d = await oldDevice("lib-add");
    await ensureSeeded(d, "2026-12-22");
    for (const id of BASICS) expect((await d.skills.get(id))?.priority, id).toBe("parked");
    for (const def of SKILLS) {
      const s = (await d.skills.get(def.id))!;
      expect(s.steps.map((t) => t.id), def.id).toEqual(def.steps.map((t) => t.id));
      expect(s.steps.map((t) => t.requires), def.id).toEqual(def.steps.map((t) => t.requires));
    }
  });
  it("adds the easier move to go back to on steps saved without one", async () => {
    const d = await oldDevice("lib-easier");
    const bl = (await d.skills.get("BL"))!;
    await d.skills.put({ ...bl, steps: bl.steps.map(({ easier: _e, ...t }) => t) });
    await ensureSeeded(d, "2026-12-22");
    expect((await d.skills.get("BL"))!.steps.find((t) => t.id === "BL2")!.easier).toBe("BL0");
  });
  it("keeps edited targets, priorities, logs and progress", async () => {
    const d = await oldDevice("lib-keep");
    const cp = (await d.skills.get("CP"))!;
    await d.skills.put({ ...cp, active: true, priority: "focus", steps: cp.steps.map((t) => (t.id === "CP2" ? { ...t, target: 12, sets: 5, name: "My L-sit" } : t)) });
    await d.entries.add({ stepId: "CP2", date: "2026-12-10T10:00", sets: [{ value: 9, clean: true }] });
    await d.overrides.put({ stepId: "CP1", status: "achieved" });
    await ensureSeeded(d, "2026-12-22");
    const now = (await d.skills.get("CP"))!;
    expect(now.priority).toBe("focus");
    expect(now.steps.find((t) => t.id === "CP2")).toMatchObject({ target: 12, sets: 5, name: "My L-sit" });
    expect(await d.entries.count()).toBe(1);
    expect((await d.overrides.get("CP1"))?.status).toBe("achieved");
  });
  it("mends amounts that were saved as something unreadable, and says which steps are single goes", async () => {
    const d = await oldDevice("lib-mend");
    const sq = SKILLS.find((s) => s.id === "SQ")!, pr = (await d.skills.get("PR"))!;
    await d.skills.put({ ...structuredClone(sq), steps: sq.steps.map((t, i) => ({ ...t, target: [NaN, null as never, 0, 7][i], sets: [NaN, 3, null as never, 5][i], altTarget: [NaN, null as never, undefined, 20][i] })) });
    await d.skills.put({ ...pr, steps: pr.steps.map(({ goes: _g, ...t }) => t) });
    await ensureSeeded(d, "2026-12-22");
    const now = (await d.skills.get("SQ"))!.steps;
    expect(now.map((t) => t.target)).toEqual([...sq.steps.slice(0, 3).map((t) => t.target), 7]);
    expect(now.map((t) => t.sets)).toEqual([3, 3, 3, 5]);
    expect(now.map((t) => t.altTarget)).toEqual([undefined, undefined, undefined, 20]);
    expect((await d.skills.get("PR"))!.steps.find((t) => t.id === "PR4")!.goes).toBe(true);
  });
  it("changes nothing the second time", async () => {
    const d = await oldDevice("lib-twice");
    await ensureSeeded(d, "2026-12-22");
    const once = (await exportData(d)).data;
    await ensureSeeded(d, "2026-12-23");
    expect((await exportData(d)).data).toEqual(once);
  });
});
