// Plain-language companion to the skill library (skills.ts).
// `look`: what the move looks like, for someone who doesn't know the name.
// `test`: for checklist steps, what "done" means in everyday words.
// Keyed by step id, so it also works for libraries already saved on a device.

export const SKILL_PLAIN: Record<string, string> = {
  HS: "Balancing upside down on your hands.",
  PR: "Lifting slowly into a handstand using strength, with no kick.",
  HSU: "Push-ups done upside down in a handstand.",
  OA: "Balancing a handstand on one hand.",
  PL: "Holding your body level with the floor, balanced only on straight arms.",
  FL: "Hanging from a bar with your body flat and level, facing up.",
  BL: "Hanging from a bar with your body flat and level, facing down.",
  MU: "Pulling up to a bar and pushing over the top of it in one go.",
  CP: "Holding yourself up on your hands with your legs lifted in front of you.",
  AB: "Balancing on your hands with your knees or elbows as a shelf.",
  HFL: "Holding your body out sideways from a pole, like a flag.",
  OAP: "A pull-up using one arm.",
  OPU: "A push-up using one arm.",
  PS: "A squat all the way down and up on one leg.",
};

export const STEP_PLAIN: Record<string, { look: string; test?: string }> = {
  // Handstand
  HS1: { look: "Basic strength checks before handstand work.", test: "Plank with your feet up the wall for 60 seconds, lie on your back with arms and legs lifted a little and lower back pressed down (hollow body) for 45 seconds, and do 15 shoulder taps on each side in a pike (upside-down V) position." },
  HS2: { look: "Walk your feet up the wall until your belly faces it and your hands are close to the wall." },
  HS3: { look: "Kicking up with control, and knowing how to fall out safely.", test: "Kick up to the wall so your heels only lightly touch it, 5 times out of 5, and cartwheel safely out of a handstand to both sides." },
  HS4: { look: "A handstand with no wall." },
  HS5: { look: "A handstand with no wall, body straight, no big arch in your back." },
  HS6: { look: "A handstand with no wall that you can hit on most kick-ups." },
  HS7: { look: "A long free handstand, and moving your legs between tucked, straight and wide while staying up." },
  // Press
  PR1: { look: "Hands on the floor, hips pushed up high over your shoulders, toes lightly touching the floor." },
  PR2: { look: "Crouch with your knees resting on your elbows, lean forward and slowly lift your toes off the floor." },
  PR3: { look: "Lifting wide, straight legs off the floor from a standing pike.", test: "With hands on the floor and legs straight and wide, slowly lift and lower your feet non-stop for 1 minute, 3 rounds, then the harder versions." },
  PR4: { look: "Roll your hips up into a handstand with your feet sliding up the wall, then lower back down slowly." },
  PR5: { look: "A small jump into a wide-leg handstand, then lowering slowly out of a free handstand." },
  PR6: { look: "Lifting into a handstand with straight, wide legs. No jump, no kick." },
  PR7: { look: "Lifting into a handstand with straight legs together. No jump, no kick." },
  // Handstand push-up
  HSU1: { look: "Feet on a box, hips high so your body makes an upside-down V. Lower your head toward the floor and push back up." },
  HSU2: { look: "A handstand against the wall with arms and body straight." },
  HSU3: { look: "From a wall handstand, lower yourself slowly until your head touches a mat." },
  HSU4: { look: "Handstand push-ups against the wall, going only part of the way down, onto a stack of mats." },
  HSU5: { look: "Handstand push-ups against the wall, going down until your head lightly touches the floor." },
  HSU6: { look: "Wall handstand push-ups with your hands on parallettes, so your head goes lower than your hands." },
  HSU7: { look: "Lowering slowly from a free handstand into a headstand, or pushing up out of a headstand." },
  HSU8: { look: "A handstand push-up with no wall." },
  // One-arm handstand
  OA1: { look: "A handstand with legs wide and hands close together, using the wall." },
  OA2: { look: "In that handstand, slowly shift your weight from one hand to the other." },
  OA3: { look: "In that handstand, drop one hip out to the side while staying balanced." },
  OA4: { look: "Weight on one arm, the other hand touching the floor with all five fingertips." },
  OA5: { look: "Weight on one arm, the other hand touching with three fingertips." },
  OA6: { look: "Weight on one arm, the other hand touching with two fingertips." },
  OA7: { look: "Weight on one arm, the other hand touching with one fingertip." },
  OA8: { look: "Weight on one arm, the free hand hovering just off the floor." },
  OA9: { look: "Weight on one arm, the free arm reaching out to the side." },
  OA10: { look: "A one-arm handstand with legs wide." },
  OA11: { look: "One-arm handstands with legs together, switching arms.", test: "Hold several one-arm handstands in a row with legs together, switching arms." },
  // Planche
  PL1: { look: "Push-up position with straight arms, leaning your shoulders forward past your hands." },
  PL2: { look: "A push-up with your hands down by your hips and your shoulders leaning well past them." },
  PL3: { look: "Balancing on straight arms with your knees pulled into your chest and feet off the floor." },
  PL4: { look: "Like the tuck planche, but with a flat back and your knees further from your chest." },
  PL4b: { look: "Balancing on straight arms with one leg straight back and the other tucked." },
  PL5: { look: "Body level with the floor on straight arms, legs straight and wide apart." },
  PL6: { look: "Body level with the floor on straight arms, legs straight and together." },
  // Front lever
  FL1: { look: "Hanging with straight arms and your shoulders pulled down away from your ears.", test: "Hang from the bar and pull your shoulders down without bending your arms, 3 sets of 8-10, and hang like that for 30 seconds." },
  FL2: { look: "Hanging from a bar on straight arms, back flat and level with the floor facing down, knees tucked to your chest." },
  FL3: { look: "Like the tuck front lever, but with a flat back and knees further from your chest." },
  FL3b: { look: "Like the front lever, with hips straight and knees bent." },
  FL4: { look: "Front lever with one leg straight out and the other tucked." },
  FL5: { look: "Body flat and level under the bar, legs straight and wide." },
  FL6: { look: "Body flat and level under the bar, legs straight and together." },
  "FL-H": { look: "Extra drills that help you reach the next front lever step.", test: "Tuck rows, slow lowering into the position, and band-assisted holds." },
  // Back lever
  BL1: { look: "Turning upside down on the bar and passing your legs through your arms to hang behind you.", test: "Do 5 slow rotations through your arms on the bar, and hold the stretched hang behind you for 30 seconds without pain." },
  BL2: { look: "Hanging face down on straight arms, body level with the floor, knees tucked to your chest." },
  BL3: { look: "Like the tuck back lever, with a flat back." },
  BL4: { look: "Back lever with one leg straight and the other tucked." },
  BL5: { look: "Face-down level hang with legs straight and wide." },
  BL6: { look: "Face-down level hang with legs straight and together." },
  // Muscle-up
  MU1: { look: "The basic pull-up and dip strength a muscle-up needs.", test: "Do 10 or more strict pull-ups and 10 or more strict dips." },
  MU2: { look: "Pull-ups where your chest touches the bar." },
  MU3: { look: "A pull-up with extra weight on a belt or in a backpack." },
  MU4: { look: "Dips on top of a single straight bar instead of two parallel bars." },
  MU5: { look: "Fast, powerful pull-ups that bring your chest to the bar or lower." },
  MU6: { look: "Drills for the move from below the bar to on top of it.", test: "You practise getting over a low bar, lowering slowly from on top, and jumping muscle-ups." },
  MU7: { look: "Pull up and push over the bar to end up on top of it." },
  MU8: { look: "A muscle-up on rings.", test: "5 pull-ups to your chest on rings with your wrists over the rings, and 5 ring dips with a pause." },
  // Compression
  CP1: { look: "Sitting up on your hands with knees tucked to your chest and feet off the floor." },
  CP2: { look: "Holding yourself up on your hands with straight legs out in front, level with the floor." },
  CP3: { look: "An L-sit with your hips pushed forward, ahead of your hands." },
  CP4: { look: "Up on your hands with knees tucked and lifted up high toward your chest." },
  CP5: { look: "Up on your hands with one leg straight and pointing up, the other tucked." },
  CP6: { look: "Up on your hands with straight legs lifted high toward your face, making a V." },
  CP7: { look: "Legs straight out in front, hips pushed far back behind your hands." },
  // Arm balances
  AB1: { look: "Crouch with hands on the floor, knees resting on your bent elbows, and lift your feet off." },
  AB2: { look: "Like crow but with straight arms, knees high up on your upper arms." },
  AB3: { look: "From crow or crane, press up into a tucked handstand." },
  AB4: { look: "Balancing your body level with the floor on your hands, elbows dug into your stomach." },
  AB5: { look: "Elbow lever on one arm." },
  // Human flag
  HFL1: { look: "On your side, held up on one forearm with your body straight." },
  HFL2: { look: "Gripping a pole with both hands, body hanging straight down beside it, feet off the ground." },
  HFL3: { look: "Body held out sideways from the pole, knees tucked." },
  HFL4: { look: "Flag with one leg straight out and the other tucked." },
  HFL5: { look: "Body out sideways from the pole with legs straight and wide." },
  HFL6: { look: "Body out sideways from the pole with legs straight and together." },
  // One-arm pull-up
  OAP1: { look: "Pull-ups from a full hang with straight arms at the bottom. No swinging, no kicking." },
  OAP2: { look: "A pull-up where you pull toward one hand while the other arm stays straight out to the side." },
  OAP3: { look: "A one-arm pull-up with the other hand helping a little, holding a towel or band." },
  OAP4: { look: "Lowering yourself slowly from the top of a pull-up using one arm." },
  OAP5: { look: "A pull-up with one arm." },
  // One-arm push-up
  OPU1: { look: "A push-up where you lower toward one hand while the other arm stays straight out to the side." },
  OPU2: { look: "One-arm push-ups against a wall, then a bench, getting lower over time." },
  OPU3: { look: "One-arm push-ups on the floor, first with a band or lowering only, then full reps." },
  // Pistol squat
  PS1: { look: "Basic squat strength and ankle movement.", test: "10 squats all the way down, and 3 sets of 10 split squats on each leg." },
  PS2: { look: "Sit down onto a box on one leg, other leg held out in front, and stand back up." },
  PS3: { look: "A one-leg squat all the way down, holding onto something with one hand." },
  PS4: { look: "Lower slowly on one leg, then stand back up on both." },
  PS5: { look: "A one-leg squat all the way down and back up, the other leg held out in front." },
};

export interface Term {
  term: string;
  meaning: string;
}

/** Words the app uses, in plain language. Shown under More → Words explained. */
export const GLOSSARY: Term[] = [
  { term: "Clean", meaning: "Done with good form and no help: arms straight where they should be, no swinging, no band." },
  { term: "Hold", meaning: "Staying still in a position, timed in seconds." },
  { term: "Set", meaning: "One go at an exercise before you rest. \"3 x 20 s\" means three holds of 20 seconds with rests between." },
  { term: "Rep", meaning: "One movement, like one push-up." },
  { term: "Level up", meaning: "Hit the target in 2 separate sessions and the app moves you to the next step." },
  { term: "Tuck", meaning: "Knees pulled in to your chest. The easiest leg position for most holds." },
  { term: "Advanced tuck", meaning: "Like a tuck, but with a flat back and knees further from your chest. Harder." },
  { term: "Straddle", meaning: "Legs straight and spread wide apart." },
  { term: "Pike", meaning: "Legs straight and together, folded at the hips." },
  { term: "Lean", meaning: "Shifting your shoulders forward past your hands, arms straight." },
  { term: "Negative", meaning: "Doing only the lowering part of a move, slowly. Also called eccentric." },
  { term: "Hollow body", meaning: "Lying on your back with lower back pressed into the floor, arms and legs lifted a little, like a shallow banana." },
  { term: "Scapular pull", meaning: "Hanging from a bar and pulling your shoulders down away from your ears without bending your arms." },
  { term: "Compression", meaning: "Strength for lifting your legs up toward your body, needed for L-sits and presses." },
  { term: "Straight-arm skill", meaning: "Moves done with locked elbows, like planche and levers. Hard on tendons, so the app warns if you add several at once." },
  { term: "Freestanding", meaning: "With no wall or support." },
  { term: "Deficit", meaning: "Hands raised on blocks so you can go lower than the floor." },
  { term: "Archer", meaning: "A push-up or pull-up where one arm does most of the work and the other stays straight out to the side." },
  { term: "Kick-up", meaning: "Swinging one leg up to get into a handstand." },
  { term: "Bail", meaning: "Getting out of a handstand safely when you fall, usually by turning into a cartwheel." },
  { term: "German hang", meaning: "Hanging from a bar or rings with your arms behind you, a shoulder stretch." },
  { term: "False grip", meaning: "Holding rings with your wrist over the ring instead of under it. Used for ring muscle-ups." },
  { term: "Deload week", meaning: "An easier week every few weeks: hold times are halved so your body can recover." },
  { term: "Focus", meaning: "Your main skill. It goes first in every session." },
  { term: "On hold", meaning: "A skill you're not training right now. It stays in the app and you can start it any time." },
  { term: "Keeping it", meaning: "A skill you've already got. You train it lightly so you don't lose it." },
  { term: "Readiness check", meaning: "A list of what to have before starting a harder skill. It never blocks you, it only advises." },
];
