import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { GATES, SKILLS } from "../data/skills";
import { TEMPLATES } from "../data/templates";
import { manualKey } from "../engine/gates";
import type { Settings } from "../engine/types";
import { ensureSeeded, getKV, KV_GATE_MANUAL, KV_SETTINGS, TrackerDB } from "./db";
import { fingerprint } from "./wording";
import { OLD_WORDING } from "./oldWording";

/** Put a device back to the wording it had before the plain-language rewrite. */
async function oldDevice(name: string) {
  const d = new TrackerDB(name);
  await ensureSeeded(d, "2026-12-14");
  const hs = (await d.skills.get("HS"))!;
  await d.skills.update("HS", {
    notes: "Base for the press, the HSPU and the one-arm handstand. Short, frequent, low-fatigue practice (T1). Early on about 70% wall drills, 30% freestanding (T7). Wrist warm-up first (T6).",
    steps: hs.steps.map((s) =>
      s.id === "HS4" ? { ...s, name: "First freestanding holds", criterion: "10 s freestanding hold" }
      : s.id === "HS5" ? { ...s, name: "My own name for this" }
      : s,
    ),
  });
  await d.gates.update("OA0", { name: "One-arm handstand readiness", manualChecks: ["Tuck and straddle handstand control", "Wide straddle and pancake flexibility"] });
  await d.kv.put({ key: KV_GATE_MANUAL, value: { [manualKey("OA0", "Tuck and straddle handstand control")]: true } });
  const day1 = (await d.templates.get("cal_day1"))!;
  await d.templates.update("cal_day1", {
    items: day1.items.map((it) => (it.stepId === "PL2" ? { ...it, exercise: "Pseudo planche push-ups", prescription: "3 x 6-8" } : it)),
  });
  const s = (await getKV<Settings>(KV_SETTINGS, d))!;
  await d.kv.put({ key: KV_SETTINGS, value: { ...s, milestone: { ...s.milestone, label: "Full-range wall HSPU" } } });
  return d;
}

describe("plain-language wording on a device", () => {
  it("has a fingerprint for the old text of every built-in step", () => {
    for (const s of SKILLS) for (const t of s.steps) expect(OLD_WORDING[`step:${t.id}:name`], t.id).toBeDefined();
    expect(OLD_WORDING["step:HS4:name"]).toBe(fingerprint("First freestanding holds"));
  });

  it("updates the old built-in wording on the next launch", async () => {
    const d = await oldDevice("wording-old");
    await ensureSeeded(d, "2026-12-16");
    const hs = (await d.skills.get("HS"))!;
    expect(hs.notes).toBe(SKILLS[0].notes);
    const hs4 = hs.steps.find((s) => s.id === "HS4")!;
    expect(hs4.name).toBe("First handstands without a wall");
    expect(hs4.criterion).toBe("A 10-second handstand without a wall");
    const gate = (await d.gates.get("OA0"))!;
    expect(gate.name).toBe(GATES[0].name);
    const ticks = (await getKV<Record<string, boolean>>(KV_GATE_MANUAL, d))!;
    expect(ticks[manualKey("OA0", GATES[0].manualChecks[0])]).toBe(true);
    const pl2 = (await d.templates.get("cal_day1"))!.items.find((i) => i.stepId === "PL2")!;
    expect(pl2.exercise).toBe(TEMPLATES[0].items.find((i) => i.stepId === "PL2")!.exercise);
    expect(pl2.prescription).toBe("3 sets of 6-8");
    expect((await getKV<Settings>(KV_SETTINGS, d))!.milestone.label).toBe("Wall handstand push-ups, all the way down");
  });

  it("leaves text the person wrote themselves alone", async () => {
    const d = await oldDevice("wording-edited");
    await ensureSeeded(d, "2026-12-16");
    const hs5 = (await d.skills.get("HS"))!.steps.find((s) => s.id === "HS5")!;
    expect(hs5.name).toBe("My own name for this");
  });
});
