// Things the little figure shouts mid-move. Half real tips, half nonsense, all short.
export const SHOUTS: Record<string, string[]> = {
  HS: ["Push the floor away!", "Squeeze your legs!", "Eyes on the floor", "Tiny finger fixes…", "I live here now"],
  PR: ["Lean… lean…", "Hips up first!", "Slooowly", "No jumping!", "Floating, honest"],
  HSU: ["Head down gently!", "PUSH!", "Elbows in", "Upside-down push-up, why not"],
  OA: ["One hand. Zero panic.", "Hips over the hand", "Fingers working overtime", "Don't sneeze"],
  PL: ["Lean past your hands!", "Straight arms!", "Floor's getting further", "Shoulders forward!"],
  FL: ["Arms straight!", "Flat like a table", "Pull the bar to your hips", "Breathe… if you can"],
  BL: ["Squeeze your bum!", "Flat body!", "Easy on the elbows", "I'm a plank. Upside down."],
  MU: ["Pull high!", "Over the bar!", "Chest up!", "Up and over!"],
  CP: ["Legs up!", "Push down through your hands", "Pointy toes!", "Abs on fire"],
  AB: ["Lean forward…", "Knees on elbows", "Don't faceplant", "Balance, balance"],
  HFL: ["Push with the bottom arm!", "I am a flag", "Pull with the top arm!", "Stay straight sideways"],
  OAP: ["Pull!", "Other arm: just watching", "Chin over!", "Slow on the way down"],
  OPU: ["Feet wide!", "Chest down slowly", "One arm, all core", "Don't twist!"],
  PU: ["Floor, meet chest!", "Body like a plank", "Push the floor away!", "One more. Maybe."],
  PB: ["Chin over!", "Elbows down!", "Slow on the way down", "The bar is your friend"],
  DP: ["Elbows back!", "Shoulders down!", "Not too low", "Up you go!"],
  SQ: ["Sit back!", "Heels down!", "Chest up", "Thighs on fire"],
  CO: ["Squeeze your stomach!", "Keep breathing", "Don't sag!", "Longest minute ever"],
  PS: ["Sit back and down", "Heel down!", "Other leg out straight", "Wobbly but winning"],
};

/** The skill a step belongs to, from its id (HSU3 → HSU, FL-H → FL). */
export const skillOf = (stepId: string) => stepId.replace(/[-\d].*$/, "").replace(/[ab]$/, "");

export function shoutsFor(stepId: string): string[] {
  return SHOUTS[skillOf(stepId)] ?? ["Nice!", "Keep going!"];
}

/** Break a shout into lines of about `width` characters, on spaces. */
export function wrap(text: string, width = 13): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const word of text.split(" ")) {
    if (cur && (cur + " " + word).length > width) {
      lines.push(cur);
      cur = word;
    } else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) lines.push(cur);
  return lines;
}
