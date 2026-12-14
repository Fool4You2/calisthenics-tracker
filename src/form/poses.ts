// Key poses, equipment and muscles for every move, keyed by step id.
// See skeleton.ts for the angle convention (0 up, 90 right, 180 down, 270 left; chest faces angle + 90).
import type { Muscle } from "./muscles";
import type { Pose, Vec } from "./skeleton";

export type Prop =
  | { kind: "floor" }
  | { kind: "wall"; x: number; room: "left" | "right" } // room: the side the person is on
  | { kind: "wallBehind"; x1: number; x2: number; top: number }
  | { kind: "bar"; x: number; y: number }
  | { kind: "barFront"; x1: number; x2: number; y: number }
  | { kind: "parallettes"; x: number }
  | { kind: "box"; x: number; w: number; h: number }
  | { kind: "mats"; x: number; w: number; n: number }
  | { kind: "pole"; x: number }
  | { kind: "rings"; x: number; y: number }
  | { kind: "towel"; x: number; y1: number; y2: number }
  | { kind: "weight" };

export interface Frame {
  p: Pose;
  /** Seconds to move here from the previous frame. */
  move?: number;
  /** Seconds to stay here. */
  hold?: number;
  /** How hard this position is, 0 (resting) to 1 (all-out). Drives the face. Default: first of several frames 0.25, the rest 1. */
  e?: number;
}

export interface FormAnim {
  frames: Frame[];
  props: Prop[];
  muscles: Muscle[];
  /** "front": seen from the front (flags, one-arm work). Default side view. */
  view?: "side" | "front";
  /** Degrees to turn the camera when a flat side view would hide something (legs wide apart, an arm out sideways). */
  turn?: number;
  /** Degrees to raise the camera and look down, for wide legs on a body lying flat. */
  tilt?: number;
  /** One plain sentence on what the turned view shows. */
  note?: string;
}

// ---------- shared numbers ----------
const W = -4.5; // wrist height with the hand flat on the floor
const PAR: Vec = [0, -20]; // wrist on parallettes at x = 0
const BAR_Y = -200;
const GRIP: Vec = [0, BAR_Y + 5]; // wrist hanging from the bar
const FLOOR: Prop = { kind: "floor" };
const BAR: Prop = { kind: "bar", x: 0, y: BAR_Y };

// ---------- builders ----------
/** Handstand on the floor, hands at x = 0, belly facing left, fingers pointing right (toward the back). */
const hs = (o: Partial<Pose> = {}): Pose => ({ anchor: "wrist", at: [0, W], torso: 180, head: 180, arm: [180, 180], hand: 90, leg: [0, 0], ...o });
/** Handstand placed by the shoulder, arms reaching to the floor (for push-ups and lowering). Elbows point toward the belly. */
const hsAt = (shoulder: Vec, o: Partial<Pose> = {}): Pose => ({ anchor: "shoulder", at: shoulder, torso: 180, head: 180, arm: [180, 180], armTo: [0, W], hand: 90, elbows: "front", leg: [0, 0], ...o });
/** Planche family: hands on the floor, chest facing down, head to the right. */
const pl = (o: Partial<Pose> = {}): Pose => ({ anchor: "wrist", at: [0, W], torso: 90, head: 100, arm: [210, 210], hand: 270, leg: [270, 270], ...o });
/** Hanging from the bar. */
const hang = (o: Partial<Pose> = {}): Pose => ({ anchor: "shoulder", at: [0, BAR_Y + 5 + 57], torso: 0, head: 0, arm: [0, 0], armTo: GRIP, hand: 10, leg: [182, 182], foot: 185, ...o });
/** Front lever family: under the bar, face up, head to the left. */
const fl = (o: Partial<Pose> = {}): Pose => ({ anchor: "wrist", at: GRIP, torso: 270, head: 275, arm: [40, 40], hand: 20, leg: [90, 90], ...o });
/** Back lever family: under the bar, face down, head to the right. */
const bl = (o: Partial<Pose> = {}): Pose => ({ anchor: "wrist", at: GRIP, torso: 90, head: 95, arm: [320, 320], hand: 340, leg: [270, 270], ...o });
/** Sitting up on parallettes. */
const sit = (o: Partial<Pose> = {}): Pose => ({ anchor: "wrist", at: PAR, torso: 3, head: 12, arm: [180, 180], hand: 90, leg: [90, 90], ...o });
/** Standing, ankle at x = 0. */
const stand = (o: Partial<Pose> = {}): Pose => ({ anchor: "ankle", at: [0, -6], torso: 0, head: 0, arm: [180, 180], leg: [180, 180], foot: 90, ...o });

const hold = (p: Pose, seconds = 2.5): Frame[] => [{ p, hold: seconds }];
/** Hips-high pike: hands on the floor, shoulders leaning past the fingers, feet close in on tiptoe. The start of every press. */
const PIKE: Pose = { anchor: "wrist", at: [0, W], torso: 140, head: 155, arm: [210, 210], hand: 90, leg: [180, 180], legTo: [-30, -10], foot: 210 };
/** Crouch with knees on the elbows (crow, frogger). Head to the right. */
const CROW_DOWN: Pose = { anchor: "wrist", at: [0, W], torso: 120, head: 105, arm: [200, 160], hand: 90, leg: [140, 190], foot: 120 };
const CROW_UP: Pose = { ...CROW_DOWN, torso: 124, head: 108, arm: [202, 162], leg: [140, 285], foot: 300 };
const CRANE: Pose = { anchor: "wrist", at: [0, W], torso: 125, head: 110, arm: [196, 196], hand: 90, leg: [135, 280], foot: 290 };

// Common sequences
const pullUp = (top: Partial<Pose> = {}): Frame[] => [
  { p: hang(), hold: 0.6 },
  { p: hang({ at: [-6, BAR_Y + 12], torso: 352, head: 0, leg: [192, 192], foot: 195, ...top }), move: 1.1, hold: 0.5 },
];
const hspu = (bottomShoulderY: number, props: Prop[], o: Partial<Pose> = {}, slow = 1.3): FormAnim => ({
  frames: [
    { p: hsAt([0, W - 57], { torso: 184, leg: [6, 6], foot: 6, ...o }), hold: 0.6 },
    { p: hsAt([6, bottomShoulderY], { torso: 182, head: 172, leg: [2, 2], foot: 2, ...o }), move: slow, hold: 0.3 },
  ],
  props,
  muscles: ["shoulders", "triceps", "core"],
});

const flRaise = (lever: Pose): Frame[] => [
  { p: fl({ torso: 0, head: 0, arm: [0, 0], hand: 10, leg: [182, 182] }), hold: 0.5 },
  { p: lever, move: 1.3, hold: 2.4 },
];
const blLower = (lever: Pose): Frame[] => [
  { p: bl({ torso: 180, head: 180, arm: [0, 0], hand: 0, leg: [0, 0] }), hold: 0.5 },
  { p: lever, move: 1.5, hold: 2.4 },
];
const lsitLift = (top: Pose, feetX = 70): Frame[] => [
  { p: { ...top, legTo: [feetX, -6], leg2To: [feetX, -6], foot: 90, foot2: 90 }, hold: 0.5 },
  { p: top, move: 0.9, hold: 2.4 },
];

// Front-view helpers (one-arm handstand, flags, archer pull-ups)
const hsFront = (shoulder: Vec, o: Partial<Pose> = {}): Pose => ({
  anchor: "shoulder", at: shoulder, torso: 180, head: 180, arm: [180, 180], arm2: [180, 180],
  armTo: [-7, W], arm2To: [7, W], hand: 270, hand2: 90, leg: [328, 328], leg2: [32, 32], ...o,
});
/** One-arm handstand on the left hand: hips shifted over it, free arm on the right. */
const oneArm = (o: Partial<Pose> = {}): Pose => hsFront([0, W - 56], { torso: 172, head: 175, ...o });

// Push-up family (side view, head right)
const pushTop: Vec = [0, -60.5];
const pushBottom: Vec = [8, -25];
const push = (shoulder: Vec, torso: number, o: Partial<Pose> = {}): Pose => ({
  anchor: "shoulder", at: shoulder, torso, head: torso + 5, arm: [180, 180], armTo: [0, W], hand: 90,
  leg: [270, 270], legTo: [-126, -9], foot: 150, ...o,
});

export const FORM: Record<string, FormAnim> = {
  // ---------------- Handstand ----------------
  HS1: {
    frames: hold({ anchor: "wrist", at: [0, W], torso: 100, head: 110, arm: [180, 180], hand: 90, leg: [280, 280], foot: 0 }),
    props: [FLOOR, { kind: "wall", x: -142, room: "right" }],
    muscles: ["shoulders", "core", "triceps"],
  },
  HS2: {
    frames: hold(hs({ torso: 176, arm: [176, 176], leg: [356, 356], foot: 356 })),
    props: [FLOOR, { kind: "wall", x: -21, room: "right" }],
    muscles: ["shoulders", "triceps", "core", "forearms"],
  },
  HS3: {
    frames: [
      { p: hs({ torso: 160, head: 170, arm: [178, 178], leg: [335, 335], leg2: [232, 232] }), hold: 0.4 },
      { p: hs({ torso: 178, leg: [5, 5], foot: 5 }), move: 0.8, hold: 1.4 },
    ],
    props: [FLOOR, { kind: "wall", x: 20, room: "left" }],
    muscles: ["shoulders", "core", "glutes"],
  },
  HS4: {
    frames: [
      { p: hs({ leg: [22, 22], leg2: [338, 338] }), hold: 0.6 },
      { p: hs(), move: 0.9, hold: 2 },
    ],
    props: [FLOOR],
    muscles: ["shoulders", "triceps", "core", "forearms"],
  },
  HS5: { frames: hold(hs(), 3), props: [FLOOR], muscles: ["shoulders", "triceps", "core", "forearms"] },
  HS6: { frames: hold(hs(), 3), props: [FLOOR], muscles: ["shoulders", "triceps", "core", "forearms"] },
  HS7: {
    frames: [
      { p: hs(), hold: 1 },
      { p: hs({ torso: 186, leg: [272, 25], foot: 25 }), move: 1.2, hold: 1 },
      { p: hs({ spread: { leg: 40 } }), move: 1.2, hold: 1 },
    ],
    props: [FLOOR],
    muscles: ["shoulders", "core", "hipFlexors", "forearms"],
    turn: 45,
    tilt: 10,
    note: "Turned so you can see the legs: tucked, then straight, then wide.",
  },

  // ---------------- Press to handstand ----------------
  PR1: {
    frames: hold(PIKE),
    props: [FLOOR],
    muscles: ["shoulders", "core", "triceps"],
  },
  PR2: {
    frames: [
      { p: CROW_DOWN, hold: 0.6 },
      { p: CROW_UP, move: 1.6, hold: 1.2 },
    ],
    props: [FLOOR],
    muscles: ["shoulders", "triceps", "core", "forearms"],
  },
  PR3: {
    frames: [
      { p: PIKE, hold: 0.5 },
      { p: { anchor: "wrist", at: [0, W], torso: 150, head: 160, arm: [215, 215], hand: 90, leg: [255, 255], foot: 255, spread: { leg: 38 } }, move: 1.4, hold: 1 },
    ],
    props: [FLOOR],
    muscles: ["core", "hipFlexors", "shoulders"],
    turn: 55,
    tilt: 12,
    note: "Turned so you can see how wide the legs go.",
  },
  PR4: {
    frames: [
      { p: { anchor: "wrist", at: [0, W], torso: 140, head: 155, arm: [190, 190], hand: 90, leg: [180, 180], legTo: [-45, -16], foot: 200 }, hold: 0.5 },
      { p: hs({ torso: 184, leg: [6, 6], foot: 6 }), move: 1.4, hold: 0.8 },
      { p: { anchor: "wrist", at: [0, W], torso: 140, head: 155, arm: [190, 190], hand: 90, leg: [180, 180], legTo: [-45, -16], foot: 200 }, move: 2.6, hold: 0.4 },
    ],
    props: [FLOOR, { kind: "wall", x: 22, room: "left" }],
    muscles: ["shoulders", "core", "hipFlexors", "triceps"],
  },
  PR5: {
    frames: [
      { p: PIKE, hold: 0.4 },
      { p: hs({ torso: 178, arm: [196, 196], leg: [280, 280], spread: { leg: 45 } }), move: 0.5, hold: 0.3 },
      { p: hs({ spread: { leg: 40 } }), move: 0.7, hold: 0.8 },
      { p: hs({ torso: 172, arm: [192, 192], leg: [245, 245], spread: { leg: 45 } }), move: 2.2, hold: 0.3 },
    ],
    props: [FLOOR],
    muscles: ["shoulders", "core", "hipFlexors", "triceps"],
    turn: 55,
    tilt: 12,
    note: "Turned so you can see how wide the legs go.",
  },
  PR6: {
    frames: [
      { p: PIKE, hold: 0.5 },
      { p: hs({ torso: 186, head: 186, arm: [200, 200], leg: [268, 268], spread: { leg: 48 } }), move: 2, hold: 0.4 },
      { p: hs({ spread: { leg: 40 } }), move: 2, hold: 1.2 },
    ],
    props: [FLOOR],
    muscles: ["shoulders", "core", "hipFlexors", "triceps"],
    turn: 55,
    tilt: 12,
    note: "Turned so you can see how wide the legs go.",
  },
  PR7: {
    frames: [
      { p: PIKE, hold: 0.5 },
      { p: hs({ torso: 190, head: 190, arm: [204, 204], leg: [258, 258], foot: 258 }), move: 2.2, hold: 0.4 },
      { p: hs(), move: 2.2, hold: 1.2 },
    ],
    props: [FLOOR],
    muscles: ["shoulders", "core", "hipFlexors", "triceps"],
  },
  // ---------------- Handstand push-up ----------------
  HSU1: {
    frames: [
      { p: { anchor: "shoulder", at: [-4, -61], torso: 160, head: 165, arm: [180, 180], armTo: [0, W], hand: 90, elbows: "front", leg: [270, 270], legTo: [-86, -52], foot: 250 }, hold: 0.5 },
      { p: { anchor: "shoulder", at: [10, -28], torso: 165, head: 172, arm: [180, 180], armTo: [0, W], hand: 90, elbows: "front", leg: [270, 270], legTo: [-86, -52], foot: 250 }, move: 1.2, hold: 0.3 },
    ],
    props: [FLOOR, { kind: "box", x: -112, w: 52, h: 46 }],
    muscles: ["shoulders", "triceps", "core"],
  },
  HSU2: {
    frames: hold(hs({ torso: 184, leg: [6, 6], foot: 6 }), 3),
    props: [FLOOR, { kind: "wall", x: 16, room: "left" }],
    muscles: ["shoulders", "triceps", "core", "forearms"],
  },
  HSU3: {
    ...hspu(-38, [FLOOR, { kind: "wall", x: 20, room: "left" }, { kind: "mats", x: -4, w: 22, n: 2 }], {}, 3.5),
  },
  HSU4: hspu(-48, [FLOOR, { kind: "wall", x: 20, room: "left" }, { kind: "mats", x: -4, w: 22, n: 4 }]),
  HSU5: hspu(-28, [FLOOR, { kind: "wall", x: 20, room: "left" }]),
  HSU6: {
    frames: [
      { p: hsAt([0, -19 - 57], { armTo: PAR, torso: 184, leg: [6, 6], foot: 6 }), hold: 0.6 },
      { p: hsAt([6, -28], { armTo: PAR, torso: 182, head: 172, leg: [2, 2], foot: 2 }), move: 1.6, hold: 0.3 },
    ],
    props: [FLOOR, { kind: "wall", x: 20, room: "left" }, { kind: "parallettes", x: 0 }],
    muscles: ["shoulders", "triceps", "core"],
  },
  HSU7: {
    frames: [
      { p: hsAt([0, W - 57]), hold: 0.8 },
      { p: hsAt([14, -28], { torso: 182, head: 172 }), move: 2.6, hold: 0.8 },
    ],
    props: [FLOOR],
    muscles: ["shoulders", "triceps", "core"],
  },
  HSU8: hspu(-28, [FLOOR], { leg: [0, 0], foot: 0 }),

  // ---------------- One-arm handstand (front view) ----------------
  OA1: { frames: hold(hsFront([0, W - 57])), props: [FLOOR, { kind: "wallBehind", x1: -70, x2: 70, top: -230 }], muscles: ["shoulders", "triceps", "core", "forearms"], view: "front" },
  OA2: {
    frames: [
      { p: hsFront([0, W - 57]), hold: 0.4 },
      { p: hsFront([-8, W - 56], { torso: 176 }), move: 1.2, hold: 0.6 },
      { p: hsFront([0, W - 57]), move: 1.2, hold: 0.2 },
      { p: hsFront([8, W - 56], { torso: 184 }), move: 1.2, hold: 0.6 },
    ],
    props: [FLOOR], muscles: ["shoulders", "obliques", "forearms"], view: "front",
  },
  OA3: {
    frames: [
      { p: hsFront([-7, W - 56], { torso: 176 }), hold: 0.5 },
      { p: hsFront([-7, W - 56], { torso: 166, leg: [300, 300], leg2: [26, 26] }), move: 1.3, hold: 0.8 },
    ],
    props: [FLOOR], muscles: ["obliques", "shoulders", "core"], view: "front",
  },
  OA4: { frames: [{ p: hsFront([0, W - 57]), hold: 0.4 }, { p: oneArm({ arm2To: [36, -7], hand2: 180 }), move: 1.2, hold: 2 }], props: [FLOOR], muscles: ["shoulders", "obliques", "forearms"], view: "front" },
  OA5: { frames: [{ p: hsFront([0, W - 57]), hold: 0.4 }, { p: oneArm({ arm2To: [37, -8], hand2: 180 }), move: 1.2, hold: 2 }], props: [FLOOR], muscles: ["shoulders", "obliques", "forearms"], view: "front" },
  OA6: { frames: [{ p: hsFront([0, W - 57]), hold: 0.4 }, { p: oneArm({ arm2To: [38, -9], hand2: 180 }), move: 1.2, hold: 2 }], props: [FLOOR], muscles: ["shoulders", "obliques", "forearms"], view: "front" },
  OA7: { frames: [{ p: hsFront([0, W - 57]), hold: 0.4 }, { p: oneArm({ arm2To: [39, -10], hand2: 180 }), move: 1.2, hold: 2 }], props: [FLOOR], muscles: ["shoulders", "obliques", "forearms"], view: "front" },
  OA8: { frames: [{ p: oneArm({ arm2To: [39, -10], hand2: 180 }), hold: 0.6 }, { p: oneArm({ arm2To: [40, -24], hand2: 180 }), move: 0.8, hold: 1.5 }], props: [FLOOR], muscles: ["shoulders", "obliques", "forearms", "core"], view: "front" },
  OA9: { frames: [{ p: oneArm({ arm2To: [40, -24], hand2: 180 }), hold: 0.6 }, { p: oneArm({ arm2: [100, 100], arm2To: undefined, hand2: 100 }), move: 1.2, hold: 1.6 }], props: [FLOOR], muscles: ["shoulders", "obliques", "forearms", "core"], view: "front" },
  OA10: { frames: hold(oneArm({ arm2: [110, 110], arm2To: undefined, hand2: 110, leg: [318, 318], leg2: [42, 42] }), 3), props: [FLOOR], muscles: ["shoulders", "obliques", "forearms", "core"], view: "front" },
  OA11: {
    frames: [
      { p: oneArm({ arm2: [110, 110], arm2To: undefined, hand2: 110, leg: [354, 354], leg2: [6, 6] }), hold: 1.5 },
      { p: hsFront([0, W - 57], { leg: [354, 354], leg2: [6, 6] }), move: 0.8, hold: 0.3 },
      { p: hsFront([0, W - 56], { torso: 188, arm: [260, 260], armTo: undefined, hand: 260, leg: [354, 354], leg2: [6, 6] }), move: 0.8, hold: 1.5 },
      { p: hsFront([0, W - 57], { leg: [354, 354], leg2: [6, 6] }), move: 0.8, hold: 0.3 },
    ],
    props: [FLOOR], muscles: ["shoulders", "obliques", "forearms", "core"], view: "front",
  },

  // ---------------- Planche ----------------
  PL1: {
    frames: [
      { p: push([0, -61.5], 67, { hand: 270, legTo: [-124, -10], foot: 160 }), hold: 0.4 },
      { p: push([18, -57], 72, { hand: 270, legTo: [-112, -15], foot: 200 }), move: 1.2, hold: 2 },
    ],
    props: [FLOOR],
    muscles: ["shoulders", "chest", "core", "forearms"],
  },
  PL2: {
    frames: [
      { p: push([18, -57], 72, { hand: 270, legTo: [-112, -15], foot: 200 }), hold: 0.4 },
      { p: push([24, -26], 85, { hand: 270, legTo: [-112, -15], foot: 200 }), move: 1.3, hold: 0.3 },
    ],
    props: [FLOOR],
    muscles: ["chest", "triceps", "shoulders", "core"],
  },
  PL3: {
    frames: [
      { p: pl({ torso: 100, head: 100, arm: [200, 200], leg: [150, 240], foot: 120 }), hold: 0.5 },
      { p: pl({ torso: 100, head: 104, arm: [204, 204], leg: [140, 285], foot: 290 }), move: 0.9, hold: 2 },
    ],
    props: [FLOOR],
    muscles: ["shoulders", "chest", "core", "forearms"],
  },
  PL4: { frames: hold(pl({ arm: [210, 210], leg: [215, 300], foot: 290 })), props: [FLOOR], muscles: ["shoulders", "chest", "core", "lowerBack", "forearms"] },
  PL4b: { frames: hold(pl({ arm: [214, 214], leg: [270, 270], leg2: [215, 300], foot2: 290 })), props: [FLOOR], muscles: ["shoulders", "chest", "core", "glutes"] },
  PL5: { frames: hold(pl({ arm: [217, 217], leg: [270, 270], spread: { leg: 38 } })), props: [FLOOR], muscles: ["shoulders", "chest", "core", "glutes", "forearms"], turn: 35, tilt: 30, note: "Seen from above and to the side, so you can see how wide the legs go." },
  PL6: { frames: hold(pl({ arm: [222, 222], leg: [270, 270] })), props: [FLOOR], muscles: ["shoulders", "chest", "core", "glutes", "lowerBack", "forearms"] },

  // ---------------- Front lever ----------------
  FL1: {
    frames: [
      { p: hang({ head: 5 }), hold: 0.6 },
      { p: hang({ at: [-2, BAR_Y + 5 + 57], torso: 354, head: 356, leg: [178, 178], foot: 180 }), move: 0.6, hold: 0.8 },
    ],
    props: [BAR],
    muscles: ["back", "forearms", "core"],
  },
  FL2: { frames: flRaise(fl({ leg: [325, 100] })), props: [BAR], muscles: ["back", "core", "biceps", "forearms"] },
  FL3: { frames: flRaise(fl({ leg: [10, 95] })), props: [BAR], muscles: ["back", "core", "biceps", "forearms"] },
  FL3b: { frames: flRaise(fl({ leg: [80, 175] })), props: [BAR], muscles: ["back", "core", "hipFlexors"] },
  FL4: { frames: flRaise(fl({ leg: [90, 90], leg2: [10, 95] })), props: [BAR], muscles: ["back", "core", "hipFlexors", "forearms"] },
  FL5: { frames: flRaise(fl({ leg: [90, 90], spread: { leg: 38 } })), props: [BAR], muscles: ["back", "core", "glutes", "forearms"], turn: 35, tilt: 30, note: "Seen from above and to the side, so you can see how wide the legs go." },
  FL6: { frames: flRaise(fl({ leg: [90, 90] })), props: [BAR], muscles: ["back", "core", "glutes", "forearms"] },
  "FL-H": {
    frames: [
      { p: { anchor: "shoulder", at: [-36.6, -151.3], torso: 270, head: 275, arm: [40, 40], armTo: GRIP, hand: 20, leg: [325, 100] }, hold: 0.4 },
      { p: { anchor: "shoulder", at: [-14, -176], torso: 270, head: 275, arm: [40, 40], armTo: GRIP, hand: 20, leg: [325, 100] }, move: 0.9, hold: 0.4 },
    ],
    props: [BAR],
    muscles: ["back", "biceps", "core"],
  },

  // ---------------- Back lever ----------------
  BL1: {
    frames: [
      { p: hang(), hold: 0.5 },
      { p: hang({ torso: 180, head: 185, leg: [300, 120], foot: 120 }), move: 1.4, hold: 0.4 },
      { p: hang({ torso: 30, head: 40, arm: [330, 330], hand: 330, leg: [205, 205], foot: 210 }), move: 1.4, hold: 1.6 },
    ],
    props: [BAR],
    muscles: ["chest", "shoulders", "biceps"],
  },
  BL2: { frames: blLower(bl({ leg: [135, 255] })), props: [BAR], muscles: ["chest", "biceps", "shoulders", "core"] },
  BL3: { frames: blLower(bl({ leg: [180, 272] })), props: [BAR], muscles: ["chest", "biceps", "shoulders", "lowerBack"] },
  BL4: { frames: blLower(bl({ leg: [270, 270], leg2: [180, 272] })), props: [BAR], muscles: ["chest", "biceps", "shoulders", "lowerBack", "glutes"] },
  BL5: { frames: blLower(bl({ leg: [270, 270], spread: { leg: 38 } })), props: [BAR], muscles: ["chest", "biceps", "shoulders", "lowerBack", "glutes"], turn: 35, tilt: 30, note: "Seen from above and to the side, so you can see how wide the legs go." },
  BL6: { frames: blLower(bl()), props: [BAR], muscles: ["chest", "biceps", "shoulders", "lowerBack", "glutes"] },

  // ---------------- Muscle-up ----------------
  MU1: { frames: pullUp(), props: [BAR], muscles: ["back", "biceps", "forearms"] },
  MU2: { frames: pullUp({ at: [-8, BAR_Y + 2], torso: 338, head: 350, leg: [198, 198] }), props: [BAR], muscles: ["back", "biceps", "forearms"] },
  MU3: { frames: pullUp(), props: [BAR, { kind: "weight" }], muscles: ["back", "biceps", "forearms", "core"] },
  MU4: {
    frames: [
      { p: { anchor: "shoulder", at: [-3, BAR_Y - 57], torso: 8, head: 15, arm: [180, 180], armTo: [0, BAR_Y - 6], hand: 90, leg: [172, 188], foot: 190 }, hold: 0.5 },
      { p: { anchor: "shoulder", at: [-14, BAR_Y - 24], torso: 32, head: 45, arm: [180, 180], armTo: [0, BAR_Y - 6], hand: 90, leg: [158, 182], foot: 185 }, move: 1.1, hold: 0.3 },
    ],
    props: [BAR],
    muscles: ["triceps", "chest", "shoulders"],
  },
  MU5: {
    frames: [
      { p: hang(), hold: 0.7 },
      { p: hang({ at: [-12, BAR_Y + 14], torso: 342, head: 350, leg: [200, 200], foot: 205 }), move: 0.45, hold: 0.3 },
    ],
    props: [BAR],
    muscles: ["back", "biceps", "forearms"],
  },
  MU6: {
    frames: [
      { p: hang({ at: [-12, BAR_Y + 14], torso: 342, head: 350, leg: [200, 200], foot: 205 }), hold: 0.4 },
      { p: hang({ at: [6, BAR_Y - 12], torso: 35, head: 50, armTo: [0, BAR_Y - 5], hand: 80, leg: [165, 175], foot: 180 }), move: 0.7, hold: 0.4 },
      { p: hang({ at: [-3, BAR_Y - 57], torso: 8, head: 15, armTo: [0, BAR_Y - 6], hand: 90, leg: [172, 188], foot: 190 }), move: 0.8, hold: 0.8 },
    ],
    props: [BAR],
    muscles: ["back", "triceps", "chest", "biceps"],
  },
  MU7: {
    frames: [
      { p: hang(), hold: 0.5 },
      { p: hang({ at: [-12, BAR_Y + 14], torso: 342, head: 350, leg: [200, 200], foot: 205 }), move: 0.5, hold: 0.1 },
      { p: hang({ at: [6, BAR_Y - 12], torso: 35, head: 50, armTo: [0, BAR_Y - 5], hand: 80, leg: [165, 175], foot: 180 }), move: 0.45, hold: 0.1 },
      { p: hang({ at: [-3, BAR_Y - 57], torso: 8, head: 15, armTo: [0, BAR_Y - 6], hand: 90, leg: [172, 188], foot: 190 }), move: 0.6, hold: 1 },
    ],
    props: [BAR],
    muscles: ["back", "biceps", "triceps", "chest"],
  },
  MU8: {
    frames: [
      { p: hang({ armTo: [0, BAR_Y + 8] }), hold: 0.5 },
      { p: hang({ at: [-10, BAR_Y + 14], torso: 345, head: 352, armTo: [0, BAR_Y + 8], leg: [198, 198], foot: 200 }), move: 0.6, hold: 0.1 },
      { p: hang({ at: [4, BAR_Y - 12], torso: 30, head: 45, armTo: [0, BAR_Y + 2], hand: 60, leg: [165, 175], foot: 180 }), move: 0.6, hold: 0.1 },
      { p: hang({ at: [-2, BAR_Y - 50], torso: 6, head: 12, armTo: [0, BAR_Y + 2], hand: 90, leg: [174, 186], foot: 190 }), move: 0.7, hold: 1 },
    ],
    props: [{ kind: "rings", x: 0, y: BAR_Y + 4 }],
    muscles: ["back", "biceps", "triceps", "chest"],
  },

  // ---------------- Compression ----------------
  CP1: { frames: lsitLift(sit({ leg: [30, 150], foot: 130 }), 38), props: [FLOOR, { kind: "parallettes", x: 0 }], muscles: ["core", "hipFlexors", "triceps", "shoulders"] },
  CP2: { frames: lsitLift(sit(), 82), props: [FLOOR, { kind: "parallettes", x: 0 }], muscles: ["core", "hipFlexors", "quads", "triceps"] },
  CP3: { frames: lsitLift(sit({ torso: 342, head: 352, arm: [172, 172], leg: [86, 86] }), 86), props: [FLOOR, { kind: "parallettes", x: 0 }], muscles: ["core", "hipFlexors", "shoulders", "triceps"] },
  CP4: { frames: lsitLift(sit({ torso: 328, head: 340, arm: [166, 166], leg: [22, 150], foot: 150 }), 50), props: [FLOOR, { kind: "parallettes", x: 0 }], muscles: ["core", "hipFlexors", "shoulders", "triceps"] },
  CP5: { frames: lsitLift(sit({ torso: 324, head: 336, arm: [164, 164], leg: [30, 30], leg2: [22, 150], foot2: 150 }), 70), props: [FLOOR, { kind: "parallettes", x: 0 }], muscles: ["core", "hipFlexors", "hamstrings", "shoulders"] },
  CP6: { frames: lsitLift(sit({ torso: 318, head: 330, arm: [160, 160], leg: [28, 28] }), 80), props: [FLOOR, { kind: "parallettes", x: 0 }], muscles: ["core", "hipFlexors", "hamstrings", "shoulders", "triceps"] },
  CP7: { frames: hold(sit({ torso: 292, head: 300, arm: [150, 150], hand: 270, leg: [65, 65] })), props: [FLOOR, { kind: "parallettes", x: 0 }], muscles: ["core", "hipFlexors", "shoulders", "back"] },

  // ---------------- Arm balances ----------------
  AB1: {
    frames: [
      { p: CROW_DOWN, hold: 0.5 },
      { p: CROW_UP, move: 1, hold: 2 },
    ],
    props: [FLOOR],
    muscles: ["shoulders", "triceps", "core", "forearms"],
  },
  AB2: {
    frames: [
      { p: CROW_DOWN, hold: 0.5 },
      { p: CRANE, move: 1.2, hold: 2 },
    ],
    props: [FLOOR],
    muscles: ["shoulders", "triceps", "core", "forearms"],
  },
  AB3: {
    frames: [
      { p: CRANE, hold: 0.8 },
      { p: hs({ torso: 186, leg: [272, 25], foot: 25 }), move: 1.8, hold: 1 },
    ],
    props: [FLOOR, { kind: "wall", x: 20, room: "left" }],
    muscles: ["shoulders", "triceps", "core"],
  },
  AB4: {
    frames: [
      { p: { anchor: "wrist", at: [0, W], torso: 90, head: 95, arm: [250, 180], hand: 270, leg: [270, 270], legTo: [-100, -9], leg2To: [-100, -9], foot: 150, foot2: 150 }, hold: 0.4 },
      { p: { anchor: "wrist", at: [0, W], torso: 90, head: 95, arm: [250, 180], hand: 270, leg: [270, 270] }, move: 1, hold: 2.2 },
    ],
    props: [FLOOR],
    muscles: ["core", "forearms", "lowerBack", "shoulders"],
  },
  AB5: {
    frames: hold({ anchor: "wrist", at: [0, W], torso: 88, head: 95, arm: [250, 180], arm2: [60, 80], hand: 270, hand2: 80, leg: [270, 270] }),
    props: [FLOOR],
    muscles: ["core", "forearms", "obliques", "shoulders"],
  },

  // ---------------- Human flag (front view) ----------------
  HFL1: {
    frames: hold({ anchor: "elbow", at: [0, -6], torso: 77, head: 80, arm: [180, 90], hand: 90, arm2: [10, 10], leg: [257, 257], foot: 215 }),
    props: [FLOOR],
    muscles: ["obliques", "core", "shoulders"],
    view: "front",
  },
  HFL2: {
    frames: hold({ anchor: "shoulder", at: [28, -150], torso: 0, head: 0, arm: [180, 180], armTo: [0, -115], arm2: [0, 0], arm2To: [0, -205], hand: 270, hand2: 270, leg: [180, 180], foot: 180 }),
    props: [{ kind: "pole", x: 0 }],
    muscles: ["obliques", "back", "shoulders"],
    view: "front",
  },
  HFL3: { frames: hold(flag({ leg: [40, 150], leg2: [40, 150] })), props: [{ kind: "pole", x: 0 }], muscles: ["obliques", "back", "shoulders", "core"], view: "front" },
  HFL4: { frames: hold(flag({ leg: [90, 90], leg2: [40, 150] })), props: [{ kind: "pole", x: 0 }], muscles: ["obliques", "back", "shoulders", "core"], view: "front" },
  HFL5: { frames: hold(flag({ leg: [72, 72], leg2: [108, 108] })), props: [{ kind: "pole", x: 0 }], muscles: ["obliques", "back", "shoulders", "core"], view: "front" },
  HFL6: { frames: hold(flag({ leg: [90, 90] })), props: [{ kind: "pole", x: 0 }], muscles: ["obliques", "back", "shoulders", "core", "glutes"], view: "front" },

  // ---------------- One-arm pull-up ----------------
  OAP1: { frames: pullUp(), props: [BAR], muscles: ["back", "biceps", "forearms", "core"] },
  OAP2: {
    frames: [
      { p: archer([0, -143], [-30, BAR_Y + 5], [30, BAR_Y + 5]), hold: 0.6 },
      { p: archer([-24, -188], [-30, BAR_Y + 5], [32, BAR_Y + 5]), move: 1.2, hold: 0.5 },
    ],
    props: [{ kind: "barFront", x1: -70, x2: 70, y: BAR_Y }],
    muscles: ["back", "biceps", "forearms"],
    view: "front",
  },
  OAP3: {
    frames: [
      { p: archer([-6, -143], [-12, BAR_Y + 5], [28, -150]), hold: 0.6 },
      { p: archer([-14, -188], [-12, BAR_Y + 5], [26, -160]), move: 1.3, hold: 0.5 },
    ],
    props: [{ kind: "barFront", x1: -70, x2: 70, y: BAR_Y }, { kind: "towel", x: 26, y1: BAR_Y, y2: -140 }],
    muscles: ["back", "biceps", "forearms", "core"],
    view: "front",
  },
  OAP4: {
    frames: [
      { p: oneArmHang([-8, -188]), hold: 0.6 },
      { p: oneArmHang([-4, -143]), move: 3, hold: 0.6 },
    ],
    props: [{ kind: "barFront", x1: -70, x2: 70, y: BAR_Y }],
    muscles: ["back", "biceps", "forearms", "core"],
    view: "front",
  },
  OAP5: {
    frames: [
      { p: oneArmHang([-4, -143]), hold: 0.6 },
      { p: oneArmHang([-8, -188]), move: 1.6, hold: 0.6 },
    ],
    props: [{ kind: "barFront", x1: -70, x2: 70, y: BAR_Y }],
    muscles: ["back", "biceps", "forearms", "core"],
    view: "front",
  },

  // ---------------- One-arm push-up ----------------
  OPU1: {
    frames: [
      { p: push(pushTop, 67, { arm2: [180, 180], hand2: 90, spread: { arm2: 20 } }), hold: 0.4 },
      { p: push(pushBottom, 82, { arm2: [180, 180], hand2: 90, spread: { arm2: 69 } }), move: 1.2, hold: 0.3 },
    ],
    props: [FLOOR],
    muscles: ["chest", "triceps", "core", "shoulders"],
    turn: 25,
    tilt: 50,
    note: "Turned so you can see the other arm reaching out to the side.",
  },
  OPU2: {
    frames: [
      { p: { anchor: "shoulder", at: [-4, -96], torso: 49, head: 54, arm: [180, 180], armTo: [6, -44.5], hand: 90, arm2: [230, 70], hand2: 70, leg: [240, 240], legTo: [-105, -9], leg2To: [-108, -10], foot: 150, foot2: 150 }, hold: 0.4 },
      { p: { anchor: "shoulder", at: [14, -70], torso: 62, head: 66, arm: [180, 180], armTo: [6, -44.5], hand: 90, arm2: [230, 70], hand2: 70, leg: [240, 240], legTo: [-105, -9], leg2To: [-108, -10], foot: 150, foot2: 150 }, move: 1.3, hold: 0.3 },
    ],
    props: [FLOOR, { kind: "box", x: -14, w: 40, h: 40 }],
    muscles: ["chest", "triceps", "obliques", "core"],
  },
  OPU3: {
    frames: [
      { p: push(pushTop, 67, { arm2: [230, 70], hand2: 70, leg2To: [-122, -10] }), hold: 0.4 },
      { p: push(pushBottom, 82, { arm2: [230, 70], hand2: 70, leg2To: [-122, -10] }), move: 1.5, hold: 0.3 },
    ],
    props: [FLOOR],
    muscles: ["chest", "triceps", "obliques", "core", "shoulders"],
  },

  // ---------------- Pistol squat ----------------
  PS1: {
    frames: [
      { p: stand(), hold: 0.5 },
      { p: stand({ torso: 30, head: 15, arm: [85, 85], leg: [96, 210], foot: 90 }), move: 1.4, hold: 0.8 },
    ],
    props: [FLOOR],
    muscles: ["quads", "glutes", "core"],
  },
  PS2: {
    frames: [
      { p: stand({ arm: [85, 85], leg2: [100, 100], foot2: 85 }), hold: 0.5 },
      { p: stand({ torso: 26, head: 12, arm: [80, 80], leg: [106, 198], foot: 90, leg2: [82, 82], foot2: 75 }), move: 1.8, hold: 0.4 },
    ],
    props: [FLOOR, { kind: "box", x: -72, w: 46, h: 46 }],
    muscles: ["quads", "glutes", "core", "calves"],
  },
  PS3: {
    frames: [
      { p: stand({ armTo: [46, -118], hand: 90, leg2: [100, 100], foot2: 85 }), hold: 0.5 },
      { p: stand({ torso: 28, head: 14, armTo: [46, -76], hand: 90, leg: [84, 212], foot: 90, leg2: [86, 86], foot2: 75 }), move: 1.8, hold: 0.4 },
    ],
    props: [FLOOR, { kind: "pole", x: 52 }],
    muscles: ["quads", "glutes", "core", "calves"],
  },
  PS4: {
    frames: [
      { p: stand({ arm: [85, 85], leg2: [100, 100], foot2: 85 }), hold: 0.5 },
      { p: stand({ torso: 30, head: 14, arm: [75, 75], leg: [84, 212], foot: 90, leg2: [86, 86], foot2: 75 }), move: 3, hold: 0.3 },
      { p: stand({ torso: 30, head: 14, arm: [75, 75], leg: [84, 212], foot: 90, leg2To: [6, -6], foot2: 90 }), move: 0.4, hold: 0.3 },
      { p: stand(), move: 1, hold: 0.4 },
    ],
    props: [FLOOR],
    muscles: ["quads", "glutes", "core", "calves"],
  },
  PS5: {
    frames: [
      { p: stand({ arm: [85, 85], leg2: [100, 100], foot2: 85 }), hold: 0.5 },
      { p: stand({ torso: 30, head: 14, arm: [75, 75], leg: [84, 212], foot: 90, leg2: [86, 86], foot2: 75 }), move: 1.8, hold: 0.3 },
    ],
    props: [FLOOR],
    muscles: ["quads", "glutes", "core", "calves"],
  },
};

// Function declarations are hoisted, so FORM above can use them.
/** Horizontal human flag: pole at x = 0, body out to the right, head by the pole. */
function flag(o: Partial<Pose>): Pose {
  return { anchor: "shoulder", at: [36, -150], torso: 270, head: 270, arm: [0, 0], armTo: [0, -210], arm2: [180, 180], arm2To: [0, -92], hand: 270, hand2: 270, leg: [90, 90], ...o };
}
/** Front view, hanging with two hands at different places (archer and towel pull-ups). */
function archer(shoulder: Vec, left: Vec, right: Vec): Pose {
  return { anchor: "shoulder", at: shoulder, torso: 0, head: 0, arm: [0, 0], armTo: right, arm2: [0, 0], arm2To: left, hand: 0, hand2: 0, leg: [182, 182], leg2: [178, 178] };
}
/** Front view, hanging from one hand, the other arm by the side. */
function oneArmHang(shoulder: Vec): Pose {
  return { anchor: "shoulder", at: shoulder, torso: 0, head: 0, arm: [170, 170], hand: 170, arm2: [0, 0], arm2To: [-4, BAR_Y + 5], hand2: 0, leg: [182, 182], leg2: [178, 178] };
}
