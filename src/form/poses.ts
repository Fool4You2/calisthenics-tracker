// Key poses, equipment and muscles for every move, keyed by step id.
// See skeleton.ts for the angle convention (0 up, 90 right, 180 down, 270 left; chest faces angle + 90).
import { settleFrames } from "./balance";
import { WORKED, type Muscle } from "./muscles";
import { resolve, type Pose, type Vec } from "./skeleton";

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
  /** Main muscles: doing most of the work. */
  muscles: Muscle[];
  /** Helping muscles: holding things steady or chipping in. */
  help: Muscle[];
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
// Heights that rest the 3D body's hands and feet on the floor rather than sinking into it.
const W = -6.2; // wrist height with the hand flat on the floor
const ANKLE = -8.8; // ankle height with the foot flat on the floor
const TOES = -13.6; // ankle height up on the toes, foot sloping down to the floor
const PAR: Vec = [0, -20]; // wrist on parallettes at x = 0
const BAR_Y = -200;
const GRIP: Vec = [0, BAR_Y + 5]; // wrist hanging from the bar
const FLOOR: Prop = { kind: "floor" };
const BAR: Prop = { kind: "bar", x: 0, y: BAR_Y };

/** Shoulders shrugged up to the ears: right for anything straight-arm overhead. */
const SHRUG = { up: 1 };

// ---------- builders ----------
/** Handstand on the floor, hands at x = 0, belly facing left, fingers pointing right (toward the back). */
const hs = (o: Partial<Pose> = {}): Pose => ({ anchor: "wrist", at: [0, W], torso: 180, head: 180, arm: [180, 180], hand: 90, leg: [0, 0], bend: -3, scap: SHRUG, ...o });
/** Handstand placed by the shoulder, arms reaching to the floor (for push-ups and lowering). */
const hsAt = (shoulder: Vec, o: Partial<Pose> = {}): Pose => ({ anchor: "shoulder", at: shoulder, torso: 180, head: 180, arm: [180, 180], armTo: [0, W], hand: 90, leg: [0, 0], scap: SHRUG, ...o });
/** Planche family: hands on parallettes, chest facing down, head to the right. */
const pl = (o: Partial<Pose> = {}): Pose => ({ anchor: "wrist", at: PAR, torso: 90, head: 100, arm: [210, 210], hand: 90, leg: [270, 270], bend: -6, scap: { pro: 1, up: -0.3 }, ...o });
const PARS: Prop = { kind: "parallettes", x: 0 };
/** Leaning forward on parallettes, up on the toes: the planche lean, and the top of a pseudo planche push-up. */
const LEAN: Pose = { anchor: "shoulder", at: [18, -77.8], torso: 63.5, head: 72, arm: [180, 180], armTo: PAR, hand: 90, leg: [270, 270], legTo: [-104, -17.6], foot: 205, scap: { pro: 1, up: -0.3 } };
/** Where the shoulders are when straight arms hold the body: `hand` is the wrist's height, `up` the shrug (-1 to 1). */
const under = (hand: number, up: number): Vec => [0, hand + 56.7 + 4.5 * up];
const above = (hand: number, up: number): Vec => [-3, hand - 56.6 + 4.5 * up];
/** Hanging from the bar. */
const hang = (o: Partial<Pose> = {}): Pose => ({ anchor: "shoulder", at: under(GRIP[1], o.scap?.up ?? 0.7), torso: 0, head: 0, arm: [0, 0], armTo: GRIP, hand: 10, leg: [182, 182], foot: 185, scap: { up: 0.7 }, ...o });
/** Front lever family: under the bar, face up, head to the left. */
const fl = (o: Partial<Pose> = {}): Pose => ({ anchor: "wrist", at: GRIP, torso: 270, head: 275, arm: [40, 40], hand: 20, leg: [90, 90], bend: -4, scap: { pro: -0.6, up: -1 }, ...o });
/** Back lever family: under the bar, face down, head to the right. */
const bl = (o: Partial<Pose> = {}): Pose => ({ anchor: "wrist", at: GRIP, torso: 90, head: 95, arm: [320, 320], hand: 340, leg: [270, 270], scap: { pro: 0.4, up: -0.6 }, ...o });
/** Sitting up on parallettes. */
const sit = (o: Partial<Pose> = {}): Pose => ({ anchor: "wrist", at: PAR, torso: 3, head: 12, arm: [180, 180], hand: 90, leg: [90, 90], bend: -14, scap: { pro: 0.4, up: -1 }, ...o });
/** Standing, ankle at x = 0. */
const stand = (o: Partial<Pose> = {}): Pose => ({ anchor: "ankle", at: [0, ANKLE], torso: 0, head: 0, arm: [180, 180], leg: [180, 180], foot: 90, ...o });

/** Knees pulled up to the chest, pointing at the camera from the front. */
const TUCK_BOTH = { leg: 108, shin: -27 };
const hold = (p: Pose, seconds = 2.5): Frame[] => [{ p, hold: seconds }];
/** Hips-high pike: hands on the floor, shoulders leaning past the fingers, feet close in on tiptoe. The start of every press. */
const PIKE: Pose = { anchor: "wrist", at: [0, W], torso: 136, head: 156, arm: [210, 210], hand: 90, leg: [180, 180], legTo: [-29, -17], foot: 210, bend: -10, scap: { pro: 0.7, up: 0.6 } };
/** Crouch with knees on the elbows (crow, frogger). Head to the right. */
const CROW_DOWN: Pose = { anchor: "wrist", at: [0, W], torso: 120, head: 105, arm: [200, 160], hand: 90, leg: [140, 190], foot: 120, bend: -16, scap: { pro: 1 } };
const CROW_UP: Pose = { ...CROW_DOWN, torso: 124, head: 108, arm: [202, 162], leg: [140, 285], foot: 300 };
const CRANE: Pose = { anchor: "wrist", at: [0, W], torso: 125, head: 110, arm: [196, 196], hand: 90, leg: [135, 280], foot: 290, bend: -16, scap: { pro: 1 } };

// Common sequences
const BLADES_DOWN = { pro: -0.6, up: -0.9 };
/** Chin over the bar: the shoulders just behind and below it, the elbows pointing down in front. */
const PULL_TOP: Partial<Pose> = { at: [-20, BAR_Y + 9], torso: 344, head: 346, leg: [194, 194], foot: 197, scap: BLADES_DOWN };
const ONE_ARM_VIEW = { turn: -48, tilt: 6, note: "Seen partly from the front, so you can see the working arm and the free one." };
/** Upper chest to the bar, leaning back, elbows down by the ribs. */
const PULL_HIGH: Partial<Pose> = { at: [-22, BAR_Y - 5], torso: 337, head: 346, leg: [201, 201], foot: 205, scap: BLADES_DOWN };
const pullUp = (top = PULL_TOP): Frame[] => [
  { p: hang(), hold: 0.6 },
  { p: hang(top), move: 1.1, hold: 0.5 },
];
/** Muscle-up: chest over the bar at the bottom of the dip, then arms straight on top. */
const MU_OVER: Partial<Pose> = { at: [4, BAR_Y - 27], torso: 35, head: 50, armTo: [0, BAR_Y - 5], hand: 80, leg: [165, 175], foot: 180, scap: { up: 0 } };
const MU_TOP: Partial<Pose> = { at: above(BAR_Y - 6, -1), torso: 8, head: 15, armTo: [0, BAR_Y - 6], hand: 90, leg: [172, 188], foot: 190, scap: { up: -1 } };
/** The 3D head comes this far below the shoulder joint when upside down: the bottom of a push-up from the head just touching. */
const HEAD_DROP = 35.2;
/** Chest-to-wall handstand: belly facing the wall, toes on it. The way up is a walk, and so is the way down. */
const WALL_HOLD: Drawn = {
  frames: hold(hs({ torso: 176, arm: [176, 176], leg: [356, 356], foot: 356 })),
  props: [FLOOR, { kind: "wall", x: -21, room: "right" }],
};
/** Wall handstand push-ups: facing the wall like the hold, hands a little further out, head coming down past the fingertips. */
const HS_WALL: Prop = { kind: "wall", x: -32, room: "right" };
const hspu = (floorY: number, props: Prop[], o: Partial<Pose> = {}, slow = 1.3, hands: Vec = [0, W]): Drawn => ({
  frames: [
    { p: hsAt([0, hands[1] - 61.3], { armTo: hands, torso: 171, leg: [351, 351], foot: 351, ...o }), hold: 0.6 },
    // The toes slide down the wall; the head comes down in front of the hands, away from it.
    { p: hsAt([23, floorY - HEAD_DROP], { armTo: hands, torso: 162, head: 172, leg: [342, 342], foot: 342, scap: { up: 0.3 }, ...o }), move: slow, hold: 0.3 },
  ],
  props,
});

/** With the hands on parallettes: back to the wall, heels resting on it, as raised hands can't walk in or out. */
const BACK_WALL = 40.5;
const hspuRaised = (): Drawn => ({
  frames: [
    { p: hsAt([0, PAR[1] - 61.3], { armTo: PAR, torso: 192, leg: [15.5, 15.5], foot: 17 }), hold: 0.6 },
    // The heels slide down the wall; the head comes down just in front of it.
    { p: hsAt([23, -HEAD_DROP], { armTo: PAR, torso: 181, head: 176, leg: [6.3, 6.3], foot: 8, scap: { up: 0.3 } }), move: 1.6, hold: 0.3 },
  ],
  props: [FLOOR, { kind: "wall", x: BACK_WALL, room: "left" }, PARS],
});

const flRaise = (lever: Pose): Frame[] => [
  { p: fl({ torso: 0, head: 0, arm: [0, 0], hand: 10, leg: [182, 182] }), hold: 0.5 },
  { p: lever, move: 1.3, hold: 2.4 },
];
/** Upside down under the bar with the knees tucked. */
const SKIN_TUCK = hang({ at: [0, BAR_Y + 61], torso: 181, head: 186, leg: [300, 85], foot: 85, scap: { up: -0.3 } });
const blLower = (lever: Pose): Frame[] => [
  { p: bl({ torso: 180, head: 180, arm: [0, 0], hand: 0, leg: [0, 0] }), hold: 0.5 },
  { p: lever, move: 1.5, hold: 2.4 },
];
const lsitLift = (top: Pose, feetX = 70): Frame[] => [
  // Sitting with heels down and shoulders relaxed; pushing the shoulders down lifts the body.
  { p: { ...top, legTo: [feetX, ANKLE], leg2To: [feetX, ANKLE], foot: 90, foot2: 90, bend: -4, scap: { up: 0.5 } }, hold: 0.5 },
  { p: top, move: 0.9, hold: 2.4 },
];

// Front-view helpers (one-arm handstand, flags, archer pull-ups)
const hsFront = (shoulder: Vec, o: Partial<Pose> = {}): Pose => ({
  anchor: "shoulder", at: shoulder, torso: 180, head: 180, arm: [180, 180], arm2: [180, 180],
  armTo: [-10, W], arm2To: [10, W], hand: 270, hand2: 90, leg: [328, 328], leg2: [32, 32], scap: SHRUG, ...o,
});
/** Weight shifted onto the left hand: the one shoulder height and tilt that keep both arms straight. */
const SHIFT_L = hsFront([-7, W - 60.7], { torso: 177.4 });
const SHIFT_R = hsFront([7, W - 60.7], { torso: 182.6 });
/** One-arm handstand on the left hand: hips shifted over it, free arm on the right. */
const oneArm = (o: Partial<Pose> = {}): Pose => hsFront([-1, W - 65.5], { torso: 164, head: 172, ...o });

// Push-up family (side view, head right)
const pushTop: Vec = [0, -64.4];
const pushBottom: Vec = [8.7, -31];
const push = (shoulder: Vec, torso: number, o: Partial<Pose> = {}): Pose => ({
  anchor: "shoulder", at: shoulder, torso, head: torso + 5, arm: [180, 180], armTo: [0, W], hand: 90,
  leg: [270, 270], legTo: [-126, TOES], foot: 135, scap: { pro: 0.4 }, ...o,
});

/** Hands and feet down, hips high, arms in line with the back. */
const VEE: Pose = { anchor: "wrist", at: [0, W], torso: 130, head: 145, arm: [160, 160], hand: 90, leg: [200, 200], legTo: [-88, -18.5], foot: 200, scap: { up: 0.6 } };
/** The same, held up by either arm. */
const VEE_AT = resolve(VEE).body.shoulder;
const PUSH_UPS: Frame[] = [
  { p: push(pushTop, 67.5), hold: 0.4 },
  { p: push(pushBottom, 82.6), move: 1.2, hold: 0.3 },
];
/** Hip to shoulder plus a straight leg. */
const STRAIGHT = 136;
const RAD = Math.PI / 180;
/** Shoulder of a straight body leaning `lean` degrees forward from an ankle. */
const leaning = (ankle: Vec, lean: number): Vec => [ankle[0] + STRAIGHT * Math.sin(lean * RAD), ankle[1] - STRAIGHT * Math.cos(lean * RAD)];
/** Push-ups with the hands raised: the straight body pivots on the toes. */
const raisedPush = (handY: number, feetX: number, top: number, bottom: number): Frame[] =>
  [top, bottom].map((lean, i) => ({
    p: push(leaning([feetX, TOES], lean), lean, { armTo: [0, handY], legTo: [feetX, TOES] }),
    ...(i ? { move: 1.2, hold: 0.3 } : { hold: 0.4 }),
  }));
/** Leaning on a wall at x = 60 with the hands at chest height. */
const wallLean = (lean: number, o: Partial<Pose> = {}): Pose => ({
  anchor: "shoulder", at: leaning([-37, ANKLE], lean), torso: lean, head: lean, arm: [90, 90], armTo: [53.8, -132], hand: 0,
  leg: [180 + lean, 180 + lean], legTo: [-37, ANKLE], foot: 90, ...o,
});
/** One-arm push-up with the hand raised, feet wide, free hand on the back. */
const oneArmPush = (lean: number, handY: number): Pose => {
  const feet: Vec = [-117, TOES];
  const at = leaning(feet, lean);
  return push(at, lean, { armTo: [2, handY], arm2: [230, 70], arm2To: [at[0] - 41, at[1] + 6], legTo: feet, spread: { arm: -8, arm2: -15, leg: 12 } });
};
/** Holding a post and leaning back from it, body straight. */
const doorRow = (torso: number, leg: [number, number]): Pose => {
  const at = leaning([22, ANKLE], torso);
  return stand({ anchor: "shoulder", at, torso, head: torso, arm: [90, 90], armTo: [33, -122], hand: 90, leg, legTo: [22, ANKLE] });
};
const LOW_BAR = -95;
/** Under a low bar, face up, heels on the floor, body straight. */
const lowRow = (y: number): Pose => {
  const heel: Vec = [130, -7];
  const rise = Math.asin((heel[1] - y) / STRAIGHT) / RAD;
  return {
    anchor: "shoulder", at: [heel[0] - STRAIGHT * Math.cos(rise * RAD), y], torso: 270 + rise, head: 275 + rise, arm: [0, 0], armTo: [0, LOW_BAR + 5], hand: 10,
    leg: [90 + rise, 90 + rise], legTo: heel, foot: 20, scap: { pro: -0.4, up: -0.4 },
  };
};
/** Hands on a chair behind, legs out in front. */
const chairDip = (shoulder: Vec): Pose => ({
  anchor: "shoulder", at: shoulder, torso: 2, head: 5, arm: [180, 180], armTo: [-2, -52], hand: 90, leg: [80, 130], legTo: [74, ANKLE], foot: 50, scap: { up: -0.4 },
});
const DIPS: Frame[] = [
  { p: { anchor: "shoulder", at: above(BAR_Y - 6, -1), torso: 8, head: 15, arm: [180, 180], armTo: [0, BAR_Y - 6], hand: 90, leg: [172, 200], foot: 200, scap: { up: -1 } }, hold: 0.5 },
  { p: { anchor: "shoulder", at: [12, BAR_Y - 32], torso: 26, head: 32, arm: [180, 180], armTo: [0, BAR_Y - 6], hand: 90, leg: [165, 205], foot: 205 }, move: 1.1, hold: 0.3 },
];
const DIP_VIEW = { turn: 24, tilt: 8, note: "Shown on one bar. Two bars side by side, one for each hand, work the same way." };
/** One foot in front, one behind. */
const split = (hipY: number, back: Vec, foot2: number): Pose => ({
  anchor: "hip", at: [0, hipY], torso: 6, head: 6, arm: [180, 180], leg: [150, 180], legTo: [28, ANKLE], foot: 90, leg2: [200, 230], leg2To: back, foot2,
});
/** Face down on the forearms, head right. */
const FOREARMS: Pose = { anchor: "elbow", at: [0, -7.5], torso: 78, arm: [180, 90], hand: 90, leg: [258, 258], scap: { pro: 0.5 } };

/** A move as drawn; its muscles come from muscles.ts. */
type Drawn = Omit<FormAnim, "muscles" | "help">;

export const DRAWN: Record<string, Drawn> = {
  // ---------------- Handstand ----------------
  HS0: { frames: hold(VEE), props: [FLOOR] },
  HS0b: {
    frames: hold({ anchor: "wrist", at: [0, W], torso: 100, head: 110, arm: [180, 180], hand: 90, leg: [280, 280], foot: 180 }),
    props: [FLOOR, { kind: "wall", x: -142.7, room: "right" }],
  },
  HS1: {
    frames: [
      { p: VEE, hold: 0.5 },
      { p: { ...VEE, arm2: [195, 55], hand2: 45 }, move: 0.6, hold: 0.5 },
      { p: VEE, move: 0.6, hold: 0.3, e: 1 },
      { p: { ...VEE, anchor: "shoulder", at: VEE_AT, arm: [195, 55], hand: 45, arm2: [160, 160], arm2To: [0, W], hand2: 90 }, move: 0.6, hold: 0.5 },
    ],
    props: [FLOOR],
    turn: -35,
    tilt: 8,
    note: "Turned so you can see the hand tapping the opposite shoulder.",
  },
  HS2: WALL_HOLD,
  // Sideways, like a cartwheel: one hand stays down while the feet land one at a time.
  HS2b: {
    frames: [
      { p: hsFront([0, W - 61.1], { leg: [350, 350], leg2: [10, 10] }), hold: 0.6 },
      { p: hsFront([12, W - 58], { torso: 205, head: 196, arm: [240, 240], armTo: undefined, hand: 240, leg: [30, 30], leg2: [85, 85] }), move: 0.8, hold: 0.3 },
      { p: hsFront([20, -66], { torso: 236, head: 240, arm: [290, 290], armTo: undefined, hand: 290, leg: [80, 100], leg2: [120, 140] }), move: 0.8, hold: 0.3 },
    ],
    props: [FLOOR],
    view: "front",
  },
  HS3: {
    frames: [
      { p: hs({ torso: 160, head: 170, arm: [178, 178], leg: [335, 335], leg2: [232, 232] }), hold: 0.4 },
      { p: hs({ torso: 178, leg: [5, 5], foot: 5 }), move: 0.8, hold: 1.4 },
    ],
    props: [FLOOR, { kind: "wall", x: 20, room: "left" }],
  },
  HS4: {
    frames: [
      { p: hs({ leg: [22, 22], leg2: [338, 338] }), hold: 0.6 },
      { p: hs(), move: 0.9, hold: 2 },
    ],
    props: [FLOOR],
  },
  HS5: { frames: hold(hs(), 3), props: [FLOOR] },
  HS6: { frames: hold(hs(), 3), props: [FLOOR] },
  HS7: {
    frames: [
      { p: hs(), hold: 1 },
      { p: hs({ torso: 186, leg: [272, 25], foot: 25 }), move: 1.2, hold: 1 },
      { p: hs({ spread: { leg: 40 } }), move: 1.2, hold: 1 },
    ],
    props: [FLOOR],
    turn: 14,
    tilt: 10,
    note: "Turned so you can see the legs: tucked, then straight, then wide.",
  },

  // ---------------- Press to handstand ----------------
  PR1: {
    frames: hold(PIKE),
    props: [FLOOR],
  },
  PR2: {
    frames: [
      { p: CROW_DOWN, hold: 0.6 },
      { p: CROW_UP, move: 1.6, hold: 1.2 },
    ],
    props: [FLOOR],
    turn: -30,
    tilt: -6,
    note: "Seen from low down and a little turned, so you can see the stomach pulling the knees in.",
  },
  PR3: {
    frames: [
      { p: PIKE, hold: 0.5 },
      { p: { anchor: "wrist", at: [0, W], torso: 150, head: 160, arm: [215, 215], hand: 90, leg: [255, 255], foot: 255, spread: { leg: 38 } }, move: 1.4, hold: 1 },
    ],
    props: [FLOOR],
    turn: 6,
    tilt: 12,
    note: "Turned so you can see how wide the legs go.",
  },
  PR4: {
    frames: [
      { p: { anchor: "wrist", at: [0, W], torso: 140, head: 168, arm: [184, 184], hand: 90, leg: [180, 180], legTo: [-42, -17], foot: 200 }, hold: 0.5 },
      { p: hs({ torso: 184, leg: [6, 6], foot: 6 }), move: 1.4, hold: 0.8 },
      { p: { anchor: "wrist", at: [0, W], torso: 140, head: 168, arm: [184, 184], hand: 90, leg: [180, 180], legTo: [-42, -17], foot: 200 }, move: 2.6, hold: 0.4 },
    ],
    props: [FLOOR, { kind: "wall", x: 22, room: "left" }],
  },
  PR5: {
    frames: [
      { p: PIKE, hold: 0.4 },
      { p: hs({ torso: 178, arm: [196, 196], leg: [280, 280], spread: { leg: 45 } }), move: 0.5, hold: 0.3 },
      { p: hs({ spread: { leg: 40 } }), move: 0.7, hold: 0.8 },
      { p: hs({ torso: 172, arm: [192, 192], leg: [245, 245], spread: { leg: 45 } }), move: 2.2, hold: 0.3 },
    ],
    props: [FLOOR],
    turn: 14,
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
    turn: 14,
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
  },
  // ---------------- Handstand push-up ----------------
  HSU0: {
    frames: [
      { p: { anchor: "shoulder", at: [-6, -65.5], torso: 125, head: 150, arm: [180, 180], armTo: [0, W], hand: 90, leg: [200, 200], legTo: [-78, -18.5], foot: 200 }, hold: 0.5 },
      { p: { anchor: "shoulder", at: [14, -36], torso: 138, head: 168, arm: [180, 180], armTo: [0, W], hand: 90, leg: [200, 200], legTo: [-78, -18.5], foot: 200 }, move: 1.2, hold: 0.3 },
    ],
    props: [FLOOR],
  },
  HSU1: {
    frames: [
      { p: { anchor: "shoulder", at: [-4, -63], torso: 158.6, head: 165, arm: [180, 180], armTo: [0, W], hand: 90, leg: [270, 270], legTo: [-86, -52], foot: 250 }, hold: 0.5 },
      { p: { anchor: "shoulder", at: [16, -34.5], torso: 155.4, head: 170, arm: [180, 180], armTo: [0, W], hand: 90, leg: [270, 270], legTo: [-86, -52], foot: 250 }, move: 1.2, hold: 0.3 },
    ],
    props: [FLOOR, { kind: "box", x: -118, w: 52, h: 46 }],
  },
  HSU2: WALL_HOLD,
  HSU3: hspu(-10, [FLOOR, HS_WALL, { kind: "mats", x: 6, w: 30, n: 2 }], {}, 3.5),
  HSU4: hspu(-20, [FLOOR, HS_WALL, { kind: "mats", x: 6, w: 30, n: 4 }]),
  HSU5: hspu(0, [FLOOR, HS_WALL]),
  HSU4b: hspu(0, [FLOOR, HS_WALL], {}, 1.6),
  // Hands up on parallettes, so the head goes down past them to the floor.
  HSU6: hspuRaised(),
  HSU7: {
    frames: [
      { p: hsAt([0, W - 61.4]), hold: 0.8 },
      { p: hsAt([21, -HEAD_DROP], { torso: 184, head: 176 }), move: 2.6, hold: 0.8 },
    ],
    props: [FLOOR],
  },
  HSU8: {
    frames: [
      { p: hsAt([0, W - 61.4]), hold: 0.6 },
      { p: hsAt([21, -HEAD_DROP], { torso: 184, head: 176, scap: { up: 0.3 } }), move: 1.3, hold: 0.3 },
    ],
    props: [FLOOR],
  },

  // ---------------- One-arm handstand (front view) ----------------
  OA1: { frames: hold(hsFront([0, W - 61.1])), props: [FLOOR, { kind: "wallBehind", x1: -70, x2: 70, top: -230 }], view: "front" },
  OA2: {
    frames: [
      { p: hsFront([0, W - 61.1]), hold: 0.4 },
      { p: SHIFT_L, move: 1.2, hold: 0.6 },
      { p: hsFront([0, W - 61.1]), move: 1.2, hold: 0.2 },
      { p: SHIFT_R, move: 1.2, hold: 0.6 },
    ],
    props: [FLOOR], view: "front",
  },
  OA3: {
    frames: [
      { p: SHIFT_L, hold: 0.5 },
      // The hip drops by bending at the waist; the shoulders and arms stay where they are.
      { p: { ...SHIFT_L, torso: 175, bend: -2.4, leg: [300, 300], leg2: [26, 26] }, move: 1.3, hold: 0.8 },
    ],
    props: [FLOOR], view: "front",
  },
  OA4: { frames: [{ p: hsFront([0, W - 61.1]), hold: 0.4 }, { p: oneArm({ arm2To: [34, -15.5], hand2: 180 }), move: 1.2, hold: 2 }], props: [FLOOR], view: "front" },
  OA5: { frames: [{ p: hsFront([0, W - 61.1]), hold: 0.4 }, { p: oneArm({ arm2To: [34.5, -16], hand2: 180 }), move: 1.2, hold: 2 }], props: [FLOOR], view: "front" },
  OA6: { frames: [{ p: hsFront([0, W - 61.1]), hold: 0.4 }, { p: oneArm({ arm2To: [35, -16.5], hand2: 180 }), move: 1.2, hold: 2 }], props: [FLOOR], view: "front" },
  OA7: { frames: [{ p: hsFront([0, W - 61.1]), hold: 0.4 }, { p: oneArm({ arm2To: [35.5, -17], hand2: 180 }), move: 1.2, hold: 2 }], props: [FLOOR], view: "front" },
  OA8: { frames: [{ p: oneArm({ arm2To: [35.5, -17], hand2: 180 }), hold: 0.6 }, { p: oneArm({ arm2To: [41, -23], hand2: 180 }), move: 0.8, hold: 1.5 }], props: [FLOOR], view: "front" },
  OA9: { frames: [{ p: oneArm({ arm2To: [41, -23], hand2: 180 }), hold: 0.6 }, { p: oneArm({ arm2: [100, 100], arm2To: undefined, hand2: 100 }), move: 1.2, hold: 1.6 }], props: [FLOOR], view: "front" },
  OA10: { frames: hold(oneArm({ arm2: [110, 110], arm2To: undefined, hand2: 110, leg: [318, 318], leg2: [42, 42] }), 3), props: [FLOOR], view: "front" },
  OA11: {
    frames: [
      { p: oneArm({ arm2: [110, 110], arm2To: undefined, hand2: 110, leg: [354, 354], leg2: [6, 6] }), hold: 1.5 },
      { p: hsFront([0, W - 61.1], { leg: [354, 354], leg2: [6, 6] }), move: 0.8, hold: 0.3 },
      { p: hsFront([1, W - 65.5], { torso: 196, head: 188, arm: [260, 260], armTo: undefined, hand: 260, leg: [354, 354], leg2: [6, 6] }), move: 0.8, hold: 1.5 },
      { p: hsFront([0, W - 61.1], { leg: [354, 354], leg2: [6, 6] }), move: 0.8, hold: 0.3 },
    ],
    props: [FLOOR], view: "front",
  },

  // ---------------- Planche ----------------
  PL1: {
    frames: [
      { p: { ...LEAN, at: [0, -78.4], torso: 61.6, head: 68, legTo: [-119.4, TOES], foot: 140, scap: { pro: 0.4 } }, hold: 0.4 },
      { p: LEAN, move: 1.2, hold: 2 },
    ],
    props: [FLOOR, PARS],
  },
  PL2: {
    frames: [
      { p: LEAN, hold: 0.4 },
      { p: { ...LEAN, at: [30.4, -36], torso: 82.2, head: 88, scap: { pro: 0, up: -0.3 } }, move: 1.3, hold: 0.3 },
    ],
    props: [FLOOR, PARS],
  },
  PL3: {
    frames: [
      // Crouched with the feet on the floor under the hips, then leaning forward until they lift.
      { p: pl({ torso: 62, head: 80, arm: [180, 180], leg: [150, 240], legTo: [-30, TOES - 4], foot: 160, bend: -12, scap: { pro: 0.6 } }), hold: 0.5 },
      { p: pl({ torso: 100, head: 104, arm: [204, 204], leg: [140, 285], foot: 290, bend: -14 }), move: 0.9, hold: 2 },
    ],
    props: [FLOOR, PARS],
  },
  PL4: { frames: hold(pl({ arm: [210, 210], leg: [215, 300], foot: 290 })), props: [FLOOR, PARS] },
  PL4b: { frames: hold(pl({ arm: [214, 214], leg: [270, 270], leg2: [215, 300], foot2: 290 })), props: [FLOOR, PARS] },
  PL5: { frames: hold(pl({ arm: [217, 217], leg: [270, 270], spread: { leg: 38 } })), props: [FLOOR, PARS], turn: -58, tilt: 24, note: "Seen from above and to the side, so you can see how wide the legs go." },
  PL6: { frames: hold(pl({ arm: [222, 222], leg: [270, 270] })), props: [FLOOR, PARS] },

  // ---------------- Front lever ----------------
  FL1: {
    frames: [
      { p: hang({ head: 5 }), hold: 0.6 },
      { p: hang({ torso: 354, head: 356, leg: [178, 178], foot: 180, scap: { pro: -0.5, up: -1 }, bend: 6 }), move: 0.6, hold: 0.8 },
    ],
    props: [BAR],
  },
  FL2: { frames: flRaise(fl({ leg: [325, 100] })), props: [BAR] },
  FL3: { frames: flRaise(fl({ leg: [10, 95] })), props: [BAR] },
  FL3b: { frames: flRaise(fl({ leg: [80, 175] })), props: [BAR] },
  FL4: { frames: flRaise(fl({ leg: [90, 90], leg2: [10, 95] })), props: [BAR] },
  FL5: { frames: flRaise(fl({ leg: [90, 90], spread: { leg: 38 } })), props: [BAR], turn: -35, tilt: 10, note: "Turned so you can see how wide the legs go." },
  FL6: { frames: flRaise(fl({ leg: [90, 90] })), props: [BAR] },
  "FL-H": {
    frames: [
      { p: { anchor: "shoulder", at: [-36.6, -151.3], torso: 270, head: 275, arm: [40, 40], armTo: GRIP, hand: 20, leg: [325, 100] }, hold: 0.4 },
      { p: { anchor: "shoulder", at: [-14, -176], torso: 270, head: 275, arm: [40, 40], armTo: GRIP, hand: 20, leg: [325, 100] }, move: 0.9, hold: 0.4 },
    ],
    props: [BAR],
  },

  // ---------------- Back lever ----------------
  BL0: { frames: [{ p: hang(), hold: 0.5 }, { p: SKIN_TUCK, move: 1.4, hold: 2 }], props: [BAR] },
  // Over backwards into the tuck, through to the stretch behind, and back the way it came.
  BL0b: {
    frames: [
      { p: hang(), hold: 0.5 },
      { p: SKIN_TUCK, move: 1.4, hold: 0.4 },
      { p: hang({ at: [0, BAR_Y + 60.7], torso: 30, head: 40, arm: [330, 330], hand: 330, leg: [205, 205], foot: 210 }), move: 1.4, hold: 1.6 },
      { p: SKIN_TUCK, move: 1.4, hold: 0.3, e: 0.7 },
    ],
    props: [BAR],
  },
  BL1: {
    frames: [
      { p: hang(), hold: 0.5 },
      { p: SKIN_TUCK, move: 1.4, hold: 0.4 },
      { p: hang({ at: [0, BAR_Y + 60.7], torso: 30, head: 40, arm: [330, 330], hand: 330, leg: [205, 205], foot: 210 }), move: 1.4, hold: 2.6 },
      { p: SKIN_TUCK, move: 1.4, hold: 0.3, e: 0.7 },
    ],
    props: [BAR],
  },
  BL2: { frames: blLower(bl({ leg: [135, 255] })), props: [BAR] },
  BL3: { frames: blLower(bl({ leg: [180, 272] })), props: [BAR] },
  BL4: { frames: blLower(bl({ leg: [270, 270], leg2: [180, 272] })), props: [BAR] },
  BL5: { frames: blLower(bl({ leg: [270, 270], spread: { leg: 38 } })), props: [BAR], turn: 35, tilt: 30, note: "Seen from above and to the side, so you can see how wide the legs go." },
  BL6: { frames: blLower(bl()), props: [BAR] },

  // ---------------- Muscle-up ----------------
  MU1: { frames: DIPS, props: [BAR], ...DIP_VIEW },
  MU2: { frames: pullUp(PULL_HIGH), props: [BAR] },
  MU3: { frames: pullUp(), props: [BAR, { kind: "weight" }] },
  MU4: {
    frames: [
      { p: { anchor: "shoulder", at: above(BAR_Y - 6, -1), torso: 8, head: 15, arm: [180, 180], armTo: [0, BAR_Y - 6], hand: 90, leg: [172, 188], foot: 190, scap: { up: -1 } }, hold: 0.5 },
      { p: { anchor: "shoulder", at: [-14, BAR_Y - 24], torso: 32, head: 45, arm: [180, 180], armTo: [0, BAR_Y - 6], hand: 90, leg: [158, 182], foot: 185 }, move: 1.1, hold: 0.3 },
    ],
    props: [BAR],
  },
  MU5: {
    frames: [
      { p: hang(), hold: 0.7 },
      { p: hang(PULL_HIGH), move: 0.45, hold: 0.3 },
    ],
    props: [BAR],
  },
  MU6: {
    frames: [
      { p: hang(PULL_HIGH), hold: 0.4 },
      { p: hang(MU_OVER), move: 0.7, hold: 0.4 },
      { p: hang(MU_TOP), move: 0.8, hold: 0.8 },
      { p: hang(MU_OVER), move: 0.6, hold: 0.1, e: 0.6 },
    ],
    props: [BAR],
  },
  MU7: {
    frames: [
      { p: hang(), hold: 0.5 },
      { p: hang(PULL_HIGH), move: 0.5, hold: 0.1 },
      { p: hang(MU_OVER), move: 0.45, hold: 0.1 },
      { p: hang(MU_TOP), move: 0.6, hold: 1 },
      // Down the way it came up.
      { p: hang(MU_OVER), move: 0.5, hold: 0, e: 0.6 },
      { p: hang(PULL_HIGH), move: 0.45, hold: 0, e: 0.6 },
    ],
    props: [BAR],
  },
  MU8: {
    frames: [
      { p: hang({ at: under(BAR_Y + 8, 0.7), armTo: [0, BAR_Y + 8] }), hold: 0.5 },
      { p: hang({ ...PULL_HIGH, at: [-22, BAR_Y - 2], armTo: [0, BAR_Y + 8] }), move: 0.6, hold: 0.1 },
      { p: hang({ ...MU_OVER, at: [4, BAR_Y - 20], armTo: [0, BAR_Y + 2], hand: 60 }), move: 0.6, hold: 0.1 },
      { p: hang({ ...MU_TOP, at: above(BAR_Y + 2, -1), armTo: [0, BAR_Y + 2] }), move: 0.7, hold: 1 },
      { p: hang({ ...MU_OVER, at: [4, BAR_Y - 20], armTo: [0, BAR_Y + 2], hand: 60 }), move: 0.5, hold: 0, e: 0.6 },
      { p: hang({ ...PULL_HIGH, at: [-22, BAR_Y - 2], armTo: [0, BAR_Y + 8] }), move: 0.5, hold: 0, e: 0.6 },
    ],
    props: [{ kind: "rings", x: 0, y: BAR_Y + 4 }],
  },

  // ---------------- Compression ----------------
  CP0: {
    frames: [
      { p: sit({ at: [0, -20], torso: 356, head: 4, leg: [80, 110], legTo: [74, ANKLE], foot: 60, bend: -4, scap: { up: 0.8 } }), hold: 0.5 },
      { p: sit({ torso: 356, head: 4, leg: [80, 110], legTo: [74, ANKLE], foot: 60, bend: -4 }), move: 0.8, hold: 2.2 },
    ],
    props: [FLOOR, PARS],
  },
  CP1b: { frames: lsitLift(sit({ leg: [90, 90], leg2: [30, 150], foot2: 130 }), 60), props: [FLOOR, PARS], turn: -30, tilt: 6, note: "Turned a little so you can see one leg straight and the other tucked." },
  CP1: { frames: lsitLift(sit({ leg: [30, 150], foot: 130 }), 38), props: [FLOOR, { kind: "parallettes", x: 0 }] },
  CP2: { frames: lsitLift(sit(), 79), props: [FLOOR, { kind: "parallettes", x: 0 }], turn: -30, tilt: 6, note: "Turned a little so the stomach muscles show past the arm." },
  CP3: { frames: lsitLift(sit({ torso: 342, head: 352, arm: [172, 172], leg: [86, 86] }), 86), props: [FLOOR, { kind: "parallettes", x: 0 }] },
  CP4: { frames: lsitLift(sit({ torso: 328, head: 340, arm: [166, 166], leg: [26, 172], foot: 150 }), 50), props: [FLOOR, { kind: "parallettes", x: 0 }] },
  CP5: { frames: lsitLift(sit({ torso: 324, head: 336, arm: [164, 164], leg: [30, 30], leg2: [26, 172], foot2: 150 }), 70), props: [FLOOR, { kind: "parallettes", x: 0 }] },
  CP6: { frames: lsitLift(sit({ torso: 318, head: 330, arm: [160, 160], leg: [28, 28] }), 80), props: [FLOOR, { kind: "parallettes", x: 0 }] },
  CP7: { frames: hold(sit({ torso: 292, head: 300, arm: [150, 150], hand: 270, leg: [65, 65] })), props: [FLOOR, { kind: "parallettes", x: 0 }] },

  // ---------------- Arm balances ----------------
  AB0: {
    frames: hold({ ...CROW_DOWN, torso: 118 }),
    props: [FLOOR],
    turn: -30,
    tilt: -6,
    note: "Seen from low down and a little turned, so you can see the knees resting on the elbows.",
  },
  AB4a: {
    frames: hold({ anchor: "wrist", at: [0, W], torso: 90, head: 95, arm: [250, 180], hand: 270, leg: [270, 270], legTo: [-101.5, TOES], leg2To: [-101.5, TOES], foot: 135, foot2: 135 }),
    props: [FLOOR],
  },
  AB1: {
    frames: [
      { p: CROW_DOWN, hold: 0.5 },
      { p: CROW_UP, move: 1, hold: 2 },
    ],
    props: [FLOOR],
    turn: -30,
    tilt: -6,
    note: "Seen from low down and a little turned, so you can see the stomach pulling the knees in.",
  },
  AB2: {
    frames: [
      { p: CROW_DOWN, hold: 0.5 },
      { p: CRANE, move: 1.2, hold: 2 },
    ],
    props: [FLOOR],
    turn: -30,
    tilt: -6,
    note: "Seen from low down and a little turned, so you can see the stomach pulling the knees in.",
  },
  AB3: {
    frames: [
      { p: CRANE, hold: 0.8 },
      { p: hs({ torso: 186, leg: [272, 25], foot: 25 }), move: 1.8, hold: 1 },
    ],
    // The wall stands clear of the head, there to catch the feet if they go over.
    props: [FLOOR, { kind: "wall", x: 56, room: "left" }],
  },
  AB4: {
    frames: [
      { p: { anchor: "wrist", at: [0, W], torso: 90, head: 95, arm: [250, 180], hand: 270, leg: [270, 270], legTo: [-101.5, TOES], leg2To: [-101.5, TOES], foot: 135, foot2: 135 }, hold: 0.4 },
      { p: { anchor: "wrist", at: [0, W], torso: 90, head: 95, arm: [250, 180], hand: 270, leg: [270, 270] }, move: 1, hold: 2.2 },
    ],
    props: [FLOOR],
  },
  AB5: {
    frames: hold({ anchor: "wrist", at: [0, W], torso: 88, head: 95, arm: [250, 180], arm2: [76, 68], hand: 270, hand2: 68, leg: [270, 270] }),
    props: [FLOOR],
  },

  // ---------------- Human flag (front view) ----------------
  HFL1: {
    // Forearm flat on the floor, pointing at you, as in a real side plank.
    frames: hold({ anchor: "elbow", at: [0, -7.5], torso: 77, head: 80, arm: [180, 90], hand: 90, toward: { arm: 90, arm2: 0 }, arm2: [10, 10], leg: [257, 257], foot: 215 }),
    props: [FLOOR],
    view: "front",
  },
  // The lower arm comes round the front of the chest to push; the upper arm pulls.
  HFL2: {
    frames: hold({ anchor: "shoulder", at: [22, -150], torso: 0, head: 0, arm: [240, 240], toward: { upper: 35.5, upper2: 0, arm: -43.8, arm2: 0 }, arm2: [0, 0], arm2To: [0, -206], hand: 270, hand2: 270, leg: [180, 180], foot: 180 }),
    props: [{ kind: "pole", x: 0 }],
    view: "front",
  },
  HFL3: { frames: hold(flag({ leg: [90, 90], toward: TUCK_BOTH })), props: [{ kind: "pole", x: 0 }], view: "front" },
  HFL4: { frames: hold(flag({ leg: [90, 90], toward: { leg: 0, leg2: 108, shin: 0, shin2: -27 } })), props: [{ kind: "pole", x: 0 }], view: "front" },
  HFL5: { frames: hold(flag({ leg: [72, 72], leg2: [108, 108] })), props: [{ kind: "pole", x: 0 }], view: "front" },
  HFL6: { frames: hold(flag({ leg: [90, 90] })), props: [{ kind: "pole", x: 0 }], view: "front" },

  // ---------------- One-arm pull-up ----------------
  OAP1: { frames: pullUp(), props: [BAR] },
  OAP2: {
    frames: [
      { p: archer([-1, -153], [-55, BAR_Y + 5], [53, BAR_Y + 5]), hold: 0.6 },
      { p: archer([-19, -181], [-55, BAR_Y + 5], [53, BAR_Y + 5]), move: 1.2, hold: 0.5 },
    ],
    props: [{ kind: "barFront", x1: -70, x2: 70, y: BAR_Y }],
    view: "front",
  },
  // The other hand holds a towel lower down and helps less.
  OAP3: {
    frames: [
      { p: hang({ at: under(GRIP[1] - 1.5, 0.7), spread: { arm: -14, arm2: 0 }, arm2To: [8, -163], hand2: 0 }), hold: 0.6 },
      { p: hang({ ...PULL_TOP, spread: { arm: -14, arm2: 0 }, arm2To: [8, -163], hand2: 0 }), move: 1.3, hold: 0.5 },
    ],
    props: [BAR, { kind: "towel", x: 8, y1: BAR_Y, y2: -150 }],
    turn: -48,
    tilt: 6,
    note: "Seen partly from the front, so you can see one hand on the bar and the other on the towel.",
  },
  OAP4: {
    frames: [
      { p: oneArmHang(PULL_TOP), hold: 0.6 },
      { p: oneArmHang(), move: 3, hold: 0.6 },
    ],
    props: [BAR],
    ...ONE_ARM_VIEW,
  },
  OAP5: {
    frames: [
      { p: oneArmHang(), hold: 0.6 },
      { p: oneArmHang(PULL_TOP), move: 1.6, hold: 0.6 },
    ],
    props: [BAR],
    ...ONE_ARM_VIEW,
  },

  // ---------------- One-arm push-up ----------------
  OPU1: {
    frames: [
      { p: push(pushTop, 67.5, { arm2: [180, 180], hand2: 90, spread: { arm2: 20 } }), hold: 0.4 },
      { p: push(pushBottom, 82.6, { arm2: [180, 180], hand2: 90, spread: { arm2: 69 } }), move: 1.2, hold: 0.3 },
    ],
    props: [FLOOR],
    turn: 60,
    tilt: 28,
    note: "Seen from above, so you can see the other arm reaching out to the side.",
  },
  OPU0: {
    frames: [
      { p: wallLean(15, { arm2: [205, 65], hand2: 65, spread: { leg: 10 } }), hold: 0.4 },
      { p: wallLean(29, { arm2: [219, 79], hand2: 79, spread: { leg: 10 } }), move: 1.2, hold: 0.3 },
    ],
    props: [FLOOR, { kind: "wall", x: 60, room: "left" }],
    turn: 35,
    tilt: 8,
    note: "Turned so you can see the free hand behind the back.",
  },
  // The free hand rests on the lower back; the working hand sits under the chest and the feet go wide for balance.
  OPU2: {
    frames: [
      { p: { anchor: "shoulder", at: [-4, -100], torso: 49.9, head: 55, arm: [180, 180], armTo: [6, -44.5], hand: 90, arm2: [230, 70], arm2To: [-41.5, -83], leg: [240, 240], legTo: [-106.6, TOES], foot: 135, spread: { arm: -8, arm2: -15, leg: 12 } }, hold: 0.4 },
      { p: { anchor: "shoulder", at: [15, -70], torso: 65, head: 69, arm: [180, 180], armTo: [6, -44.5], hand: 90, arm2: [230, 70], arm2To: [-26.3, -63.6], leg: [240, 240], legTo: [-106.6, TOES], foot: 135, spread: { arm: -8, arm2: -15, leg: 12 } }, move: 1.3, hold: 0.3 },
    ],
    props: [FLOOR, { kind: "box", x: -14, w: 40, h: 40 }],
    turn: 30,
    tilt: 22,
    note: "Seen from above, so you can see the free hand on the back and the wide feet.",
  },
  OPU2b: {
    frames: [
      { p: oneArmPush(60, -26.2), hold: 0.4 },
      { p: oneArmPush(71, -26.2), move: 1.3, hold: 0.3 },
    ],
    props: [FLOOR, { kind: "box", x: -14, w: 44, h: 20 }],
    turn: 30,
    tilt: 22,
    note: "Seen from above, so you can see the free hand on the back and the wide feet.",
  },
  OPU3: {
    frames: [
      { p: push([0, -64], 67.9, { arm2: [230, 70], arm2To: [-41, -59.4], legTo: [-124.2, TOES], spread: { arm: -8, arm2: -15, leg: 12 } }), hold: 0.4 },
      { p: push([8, -35], 80.8, { arm2: [230, 70], arm2To: [-32.7, -40.7], legTo: [-124.2, TOES], spread: { arm: -8, arm2: -15, leg: 12 } }), move: 1.5, hold: 0.3 },
    ],
    props: [FLOOR],
    turn: 30,
    tilt: 22,
    note: "Seen from above, so you can see the free hand on the back and the wide feet.",
  },

  // ---------------- Pistol squat ----------------
  PS1: {
    frames: [
      { p: stand(), hold: 0.5 },
      { p: stand({ torso: 32, head: 14, arm: [80, 80], leg: [80, 214], foot: 90, bend: -8 }), move: 1.6, hold: 0.7 },
    ],
    props: [FLOOR],
  },
  PS2: {
    frames: [
      { p: stand({ arm: [85, 85], leg2: [100, 100], foot2: 85 }), hold: 0.5 },
      { p: stand({ torso: 26, head: 12, arm: [80, 80], leg: [106, 198], foot: 90, leg2: [82, 82], foot2: 75 }), move: 1.8, hold: 0.4 },
    ],
    props: [FLOOR, { kind: "box", x: -62, w: 48, h: 50 }],
  },
  PS3: {
    frames: [
      { p: stand({ armTo: [33, -118], arm2To: [33, -110], hand: 90, leg2: [100, 100], foot2: 85 }), hold: 0.5 },
      { p: stand({ torso: 28, head: 14, armTo: [33, -76], arm2To: [33, -66], hand: 90, leg: [84, 212], foot: 90, leg2: [86, 86], foot2: 75 }), move: 1.8, hold: 0.4 },
    ],
    props: [FLOOR, { kind: "pole", x: 39 }],
  },
  PS4: {
    frames: [
      { p: stand({ arm: [85, 85], leg2: [100, 100], foot2: 85 }), hold: 0.5 },
      { p: stand({ torso: 30, head: 14, arm: [75, 75], leg: [84, 212], foot: 90, leg2: [86, 86], foot2: 75, bend: -10 }), move: 3, hold: 0.3 },
      { p: stand({ torso: 30, head: 14, arm: [75, 75], leg: [84, 212], foot: 90, leg2To: [6, ANKLE], foot2: 90 }), move: 0.4, hold: 0.3 },
      { p: stand(), move: 1, hold: 0.4 },
    ],
    props: [FLOOR],
  },
  PS5: {
    frames: [
      { p: stand({ arm: [85, 85], leg2: [100, 100], foot2: 85 }), hold: 0.5 },
      { p: stand({ torso: 30, head: 14, arm: [75, 75], leg: [84, 212], foot: 90, leg2: [86, 86], foot2: 75, bend: -10 }), move: 1.8, hold: 0.3 },
    ],
    props: [FLOOR],
  },

  // ---------------- Push-up ----------------
  PU1: {
    frames: [
      { p: wallLean(15), hold: 0.4 },
      { p: wallLean(29), move: 1.2, hold: 0.3 },
    ],
    props: [FLOOR, { kind: "wall", x: 60, room: "left" }],
  },
  PU2: { frames: raisedPush(-66.2, -90, 36, 53), props: [FLOOR, { kind: "box", x: -9, w: 62, h: 60 }] },
  PU3: { frames: raisedPush(-31.2, -116, 56.2, 71), props: [FLOOR, { kind: "box", x: -11, w: 48, h: 25 }] },
  PU4: { frames: PUSH_UPS, props: [FLOOR] },
  PU5: { frames: PUSH_UPS, props: [FLOOR] },
  PU6: { frames: PUSH_UPS, props: [FLOOR] },
  PU7: {
    frames: [
      { p: push(pushTop, 67.5, { spread: { arm: -14 } }), hold: 0.4 },
      { p: push(pushBottom, 82.6, { spread: { arm: -14 } }), move: 1.2, hold: 0.3 },
    ],
    props: [FLOOR],
    turn: 50,
    tilt: 24,
    note: "Seen from above, so you can see how close together the hands are.",
  },

  // ---------------- Pull-up ----------------
  PB1: {
    frames: [
      { p: doorRow(342, [162, 162]), hold: 0.4 },
      { p: doorRow(353, [173, 173]), move: 1.1, hold: 0.4 },
    ],
    props: [FLOOR, { kind: "pole", x: 39 }],
  },
  PB2: {
    frames: [
      { p: lowRow(-37), hold: 0.4 },
      { p: lowRow(-70), move: 1.1, hold: 0.4 },
    ],
    props: [FLOOR, { kind: "bar", x: 0, y: LOW_BAR }],
  },
  PB3: { frames: hold(hang({ scap: { up: 0 } }), 3), props: [BAR] },
  PB4: {
    frames: [
      { p: hang(PULL_TOP), hold: 0.6, e: 1 },
      { p: hang(), move: 4, hold: 0.5, e: 0.4 },
    ],
    props: [BAR],
  },
  PB5: { frames: pullUp(), props: [BAR] },
  PB6: { frames: pullUp(), props: [BAR] },
  PB7: { frames: pullUp(), props: [BAR] },

  // ---------------- Dip ----------------
  DP1: {
    frames: [
      { p: chairDip([8, -104.5]), hold: 0.4 },
      { p: chairDip([14, -80]), move: 1.2, hold: 0.3 },
    ],
    props: [FLOOR, { kind: "box", x: -48, w: 50, h: 46 }],
  },
  DP2: { frames: hold(hang({ ...MU_TOP, torso: 2, head: 6 })), props: [BAR], ...DIP_VIEW },
  DP3: { frames: [{ p: DIPS[0].p, hold: 0.5, e: 0.6 }, { p: DIPS[1].p, move: 3.6, hold: 0.3 }], props: [BAR], ...DIP_VIEW },
  DP4: { frames: DIPS, props: [BAR], ...DIP_VIEW },
  DP5: { frames: DIPS, props: [BAR], ...DIP_VIEW },

  // ---------------- Squat ----------------
  SQ1: {
    frames: [
      { p: stand({ arm: [85, 85] }), hold: 0.5 },
      { p: stand({ torso: 26, head: 12, arm: [80, 80], leg: [106, 198], foot: 90 }), move: 1.5, hold: 0.5 },
    ],
    props: [FLOOR, { kind: "box", x: -62, w: 48, h: 50 }],
  },
  SQ2: {
    frames: [
      { p: stand(), hold: 0.5 },
      { p: stand({ torso: 30, head: 15, arm: [85, 85], leg: [98, 209], foot: 90 }), move: 1.4, hold: 0.7 },
    ],
    props: [FLOOR],
  },
  SQ3: {
    frames: [
      { p: split(-86, [-34, TOES], 135), hold: 0.4 },
      { p: split(-54, [-34, TOES], 135), move: 1.3, hold: 0.4 },
    ],
    props: [FLOOR],
  },
  SQ4: {
    frames: [
      { p: split(-84, [-52, -46], 262), hold: 0.4 },
      { p: split(-56, [-52, -46], 262), move: 1.4, hold: 0.4 },
    ],
    props: [FLOOR, { kind: "box", x: -84, w: 36, h: 38 }],
  },

  // ---------------- Core ----------------
  CO1: { frames: hold({ ...FOREARMS, torso: 69, head: 75, leg: [249, 272], foot: 272 }, 3), props: [FLOOR] },
  CO2: { frames: hold({ ...FOREARMS, torso: 78.4, head: 84, leg: [258.4, 258.4], foot: 135 }, 3), props: [FLOOR] },
  CO3: { frames: hold({ anchor: "hip", at: [0, -14], torso: 282, head: 305, arm: [82, 82], leg: [12, 100], foot: 95, bend: -16 }, 3), props: [FLOOR] },
  CO4: { frames: hold({ anchor: "hip", at: [0, -13], torso: 282, head: 298, arm: [302, 302], leg: [79, 79], bend: -14 }, 3), props: [FLOOR] },
};

// Function declarations are hoisted, so FORM above can use them.
/** Horizontal human flag: pole at x = 0, body out to the right, head by the pole. */
function flag(o: Partial<Pose>): Pose {
  return { anchor: "shoulder", at: [36, -150], torso: 270, head: 270, arm: [0, 0], armTo: [0, -210], arm2: [180, 180], arm2To: [0, -90], hand: 270, hand2: 270, leg: [90, 90], ...o };
}
/** Front view, hanging with two hands at different places (archer and towel pull-ups). */
function archer(shoulder: Vec, left: Vec, right: Vec): Pose {
  return { anchor: "shoulder", at: shoulder, torso: 0, head: 0, arm: [0, 0], armTo: right, arm2: [0, 0], arm2To: left, hand: 0, hand2: 0, leg: [182, 182], leg2: [178, 178] };
}
/** Hanging from one hand, which comes in over the middle of the body; the other arm rests by the side. */
function oneArmHang(o: Partial<Pose> = {}): Pose {
  return hang({ at: under(GRIP[1] - 2.7, 0.7), arm2: [176, 166], hand2: 166, spread: { arm: -18, arm2: 6 }, ...o });
}

/** Seen straight from the side, a bar points at you and hides behind the hands; a little turn shows it. */
const barView = (a: Drawn): Partial<Drawn> =>
  a.view !== "front" && a.turn === undefined && a.tilt === undefined && a.props.some((p) => p.kind === "bar")
    ? { turn: 30, tilt: 8, note: "Turned a little so you can see the bar." }
    : {};

export const FORM: Record<string, FormAnim> = Object.fromEntries(
  Object.entries(DRAWN).map(([id, a]) => [
    id,
    { ...a, ...barView(a), frames: settleFrames(a.frames, a.props, a.view === "front"), muscles: WORKED[id]?.main ?? [], help: WORKED[id]?.help ?? [] },
  ]),
);
