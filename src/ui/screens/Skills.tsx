import { useState } from "react";
import { EQUIPMENT_LABELS } from "../../data/skills";
import { nextUp, skillCompletion } from "../../engine/progress";
import type { Equipment, Skill } from "../../engine/types";
import { Bar, cx, Page, PriorityTag, Toggle } from "../components/ui";
import { useApp } from "../data";
import { href } from "../router";

type Filter = "active" | "parked" | "all";

export function hasEquipment(skill: Skill, eq: Partial<Record<Equipment, boolean | null>>): boolean {
  return !skill.requiresEquipment?.length || skill.requiresEquipment.some((e) => eq[e] === true);
}

const KIND_TEXT = { technique: "Technique", strength: "Strength", mixed: "Technique + strength", habit: "Habit" };

export function SkillsScreen() {
  const { skills, progress, settings } = useApp();
  const [filter, setFilter] = useState<Filter>("active");
  const [usableOnly, setUsableOnly] = useState(false);

  const shown = skills.filter((s) => {
    if (filter === "active" && !s.active) return false;
    if (filter === "parked" && s.active) return false;
    if (usableOnly && !hasEquipment(s, settings.equipment)) return false;
    return true;
  });

  return (
    <Page title="Skills">
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter skills">
        {(["active", "parked", "all"] as Filter[]).map((f) => (
          <Toggle key={f} on={filter === f} onChange={() => setFilter(f)}>
            {f === "active" ? "Active" : f === "parked" ? "Parked" : "All"}
          </Toggle>
        ))}
        <Toggle on={usableOnly} onChange={setUsableOnly}>My equipment only</Toggle>
      </div>

      <ul className="space-y-2">
        {shown.map((skill) => {
          const done = skillCompletion(skill, progress);
          const next = nextUp(skill, progress);
          const missingEq = !hasEquipment(skill, settings.equipment);
          return (
            <li key={skill.id}>
              <a href={href(`/skill/${skill.id}`)} className={cx("block rounded-2xl bg-surface p-4", !skill.active && "opacity-75")}>
                <div className="mb-1 flex items-start justify-between gap-2">
                  <h2 className="num text-2xl font-600 leading-tight">{skill.name}</h2>
                  <PriorityTag priority={skill.priority} />
                </div>
                <p className="mb-3 text-sm text-mute">
                  {KIND_TEXT[skill.kind]}
                  {skill.straightArm && ", straight-arm"}
                  {skill.optionalSkill && ", optional"}
                </p>
                <Bar value={done} label={`${skill.name} progress`} tone={done === 1 ? "sage" : "amber"} />
                <p className="mt-2 text-sm">
                  {next ? (
                    <>
                      <span className="text-mute">Next: </span>
                      <span className="num text-mute">{next.id}</span> {next.name}
                    </>
                  ) : (
                    <span className="text-sage">Every step achieved</span>
                  )}
                </p>
                {missingEq && (
                  <p className="mt-2 text-sm text-coral">
                    Needs {skill.requiresEquipment!.map((e) => EQUIPMENT_LABELS[e].toLowerCase()).join(" or ")}. Confirm access in Settings to activate.
                  </p>
                )}
              </a>
            </li>
          );
        })}
      </ul>
      {!shown.length && <p className="mt-6 text-center text-mute">No skills match these filters.</p>}
    </Page>
  );
}
