// Brings the wording saved on a device up to date with the built-in library, without touching
// anything the person edited: a field is replaced only while it still matches the old built-in
// text (checked by fingerprint, see oldWording.ts). Safe to run on every launch.
import { GATES, HABITS, SKILLS } from "../data/skills";
import { TEMPLATES } from "../data/templates";
import type { Gate, Habit, SessionTemplate, Settings, Skill, Step } from "../engine/types";
import { OLD_WORDING } from "./oldWording";
import { KV_GATE_MANUAL, KV_SETTINGS, type TrackerDB } from "./db";
import { manualKey } from "../engine/gates";

export function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (const c of s) {
    h ^= c.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** The new text if `current` is still the old built-in text for `key`, otherwise undefined. */
function fresh(key: string, current: string, next: string): string | undefined {
  return current !== next && OLD_WORDING[key] === fingerprint(current) ? next : undefined;
}

const OLD_MILESTONES: Record<string, string> = {
  "Full-range wall HSPU": "Wall handstand push-ups, all the way down",
  "Freestanding HSPU": "Handstand push-up with no wall",
};

export async function refreshWording(d: TrackerDB): Promise<void> {
  const skills = new Map(SKILLS.map((s) => [s.id, s]));
  for (const stored of await d.skills.toArray()) {
    const def = skills.get(stored.id);
    if (!def) continue;
    const patch: Partial<Skill> = {};
    const name = fresh(`skill:${def.id}:name`, stored.name, def.name);
    if (name) patch.name = name;
    const notes = fresh(`skill:${def.id}:notes`, stored.notes, def.notes);
    if (notes) patch.notes = notes;
    const steps = new Map(def.steps.map((s) => [s.id, s]));
    let stepsChanged = false;
    const nextSteps = stored.steps.map((st) => {
      const ds = steps.get(st.id);
      if (!ds) return st;
      const p: Partial<Step> = {};
      const n = fresh(`step:${st.id}:name`, st.name, ds.name);
      if (n) p.name = n;
      const c = fresh(`step:${st.id}:criterion`, st.criterion, ds.criterion);
      if (c) p.criterion = c;
      const cues = fresh(`step:${st.id}:cues`, st.cues.join("\n"), ds.cues.join("\n"));
      if (cues !== undefined) p.cues = [...ds.cues];
      const r = fresh(`step:${st.id}:regression`, st.regression ?? "", ds.regression ?? "");
      if (r !== undefined) p.regression = ds.regression;
      if (!Object.keys(p).length) return st;
      stepsChanged = true;
      return { ...st, ...p };
    });
    if (stepsChanged) patch.steps = nextSteps;
    if (Object.keys(patch).length) await d.skills.update(stored.id, patch);
  }

  const gates = new Map(GATES.map((g) => [g.id, g]));
  const manual = ((await d.kv.get(KV_GATE_MANUAL))?.value ?? {}) as Record<string, boolean>;
  let manualChanged = false;
  for (const stored of await d.gates.toArray()) {
    const def = gates.get(stored.id);
    if (!def) continue;
    const patch: Partial<Gate> = {};
    const name = fresh(`gate:${def.id}:name`, stored.name, def.name);
    if (name) patch.name = name;
    const desc = fresh(`gate:${def.id}:description`, stored.description, def.description);
    if (desc) patch.description = desc;
    if (fresh(`gate:${def.id}:checks`, stored.manualChecks.join("\n"), def.manualChecks.join("\n")) !== undefined && stored.manualChecks.length === def.manualChecks.length) {
      patch.manualChecks = [...def.manualChecks];
      // Ticks are saved by label, so carry them over to the new labels.
      stored.manualChecks.forEach((label, i) => {
        const from = manualKey(stored.id, label);
        if (from in manual) {
          manual[manualKey(stored.id, def.manualChecks[i])] = manual[from];
          delete manual[from];
          manualChanged = true;
        }
      });
    }
    if (Object.keys(patch).length) await d.gates.update(stored.id, patch);
  }
  if (manualChanged) await d.kv.put({ key: KV_GATE_MANUAL, value: manual });

  const habits = new Map(HABITS.map((h) => [h.id, h]));
  for (const stored of await d.habits.toArray()) {
    const def = habits.get(stored.id);
    if (!def) continue;
    const patch: Partial<Habit> = {};
    const name = fresh(`habit:${def.id}:name`, stored.name, def.name);
    if (name) patch.name = name;
    const dose = fresh(`habit:${def.id}:dose`, stored.dose, def.dose);
    if (dose) patch.dose = dose;
    if (Object.keys(patch).length) await d.habits.update(stored.id, patch);
  }

  const templates = new Map(TEMPLATES.map((t) => [t.id, t]));
  for (const stored of await d.templates.toArray()) {
    const def = templates.get(stored.id);
    if (!def) continue;
    const patch: Partial<SessionTemplate> = {};
    const name = fresh(`tpl:${def.id}:name`, stored.name, def.name);
    if (name) patch.name = name;
    let itemsChanged = false;
    // Items may have been moved or removed, so find each one's built-in original by its old name.
    const items = stored.items.map((it) => {
      const i = def.items.findIndex((_, k) => OLD_WORDING[`tpl:${def.id}:${k}:exercise`] === fingerprint(it.exercise));
      if (i < 0) return it;
      const was = def.items[i];
      const next = { ...it, exercise: was.exercise };
      const pr = fresh(`tpl:${def.id}:${i}:prescription`, it.prescription, was.prescription);
      if (pr !== undefined) next.prescription = pr;
      if (next.exercise === it.exercise && next.prescription === it.prescription) return it;
      itemsChanged = true;
      return next;
    });
    if (itemsChanged) patch.items = items;
    if (Object.keys(patch).length) await d.templates.update(stored.id, patch);
  }

  const settings = (await d.kv.get(KV_SETTINGS))?.value as Settings | undefined;
  const label = settings && OLD_MILESTONES[settings.milestone.label];
  if (settings && label) await d.kv.put({ key: KV_SETTINGS, value: { ...settings, milestone: { ...settings.milestone, label } } });
}
