import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { GATES, SKILLS } from "../data/skills";
import { TEMPLATES } from "../data/templates";
import { manualKey } from "../engine/gates";
import { ensureSeeded, getKV, KV_GATE_MANUAL, TrackerDB } from "./db";
import { fingerprint } from "./wording";
import { OLD_WORDING } from "./oldWording";

/** Put a device back to the wording it had before the plain-language rewrite. */
async function oldDevice(name: string) {
  const d = new TrackerDB(name);
  await ensureSeeded(d, "2026-12-14");
  await d.templates.bulkPut(structuredClone(TEMPLATES));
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
  return d;
}

describe("plain-language wording on a device", () => {
  it("has a fingerprint for the old text of every built-in step", () => {
    // Steps added after the rewrite never had an old text.
    const added = /^(PU|PB|DP|SQ|CO)\d$|^(HS0b?|HS2b|HSU0|HSU4b|BL0b?|CP0|CP1b|AB0|AB4a|OPU0|OPU2b)$/;
    for (const s of SKILLS) for (const t of s.steps) if (!added.test(t.id)) expect(OLD_WORDING[`step:${t.id}:name`], t.id).toBeDefined();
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
  });

  it("adds how to come down to handstand tips saved before it was there", async () => {
    const d = new TrackerDB("wording-come-down");
    await ensureSeeded(d, "2026-12-14");
    const hsu = (await d.skills.get("HSU"))!;
    await d.skills.update("HSU", { steps: hsu.steps.map((s) => (s.id === "HSU2" ? { ...s, requires: ["HSU1"], cues: ["The same straight body as the chest-to-wall handstand."] } : s)) });
    const hs = (await d.skills.get("HS"))!;
    await d.skills.update("HS", { steps: hs.steps.map((s) => (s.id === "HS2" ? { ...s, cues: ["Start in a push-up position with your feet at the wall, then walk your feet up and your hands in.", "Bring your hands in until they're under your hips.", "Arms straight, shoulders pushed up toward your ears."] } : s)) });
    await ensureSeeded(d, "2026-12-16");
    const hsu2 = (await d.skills.get("HSU"))!.steps.find((s) => s.id === "HSU2")!;
    expect(hsu2.cues.join(" ")).toMatch(/to come down/i);
    expect(hsu2.requires).toContain("HS2b");
    expect((await d.skills.get("HS"))!.steps.find((s) => s.id === "HS2")!.cues.join(" ")).toMatch(/to come down/i);
  });

  it("replaces the wall handstand push-up tips that were there before", async () => {
    const d = new TrackerDB("wording-hsu");
    await ensureSeeded(d, "2026-12-14");
    const before: Record<string, string[]> = {
      HSU3: ["Lower onto a mat, then walk your feet down the wall to start again."],
      HSU4: ["Start from a stack of mats, and take one away at a time."],
      HSU4b: ["Take away the last mat, or leave a thin cushion under your head.", "Touch the floor lightly. Never rest your weight on your head."],
      HSU5: ["Keep your elbows pointing back, not out to the sides.", "Lower slowly, touch lightly and push straight back up."],
      HSU6: ["Hands on parallettes, so your head can go lower than your hands."],
    };
    const hsu = (await d.skills.get("HSU"))!;
    await d.skills.update("HSU", { steps: hsu.steps.map((s) => (before[s.id] ? { ...s, cues: before[s.id] } : s)) });
    await ensureSeeded(d, "2026-12-16");
    const def = SKILLS.find((s) => s.id === "HSU")!;
    for (const s of (await d.skills.get("HSU"))!.steps.filter((x) => before[x.id])) {
      expect(s.cues, s.id).not.toEqual(before[s.id]);
      expect(s.cues, s.id).toEqual(def.steps.find((x) => x.id === s.id)!.cues);
    }
  });

  it("leaves text the person wrote themselves alone", async () => {
    const d = await oldDevice("wording-edited");
    await ensureSeeded(d, "2026-12-16");
    const hs5 = (await d.skills.get("HS"))!.steps.find((s) => s.id === "HS5")!;
    expect(hs5.name).toBe("My own name for this");
  });
});
