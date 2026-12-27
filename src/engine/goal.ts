// The end goal: the one big thing a person is training toward, and how far along they are.
import { isEarned, isPassed } from "./progress";
import type { EndGoal, Skill, Step, StepProgress } from "./types";

/** Handstand push-ups come in two kinds that are years apart, so they're separate goals. */
export const HSPU_KINDS = [
  { stepId: "HSU5", label: "Handstand push-up against a wall", short: "Against a wall", detail: "Your feet rest on the wall and your head lightly touches the floor." },
  { stepId: "HSU8", label: "Handstand push-up with no wall", short: "With no wall", detail: "You balance on your own. This can take years; the wall version comes first." },
];

const required = (skill: Skill) => skill.steps.filter((s) => !s.optional).sort((a, b) => a.order - b.order);

/** Every skill as a goal, ending at its last step that can't be skipped. Handstand push-ups start on the wall kind. */
export function goalChoices(skills: Skill[]): { skillId: string; stepId: string; name: string }[] {
  return skills.flatMap((s) => {
    const last = required(s).at(-1);
    return last ? [{ skillId: s.id, stepId: s.id === "HSU" ? "HSU5" : last.id, name: s.name.split(":")[0] }] : [];
  });
}

export interface GoalView {
  label: string;
  skill?: Skill;
  /** The steps that lead to it, in order; empty for a goal in the person's own words. */
  steps: Step[];
  done: number;
  /** The next step to work on, once it's unlocked. */
  next?: Step;
  /** Other skills to build before the next step unlocks. */
  comesFirst: Skill[];
  reached: boolean;
}

export function goalView(goal: EndGoal | undefined, skills: Skill[], progress: Record<string, StepProgress>): GoalView | undefined {
  if (!goal) return undefined;
  if ("text" in goal) {
    const label = goal.text.trim();
    return label ? { label, steps: [], done: 0, comesFirst: [], reached: false } : undefined;
  }
  const skill = skills.find((s) => s.id === goal.skillId);
  const target = skill?.steps.find((s) => s.id === goal.stepId);
  if (!skill || !target) return undefined;
  const steps = required(skill).filter((s) => s.order <= target.order);
  const reached = isEarned(progress[target.id]);
  const next = reached ? undefined : steps.find((s) => !isPassed(progress[s.id])) ?? target;
  const missing = next && progress[next.id]?.status === "locked" ? next.requires.filter((id) => !isPassed(progress[id])) : [];
  const comesFirst = skills.filter((s) => s.id !== skill.id && s.steps.some((st) => !st.optional && missing.includes(st.id)));
  return {
    label: HSPU_KINDS.find((k) => k.stepId === target.id)?.label ?? skill.name.split(":")[0],
    skill,
    steps,
    done: steps.filter((s) => (s.id === target.id ? reached : isPassed(progress[s.id]))).length,
    next: comesFirst.length ? undefined : next,
    comesFirst,
    reached,
  };
}
