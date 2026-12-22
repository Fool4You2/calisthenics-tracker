import { useMemo, useState } from "react";
import { EQUIPMENT_LABELS } from "../../data/skills";
import { searchSkills } from "../../engine/ladder";
import { isPassed, nextUp, skillCompletion } from "../../engine/progress";
import type { Equipment, Skill, Step } from "../../engine/types";
import { SKILL_PLAIN } from "../../data/plain";
import { Bar, cx, Page, PriorityTag, Section, Toggle } from "../components/ui";
import { useApp } from "../data";
import { href } from "../router";

export function hasEquipment(skill: Skill, eq: Partial<Record<Equipment, boolean | null>>): boolean {
  return !skill.requiresEquipment?.length || skill.requiresEquipment.some((e) => eq[e] === true);
}

/** The last thing typed, so coming back from a skill keeps the search. */
let lastQuery = "";

function SkillCard({ skill, found = [] }: { skill: Skill; found?: Step[] }) {
  const { progress, settings } = useApp();
  const done = skillCompletion(skill, progress);
  const next = nextUp(skill, progress);
  const missingEq = !hasEquipment(skill, settings.equipment);
  return (
    <li className={cx("rounded-2xl bg-surface", !skill.active && "opacity-75")}>
      <a href={href(`/skill/${skill.id}`)} className="block rounded-2xl p-4">
        <div className="mb-1 flex items-start justify-between gap-2">
          <h2 className="num text-2xl font-600 leading-tight">{skill.name}</h2>
          <PriorityTag priority={skill.priority} />
        </div>
        <p className="mb-3 text-sm text-mute">
          {SKILL_PLAIN[skill.id]}
        </p>
        <Bar value={done} label={`${skill.name} progress`} tone={done === 1 ? "sage" : "amber"} />
        <p className="mt-2 text-sm">
          {next ? (
            <>
              <span className="text-mute">Next: </span>
              {next.name}
            </>
          ) : done === 1 ? (
            <span className="text-sage">Every step done</span>
          ) : (
            <span className="text-mute">Build up other skills first</span>
          )}
        </p>
        {missingEq && (
          <p className="mt-2 text-sm text-coral">
            Needs {skill.requiresEquipment!.map((e) => EQUIPMENT_LABELS[e].toLowerCase()).join(" or ")}. If you have one, tick it in Settings to start this skill.
          </p>
        )}
      </a>
      {found.length > 0 && (
        <div className="px-4 pb-4">
          <p className="mb-1.5 text-xs text-mute">Matching steps. Tap one to open it.</p>
          <ul className="flex flex-wrap gap-1.5">
            {found.slice(0, 5).map((st) => (
              <li key={st.id}>
                <a
                  href={href(`/skill/${skill.id}/${st.id}`)}
                  className={cx("inline-flex min-h-9 items-center rounded-full border px-3 text-sm", isPassed(progress[st.id]) ? "border-sage/60 text-sage" : "border-line text-chalk")}
                >
                  {st.name}
                </a>
              </li>
            ))}
            {found.length > 5 && <li className="self-center text-xs text-mute">and {found.length - 5} more</li>}
          </ul>
        </div>
      )}
    </li>
  );
}

export function SkillsScreen() {
  const { skills, settings } = useApp();
  const [usableOnly, setUsableOnly] = useState(false);
  const [query, setQueryState] = useState(lastQuery);
  const setQuery = (q: string) => {
    lastQuery = q;
    setQueryState(q);
  };
  const searching = query.trim().length > 0;
  const hits = useMemo(() => (searching ? searchSkills(skills, query) : []), [skills, query, searching]);

  const shown = skills.filter((s) => {
    if (usableOnly && !hasEquipment(s, settings.equipment)) return false;
    return true;
  });
  const groups = [
    { title: "Your main skill", list: shown.filter((s) => s.priority === "focus") },
    { title: "The basics", note: "Everything else is built on these.", list: shown.filter((s) => s.basic && s.priority !== "focus") },
    { title: "Also training", list: shown.filter((s) => !s.basic && s.active && s.priority !== "focus") },
    { title: "More skills to try", note: "Not in your workouts yet. Open one to see its steps or start it.", list: shown.filter((s) => !s.basic && !s.active) },
  ].filter((g) => g.list.length);

  return (
    <Page title="Skills" help="skills">
      <div className="relative mb-3">
        <label htmlFor="skill-search" className="sr-only">Find a skill or move</label>
        <input
          id="skill-search"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a skill or move, like planche or push-up"
          className="w-full pr-11"
        />
        {searching && (
          <button type="button" onClick={() => setQuery("")} aria-label="Clear the search" className="absolute right-0 top-0 flex h-full w-11 items-center justify-center text-xl text-mute">
            ×
          </button>
        )}
      </div>

      {searching ? (
        <>
          <p className="mb-3 text-sm text-mute" role="status">
            {hits.length === 0 ? "Nothing found." : `${hits.length} ${hits.length === 1 ? "skill" : "skills"} found, including ones on hold.`}
          </p>
          <ul className="space-y-2">
            {hits.map((h) => (
              <SkillCard key={h.skill.id} skill={h.skill} found={h.steps} />
            ))}
          </ul>
          {hits.length === 0 && (
            <div className="mt-4 rounded-2xl bg-surface p-4 text-sm text-mute">
              <p className="mb-2 text-chalk">Nothing matches &ldquo;{query.trim()}&rdquo;.</p>
              <p>Try one word, like &ldquo;tuck&rdquo;, &ldquo;lever&rdquo; or &ldquo;squat&rdquo;. Names of moves work too, such as crow, flag or L-sit.</p>
              <button type="button" onClick={() => setQuery("")} className="mt-3 min-h-11 rounded-xl bg-raised px-4 font-600 text-chalk">
                Show all skills
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter skills">
            <Toggle on={usableOnly} onChange={setUsableOnly}>My equipment only</Toggle>
          </div>
          {groups.map((g) => (
            <Section key={g.title} title={g.title}>
              {g.note && <p className="-mt-1 mb-2 text-sm text-mute">{g.note}</p>}
              <ul className="space-y-2">
                {g.list.map((skill) => <SkillCard key={skill.id} skill={skill} />)}
              </ul>
            </Section>
          ))}
          {!shown.length && <p className="mt-6 text-center text-mute">No skills match your equipment.</p>}
        </>
      )}
    </Page>
  );
}
