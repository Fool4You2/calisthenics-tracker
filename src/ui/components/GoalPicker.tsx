// Choosing the end goal: one of the app's skills, or something in the person's own words.
import { SKILL_PLAIN } from "../../data/plain";
import { goalChoices, HSPU_KINDS } from "../../engine/goal";
import type { EndGoal } from "../../engine/types";
import { useApp } from "../data";
import { cx } from "./ui";

const tile = (on: boolean) => cx("block w-full rounded-2xl p-4 text-left", on ? "bg-amber/15 ring-2 ring-amber" : "bg-surface");

/** Goals someone new can expect to reach first, easiest first. */
const FIRST_GOALS = ["PU", "PB", "DP", "CP", "AB", "PS", "HS"];
/** Things you train along the way rather than aim for. */
const NOT_GOALS = ["SQ", "CO"];

export function GoalPicker({ value, onChange }: { value?: EndGoal; onChange: (goal: EndGoal) => void }) {
  const { skills } = useApp();
  const own = value && "text" in value ? value : undefined;
  const picked = value && "skillId" in value ? value : undefined;
  const choices = goalChoices(skills);
  const choice = (c: (typeof choices)[number]) => {
    const on = picked?.skillId === c.skillId;
    return (
          <li key={c.skillId}>
            <button type="button" aria-pressed={on} onClick={() => !on && onChange({ skillId: c.skillId, stepId: c.stepId })} className={tile(on)}>
              <span className="block font-600">{c.name}</span>
              <span className="text-sm text-mute">{SKILL_PLAIN[c.skillId]}</span>
            </button>
            {on && c.skillId === "HSU" && (
              <div className="mt-2 mb-3 space-y-2 border-l-2 border-amber/50 pl-3" role="group" aria-label="Which kind of handstand push-up?">
                <p className="text-sm">Which kind?</p>
                {HSPU_KINDS.map((k) => (
                  <button key={k.stepId} type="button" aria-pressed={picked.stepId === k.stepId} onClick={() => onChange({ skillId: "HSU", stepId: k.stepId })} className={tile(picked.stepId === k.stepId)}>
                    <span className="block font-600">{k.short}</span>
                    <span className="text-sm text-mute">{k.detail}</span>
                  </button>
                ))}
              </div>
            )}
          </li>
    );
  };
  return (
    <ul className="space-y-2">
      <li className="num pt-1 text-xl font-600">Good first goals</li>
      {FIRST_GOALS.flatMap((id) => choices.filter((c) => c.skillId === id)).map(choice)}
      <li className="num pt-4 text-xl font-600">Big skills</li>
      <li className="text-sm text-mute">These take months or years. Your workouts start with the basics and build up to them.</li>
      {choices.filter((c) => !FIRST_GOALS.includes(c.skillId) && !NOT_GOALS.includes(c.skillId)).map(choice)}
      <li>
        <button type="button" aria-pressed={!!own} onClick={() => !own && onChange({ text: "" })} className={tile(!!own)}>
          <span className="block font-600">Something else</span>
          <span className="text-sm text-mute">Write your goal in your own words.</span>
        </button>
        {own && (
          <input
            className="mt-2"
            autoFocus
            maxLength={60}
            value={own.text}
            placeholder="For example: 20 pull-ups in a row"
            aria-label="Your end goal, in your own words"
            onChange={(e) => onChange({ text: e.target.value })}
          />
        )}
      </li>
    </ul>
  );
}

/** Ready to save: a skill, or some words. */
export const isGoalSet = (g?: EndGoal): g is EndGoal => !!g && ("skillId" in g || g.text.trim() !== "");
