// Muscles a move works, named in plain words. Their shapes on the figure live in anatomy.ts.

export type Muscle =
  | "shoulders" | "chest" | "back" | "core" | "lowerBack" | "obliques"
  | "triceps" | "biceps" | "forearms" | "glutes" | "hipFlexors" | "quads" | "hamstrings" | "calves";

export const MUSCLE_INFO: Record<Muscle, { name: string; where: string }> = {
  shoulders: { name: "Shoulders", where: "The round muscle on top of your arm" },
  chest: { name: "Chest", where: "Front of your upper body" },
  back: { name: "Upper back and lats", where: "Your back, from the armpits down the sides" },
  core: { name: "Core", where: "Your stomach muscles" },
  lowerBack: { name: "Lower back", where: "Either side of your spine, above the hips" },
  obliques: { name: "Sides of your waist", where: "Between your ribs and hips, on the sides" },
  triceps: { name: "Triceps", where: "Back of your upper arm" },
  biceps: { name: "Biceps", where: "Front of your upper arm" },
  forearms: { name: "Forearms and wrists", where: "Grip and wrist strength" },
  glutes: { name: "Glutes", where: "Your bum" },
  hipFlexors: { name: "Hip flexors", where: "Front of your hips, lifts your legs" },
  quads: { name: "Front of thighs", where: "Quads: straighten the knee" },
  hamstrings: { name: "Back of thighs", where: "Hamstrings: also need flexibility here" },
  calves: { name: "Calves", where: "Back of your lower leg" },
};
