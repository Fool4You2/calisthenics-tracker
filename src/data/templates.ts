// Session templates (spec §8), editable in-app. Items link to library steps where one exists.
import type { SessionTemplate } from "../engine/types";

export const TEMPLATES: SessionTemplate[] = [
  {
    id: "cal_day1",
    name: "Day 1: Push, handstand and core",
    duration: "60-75 min",
    items: [
      { block: "Warm-up", exercise: "Wrist warm-up", prescription: "5 min", habitId: "PREP1" },
      { block: "Skills", exercise: "Wall handstand (chest-to-wall)", prescription: "4 x 20-30 s", stepId: "HS2" },
      { block: "Skills", exercise: "Crane", prescription: "4 x 5-10 s", stepId: "AB2" },
      { block: "Skills", exercise: "Planche lean on parallettes", prescription: "3 x 10-15 s", stepId: "PL1" },
      { block: "Strength", exercise: "Wall HSPU negatives (5 s down)", prescription: "4 x 3-5", stepId: "HSU3" },
      { block: "Strength", exercise: "Pike push-ups, feet elevated", prescription: "4 x 6-10", stepId: "HSU1" },
      { block: "Strength", exercise: "Parallette dips", prescription: "3 x 8-12", stepId: "free:Parallette dips", metric: "reps" },
      { block: "Strength", exercise: "Pseudo planche push-ups", prescription: "3 x 6-8", stepId: "PL2" },
      { block: "Core", exercise: "L-sit", prescription: "5 x 10-20 s", stepId: "CP2" },
      { block: "Core", exercise: "Hanging knee raises", prescription: "3 x 12", stepId: "free:Hanging knee raises", metric: "reps" },
      { block: "Core", exercise: "Hollow body hold", prescription: "3 x 30 s", stepId: "free:Hollow body hold", metric: "hold_s", habitId: "PREP6" },
      { block: "Mobility", exercise: "Chest, shoulder, wrist stretch", prescription: "" },
    ],
  },
  {
    id: "cal_day2",
    name: "Day 2: Pull and core",
    duration: "60-75 min",
    items: [
      { block: "Warm-up", exercise: "Wrist warm-up", prescription: "", habitId: "PREP1" },
      { block: "Warm-up", exercise: "Scapular pull-ups", prescription: "2 x 10", stepId: "free:Scapular pull-ups", metric: "reps" },
      { block: "Warm-up", exercise: "Dead hang", prescription: "2 x 30 s", stepId: "free:Dead hang", metric: "hold_s" },
      { block: "Skills", exercise: "Crane", prescription: "3 x 5-10 s", stepId: "AB2" },
      { block: "Skills", exercise: "Wall handstand", prescription: "3 x 20-30 s", stepId: "HS2" },
      { block: "Skills", exercise: "Elbow lever (maintenance)", prescription: "2 x 15 s", stepId: "AB4" },
      { block: "Skills", exercise: "L-sit", prescription: "5 holds", stepId: "CP2" },
      { block: "Strength", exercise: "Pull-ups (weighted if possible)", prescription: "4 x 6-10", stepId: "free:Pull-ups", metric: "reps" },
      { block: "Strength", exercise: "Australian rows", prescription: "3 x 10-15", stepId: "free:Australian rows", metric: "reps" },
      { block: "Strength", exercise: "Chin-ups", prescription: "3 x 6-10", stepId: "free:Chin-ups", metric: "reps" },
      { block: "Strength", exercise: "Face pulls (cable)", prescription: "3 x 15", stepId: "free:Face pulls", metric: "reps" },
      { block: "Core", exercise: "Hanging leg raises", prescription: "4 x 8-12", stepId: "free:Hanging leg raises", metric: "reps" },
      { block: "Core", exercise: "Dragon flag negatives", prescription: "3 x 5", stepId: "free:Dragon flag negatives", metric: "reps" },
      { block: "Core", exercise: "Plank", prescription: "3 x 1 min", stepId: "free:Plank", metric: "hold_s" },
      { block: "Mobility", exercise: "Lat, shoulder, hip flexor stretch", prescription: "" },
    ],
  },
];

/** Labels for schedule values that are not calisthenics templates. */
export const SCHEDULE_LABELS: Record<string, string> = {
  gym_upper: "Gym: upper body",
  gym_legs: "Gym: legs",
  gym_upper_arms: "Gym: upper body / arms",
  rest: "Rest",
};
