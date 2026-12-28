// Coaching knowledge, in plain words. Kept apart from the skill library (skills.ts) so it can be
// edited without touching targets or progression rules.
//
// Written from commonly published coaching advice (handstand, lever, planche, flag, pistol and
// muscle-up guides). Where coaches disagree on numbers, this says "about" or "usually" rather
// than pretending there is one right answer. Guidance only, not medical advice.

import type { Joint } from "../engine/types";

/** The faults coaches see most, for a whole skill. Keyed by skill id. */
export const SKILL_MISTAKES: Record<string, string[]> = {
  HS: [
    "Arching your back like a banana. Squeeze your bottom, tighten your stomach, and stack your ribs over your hips. End the hold when the arch starts.",
    "Letting your shoulders sag. Keep pushing the floor away so your shoulders stay high, next to your ears.",
    "Trying without the wall too soon. Early on, do most of your practice at the wall.",
    "Skipping the wrist warm-up, even when nothing hurts.",
    "Not filming yourself. A short phone video shows an arch you can't feel.",
  ],
  PR: [
    "Jumping or kicking up instead of lifting. A press is strength, not momentum.",
    "Not leaning far enough forward. Your shoulders have to travel past your hands before your hips can rise.",
    "Bent elbows. Keep your arms straight, or it turns into a push-up.",
    "Rushing before your leg-lifting strength (compression) is there. Weak hip muscles are the usual reason a press stalls.",
  ],
  HSU: [
    "Elbows flaring out wide. Keep them closer in, tracking back.",
    "Resting your head on the floor. Touch lightly and push straight back up; sitting on your neck is hard on it.",
    "Arching your back or letting your neck bend back. Keep your neck in line with your body.",
    "Rushing. Do slow wall lowerings onto a mat before the full range.",
  ],
  OA: [
    "Pushing your shoulder away from the working hand. Keep a straight line from hand to hip.",
    "Rushing the fingertip steps. The cords that join muscle to bone (tendons) in your wrist, elbow and shoulder need time to get stronger.",
    "Flinging the free arm out. Reach slowly, from the elbow.",
    "Skipping the basics. A steady 60-second handstand and a press come first.",
  ],
  PL: [
    "Not leaning forward enough. Shoulders must move past your hands first.",
    "Bending your elbows. A planche is done on straight arms.",
    "Piking your hips up or letting them sag. Keep a straight line from shoulders to knees or toes.",
    "Adding hold time too fast. Straight-arm moves strain your wrists, elbows and the front of your upper arms, which get stronger slowly. Two or three sessions a week is usually plenty.",
    "Skipping the wrist warm-up. If your wrists hurt, use parallettes, turn your hands out a little, or lean less.",
  ],
  FL: [
    "Hips sagging. Tuck more until you can hold a straight line, then slowly stretch out.",
    "Bent arms. They stay locked straight.",
    "Shrugging up to your ears. Pull your shoulders down and back first, then hold them there.",
    "Arching your lower back. Keep a tight, slightly hollow body.",
    "Swinging into position. Control it from a still hang.",
    "Assuming pull-up numbers tell you if you're ready. The lever needs its own training, so test the lever itself.",
  ],
  BL: [
    "Forcing the stretch when you turn over or hang behind you. Stop at a strong stretch, never at pain.",
    "Bent elbows. Keep your arms locked straight.",
    "Loose shoulders. Hang tall, with your shoulders pulled down and held.",
    "Jumping to the full body position too soon. This is a common cause of elbow pain.",
    "Turning over fast. Go slowly. Your legs carry a lot of your weight.",
  ],
  MU: [
    "Pulling straight up. Pull back and up in a curve, so the bar finishes near your lower chest or belly.",
    "Not pulling high enough before you try to turn over. Train high pull-ups.",
    "Not practising the turn-over itself. Do low-bar drills and slow lowerings.",
    "Skipping straight-bar dips. Parallel-bar dips are not enough.",
    "On rings, using a normal grip. Learn the false grip first (wrist over the ring, not under it), and train it so it doesn't slip when you're tired.",
  ],
  CP: [
    "Jumping into the full L-sit with straight legs. Build up from a tuck.",
    "Rounding your back and shrugging. Press your shoulders down and keep pushing the floor away.",
    "Treating it as an ab exercise. The hip muscles that lift your legs, and your arms pushing down, matter just as much.",
    "Hip cramps. Shorter holds, more often, until they settle.",
  ],
  AB: [
    "Staying too upright. Lean forward until your weight is over your hands.",
    "Looking straight down at your hands. Keep your eyes a little ahead.",
    "Letting your arms bend in the crane. Lock them out.",
    "Practising with no soft landing. Put a cushion in front of your face.",
  ],
  HFL: [
    "Bottom arm bending. Keep it locked and push the pole away.",
    "Hands not lined up, so your body twists. Stack your hands in one straight line.",
    "Arching and pointing your chest up. Your chest should face sideways, with your hips level.",
    "Skipping the vertical flag. It teaches one arm to push while the other pulls.",
  ],
  OAP: [
    "Treating it as pure strength. Body position matters too, and your elbows and fingers need time to get used to the load, so build up slowly.",
    "Swinging or doing half reps. Start every rep from a still, full hang.",
    "Adding more sets and a harder version in the same week. Change one thing at a time, with a rest day between sessions.",
    "Elbows flaring out. Keep them in a stronger pulling path.",
    "Pushing through elbow or finger pain. If it's more than mild or lasts over a day, do less and go back a step.",
  ],
  OPU: [
    "Twisting your whole body. That means it's too early. Go back to a more supported version.",
    "Adding sets and reps too fast. One-arm work is hard on the shoulder and elbow, so add reps slowly.",
    "Letting the free hand help. It should only touch lightly, or stay out of the way.",
  ],
  PS: [
    "Heels lifting. This is usually stiff ankles. Do the wall test below and stretch your calves. A small plate under your heels helps in the meantime.",
    "Staying too upright, so you fall backward. Let your torso lean forward and your knee travel forward, with weight in the middle of your foot.",
    "Going too low too early. Use a tall box and lower it a little over time.",
    "Dropping fast at the bottom. Control the way down.",
  ],
};

Object.assign(SKILL_MISTAKES, {
  PU: [
    "Letting your hips sag. Squeeze your stomach and bottom so your body stays one straight line.",
    "Elbows straight out to the sides. Point them back a little to look after your shoulders.",
    "Only going halfway down. If you can't get low, put your hands on something higher.",
  ],
  PB: [
    "Kicking or swinging to get up. If you need to swing, go back to slow lowering.",
    "Dropping down fast. The slow way down is what makes you stronger.",
    "Stopping before your arms are straight at the bottom.",
  ],
  DP: [
    "Going too low. Stop when your upper arms are level with the floor.",
    "Shoulders up by your ears. Push them down the whole time.",
    "Pain at the front of your shoulder. Stop, and do push-ups instead.",
  ],
  SQ: [
    "Heels lifting. Don't go as low, and stretch your calves.",
    "Knees falling inward. Point them the same way as your toes.",
    "Dropping down fast. Take 2 seconds to lower.",
  ],
  CO: [
    "Holding your breath. Keep breathing slowly.",
    "Lower back arching. End the hold when you can't keep it flat.",
    "Hips too high or too low. Look for one straight line from shoulders to feet.",
  ],
} satisfies Record<string, string[]>);

/** Faults for one particular step. These show first. Keyed by step id. */
const ARCHING = "Arching your back. Facing the wall, that tips you over, away from the wall. Squeeze your stomach and bottom, and keep your toes on the wall.";
export const STEP_MISTAKES: Record<string, string[]> = {
  HS2: [
    "Walking in too close, with a banana back against the wall. Keep your body in one straight line, belly facing the wall.",
  ],
  HS4: [
    "Freezing when you tip over. Learn to correct with your fingers (fall forward) and your palms (fall back).",
  ],
  FL1: [
    "Bending your elbows to pull. A shoulder pull moves only your shoulders down, with arms straight.",
  ],
  FL2: [
    "Starting with your knees far from your chest. Pull them in tight first. A tight tuck is easier, and you open up slowly over weeks.",
  ],
  PL1: [
    "Leaning with a rounded, sunken upper back. Push the floor away so your upper back stays rounded forward and strong.",
  ],
  BL1: [
    "Going deep into the stretch on the first day. The range grows over weeks.",
  ],
  MU6: [
    "Doing these drills when tired. They need fresh, sharp pulling.",
  ],
  CP2: [
    "Fingers pointing forward, which makes your wrists stiff. If your wrists hurt, turn your fingers out a little.",
  ],
  PS1: [
    "Wall test for ankles: face a wall, toes about a hand's width away, and push one knee forward to touch it without your heel lifting. If you can't, work on your ankles first.",
  ],
  PS3: [
    "Using the support to pull yourself up. Use as little help as you can.",
  ],
  HSU3: [
    "Lowering too fast. Take 3-5 seconds to go down, then walk your feet down the wall straight away.",
    ARCHING,
  ],
  HSU4: [ARCHING],
  HSU4b: [ARCHING],
  HSU5: [ARCHING],
};

/** The faults to show for a step: its own first, then its skill's, up to `max`. */
export function mistakesFor(stepId: string, skillId: string, max = 4): string[] {
  return [...(STEP_MISTAKES[stepId] ?? []), ...(SKILL_MISTAKES[skillId] ?? [])].slice(0, max);
}

export interface WarmupPart {
  title: string;
  /** About how long it takes, with time to change position. */
  minutes: number;
  why: string;
  moves: { name: string; how: string }[];
}

const GET_WARM: WarmupPart = {
  title: "Get warm",
  minutes: 3,
  why: "Gets your blood moving, so everything after it feels easier.",
  moves: [{ name: "March on the spot", how: "An easy pace, swinging your arms, for 2 to 3 minutes. Jog on the spot if you like." }],
};

const LEGS: WarmupPart = {
  title: "Legs and hips",
  minutes: 2,
  why: "Gets your knees and hips moving, also on days without leg exercises.",
  moves: [
    { name: "Easy squats", how: "Bend your knees and stand back up, only as low as feels easy. 10 slow ones." },
    { name: "Leg swings", how: "Hold on to a wall and swing one leg gently forward and back. 10 on each leg." },
  ],
};

const BODY_LINE: WarmupPart = {
  title: "Body line",
  minutes: 3,
  why: "Teaches the tight, straight body shape every skill needs.",
  moves: [
    { name: "Hollow body hold", how: "Lie on your back, press your lower back into the floor, lift arms and legs a little. 2 holds of 20 seconds. Keep your knees bent if that's too hard." },
    { name: "Hip lifts (glute bridge)", how: "Lie on your back, knees bent, lift your hips and squeeze your bottom. 10." },
    { name: "Hang from a bar", how: "Just hang, with your shoulders pulled down. 20 to 30 seconds." },
  ],
};

const SHOULDERS: WarmupPart = {
  title: "Shoulders",
  minutes: 2,
  why: "Wakes up the muscles that hold your shoulders in the right place.",
  moves: [
    { name: "Arm circles", how: "Big, slow circles forwards and backwards. 10 each way." },
    { name: "Shoulder push-ups", how: "In a plank with straight arms, push the floor away to round your upper back, then let your chest sink between your arms. 10." },
    { name: "Shoulder pulls", how: "Hang from a bar and pull your shoulders down without bending your arms. 8 to 10." },
  ],
};

const WRISTS: WarmupPart = {
  title: "Wrists",
  minutes: 5,
  why: "Do this before anything where your hands carry your weight, even if your wrists feel fine.",
  moves: [
    { name: "Wrist circles", how: "Hands on the floor, rock gently in a slow circle. 10 each way." },
    { name: "Palm rocks", how: "On hands and knees, rock forward and back over your hands. Do it with fingers forward, then turned out to the sides. 10 slow rocks each." },
    { name: "Lean and hold", how: "Lean gently onto your palms, then onto the backs of your hands. Hold each for 10 to 15 seconds. Never force it." },
    { name: "Finger lifts", how: "On hands and knees, press your palms down and lift one finger at a time. 5 to 10." },
  ],
};

/** The whole warm-up, in order: first the full body, then the wrists. Quiet moves that rehearse the work without tiring you. */
export const WARMUP: WarmupPart[] = [GET_WARM, LEGS, BODY_LINE, SHOULDERS, WRISTS];

export const minutesOf = (parts: WarmupPart[]) => parts.reduce((sum, p) => sum + p.minutes, 0);

const soreArms = (sore: Joint[]) => sore.some((j) => j !== "other");

/** The full-body warm-up, without what needs a bar if there isn't one, and without what loads a sore joint. */
export function fullBodyWarmUp(o: { bar: boolean; sore?: Joint[] }): WarmupPart[] {
  const sore = o.sore ?? [];
  const off = [
    ...(!o.bar || sore.includes("elbow") || sore.includes("shoulder") ? [/hang from a bar/i] : []),
    ...(soreArms(sore) ? [/plank/i] : []),
    ...(sore.includes("shoulder") ? [/arm circles/i] : []),
  ];
  // "Other" can be a knee, the back or the neck, so then only the gentlest parts are left.
  return (sore.includes("other") ? [GET_WARM, SHOULDERS] : [GET_WARM, LEGS, BODY_LINE, SHOULDERS])
    .map((p) => ({ ...p, moves: p.moves.filter((m) => !off.some((r) => r.test(`${m.name} ${m.how}`))) }))
    .filter((p) => p.moves.length);
}

/** The wrist warm-up that comes after it. It leans on the hands, so not with sore arms. */
export const wristWarmUp = (sore: Joint[] = []): WarmupPart | undefined => (soreArms(sore) ? undefined : WRISTS);

/** Both together. `hands`: the workout puts weight on the hands. */
export function warmUpFor(o: { hands: boolean; bar: boolean; sore?: Joint[] }): WarmupPart[] {
  const wrists = o.hands ? wristWarmUp(o.sore) : undefined;
  return [...fullBodyWarmUp(o), ...(wrists ? [wrists] : [])];
}

/** Gentle stretches for the end of a session. */
export const STRETCHES: WarmupPart = {
  title: "Stretches",
  minutes: 4,
  why: "Move slowly to a gentle stretch and breathe. It should never hurt.",
  moves: [
    { name: "Wrists", how: "Hold one arm out straight and gently pull your fingers back with the other hand. 20 seconds on each side." },
    { name: "Chest", how: "Put your forearm on a door frame and turn slowly away from it. 20 seconds on each side." },
    { name: "Front of your hips", how: "Kneel on one knee, squeeze your bottom and lean forward a little. 20 seconds on each side." },
    { name: "Back of your legs", how: "Sit with your legs out straight and reach toward your toes. 30 seconds." },
  ],
};

/** The stretches, without the ones that pull on a sore joint. */
export function stretchesFor(sore: Joint[] = []): WarmupPart {
  const off = [...(sore.includes("wrist") || sore.includes("elbow") ? ["Wrists"] : []), ...(sore.includes("elbow") || sore.includes("shoulder") ? ["Chest"] : [])];
  const moves = STRETCHES.moves.filter((m) => !off.includes(m.name));
  return { ...STRETCHES, moves, minutes: moves.length };
}

export interface CoachNote {
  title: string;
  points: string[];
}

/** Rules of thumb, in the order a coach would explain them. */
export const COACH_NOTES: CoachNote[] = [
  {
    title: "How to order a session",
    points: [
      "Warm up first, then skills (handstand, balance, holds), then strength, then core, then a little stretching.",
      "Skills go early because they need a sharp, fresh body. Tired and sloppy practice teaches the wrong thing and is riskier.",
      "A move you've been training for a while often stops being a balance challenge and becomes plain strength work as you get stronger.",
    ],
  },
  {
    title: "How hard to go",
    points: [
      "Stop a set while your form is still good. End a hold when the shape starts to break, not when you collapse.",
      "Rest about 2 to 3 minutes between hard sets, so every set can be a good one.",
      "For strength work, coaches often pick the hardest version you can do for 3 sets of 5 to 8 reps.",
      "Film yourself now and then. A short video shows mistakes you can't feel.",
      "Short, regular handstand practice (5 to 15 minutes) beats one long tiring session.",
    ],
  },
  {
    title: "When to move up",
    points: [
      "Hit the target in 2 sessions, then move up. The app counts this for you.",
      "If you're stuck for weeks while sleep, food and stress are fine, it's time to try a different version or add helper drills.",
      "Don't skip steps. Rushing is the most common reason people get hurt or stall.",
      "Change one thing at a time: more time, more sets, or a harder version. Not all three.",
    ],
  },
  {
    title: "How often",
    points: [
      "Most people do well with 3 sessions a week and at least one rest day between them.",
      "Straight-arm skills (planche, levers, crane, flag) are hardest on the cords that join muscle to bone (tendons). Two or three sessions a week is usually enough, and add hold time slowly.",
      "Don't start several new straight-arm skills in the same week. The app will warn you if you do.",
    ],
  },
  {
    title: "Looking after your joints",
    points: [
      "Muscles get stronger faster than the cords that join them to bone (tendons). A sudden jump in training is a common cause of sore elbows.",
      "Warm up your wrists before every session where your hands hold your weight, even when they don't hurt.",
      "Never force a stretch such as hanging with your arms behind you. A strong stretch is fine, pain is not.",
      "If something hurts sharply, stop. If it's a dull ache that lasts more than a day, do fewer sets, go back one step, and warm up more.",
      "This app gives training guidance only. It can't diagnose anything. If pain doesn't settle, see a physio or doctor.",
    ],
  },
  {
    title: "Rest and recovery",
    points: [
      "You get stronger while you rest, not while you train. Sleep and food matter.",
      "Take an easier week every few weeks. The app halves hold targets in an easy week for this.",
      "Cutting back is better than stopping completely. Keep moving with easier work when something is sore.",
    ],
  },
];

/**
 * For the first step of a ladder (nothing easier in the app): what to do if even this is too hard.
 * Keyed by step id. Everyday words, and gentle: stop if something hurts.
 */
export const STARTING_EASIER: Record<string, string> = {
  HS0: "Put your hands on a sturdy chair instead of the floor and push your hips back and up. Hold for 5 to 10 seconds at a time.",
  CP0: "Sit on a sturdy chair, hold the seat or the arms, and push down until your bottom lifts a little. Hold for 2 or 3 seconds.",
  HFL1: "Bend your knees and hold yourself up on one forearm and your knees. Start with 5 to 10 seconds on each side.",
  PU1: "Stand closer to the wall. The more upright you are, the easier it gets.",
  PB1: "Stand more upright, with your feet further back from the door frame. Pull gently, and do 5 at a time.",
  DP1: "Bend your knees more and lower only a little way, so your legs take most of the weight.",
  SQ1: "Use a higher chair, or put a cushion on it. Push off the arms with your hands if you need to.",
  CO1: "Hold for 5 to 10 seconds, rest, and repeat. Or do the plank standing, leaning on a wall with your forearms.",
};
