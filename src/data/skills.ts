// Skill library seed (spec §7). Edit criteria here, or in-app under Settings.
// Every step's `requires` defaults to the previous non-optional step in the same skill;
// `requires` replaces that default, `extra` adds cross-skill prerequisites.
import type { Equipment, Gate, Habit, Kind, Metric, Priority, Skill, Step } from "../engine/types";

interface StepDef {
  id: string;
  name: string;
  criterion: string;
  metric: Metric;
  target: number;
  sets?: number;
  altTarget?: number;
  minAddedPctBW?: number;
  optional?: boolean;
  straightArm?: boolean;
  requires?: string[];
  extra?: string[];
  easier?: string;
  cues?: string[];
  regression?: string;
  needs?: Equipment[];
  implied?: boolean;
  goes?: boolean;
  src: string;
}

interface SkillDef {
  id: string;
  name: string;
  kind: Kind;
  equipment: Equipment[];
  requiresEquipment?: Equipment[];
  priority: Priority;
  straightArm: boolean;
  optionalSkill?: boolean;
  basic?: boolean;
  notes: string;
}

function skill(def: SkillDef, stepDefs: StepDef[]): Skill {
  let prevRequired: string | undefined;
  const steps: Step[] = stepDefs.map((d, i) => {
    const base = d.requires ?? (prevRequired ? [prevRequired] : []);
    const step: Step = {
      id: d.id,
      skillId: def.id,
      order: i + 1,
      name: d.name,
      criterion: d.criterion,
      metric: d.metric,
      target: d.target,
      requires: [...base, ...(d.extra ?? [])],
      cues: d.cues ?? [],
      src: d.src,
    };
    if (d.sets !== undefined) step.sets = d.sets;
    if (d.altTarget !== undefined) step.altTarget = d.altTarget;
    if (d.minAddedPctBW !== undefined) step.minAddedPctBW = d.minAddedPctBW;
    if (d.optional) step.optional = true;
    if (d.straightArm !== undefined) step.straightArm = d.straightArm;
    if (d.easier) step.easier = d.easier;
    if (d.regression) step.regression = d.regression;
    if (d.needs) step.needs = d.needs;
    if (d.implied) step.implied = true;
    if (d.goes) step.goes = true;
    if (!d.optional) prevRequired = d.id;
    return step;
  });
  return { ...def, active: def.priority !== "parked", steps };
}

export const SKILLS: Skill[] = [
  skill(
    {
      id: "HS", name: "Handstand", kind: "technique", equipment: ["W", "P"], priority: "focus", straightArm: false,
      notes: "The base for pressing up, handstand push-ups and the one-arm handstand. Practise little and often, stopping before you get tired. Early on, do most of your practice at the wall. Warm up your wrists first.",
    },
    [
      { id: "HS0", name: "Upside-down V hold", criterion: "3 holds of 20 seconds, hips high, arms straight", metric: "hold_s", sets: 3, target: 20, implied: true, cues: ["Start on hands and knees, then lift your hips as high as you can.", "Push the floor away so your ears are between your arms.", "Bend your knees a little if the backs of your legs feel tight."], regression: "Put your hands on a sturdy chair or bench instead of the floor.", src: "D" },
      { id: "HS0b", name: "Plank with feet up the wall", criterion: "2 holds of 30 seconds, arms straight", metric: "hold_s", sets: 2, target: 30, needs: ["W"], implied: true, cues: ["Start in a push-up position with your feet against the wall.", "Walk your feet up until your body is level with the floor.", "Squeeze your stomach so your back doesn't sag."], regression: "Keep your feet lower on the wall, or hold a normal plank.", src: "D" },
      { id: "HS1", name: "Shoulder taps, hips high", criterion: "15 taps on each side without tipping over", metric: "check", target: 1, extra: ["CO3"], cues: ["Make an upside-down V with your hips high.", "Lift one hand, tap the opposite shoulder, put it back, then switch.", "Move slowly, and put your feet wider apart if you wobble."], regression: "Do the taps in a normal push-up position, or on your knees.", src: "D" },
      { id: "HS2", name: "Chest-to-wall handstand", criterion: "3 holds of 20-30 seconds with good form, arms straight", metric: "hold_s", sets: 3, target: 20, cues: ["Start in a push-up position with your feet at the wall, then walk your feet up and your hands in.", "Bring your hands in until they're under your hips.", "Arms straight, shoulders pushed up toward your ears.", "To come down, walk your hands away from the wall and your feet down it. Do it while you still have some strength left."], regression: "Walk only part of the way up, so your body is at an angle, and hold 20-30 seconds there.", needs: ["W"], src: "HF" },
      { id: "HS2b", name: "Getting down safely", criterion: "Step out of a handstand sideways, 3 times to each side", metric: "check", target: 1, needs: ["W"], implied: true, cues: ["Practise a small cartwheel on the floor first.", "If you start to tip over, move one hand to the side and let your feet land one at a time.", "Practise on grass or a mat, with nothing around you."], regression: "Do low cartwheels with your knees bent until they feel easy.", src: "HF" },
      { id: "HS3", name: "Kicking up gently", criterion: "Kick up so your heels only lightly touch the wall, 5 times out of 5", metric: "check", target: 1, needs: ["W"], cues: ["Put your hands on the floor a little way from the wall, one foot forward.", "Swing your back leg up and let the other one follow.", "Kick gently, not hard."], regression: "Kick up only part of the way and come back down.", src: "HF" },
      { id: "HS4", name: "First handstands without a wall", criterion: "A 10-second handstand without a wall", metric: "hold_s", target: 10, cues: ["From the wall, lift one foot off, then the other, to find your balance.", "If you start to tip over, press your fingers into the floor."], src: "FV, HF" },
      { id: "HS5", name: "30 seconds without a wall", criterion: "30 seconds without a wall, no big arch in your back", metric: "hold_s", target: 30, cues: ["Come down as soon as your back starts to arch.", "Film yourself.", "Keep doing most of your practice at the wall for now."], src: "FV, HF" },
      { id: "HS6", name: "60 seconds without a wall", criterion: "60 seconds, and you can get there on most kick-ups", metric: "hold_s", target: 60, cues: ["You need this before training the press or the one-arm handstand.", "Coaches suggest anywhere from 30-60 seconds up to over a minute here."], src: "HF, BM" },
      { id: "HS7", name: "90 seconds and moving your legs", criterion: "90 seconds without a wall; move your legs between straight, tucked and wide on two hands (only count it if you stayed in control)", metric: "hold_s", target: 90, cues: ["Coaches suggest reaching this before the one-arm handstand."], src: "HF" },
    ],
  ),
  skill(
    {
      id: "PR", name: "Press to handstand", kind: "mixed", equipment: ["W"], priority: "parked", straightArm: false,
      notes: "These steps are different ways to practise, not a strict order. Tips: push the floor away hard with straight arms, lift your hips high, and open your legs wide to the sides.",
    },
    [
      { id: "PR1", name: "Hips-high starting hold", criterion: "Hold 5 seconds, building up to 30 seconds", metric: "hold_s", target: 30, requires: ["HS0"], cues: ["Shoulders right over your hands.", "Push tall through your shoulders, toward your ears.", "Fingers turned out a little."], src: "GMB" },
      { id: "PR2", name: "Knees-on-elbows toe lift", criterion: "5 slow, controlled goes", metric: "reps", target: 5, goes: true, requires: ["PR1"], cues: ["This also tests whether your wrists and shoulders are ready for pressing."], src: "GMB" },
      { id: "PR3", name: "Straight-leg lifts", criterion: "3 rounds of 1 minute without stopping, with 1 minute of rest between", metric: "check", target: 1, requires: ["PR2"], cues: ["Bend forward with your hands on the floor and your legs wide and straight.", "Lean onto your hands and lift your feet, then lower them slowly.", "When it gets easy, move your hands closer to your feet."], src: "GMB" },
      { id: "PR4", name: "Roll up the wall, then lower down slowly", criterion: "5 good-form goes with full rest between", metric: "reps", target: 5, goes: true, requires: ["PR2", "HS2", "HS2b"], cues: ["Move your hands further from the wall as you get better."], needs: ["W"], src: "GMB" },
      { id: "PR5", name: "Hop into a wide-leg handstand, then lower slowly", criterion: "5 good-form goes", metric: "reps", target: 5, goes: true, requires: ["PR4", "HS4"], cues: ["A few good ones beat lots of sloppy ones. Stop when your form slips."], src: "GMB" },
      { id: "PR6", name: "Wide-leg press to handstand", criterion: "1 good-form press, then 3 in a row", metric: "reps", target: 3, requires: ["PR3", "PR5"], cues: ["You need this before starting the one-arm handstand."], src: "HF, D" },
      { id: "PR7", name: "Legs-together press to handstand", criterion: "3 good-form presses in a row, leaning forward as little as you can", metric: "reps", target: 3, requires: ["PR6"], cues: ["Coaches suggest this before the harder one-arm handstand shapes."], src: "HF" },
    ],
  ),
  skill(
    {
      id: "HSU", name: "Handstand push-up", kind: "strength", equipment: ["W", "P"], priority: "parked", straightArm: false,
      notes: "First you learn them with your feet resting on a wall, then without one. Do these first in a session, with a day or two of rest between sessions.",
    },
    [
      { id: "HSU0", name: "Pike push-ups, feet on the floor", criterion: "3 sets of 6", metric: "reps", sets: 3, target: 6, extra: ["PU5"], implied: true, cues: ["Make an upside-down V with your hips high.", "Bend your elbows and lower the top of your head toward the floor.", "Push back up without letting your hips drop."], regression: "Put your hands on a sturdy chair or bench.", src: "FB" },
      { id: "HSU1", name: "Pike push-ups, feet on a box", criterion: "3 sets of 6", metric: "reps", sets: 3, target: 6, cues: ["Put your feet on a sturdy box or chair and your hands on the floor.", "Keep your hips high, right above your shoulders.", "Lower your head slowly between your hands."], regression: "Put your feet back on the floor.", src: "FB" },
      { id: "HSU2", name: "Wall handstand hold", criterion: "30 seconds, arms and body straight", metric: "hold_s", target: 30, extra: ["HS2b"], cues: ["The same straight body as the chest-to-wall handstand.", "To come down, walk your hands away from the wall and your feet down it. Do it while you still have some strength left."], needs: ["W"], src: "FB" },
      { id: "HSU3", name: "Lowering slowly at the wall", criterion: "5 goes, each taking 3-5 seconds to lower", metric: "reps", target: 5, goes: true, extra: ["HSU1", "HS2b"], cues: ["Face the wall, with your hands a little further from the wall than for the hold. You lean on it that way, so you don't tip over.", "Lower your head onto a mat, just in front of your hands. Don't push back up: keep pushing the floor lightly and walk your feet down the wall.", "If you tip over, away from the wall, turn to one side and step down, as in Getting down safely."], needs: ["W"], src: "FB" },
      { id: "HSU4", name: "Part-way wall handstand push-ups", criterion: "3 in a row, lowering onto a single mat", metric: "reps", target: 3, cues: ["Face the wall, with your hands a little further from the wall than for the hold. You lean on it that way, so you don't tip over.", "Start from a stack of mats, and take one away at a time.", "Stuck at the bottom? Keep pushing the floor and walk your feet down the wall.", "If you tip over, away from the wall, turn to one side and step down, as in Getting down safely."], needs: ["W"], src: "FB" },
      { id: "HSU4b", name: "First full wall handstand push-up", criterion: "1 push-up, head lightly touching the floor", metric: "reps", target: 1, needs: ["W"], implied: true, cues: ["Take away the last mat, or leave a thin cushion under your head.", "Touch the floor lightly. Never rest your weight on your head.", "Face the wall, with your hands a little further from the wall than for the hold. You lean on it that way, so you don't tip over.", "Stuck at the bottom? Keep pushing the floor and walk your feet down the wall.", "If you tip over, away from the wall, turn to one side and step down, as in Getting down safely."], regression: "Put one thin mat or book back under your head.", src: "FB" },
      { id: "HSU5", name: "Wall handstand push-ups, all the way down", criterion: "3 sets of 3-5, head lightly touching the floor", metric: "reps", sets: 3, target: 3, needs: ["W"], cues: ["Keep your elbows pointing back, not out to the sides.", "Lower slowly, touch lightly and push straight back up.", "Face the wall, with your hands a little further from the wall than for the hold. You lean on it that way, so you don't tip over.", "Stuck at the bottom? Keep pushing the floor and walk your feet down the wall."], src: "D" },
      { id: "HSU6", name: "Wall handstand push-ups, hands raised", criterion: "3 sets of 5", metric: "reps", sets: 3, target: 5, extra: ["HS3"], cues: ["Hands on parallettes, or on two sturdy blocks that can't slide or tip, so your head can go lower than your hands.", "Do these with your back to the wall. Your hands can't walk in or out here, so kick up gently until your heels rest on the wall.", "Go only as deep as you can push back up from. Put a cushion under your head.", "To come down, take one foot off the wall and step down, then the other.", "Stuck at the bottom? Rest your head lightly on the cushion, bring your knees to your chest and put your feet down."], needs: ["W"], src: "D" },
      { id: "HSU7", name: "Slow lowering with no wall", criterion: "1-3 slow, controlled goes", metric: "reps", target: 1, extra: ["HS5"], cues: ["You need a steady 30-60 second handstand without a wall first.", "Do only a few."], src: "CF, D" },
      { id: "HSU8", name: "Handstand push-up with no wall", criterion: "1 good-form push-up", metric: "reps", target: 1, extra: ["HS6"], cues: ["A long-term goal; it can take years."], src: "CF" },
    ],
  ),
  skill(
    {
      id: "OA", name: "One-arm handstand", kind: "technique", equipment: ["W", "P"], priority: "parked", straightArm: false,
      notes: "One of the hardest balances there is. Learn it with legs wide first, hands close together, on a firm floor. Point your index fingers forward, keep your shoulders over your hands, and look at the floor between your index finger and thumb. Try each step at the wall first, then go back one step when you try it without the wall. For most people the first wide-leg one-arm handstand takes 1.5-3 years. Check the readiness list before starting.",
    },
    [
      { id: "OA1", name: "Wide legs, hands close together", criterion: "3 holds of 20-30 seconds at the wall", metric: "hold_s", sets: 3, target: 20, requires: ["HS6", "PR6"], cues: ["Start every one-arm session with this."], needs: ["W"], src: "GMB, D" },
      { id: "OA2", name: "Shifting your weight hand to hand", criterion: "3-5 sets of 10 slow shifts each side", metric: "reps_each_side", sets: 3, target: 10, cues: ["Your shoulder stays over your hand.", "Keep a straight line from your hand up to your hip."], src: "GMB, BKM" },
      { id: "OA3", name: "Dropping a hip to the side", criterion: "5 controlled goes each side", metric: "reps_each_side", target: 5, cues: ["Move from your hip, not your shoulder."], src: "GMB, D" },
      { id: "OA4", name: "Free hand on five fingertips", criterion: "10 seconds each side", metric: "hold_s_each_side", target: 10, cues: ["Move on only once your fingertips are barely pressing."], src: "GMB, BM" },
      { id: "OA5", name: "Free hand on three fingertips", criterion: "10 seconds each side", metric: "hold_s_each_side", target: 10, cues: ["Lift your thumb and little finger, and keep the rest barely pressing."], src: "BM" },
      { id: "OA6", name: "Free hand on two fingertips", criterion: "10 seconds each side", metric: "hold_s_each_side", target: 10, cues: ["Press as lightly as you can. The other arm does the work."], src: "BM" },
      { id: "OA7", name: "Free hand on one fingertip", criterion: "10 seconds each side", metric: "hold_s_each_side", target: 10, cues: ["One fingertip is only there for balance, not for weight."], src: "BM" },
      { id: "OA8", name: "Free hand off the floor", criterion: "5 seconds each side", metric: "hold_s_each_side", target: 5, cues: ["Your free hand floats just above the floor."], src: "GMB" },
      { id: "OA9", name: "Free arm out to the side", criterion: "3-5 seconds each side", metric: "hold_s_each_side", target: 3, cues: ["Straighten your elbow and slowly reach the arm out.", "Don't pull your shoulder back or fling your arm out."], src: "GMB, D" },
      { id: "OA10", name: "One-arm handstand, legs wide", criterion: "At least 10 seconds each side; 15-20 seconds is better", metric: "hold_s_each_side", target: 10, cues: ["For most people this takes 1.5-3 years.", "For extra balance practice early on, try the one-arm elbow lever."], src: "HF" },
      { id: "OA11", name: "One-arm handstand, legs together", criterion: "Several one-arm handstands in a row, switching arms", metric: "check", target: 1, extra: ["HS7", "PR7"], cues: ["You need a 90-second straight handstand and several legs-together presses in a row first."], src: "HF" },
    ],
  ),
  skill(
    {
      id: "PL", name: "Planche", kind: "strength", equipment: ["P"], priority: "parked", straightArm: true,
      notes: "Hard on your wrists and the front of your elbows. Do it first in a strength session. Rough guesses from other people's experience: tucked planche in 1-6 months, flat-back tucked planche in 3-9 months, wide-leg planche in 6 months to 2 years.",
    },
    [
      { id: "PL1", name: "Planche lean", criterion: "3 holds of 10-12 seconds, shoulders past your wrists, arms straight", metric: "hold_s", sets: 3, target: 10, cues: ["This also builds strength for the crane.", "Leaning with your legs wide apart is an easier version."], extra: ["PU5"], src: "AN, SK" },
      { id: "PL2", name: "Leaning push-up, hands by your hips", criterion: "3 sets of 6-10", metric: "reps", sets: 3, target: 6, straightArm: false, cues: ["Builds the pushing strength the planche needs."], src: "U" },
      { id: "PL3", name: "Tuck planche", criterion: "3 holds of 10 seconds. First holds last only 3-5 seconds, and that is normal", metric: "hold_s", sets: 3, target: 10, cues: ["Knees to your chest, feet off the floor, arms straight."], src: "GMB, D" },
      { id: "PL4", name: "Flat-back tuck planche", criterion: "10 seconds with a flat back", metric: "hold_s", target: 10, cues: ["Lots of people get stuck here for a while. Build up with plenty of 10-20 second holds."], src: "FV" },
      { id: "PL4b", name: "One-leg planche", criterion: "5 seconds", metric: "hold_s", target: 5, implied: true, cues: ["Start in the flat-back tuck, then slide one leg straight back.", "Swap legs each time.", "Your hips stay level with your shoulders."], src: "FV, AN" },
      { id: "PL5", name: "Wide-leg planche", criterion: "5 seconds", metric: "hold_s", target: 5, cues: ["The wider your legs, the easier it is."], src: "FV, AN" },
      { id: "PL6", name: "Full planche", criterion: "5 seconds, legs together", metric: "hold_s", target: 5, cues: ["Bring your legs together a little more each week.", "Squeeze your bottom and point your toes."], src: "FV" },
    ],
  ),
  skill(
    {
      id: "FL", name: "Front lever", kind: "strength", equipment: ["B", "R"], requiresEquipment: ["B", "R"], priority: "parked", straightArm: true,
      notes: "Mostly works your back, with straight arms. Being good at pull-ups doesn't mean you're ready for it. Taller people have more body to hold level, so it takes them longer.",
    },
    [
      { id: "FL1", name: "Shoulder pulls on the bar", criterion: "3 sets of 8-10, arms straight", metric: "check", target: 1, extra: ["PB4"], cues: ["Hang with straight arms.", "Pull your shoulders down and back so your chest lifts a little.", "Let them rise again slowly. Your elbows never bend."], regression: "Keep your toes on a chair to take some of your weight.", src: "FV, D" },
      { id: "FL2", name: "Tuck front lever", criterion: "3 holds of 10-15 seconds (another coach says 30 seconds)", metric: "hold_s", sets: 3, target: 10, altTarget: 30, cues: ["Elbows straight.", "Hold for less time rather than let your hips drop."], src: "FB, FV" },
      { id: "FL3", name: "Flat-back tuck front lever", criterion: "10 seconds, flat back", metric: "hold_s", target: 10, cues: ["Open your hips so your thighs make a right angle with your body."], src: "FB, FV" },
      { id: "FL3b", name: "Bent-knee front lever", criterion: "10 seconds", metric: "hold_s", target: 10, optional: true, cues: ["An extra step before the one-leg version. You can skip it."], src: "BKM" },
      { id: "FL4", name: "One-leg front lever", criterion: "10 seconds each side", metric: "hold_s_each_side", target: 10, cues: ["Switch legs each set."], src: "FV, BKM" },
      { id: "FL5", name: "Wide-leg front lever", criterion: "5-10 seconds", metric: "hold_s", target: 5, cues: ["The wider your legs, the easier it is.", "Keep your hips level; don't let them bend."], src: "FV, FB" },
      { id: "FL6", name: "Full front lever", criterion: "5 seconds", metric: "hold_s", target: 5, cues: ["Squeeze your bottom, point your toes."], src: "FV" },
      { id: "FL-H", name: "Helper drills", criterion: "Tucked rows, slow lowering into the lever, holds with a band helping", metric: "check", target: 1, optional: true, requires: ["FL1"], cues: ["Most useful once you're close to the next step."], src: "BKM, SK" },
    ],
  ),
  skill(
    {
      id: "BL", name: "Back lever", kind: "strength", equipment: ["B", "R"], requiresEquipment: ["B", "R"], priority: "parked", straightArm: true,
      notes: "Hard on your elbows and shoulders. Often easier to learn than the front lever. Rings are kinder to your wrists. Palms facing away puts more strain on your biceps and elbows; palms facing you puts more on your shoulders.",
    },
    [
      { id: "BL0", name: "Hanging upside down, knees tucked", criterion: "2 holds of 10 seconds", metric: "hold_s", sets: 2, target: 10, extra: ["PB4"], implied: true, cues: ["From a hang, pull your knees up and roll back until you're upside down.", "Keep your arms straight and grip hard.", "Come down slowly the same way. Use a bar low enough to reach the floor."], regression: "Use a low bar and push off the floor with your feet.", src: "FV" },
      { id: "BL0b", name: "Turning over slowly", criterion: "5 slow turns, through your arms and back", metric: "reps", target: 5, implied: true, cues: ["From upside down, let your feet carry on over until your arms are behind you.", "Stop at a strong stretch, never at pain, then come back the same way.", "Coaches call this skin the cat."], regression: "Turn only part of the way, with your feet near the floor.", src: "FV, BKM" },
      { id: "BL1", name: "Hanging with your arms behind you", criterion: "30 seconds with no pain", metric: "check", target: 1, easier: "BL0", cues: ["Turn over slowly and let your feet point at the floor behind you.", "Stop at a strong stretch, never at pain.", "How far you can go grows over weeks."], src: "FV, BKM" },
      { id: "BL2", name: "Tuck back lever", criterion: "3 holds of 5-10 seconds (another coach says 30 seconds)", metric: "hold_s", sets: 3, target: 5, altTarget: 30, easier: "BL0", cues: ["Lower into it from hanging upside down, with straight arms."], src: "FV" },
      { id: "BL3", name: "Flat-back tuck back lever", criterion: "10 seconds, flat back", metric: "hold_s", target: 10, cues: ["Move your knees away from your chest a little at a time.", "Keep your back flat, not rounded."], src: "FV" },
      { id: "BL4", name: "One-leg back lever", criterion: "5-10 seconds each side", metric: "hold_s_each_side", target: 5, optional: true, cues: ["An extra step you can skip."], src: "AN, SK" },
      { id: "BL5", name: "Wide-leg back lever", criterion: "5 seconds", metric: "hold_s", target: 5, cues: ["The wider your legs, the easier it is.", "Squeeze your bottom so your hips don't bend."], src: "FV" },
      { id: "BL6", name: "Full back lever", criterion: "5 seconds, legs together", metric: "hold_s", target: 5, cues: ["Bending at the hips is the most common first mistake."], src: "FV" },
    ],
  ),
  skill(
    {
      id: "MU", name: "Muscle-up", kind: "strength", equipment: ["B", "R"], requiresEquipment: ["B", "R"], priority: "parked", straightArm: false,
      notes: "What usually holds people back is pulling high enough (chest or lower to the bar) and getting over the top. 15 pull-ups and 15 dips is a rough guide, not a rule. A loose guess: 2-6 months once you can do 5-8 pull-ups.",
    },
    [
      { id: "MU1", name: "10 dips in one go", criterion: "10-15 dips with good form. You need about 10 pull-ups too", metric: "check", target: 1, extra: ["PB7", "DP5"], easier: "DP5", needs: ["D", "P", "B", "R"], cues: ["Lower until your upper arms are level with the floor.", "A rough guide, not something you must hit."], src: "CF, BX" },
      { id: "MU2", name: "Chest-to-bar pull-ups", criterion: "5 with good form", metric: "reps", target: 5, easier: "PB7", cues: ["Pull high and lean back a little.", "Use a band if you need to (mark it as having help)."], src: "BKM, BX" },
      { id: "MU3", name: "Weighted pull-up", criterion: "1-2 pull-ups with extra weight of 20-30% of your body weight", metric: "reps", target: 1, minAddedPctBW: 20, cues: ["Builds pulling power.", "Type the extra kg when you log the set."], src: "BX" },
      { id: "MU4", name: "Dips on a single bar", criterion: "3-5 in a row", metric: "reps", target: 3, easier: "DP5", cues: ["Dips on two parallel bars aren't enough for a muscle-up on a bar."], src: "BX" },
      { id: "MU5", name: "Fast, high pull-ups", criterion: "3 sets of 6, chest or lower chest to the bar", metric: "reps", sets: 3, target: 6, easier: "MU2", cues: ["Aim for height, not lots of them."], src: "SK, BX" },
      { id: "MU6", name: "Getting-over-the-bar drills", criterion: "Curved pulls on a low bar, slow lowering from on top, and jumping muscle-ups", metric: "check", target: 1, cues: ["Practise the move over the top of the bar on its own."], src: "SK, BX" },
      { id: "MU7", name: "First bar muscle-up", criterion: "1 muscle-up", metric: "reps", target: 1, cues: ["Pull as high and as fast as you can, a little back from the bar.", "As your chest passes the bar, throw your elbows over the top.", "Push up until your arms are straight."], src: "-" },
      { id: "MU8", name: "Ring muscle-up", criterion: "5 pull-ups to your chest on rings with your wrists over the rings (false grip); 5 ring dips with a pause", metric: "check", target: 1, optional: true, cues: ["You need rings, and to learn the false grip."], src: "BKM" },
    ],
  ),
  skill(
    {
      id: "CP", name: "L-sit and V-sit", kind: "strength", equipment: ["P"], priority: "parked", straightArm: false,
      notes: "If your L-sit is stuck, it's usually the muscles that lift your legs, not your stomach. Spend about half your time on holds and half on leg-lifting drills. The V-sit and manna also need flexible hamstrings and hips.",
    },
    [
      { id: "CP0", name: "Lifting your bottom, feet on the floor", criterion: "3 holds of 15 seconds", metric: "hold_s", sets: 3, target: 15, implied: true, cues: ["Sit with your hands beside your hips, on the floor or on two thick books.", "Push down hard until your bottom lifts. Your heels stay on the floor.", "Keep your shoulders away from your ears."], regression: "Lift for just 2-3 seconds at a time, or use the arms of a sturdy chair.", src: "D" },
      { id: "CP1", name: "Tuck L-sit", criterion: "3 holds of 20 seconds", metric: "hold_s", sets: 3, target: 20, cues: ["Push down until your bottom lifts, then pull your knees to your chest.", "Lift one foot first, then the other."], regression: "Lift one foot at a time.", src: "D" },
      { id: "CP1b", name: "One-leg L-sit", criterion: "3 holds of 10 seconds each side", metric: "hold_s_each_side", sets: 3, target: 10, implied: true, cues: ["From the tuck, straighten one leg out in front.", "Swap legs each time."], src: "D" },
      { id: "CP2", name: "L-sit", criterion: "3 holds of 30 seconds", metric: "hold_s", sets: 3, target: 30, cues: ["Push down hard, then lift both straight legs together.", "Point your toes and squeeze the fronts of your thighs."], regression: "One leg straight, the other tucked.", src: "BT, D" },
      { id: "CP3", name: "L-sit with hips forward", criterion: "3 holds of 5-10 seconds", metric: "hold_s", sets: 3, target: 5, cues: ["Builds shoulder strength that helps you go from L-sit to handstand."], src: "AN" },
      { id: "CP4", name: "Tuck V-sit", criterion: "3 holds of 10 seconds", metric: "hold_s", sets: 3, target: 10, cues: ["Push your hips forward and up."], src: "AN, D" },
      { id: "CP5", name: "One-leg V-sit", criterion: "3 holds of 5 seconds each side", metric: "hold_s_each_side", sets: 3, target: 5, cues: ["Straighten your knee slowly. Tight hamstrings (back of the thighs) usually hold people back."], src: "AN" },
      { id: "CP6", name: "V-sit", criterion: "3 holds of 5-10 seconds, legs lifted high", metric: "hold_s", sets: 3, target: 5, cues: ["A wide-leg V-sit is an in-between step."], src: "AN, NM" },
      { id: "CP7", name: "Manna (hips behind the hands)", criterion: "2 seconds, legs level with the floor", metric: "hold_s", target: 2, optional: true, cues: ["Very hard. You can skip it."], src: "NM" },
    ],
  ),
  skill(
    {
      id: "AB", name: "Arm balances: crow, crane, elbow lever", kind: "mixed", equipment: ["P"], priority: "parked", straightArm: false,
      notes: "Hard on the wrists. The crane needs more bend in your wrists and more strength leaning forward; planche leans help.",
    },
    [
      { id: "AB0", name: "Crow with your toes touching", criterion: "3 holds of 10 seconds, toes barely pressing", metric: "hold_s", sets: 3, target: 10, requires: ["HS0"], implied: true, cues: ["Crouch with your hands flat on the floor and your knees resting on your bent elbows.", "Lean forward until most of your weight is on your hands.", "Put a cushion in front of you in case you tip."], regression: "Crouch and gently rock your weight onto your hands and back.", src: "AN, D" },
      { id: "AB1", name: "Crow (bent arms)", criterion: "3 holds of 30 seconds", metric: "hold_s", sets: 3, target: 30, cues: ["Press into the heels of your hands to tip further forward."], regression: "Leave one toe on the floor.", src: "AN, D" },
      { id: "AB2", name: "Crane (straight arms)", criterion: "3 holds of 10 seconds, building to 15 seconds", metric: "hold_s", sets: 3, target: 10, straightArm: true, cues: ["Knees high on your upper arms, back rounded, eyes a little ahead.", "Practise with a cushion in front of you."], regression: "The crow, or planche leans.", src: "U, AN" },
      { id: "AB3", name: "Crow to tucked handstand", criterion: "3 good-form goes (use a wall to be safe)", metric: "reps", target: 3, straightArm: true, extra: ["HS2", "HS2b"], cues: ["Helps you learn the press to handstand."], src: "AN, D" },
      { id: "AB4a", name: "Elbow lever with your toes touching", criterion: "2 holds of 10 seconds, toes barely pressing", metric: "hold_s", sets: 2, target: 10, requires: ["PU4"], implied: true, cues: ["Kneel with your hands on the floor, fingers pointing back or out to the sides.", "Tuck both elbows into your stomach, just inside your hips.", "Lean forward until your toes barely press the floor."], regression: "Practise the lean with your knees on the floor.", src: "U" },
      { id: "AB4", name: "Elbow lever", criterion: "2 holds of 15-20 seconds", metric: "hold_s", sets: 2, target: 15, requires: ["AB4a"], cues: ["Dig both elbows into your stomach, just inside your hips, then lean forward until your feet lift."], src: "U" },
      { id: "AB5", name: "One-arm elbow lever", criterion: "3 holds of 5 seconds each side", metric: "hold_s_each_side", sets: 3, target: 5, optional: true, requires: ["AB4"], cues: ["Very hard on the wrist; not a priority.", "One coach does this before the one-arm handstand weight shifts."], src: "SJ" },
    ],
  ),
  skill(
    {
      id: "HFL", name: "Human flag", kind: "strength", equipment: ["V"], requiresEquipment: ["V"], priority: "parked", straightArm: true, optionalSkill: true,
      notes: "Needs an upright pole or wall bars. Push with your bottom arm and pull with your top arm, both arms straight.",
    },
    [
      { id: "HFL1", name: "Side plank", criterion: "3 holds of 20-45 seconds each side", metric: "hold_s_each_side", sets: 3, target: 20, straightArm: false, cues: ["Builds the muscles at the sides of your waist."], src: "SK(low)" },
      { id: "HFL2", name: "Upright flag hold", criterion: "10-20 seconds", metric: "hold_s", target: 10, cues: ["Don't skip it: it teaches one arm to push while the other pulls."], extra: ["PB6", "PU6"], needs: ["V"], src: "CFAM" },
      { id: "HFL3", name: "Tucked flag", criterion: "10-15 seconds", metric: "hold_s", target: 10, regression: "A flag at a slant, using two bars.", needs: ["V"], src: "SK, CFAM" },
      { id: "HFL4", name: "One-leg flag", criterion: "5-10 seconds each side", metric: "hold_s_each_side", target: 5, cues: ["From the tucked flag, straighten your top leg.", "Keep pushing hard with the bottom arm."], needs: ["V"], src: "SK" },
      { id: "HFL5", name: "Wide-leg flag", criterion: "5 seconds each side", metric: "hold_s_each_side", target: 5, optional: true, cues: ["You can skip it if your hips are tight."], needs: ["V"], src: "FV" },
      { id: "HFL6", name: "Full human flag", criterion: "5 seconds each side, legs together", metric: "hold_s_each_side", target: 5, cues: ["Push with the bottom arm and pull with the top one.", "Squeeze everything so your hips don't drop."], needs: ["V"], src: "FV" },
    ],
  ),
  skill(
    {
      id: "OAP", name: "One-arm pull-up", kind: "strength", equipment: ["B"], requiresEquipment: ["B"], priority: "parked", straightArm: false, optionalSkill: true,
      notes: "Hard on the elbows. Train both arms the same amount. Never drop quickly into a one-arm hang. One coach suggests starting one-arm work only once you can do about 15 chin-ups (pull-ups with palms facing you).",
    },
    [
      { id: "OAP1", name: "12 pull-ups, no swinging", criterion: "12 in a row, starting from a full hang", metric: "reps", target: 12, extra: ["PB7"], cues: ["Start each one from straight arms.", "Pull until your chin is over the bar, then lower slowly."], src: "FV" },
      { id: "OAP2", name: "Archer pull-ups", criterion: "5 each side", metric: "reps_each_side", target: 5, cues: ["Use the straight arm less and less over time."], src: "FV" },
      { id: "OAP3", name: "One-arm pull-ups with a little help (towel or band)", criterion: "3 each side, with the helping hand on the towel at eye level or lower", metric: "reps_each_side", target: 3, cues: ["Move the helping hand lower over time."], src: "FV" },
      { id: "OAP4", name: "One-arm slow lowering", criterion: "Take 10 seconds to lower, each arm", metric: "hold_s_each_side", target: 10, cues: ["Stop the set before you lose control."], src: "FV" },
      { id: "OAP5", name: "One-arm pull-up", criterion: "1 each side", metric: "reps_each_side", target: 1, cues: ["Squeeze the bar hard and pull your elbow down to your side.", "Let your body turn a little toward the working arm."], src: "-" },
    ],
  ),
  skill(
    {
      id: "OPU", name: "One-arm push-up", kind: "strength", equipment: [], priority: "parked", straightArm: false, optionalSkill: true,
      notes: "Hard on the elbows. Train both arms the same amount. If your whole body twists, it's too early.",
    },
    [
      { id: "OPU0", name: "One-arm push-ups on a wall", criterion: "3 sets of 8 each side", metric: "reps_each_side", sets: 3, target: 8, extra: ["PU5"], implied: true, cues: ["Stand an arm's length from a wall with your feet wide.", "Put one hand on the wall in front of your chest and the other behind your back.", "Lower slowly without letting your body twist."], regression: "Stand closer to the wall.", src: "SF" },
      { id: "OPU1", name: "Archer push-ups", criterion: "3 sets of 6-8 each side", metric: "reps_each_side", sets: 3, target: 6, cues: ["Get good at normal push-ups and close-hands (diamond) push-ups first."], extra: ["PU7"], src: "SK, D" },
      { id: "OPU2", name: "One-arm push-ups on a bench", criterion: "3 sets of 6-8 each side", metric: "reps_each_side", sets: 3, target: 6, cues: ["Put your feet wide apart and your working hand under your chest.", "If your whole body twists, it's too early."], regression: "Use something higher, like a table.", src: "SF, D" },
      { id: "OPU2b", name: "One-arm push-ups on a low step", criterion: "3 sets of 5 each side", metric: "reps_each_side", sets: 3, target: 5, implied: true, cues: ["The lower the step, the harder it gets.", "Keep your hips level with the floor."], regression: "Lower down slowly on one arm and push up with both.", src: "SF" },
      { id: "OPU3", name: "One-arm push-ups on the floor", criterion: "3 sets of 3-5 each side", metric: "reps_each_side", sets: 3, target: 3, cues: ["Feet wide, hand under your chest, stomach tight.", "Lower slowly and stop before your body twists."], src: "SF, SK" },
    ],
  ),
  skill(
    {
      id: "PS", name: "Pistol squat", kind: "strength", equipment: [], priority: "parked", straightArm: false, optionalSkill: true,
      notes: "Balance and bendy ankles matter as much as strength. If one leg is weaker, working up from the bottom of the squat helps.",
    },
    [
      { id: "PS1", name: "Deep squats, heels down", criterion: "10 squats all the way down with your heels on the floor", metric: "check", target: 1, extra: ["SQ4"], easier: "SQ2", cues: ["Check how far your ankles bend."], src: "SK, D" },
      { id: "PS2", name: "Pistol squat onto a box", criterion: "3 sets of 5 each leg, lowering slowly", metric: "reps_each_side", sets: 3, target: 5, cues: ["Sit back onto a box with your other leg held out in front."], src: "TH" },
      { id: "PS3", name: "Pistol squat holding on", criterion: "3 sets of 5 each leg, holding a support with one hand only", metric: "reps_each_side", sets: 3, target: 5, cues: ["Use as little help as you can."], src: "TH, D" },
      { id: "PS4", name: "Slow-lowering pistol squat", criterion: "3 sets of 3-5 each leg", metric: "reps_each_side", sets: 3, target: 3, cues: ["Lower down on one leg, stand up on both."], src: "RF" },
      { id: "PS5", name: "Full pistol squat", criterion: "3 sets of 3-5 each leg", metric: "reps_each_side", sets: 3, target: 3, cues: ["Hold your arms and your free leg out in front for balance.", "Sit back and down slowly, then push through your whole foot."], src: "GMB" },
    ],
  ),
  // ---------- The basics: where someone who has never trained starts ----------
  skill(
    {
      id: "PU", name: "Push-up", kind: "strength", equipment: [], priority: "secondary", straightArm: false, basic: true,
      notes: "The base for every pushing move. The higher your hands, the easier it is, so start at a wall and work your way down to the floor.",
    },
    [
      { id: "PU1", name: "Push-ups against a wall", criterion: "3 sets of 10", metric: "reps", sets: 3, target: 10, implied: true, cues: ["Stand an arm's length from a wall and put your hands on it at chest height.", "Bend your elbows until your nose nearly touches the wall, then push back.", "Keep your body straight from head to heels."], src: "D" },
      { id: "PU2", name: "Push-ups with hands on a table", criterion: "3 sets of 8", metric: "reps", sets: 3, target: 8, implied: true, cues: ["Use a heavy table or kitchen counter that can't slide.", "Walk your feet back until your body is one straight line.", "Lower your chest to the edge, then push away."], regression: "Use something higher, or go back to the wall.", src: "D" },
      { id: "PU3", name: "Push-ups with hands on a low step", criterion: "3 sets of 8", metric: "reps", sets: 3, target: 8, implied: true, cues: ["Use a stair, a low bench or a sturdy box.", "Squeeze your stomach and bottom so your hips don't sag.", "Point your elbows back a little, not straight out to the sides."], regression: "Use a higher step.", src: "D" },
      { id: "PU4", name: "First push-ups on the floor", criterion: "3 in a row", metric: "reps", target: 3, implied: true, cues: ["Hands just wider than your shoulders, body in one straight line.", "Lower until your chest is a fist away from the floor.", "Push the floor away all at once, hips and chest together."], regression: "Lower down slowly, put your knees down, and push back up.", src: "D" },
      { id: "PU5", name: "Push-ups, sets of 5", criterion: "3 sets of 5", metric: "reps", sets: 3, target: 5, implied: true, cues: ["Rest 2 minutes between sets so each one is a good one.", "Stop the set when your hips start to sag."], regression: "Do your last few push-ups with your knees on the floor.", src: "D" },
      { id: "PU6", name: "Push-ups, sets of 10", criterion: "3 sets of 10", metric: "reps", sets: 3, target: 10, implied: true, cues: ["Take 2 seconds to lower and 1 second to push up.", "Keep your neck in line with your back."], src: "D" },
      { id: "PU7", name: "Close-hands push-ups", criterion: "3 sets of 8, hands under your chest", metric: "reps", sets: 3, target: 8, implied: true, cues: ["Put your hands close together under your chest.", "Keep your elbows close to your sides."], regression: "Move your hands a little wider.", src: "SK" },
    ],
  ),
  skill(
    {
      id: "PB", name: "Pull-up", kind: "strength", equipment: ["B", "R"], priority: "secondary", straightArm: false, basic: true,
      notes: "The base for every pulling move. Most people can't do one pull-up when they start, and that's fine. Rows and slow lowering get you there. From the third step on you need a bar or rings.",
    },
    [
      { id: "PB1", name: "Standing rows in a doorway", criterion: "3 sets of 10", metric: "reps", sets: 3, target: 10, implied: true, cues: ["Hold both sides of a solid door frame, or a post, at chest height.", "Put your feet close to it, lean back with straight arms, then pull your chest in.", "The further your feet go forward, the harder it is."], src: "D" },
      { id: "PB2", name: "Rows under a low bar or table", criterion: "3 sets of 8", metric: "reps", sets: 3, target: 8, implied: true, cues: ["Use a low bar, or a heavy table that can't tip. Test it first by pulling gently.", "Lie underneath, hold the edge, and keep your body straight.", "Pull your chest up to it, then lower slowly."], regression: "Bend your knees and put your feet flat on the floor.", src: "D" },
      { id: "PB3", name: "Hanging from a bar", criterion: "2 hangs of 30 seconds", metric: "hold_s", sets: 2, target: 30, needs: ["B", "R"], implied: true, cues: ["Hold the bar with your thumbs wrapped around it.", "Pull your shoulders gently down, away from your ears."], regression: "Keep your toes on a chair to take some of your weight.", src: "D" },
      { id: "PB4", name: "Lowering slowly from the top", criterion: "5 goes, each taking 5 seconds to lower", metric: "reps", target: 5, goes: true, needs: ["B", "R"], implied: true, cues: ["Step or jump up so your chin is over the bar.", "Lower yourself as slowly as you can, until your arms are straight.", "Stop when you can't slow the way down any more."], regression: "Keep one foot on a chair to help.", src: "D" },
      { id: "PB5", name: "First pull-up", criterion: "1 pull-up from straight arms, chin over the bar", metric: "reps", target: 1, needs: ["B", "R"], implied: true, cues: ["Start from a still hang with straight arms.", "Pull your elbows down to your sides.", "No kicking or swinging."], regression: "Loop a stretchy band over the bar and stand in it.", src: "D" },
      { id: "PB6", name: "5 pull-ups", criterion: "5 in a row", metric: "reps", target: 5, needs: ["B", "R"], implied: true, cues: ["Lower all the way down each time.", "Do several short sets of 1-3 and rest well between them."], src: "D" },
      { id: "PB7", name: "10 pull-ups", criterion: "10 in a row", metric: "reps", target: 10, needs: ["B", "R"], implied: true, cues: ["Keep your body still and tight.", "Breathe out as you pull."], src: "D" },
    ],
  ),
  skill(
    {
      id: "DP", name: "Dip", kind: "strength", equipment: ["P", "D", "R"], priority: "parked", straightArm: false, basic: true,
      notes: "Pushing yourself up between two bars. It builds the strength to get over the bar in a muscle-up. Go only as low as feels fine on your shoulders. From the second step on you need bars or rings.",
    },
    [
      { id: "DP1", name: "Chair dips, feet on the floor", criterion: "3 sets of 8", metric: "reps", sets: 3, target: 8, implied: true, cues: ["Use a heavy chair against a wall so it can't slide.", "Hands on the edge, feet out in front. Bend your elbows and lower.", "Stop when your upper arms are level with the floor. Going lower strains your shoulders."], src: "D" },
      { id: "DP2", name: "Holding yourself up on bars", criterion: "3 holds of 15 seconds", metric: "hold_s", sets: 3, target: 15, needs: ["P", "D", "R"], implied: true, cues: ["Arms straight, shoulders pushed down away from your ears.", "On low bars, bend your knees to keep your feet off the floor."], regression: "Keep your toes lightly on the floor.", src: "D" },
      { id: "DP3", name: "Lowering slowly on bars", criterion: "5 goes, each taking 5 seconds to lower", metric: "reps", target: 5, goes: true, needs: ["P", "D", "R"], implied: true, cues: ["Start at the top with straight arms and lower as slowly as you can.", "Step back up to the top instead of pushing."], regression: "Keep your toes on the floor to help.", src: "D" },
      { id: "DP4", name: "First dips", criterion: "3 in a row", metric: "reps", target: 3, needs: ["P", "D", "R"], implied: true, cues: ["Lean forward a little and keep your elbows pointing back.", "Lower until your upper arms are level with the floor."], regression: "Loop a stretchy band under your knees.", src: "D" },
      { id: "DP5", name: "Dips, sets of 8", criterion: "3 sets of 8", metric: "reps", sets: 3, target: 8, needs: ["P", "D", "R"], implied: true, cues: ["Straighten your arms fully at the top each time.", "Rest 2 minutes between sets."], src: "D" },
    ],
  ),
  skill(
    {
      id: "SQ", name: "Squat", kind: "strength", equipment: [], priority: "secondary", straightArm: false, basic: true,
      notes: "Strong legs help with everything, and squats are the way into the one-leg pistol squat. Go only as low as you can with your heels on the floor.",
    },
    [
      { id: "SQ1", name: "Sit down and stand up from a chair", criterion: "3 sets of 10, without using your hands", metric: "reps", sets: 3, target: 10, implied: true, cues: ["Feet as wide as your hips, arms out in front.", "Push your hips back and sit down slowly.", "Stand up by pushing through your whole foot."], src: "D" },
      { id: "SQ2", name: "Squats", criterion: "3 sets of 12", metric: "reps", sets: 3, target: 12, implied: true, cues: ["Lower until your thighs are about level with the floor.", "Keep your heels down and your chest up.", "Let your knees point the same way as your toes."], regression: "Hold on to a door frame, or squat down to a chair.", src: "D" },
      { id: "SQ3", name: "Split squats", criterion: "3 sets of 8 each leg", metric: "reps_each_side", sets: 3, target: 8, implied: true, cues: ["Take one big step forward and stay there.", "Lower your back knee until it's just above the floor.", "Push up through your front foot."], regression: "Hold on to a wall, or go only halfway down.", src: "SK" },
      { id: "SQ4", name: "Split squats, back foot raised", criterion: "3 sets of 8 each leg", metric: "reps_each_side", sets: 3, target: 8, implied: true, cues: ["Rest the top of your back foot on a chair or step behind you.", "Most of your weight stays on the front leg."], regression: "Use a lower step.", src: "SK" },
    ],
  ),
  skill(
    {
      id: "CO", name: "Core strength", kind: "strength", equipment: [], priority: "secondary", straightArm: false, basic: true,
      notes: "Your core is your stomach, sides and lower back. It keeps your body straight in every skill in this app.",
    },
    [
      { id: "CO1", name: "Plank from your knees", criterion: "3 holds of 20 seconds", metric: "hold_s", sets: 3, target: 20, implied: true, cues: ["Rest on your forearms and knees, elbows under your shoulders.", "Make a straight line from your knees to your head.", "Squeeze your stomach and keep breathing."], src: "D" },
      { id: "CO2", name: "Plank", criterion: "3 holds of 30 seconds", metric: "hold_s", sets: 3, target: 30, implied: true, cues: ["Forearms and toes on the floor, body in one straight line.", "Squeeze your bottom so your hips don't sag."], regression: "Put your knees down for the last few seconds.", src: "U" },
      { id: "CO3", name: "Hollow hold, knees bent", criterion: "3 holds of 20 seconds", metric: "hold_s", sets: 3, target: 20, implied: true, cues: ["Lie on your back with your knees over your hips.", "Press your lower back flat into the floor.", "Lift your head and shoulders and reach your arms forward."], regression: "Hold the backs of your knees.", src: "U" },
      { id: "CO4", name: "Hollow hold, legs straight", criterion: "3 holds of 30 seconds", metric: "hold_s", sets: 3, target: 30, implied: true, cues: ["Same as before, with straight legs just above the floor and arms by your ears.", "If your lower back lifts off the floor, raise your legs higher."], regression: "Bend one knee, or lift your legs higher.", src: "U, D" },
    ],
  ),
];

export const GATES: Gate[] = [
  {
    id: "OA0", name: "Ready for the one-arm handstand?",
    description: "Have these before you start one-arm training. Starting too early is the most common mistake. This list only advises; it never stops you.",
    requires: ["HS6", "PR6"], recommended: ["HS7", "PR7"],
    manualChecks: ["You can tuck and widen your legs in a handstand and stay in control", "Your legs open wide to the sides, standing and sitting"],
  },
  {
    id: "PRESS", name: "Ready for the press to handstand?",
    description: "Control in the knees-on-elbows toe lift, strength to lift your legs, and a comfortable handstand.",
    requires: ["PR2", "CP2", "HS5"], manualChecks: ["Sitting with legs straight, you can lift your heels off the floor with control"],
  },
  {
    id: "MUG", name: "Ready for the muscle-up?",
    description: "Pulling high enough, dips on a single bar, and the move over the top. 15 pull-ups and 15 dips is a rough guide, not a rule.",
    requires: ["MU2", "MU4", "MU5"], recommended: ["MU1", "MU3"],
    manualChecks: ["You've practised the getting-over-the-bar drills (curved pulls, slow lowering)"],
  },
  {
    id: "OAPG", name: "Ready for the one-arm pull-up?",
    description: "12 pull-ups in a row and archer pull-ups before one-arm work.",
    requires: ["OAP1", "OAP2"], manualChecks: ["About 15 chin-ups in a row (one coach's suggestion)"],
  },
  {
    id: "HSPUG", name: "Ready for the handstand push-up?",
    description: "A 30-second wall handstand and pike push-ups before the slow wall lowering.",
    requires: ["HSU1", "HSU2"], manualChecks: [],
  },
];

export const HABITS: Habit[] = [
  { id: "PREP1", name: "Wrist warm-up", dose: "Before every session where your hands hold your weight: wrist circles, palm rocks, finger push-ups and the knees-on-elbows test. 10-15 minutes of wrist work a session is said to help protect them.", frequency: "daily", src: "GMB, D" },
  { id: "PREP2", name: "Daily handstand balance practice", dose: "5-10 minutes of easy kick-ups, wall holds, and lifting one foot off the wall at a time.", frequency: "daily", src: "BKM, SK" },
  { id: "PREP3", name: "Shoulder stretch hanging behind you", dose: "30 seconds hanging with your arms behind you (German hang), 2-3 times a week, only as far as your shoulders allow.", frequency: "weekly", weeklyTarget: 2, src: "FV, D" },
  { id: "PREP4", name: "Leg and hip stretches", dose: "At least 10 minutes a week each for: legs wide, sitting legs wide, and sitting legs straight (tick once for each stretch).", frequency: "weekly", weeklyTarget: 3, src: "HF, SK(low)" },
  { id: "PREP5", name: "Leg-lifting drills", dose: "Sit with legs straight and lift your heels off the floor: 3 sets of 2 holds of 10-20 seconds.", frequency: "weekly", weeklyTarget: 2, src: "L-sit program doc" },
  { id: "PREP6", name: "Hollow body hold", dose: "3 holds of 30 seconds.", frequency: "weekly", weeklyTarget: 2, src: "U" },
];

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  P: "Parallettes", B: "Pull-up bar", W: "Wall", R: "Rings", V: "Upright pole or wall bars", D: "Single straight bar for dips",
};
