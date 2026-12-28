import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { db, ensureSeeded, getKV, KV_OWN_DONE, KV_SETTINGS } from "../db/db";
import type { Entry, Settings } from "../engine/types";
import { saveEntries, setTrackAll, toggleOwnDone } from "./actions";

const entry = (stepId: string, workoutId?: string): Entry => ({ stepId, date: "2026-12-26T10:00:00Z", sets: [{ value: 5, clean: true }], ...(workoutId && { workoutId }) });

it("saves a workout once, even after a double tap or from two tabs", async () => {
  await Promise.all([saveEntries([entry("PU1", "w1"), entry("SQ1", "w1")]), saveEntries([entry("PU1", "w1"), entry("SQ1", "w1")])]);
  await saveEntries([entry("PU1", "w1")]);
  expect(await db.entries.count()).toBe(2);
  await saveEntries([entry("PU1", "w2")]);
  expect(await db.entries.count()).toBe(3);
});

it("ticks an own workout off and back on for one day", async () => {
  const days = async () => (await getKV<string[]>(KV_OWN_DONE)) ?? [];
  await Promise.all([toggleOwnDone("2026-12-14"), toggleOwnDone("2026-12-16")]);
  expect((await days()).sort()).toEqual(["2026-12-14", "2026-12-16"]);
  await toggleOwnDone("2026-12-14");
  expect(await days()).toEqual(["2026-12-16"]);
});

it("remembers when someone started counting everything", async () => {
  await ensureSeeded(db, "2026-12-01");
  const now = async () => { const s = (await getKV<Settings>(KV_SETTINGS))!; return [s.trackAll, s.trackAllSince]; };
  await setTrackAll(true, "2026-12-10");
  await setTrackAll(true, "2026-12-20"); // picking it again changes nothing
  expect(await now()).toEqual([true, "2026-12-10"]);
  await setTrackAll(false, "2026-12-21");
  expect(await now()).toEqual([false, undefined]);
});
