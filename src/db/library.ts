// Brings a saved skill library up to date with the built-in one: new skills and new in-between steps are
// added, and the links between steps are refreshed. Amounts that can't be read are put back. Targets, names, tips and progress the person has
// saved are never touched here (see wording.ts for wording). Safe to run on every launch.
import { SKILLS } from "../data/skills";
import type { Skill, Step } from "../engine/types";
import type { TrackerDB } from "./db";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Set or remove a field, returning whether anything changed. */
function put<T extends object, K extends keyof T>(o: T, k: K, v: T[K] | undefined): boolean {
  if (same(o[k], v)) return false;
  if (v === undefined) delete o[k];
  else o[k] = v;
  return true;
}

/** The saved skill with anything new from the built-in one added, or undefined when it's already up to date. */
export function mergeSkill(saved: Skill, def: Skill): Skill | undefined {
  const next = structuredClone(saved);
  let changed = put(next, "requiresEquipment", def.requiresEquipment);
  changed = put(next, "basic", def.basic) || changed;
  const mine = new Map(next.steps.map((s) => [s.id, s]));
  const steps: Step[] = def.steps.map((d) => {
    const s = mine.get(d.id);
    if (!s) {
      changed = true;
      return structuredClone(d);
    }
    mine.delete(d.id);
    for (const k of ["order", "requires", "easier", "needs", "implied", "goes"] as const) changed = put(s, k, d[k] as never) || changed;
    // Amounts that were once saved as something unreadable.
    const bad = (n: unknown) => n !== undefined && !(typeof n === "number" && n > 0 && Number.isFinite(n));
    for (const k of ["target", "sets", "altTarget", "minAddedPctBW"] as const) if (bad(s[k])) changed = put(s, k, d[k] as never) || changed;
    // A step that used to be skippable and now sits on the main path.
    if (d.implied && !d.optional && s.optional) changed = put(s, "optional", undefined) || changed;
    return s;
  });
  // Anything saved that the app no longer ships stays, at the end.
  for (const s of mine.values()) steps.push({ ...s, order: steps.length + 1 });
  next.steps = steps;
  return changed ? next : undefined;
}

export async function refreshLibrary(d: TrackerDB): Promise<void> {
  const saved = new Map((await d.skills.toArray()).map((s) => [s.id, s]));
  for (const def of SKILLS) {
    const s = saved.get(def.id);
    if (!s) {
      // New skills arrive on hold, so nobody's training changes by itself.
      await d.skills.put({ ...structuredClone(def), active: false, priority: "parked" });
      continue;
    }
    const next = mergeSkill(s, def);
    if (next) await d.skills.put(next);
  }
}
