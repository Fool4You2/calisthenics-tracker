// Muscles a move works, named in plain words, and where to light them up on the figure.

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

/** Segments of the figure a highlight can sit on. */
export type Seg = "torso" | "ua" | "fa" | "th" | "sh" | "ua2" | "fa2" | "th2" | "sh2";

export interface Mark {
  seg: Seg;
  from: number; // 0..1 along the segment
  to: number;
  /** +1 = the segment's front (chest, biceps, quads, shins), -1 = its back, 0 = centred. */
  side: 1 | -1 | 0;
  /** Stroke width as a share of the segment's own width. */
  w: number;
}

const both = (marks: Mark[]): Mark[] => [
  ...marks,
  ...marks.filter((m) => m.seg !== "torso").map((m) => ({ ...m, seg: `${m.seg}2` as Seg })),
];

export const MUSCLE_MARKS: Record<Muscle, Mark[]> = {
  shoulders: both([{ seg: "ua", from: -0.05, to: 0.3, side: 0, w: 0.95 }]),
  chest: [{ seg: "torso", from: 0.6, to: 0.93, side: 1, w: 0.5 }],
  back: [{ seg: "torso", from: 0.45, to: 0.95, side: -1, w: 0.5 }],
  core: [{ seg: "torso", from: 0.12, to: 0.55, side: 1, w: 0.48 }],
  lowerBack: [{ seg: "torso", from: 0.08, to: 0.42, side: -1, w: 0.4 }],
  obliques: [{ seg: "torso", from: 0.15, to: 0.62, side: 0, w: 0.42 }],
  triceps: both([{ seg: "ua", from: 0.3, to: 0.92, side: -1, w: 0.55 }]),
  biceps: both([{ seg: "ua", from: 0.3, to: 0.92, side: 1, w: 0.55 }]),
  forearms: both([{ seg: "fa", from: 0.1, to: 1, side: 0, w: 0.75 }]),
  glutes: both([{ seg: "th", from: -0.12, to: 0.25, side: -1, w: 0.7 }]),
  hipFlexors: both([{ seg: "th", from: -0.08, to: 0.3, side: 1, w: 0.6 }]),
  quads: both([{ seg: "th", from: 0.25, to: 0.92, side: 1, w: 0.55 }]),
  hamstrings: both([{ seg: "th", from: 0.25, to: 0.92, side: -1, w: 0.55 }]),
  calves: both([{ seg: "sh", from: 0.12, to: 0.6, side: -1, w: 0.6 }]),
};
