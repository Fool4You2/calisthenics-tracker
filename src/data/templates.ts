// Session templates (spec §8), editable in-app. Items link to library steps where one exists.
import type { SessionTemplate } from "../engine/types";

export const TEMPLATES: SessionTemplate[] = [
  {
    id: "cal_day1",
    name: "Day 1: Push, handstand and core",
    duration: "60-75 min",
    items: [
      { block: "Warm-up", exercise: "Wrist warm-up", prescription: "5 minutes", habitId: "PREP1" },
      { block: "Skills", exercise: "Chest-to-wall handstand", prescription: "4 holds of 20-30 seconds", stepId: "HS2" },
      { block: "Skills", exercise: "Crane", prescription: "4 holds of 5-10 seconds", stepId: "AB2" },
      { block: "Skills", exercise: "Planche lean on parallettes", prescription: "3 holds of 10-15 seconds", stepId: "PL1" },
      { block: "Strength", exercise: "Slow lowering at the wall (5 seconds down)", prescription: "4 sets of 3-5", stepId: "HSU3" },
      { block: "Strength", exercise: "Pike push-ups, feet on a box", prescription: "4 sets of 6-10", stepId: "HSU1" },
      { block: "Strength", exercise: "Dips on parallettes", prescription: "3 sets of 8-12", stepId: "free:Parallette dips", metric: "reps" },
      { block: "Strength", exercise: "Leaning push-ups, hands by your hips", prescription: "3 sets of 6-8", stepId: "PL2" },
      { block: "Core", exercise: "L-sit", prescription: "5 holds of 10-20 seconds", stepId: "CP2" },
      { block: "Core", exercise: "Hanging knee raises", prescription: "3 sets of 12", stepId: "free:Hanging knee raises", metric: "reps" },
      { block: "Core", exercise: "Hollow body hold", prescription: "3 holds of 30 seconds", stepId: "free:Hollow body hold", metric: "hold_s", habitId: "PREP6" },
      { block: "Mobility", exercise: "Chest, shoulder and wrist stretches", prescription: "" },
    ],
  },
  {
    id: "cal_day2",
    name: "Day 2: Pull and core",
    duration: "60-75 min",
    items: [
      { block: "Warm-up", exercise: "Wrist warm-up", prescription: "", habitId: "PREP1" },
      { block: "Warm-up", exercise: "Shoulder pulls on the bar (arms straight)", prescription: "2 sets of 10", stepId: "free:Scapular pull-ups", metric: "reps" },
      { block: "Warm-up", exercise: "Hang from the bar", prescription: "2 hangs of 30 seconds", stepId: "free:Dead hang", metric: "hold_s" },
      { block: "Skills", exercise: "Crane", prescription: "3 holds of 5-10 seconds", stepId: "AB2" },
      { block: "Skills", exercise: "Wall handstand", prescription: "3 holds of 20-30 seconds", stepId: "HS2" },
      { block: "Skills", exercise: "Elbow lever", prescription: "2 holds of 15 seconds", stepId: "AB4" },
      { block: "Skills", exercise: "L-sit", prescription: "5 holds", stepId: "CP2" },
      { block: "Strength", exercise: "Pull-ups (with extra weight if you can)", prescription: "4 sets of 6-10", stepId: "free:Pull-ups", metric: "reps" },
      { block: "Strength", exercise: "Rows under a low bar (Australian rows)", prescription: "3 sets of 10-15", stepId: "free:Australian rows", metric: "reps" },
      { block: "Strength", exercise: "Chin-ups (palms facing you)", prescription: "3 sets of 6-10", stepId: "free:Chin-ups", metric: "reps" },
      { block: "Strength", exercise: "Face pulls (cable pulled to your face)", prescription: "3 sets of 15", stepId: "free:Face pulls", metric: "reps" },
      { block: "Core", exercise: "Hanging leg raises", prescription: "4 sets of 8-12", stepId: "free:Hanging leg raises", metric: "reps" },
      { block: "Core", exercise: "Dragon flag, slow lowering (lying on a bench, body straight)", prescription: "3 sets of 5", stepId: "free:Dragon flag negatives", metric: "reps" },
      { block: "Core", exercise: "Plank", prescription: "3 holds of 1 minute", stepId: "free:Plank", metric: "hold_s" },
      { block: "Mobility", exercise: "Back, shoulder and front-of-hip stretches", prescription: "" },
    ],
  },
];

/** Labels for schedule values that are not calisthenics templates. */
export const SCHEDULE_LABELS: Record<string, string> = {
  auto: "Built for you by the app",
  other: "Your own workout",
  gym_upper: "Gym: upper body",
  gym_legs: "Gym: legs",
  gym_upper_arms: "Gym: upper body / arms",
  rest: "Rest",
};
