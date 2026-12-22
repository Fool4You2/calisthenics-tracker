// Muscles a move works, named in plain words. Where they are: anatomy.ts for the drawings, form3d/zones.ts for the 3D body.
// Each move lists its main muscles (doing most of the work) and helping ones (holding things
// steady or chipping in), so the drawing can show the difference.

export type Muscle =
  | "frontDelts" | "sideDelts" | "rearDelts"
  | "chest" | "serratus" | "lats" | "traps" | "lowerBack" | "core" | "obliques"
  | "triceps" | "biceps" | "forearms"
  | "glutes" | "hipFlexors" | "quads" | "hamstrings" | "calves";

export const MUSCLE_INFO: Record<Muscle, { name: string; where: string }> = {
  frontDelts: { name: "Front of shoulders", where: "Lifts your arms forward and overhead" },
  sideDelts: { name: "Side of shoulders", where: "The round cap on the outside of your shoulder" },
  rearDelts: { name: "Back of shoulders", where: "Pulls your arms back and down" },
  chest: { name: "Chest", where: "Front of your upper body, pushes your arms forward" },
  serratus: { name: "Side ribs (serratus)", where: "On your ribs under the armpit; pushes your shoulder blades forward and up" },
  lats: { name: "Sides of your back (lats)", where: "The wide muscles down the sides of your back; pull your arms down" },
  traps: { name: "Upper back (traps)", where: "Around and between your shoulder blades; keeps them in place" },
  lowerBack: { name: "Lower back", where: "Either side of your spine, above the hips" },
  core: { name: "Stomach (abs)", where: "Keeps your middle from sagging or arching" },
  obliques: { name: "Sides of your waist", where: "Between your ribs and hips, on the sides" },
  triceps: { name: "Back of upper arms (triceps)", where: "Back of your upper arm; straightens the elbow" },
  biceps: { name: "Front of upper arms (biceps)", where: "Front of your upper arm; bends the elbow" },
  forearms: { name: "Forearms and wrists", where: "Grip, and small balance fixes through your fingers" },
  glutes: { name: "Bottom (glutes)", where: "Your bottom; keeps your hips straight" },
  hipFlexors: { name: "Front of hips (hip flexors)", where: "Lifts your legs up toward your body" },
  quads: { name: "Front of thighs", where: "Straightens the knee" },
  hamstrings: { name: "Back of thighs", where: "Bends the knee; also needs to be flexible here" },
  calves: { name: "Calves", where: "Back of your lower leg" },
};

/** A move's muscles: the main ones and the helpers. */
export interface Worked {
  main: Muscle[];
  help: Muscle[];
}

const w = (main: Muscle[], help: Muscle[] = []): Worked => ({ main, help });

// Shared sets, then each step.
const HS_HOLD = w(["frontDelts", "traps", "forearms"], ["sideDelts", "serratus", "triceps", "core"]);
const PRESS = w(["frontDelts", "core", "hipFlexors", "serratus"], ["traps", "triceps", "forearms"]);
const HSPU = w(["frontDelts", "triceps"], ["sideDelts", "traps", "serratus", "core"]);
const ONE_ARM = w(["frontDelts", "sideDelts", "obliques", "forearms"], ["traps", "serratus", "core"]);
const PLANCHE = w(["frontDelts", "serratus", "core"], ["chest", "biceps", "forearms", "lowerBack"]);
const PLANCHE_LONG = w(["frontDelts", "serratus", "core"], ["chest", "biceps", "forearms", "glutes", "lowerBack"]);
const FRONT_LEVER = w(["lats", "core", "rearDelts"], ["traps", "triceps", "forearms"]);
const FRONT_LEVER_LONG = w(["lats", "core", "rearDelts"], ["traps", "triceps", "forearms", "glutes"]);
const BACK_LEVER = w(["chest", "biceps", "frontDelts"], ["lowerBack", "glutes", "core", "forearms"]);
const PULL = w(["lats", "biceps"], ["rearDelts", "traps", "forearms"]);
const MUSCLE_UP = w(["lats", "chest", "triceps"], ["biceps", "frontDelts", "forearms", "core"]);
const L_SIT = w(["hipFlexors", "core"], ["triceps", "lats", "traps", "quads"]);
const FLAG = w(["lats", "obliques", "sideDelts"], ["frontDelts", "forearms", "core"]);
const ONE_PULL = w(["lats", "biceps", "forearms"], ["rearDelts", "traps", "obliques", "core"]);
const ONE_PUSH = w(["chest", "triceps", "frontDelts", "obliques"], ["core", "serratus"]);
const PUSH_UP = w(["chest", "triceps", "frontDelts"], ["core", "serratus"]);
const DIP = w(["triceps", "chest", "frontDelts"], ["core", "forearms"]);
const SQUAT = w(["quads", "glutes"], ["hamstrings", "calves", "core"]);
const PISTOL = w(["quads", "glutes"], ["hipFlexors", "calves", "core", "hamstrings"]);

export const WORKED: Record<string, Worked> = {
  HS0: w(["frontDelts", "traps"], ["triceps", "serratus", "core"]),
  HS0b: w(["frontDelts", "core"], ["triceps", "serratus", "traps"]),
  HS1: w(["frontDelts", "core"], ["obliques", "triceps", "serratus", "traps"]),
  HS2b: w(["frontDelts", "obliques"], ["traps", "forearms", "core"]),
  HS2: HS_HOLD,
  HS3: w(["frontDelts", "traps", "forearms"], ["core", "glutes", "hipFlexors", "serratus"]),
  HS4: HS_HOLD, HS5: HS_HOLD, HS6: HS_HOLD,
  HS7: w(["frontDelts", "traps", "core", "hipFlexors"], ["forearms", "serratus", "sideDelts"]),
  PR1: w(["frontDelts", "core", "hipFlexors"], ["serratus", "triceps", "forearms"]),
  // Crow-type balances: the shoulders and triceps hold you up; the stomach keeps the knees tucked.
  PR2: w(["frontDelts", "triceps"], ["core", "serratus", "forearms", "hipFlexors"]),
  PR3: w(["core", "frontDelts"], ["hipFlexors", "serratus", "forearms"]),
  PR4: w(["frontDelts", "core", "traps"], ["triceps", "serratus", "hipFlexors"]),
  PR5: PRESS, PR6: PRESS,
  PR7: w(["frontDelts", "core", "hipFlexors", "serratus"], ["traps", "triceps", "forearms", "lowerBack"]),
  HSU0: w(["frontDelts", "triceps"], ["sideDelts", "traps", "core", "chest"]),
  HSU1: w(["frontDelts", "triceps"], ["sideDelts", "traps", "serratus", "core", "chest"]),
  HSU2: w(["frontDelts", "traps"], ["triceps", "serratus", "core"]),
  HSU3: HSPU, HSU4: HSPU, HSU4b: HSPU, HSU5: HSPU,
  HSU6: w(["frontDelts", "triceps"], ["sideDelts", "traps", "serratus", "core", "chest"]),
  HSU7: w(["frontDelts", "triceps", "core"], ["traps", "serratus", "forearms"]),
  HSU8: w(["frontDelts", "triceps", "core"], ["traps", "serratus", "forearms", "sideDelts"]),
  OA1: w(["frontDelts", "traps", "forearms"], ["core", "serratus", "hipFlexors"]),
  OA2: w(["frontDelts", "obliques", "forearms"], ["traps", "core", "sideDelts"]),
  OA3: w(["obliques", "frontDelts", "forearms"], ["traps", "core", "sideDelts"]),
  OA4: ONE_ARM, OA5: ONE_ARM, OA6: ONE_ARM, OA7: ONE_ARM, OA8: ONE_ARM, OA9: ONE_ARM, OA10: ONE_ARM, OA11: ONE_ARM,
  PL1: w(["frontDelts", "serratus", "core"], ["chest", "biceps", "forearms"]),
  PL2: w(["frontDelts", "chest", "triceps"], ["serratus", "core", "biceps"]),
  PL3: PLANCHE, PL4: PLANCHE, PL4b: PLANCHE_LONG, PL5: PLANCHE_LONG,
  PL6: w(["frontDelts", "serratus", "core", "glutes"], ["chest", "biceps", "forearms", "lowerBack"]),
  FL1: w(["lats", "traps"], ["forearms", "rearDelts"]),
  FL2: FRONT_LEVER, FL3: FRONT_LEVER, FL3b: FRONT_LEVER_LONG, FL4: FRONT_LEVER_LONG, FL5: FRONT_LEVER_LONG,
  FL6: w(["lats", "core", "rearDelts", "glutes"], ["traps", "triceps", "forearms"]),
  "FL-H": w(["lats", "rearDelts", "biceps"], ["core", "traps", "forearms"]),
  BL0: w(["lats", "core"], ["forearms", "biceps", "hipFlexors"]),
  BL0b: w(["lats", "core"], ["chest", "biceps", "forearms"]),
  BL1: w(["chest", "biceps", "frontDelts"], ["core", "lats", "forearms"]),
  BL2: BACK_LEVER, BL3: BACK_LEVER, BL4: BACK_LEVER, BL5: BACK_LEVER,
  BL6: w(["chest", "biceps", "frontDelts", "lowerBack"], ["glutes", "core", "forearms"]),
  MU1: DIP,
  MU2: w(["lats", "biceps", "traps"], ["rearDelts", "forearms", "core"]),
  MU3: w(["lats", "biceps"], ["forearms", "core", "traps", "rearDelts"]),
  MU4: w(["triceps", "chest", "frontDelts"], ["core", "forearms"]),
  MU5: w(["lats", "biceps", "traps"], ["rearDelts", "forearms", "core"]),
  MU6: w(["lats", "chest", "triceps"], ["forearms", "core", "frontDelts"]),
  MU7: MUSCLE_UP, MU8: MUSCLE_UP,
  CP0: w(["triceps", "lats"], ["traps", "core", "forearms"]),
  CP1b: L_SIT,
  CP1: w(["core", "hipFlexors"], ["triceps", "lats", "traps", "forearms"]),
  CP2: L_SIT,
  CP3: w(["hipFlexors", "core", "frontDelts"], ["lats", "triceps", "quads"]),
  CP4: w(["hipFlexors", "core"], ["triceps", "frontDelts", "lats"]),
  CP5: w(["hipFlexors", "core", "rearDelts"], ["triceps", "lats", "quads"]),
  CP6: w(["hipFlexors", "core", "rearDelts"], ["triceps", "lats", "quads"]),
  CP7: w(["rearDelts", "hipFlexors", "core", "triceps"], ["lats", "forearms", "quads"]),
  AB0: w(["frontDelts", "triceps"], ["serratus", "core", "forearms"]),
  AB4a: w(["core", "frontDelts", "forearms"], ["lowerBack", "triceps"]),
  AB1: w(["frontDelts", "triceps", "serratus"], ["core", "forearms", "hipFlexors"]),
  AB2: w(["frontDelts", "triceps", "serratus"], ["core", "forearms", "hipFlexors"]),
  AB3: w(["frontDelts", "core", "serratus", "traps"], ["triceps", "forearms"]),
  AB4: w(["core", "frontDelts", "forearms"], ["glutes", "lowerBack", "triceps"]),
  AB5: w(["core", "obliques", "frontDelts", "forearms"], ["glutes", "lowerBack", "triceps"]),
  HFL1: w(["obliques", "core"], ["sideDelts", "glutes"]),
  HFL2: w(["lats", "obliques"], ["forearms", "sideDelts", "core"]),
  HFL3: FLAG, HFL4: FLAG, HFL5: FLAG,
  HFL6: w(["lats", "obliques", "sideDelts"], ["frontDelts", "forearms", "core", "glutes"]),
  OAP1: PULL,
  OAP2: w(["lats", "biceps"], ["rearDelts", "traps", "forearms", "core"]),
  OAP3: ONE_PULL, OAP4: ONE_PULL, OAP5: ONE_PULL,
  OPU1: w(["chest", "triceps", "frontDelts"], ["core", "serratus"]),
  OPU0: ONE_PUSH, OPU2: ONE_PUSH, OPU2b: ONE_PUSH, OPU3: ONE_PUSH,
  PS1: w(["quads", "glutes"], ["hamstrings", "calves", "core"]),
  PU1: PUSH_UP, PU2: PUSH_UP, PU3: PUSH_UP, PU4: PUSH_UP, PU5: PUSH_UP, PU6: PUSH_UP,
  PU7: w(["triceps", "chest"], ["frontDelts", "core", "serratus"]),
  PB1: w(["lats", "traps"], ["biceps", "rearDelts", "forearms"]),
  PB2: w(["lats", "traps", "rearDelts"], ["biceps", "forearms", "core"]),
  PB3: w(["forearms", "lats"], ["traps", "core"]),
  PB4: PULL, PB5: PULL, PB6: PULL, PB7: PULL,
  DP1: w(["triceps", "chest"], ["frontDelts", "forearms"]),
  DP2: w(["triceps", "lats"], ["chest", "traps", "core"]),
  DP3: DIP, DP4: DIP, DP5: DIP,
  SQ1: SQUAT, SQ2: SQUAT, SQ3: SQUAT, SQ4: SQUAT,
  CO1: w(["core"], ["obliques", "frontDelts", "glutes"]),
  CO2: w(["core"], ["obliques", "frontDelts", "glutes", "quads"]),
  CO3: w(["core"], ["obliques", "hipFlexors"]),
  CO4: w(["core", "hipFlexors"], ["obliques", "quads"]),
  PS2: PISTOL, PS3: PISTOL, PS4: PISTOL, PS5: PISTOL,
};
