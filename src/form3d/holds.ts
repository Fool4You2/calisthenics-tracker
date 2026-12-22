// What each hand is doing in a moment of a move: flat on a surface, closed round a bar, or free.
import { Vector3 } from "three";
import type { Prop } from "../form/poses";
import type { Body } from "../form/skeleton";
import { HAND_Z, type Grip, type Hold } from "./rig";

/** Sizes of the gear, in figure units (shared with the 3D props). */
export const GEAR = {
  barR: 3.2,
  parR: 3,
  /** Top of a parallette's bar above the floor. */
  parTop: 14,
  poleR: 3.2,
  ringR: 7.5,
  ringTube: 1.4,
  matH: 5,
};

export interface Holds {
  hold: [Hold, Hold];
  grips: [Grip | undefined, Grip | undefined];
  /** How far each hand has settled into its hold, 0 to 1, so it turns into place as it arrives. */
  sure: [number, number];
}
/** 1 up to `near` away, fading to 0 at `far`. */
const closeness = (d: number, near: number, far: number) => {
  const t = Math.min(1, Math.max(0, (far - d) / (far - near)));
  return t * t * (3 - 2 * t);
};

export function holdsFor(b: Body, props: Prop[]): Holds {
  const hands = [
    { w: b.wrist, z: b.z.wrist },
    { w: b.wrist2, z: b.z.wrist2 },
  ];
  const out: Holds = { hold: ["free", "free"], grips: [undefined, undefined], sure: [1, 1] };
  hands.forEach(({ w, z }, i) => {
    const [x, y] = w;
    let hold: Hold = "free";
    let grip: Grip | undefined;
    let sure = 1;
    for (const p of props) {
      switch (p.kind) {
        case "bar":
          if (Math.hypot(x - p.x, y - p.y) < 16) grip = { at: new Vector3(p.x, -p.y, 0), axis: new Vector3(0, 0, 1), r: GEAR.barR };
          break;
        case "barFront":
          if (Math.abs(y - p.y) < 16 && x > p.x1 - 6 && x < p.x2 + 6) grip = { at: new Vector3(0, -p.y, 0), axis: new Vector3(1, 0, 0), r: GEAR.barR };
          break;
        case "pole":
          if (Math.abs(x - p.x) < 24) {
            grip = { at: new Vector3(p.x, 0, 0), axis: new Vector3(0, 1, 0), r: GEAR.poleR, curl: 95 };
            sure = closeness(Math.abs(x - p.x), 9, 24);
          }
          break;
        case "parallettes":
          if (Math.hypot(x - p.x, y + GEAR.parTop) < 14) grip = { at: new Vector3(p.x, GEAR.parTop, Math.sign(z || (i ? -1 : 1)) * HAND_Z), axis: new Vector3(1, 0, 0), r: GEAR.parR, curl: 100, push: true };
          break;
        case "rings":
          if (Math.hypot(x - p.x, y - p.y) < 22) grip = { axis: new Vector3(1, 0, 0), r: GEAR.ringTube, neutral: true, curl: 110 };
          break;
        case "towel":
          if (!grip && Math.abs(x - p.x) < 14 && y > p.y1 - 10 && y < p.y2 + 10) grip = { axis: new Vector3(0, 1, 0), r: 2.5, neutral: true, curl: 105 };
          break;
        case "floor":
          if (y > -18) {
            hold = "flat";
            sure = closeness(-y, 8, 18);
          }
          break;
        case "box":
          if (x > Math.min(p.x, p.x + p.w) - 8 && x < Math.max(p.x, p.x + p.w) + 8 && Math.abs(y + p.h) < 12) hold = "flat";
          break;
        case "mats":
          if (x > p.x - 8 && x < p.x + p.w + 8 && y > -p.n * GEAR.matH - 12) hold = "flat";
          break;
        default:
          break;
      }
    }
    if (grip) hold = "grip";
    out.sure[i] = sure;
    out.hold[i] = hold;
    out.grips[i] = grip;
  });
  return out;
}
