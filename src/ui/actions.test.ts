import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { db } from "../db/db";
import type { Entry } from "../engine/types";
import { saveEntries } from "./actions";

const entry = (stepId: string, workoutId?: string): Entry => ({ stepId, date: "2026-12-26T10:00:00Z", sets: [{ value: 5, clean: true }], ...(workoutId && { workoutId }) });

it("saves a workout once, even after a double tap or from two tabs", async () => {
  await Promise.all([saveEntries([entry("PU1", "w1"), entry("SQ1", "w1")]), saveEntries([entry("PU1", "w1"), entry("SQ1", "w1")])]);
  await saveEntries([entry("PU1", "w1")]);
  expect(await db.entries.count()).toBe(2);
  await saveEntries([entry("PU1", "w2")]);
  expect(await db.entries.count()).toBe(3);
});
