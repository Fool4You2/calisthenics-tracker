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
  cues?: string[];
  regression?: string;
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
    if (d.regression) step.regression = d.regression;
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
      { id: "HS1", name: "Basic strength checks", criterion: "Plank with feet up the wall for 60 seconds (pushing tall through your shoulders); hollow body hold for 45 seconds; 15 shoulder taps on each side with your hips high", metric: "check", target: 1, cues: ["Warm up your joints first.", "Warm up your wrists every session."], src: "D" },
      { id: "HS2", name: "Chest-to-wall handstand", criterion: "3 holds of 20-30 seconds with good form, arms straight", metric: "hold_s", sets: 3, target: 20, cues: ["Start in a push-up position with your feet at the wall, then walk your feet up and your hands in.", "Bring your hands in until they're under your hips.", "Arms straight, shoulders pushed up toward your ears."], regression: "Walk only part of the way up, so your body is at an angle, and hold 20-30 seconds there.", src: "HF" },
      { id: "HS3", name: "Kicking up and falling out safely", criterion: "Kick up so your heels only lightly touch the wall, 5 times out of 5; cartwheel out safely to both sides", metric: "check", target: 1, cues: ["Kick gently, not hard.", "Being scared of falling makes balancing harder, so practise cartwheeling out and doing cartwheels on the floor."], src: "HF" },
      { id: "HS4", name: "First handstands without a wall", criterion: "A 10-second handstand without a wall", metric: "hold_s", target: 10, cues: ["From the wall, lift one foot off, then the other, to find your balance.", "If you start to tip over, press your fingers into the floor."], src: "FV, HF" },
      { id: "HS5", name: "30 seconds without a wall", criterion: "30 seconds without a wall, no big arch in your back", metric: "hold_s", target: 30, cues: ["Come down as soon as your back starts to arch.", "Film yourself.", "Keep doing most of your practice at the wall for now."], src: "FV, HF" },
      { id: "HS6", name: "60 seconds without a wall", criterion: "60 seconds, and you can get there on most kick-ups", metric: "hold_s", target: 60, cues: ["You need this before training the press or the one-arm handstand.", "Coaches suggest anywhere from 30-60 seconds up to over a minute here."], src: "HF, BM" },
      { id: "HS7", name: "90 seconds and moving your legs", criterion: "90 seconds without a wall; move your legs between straight, tucked and wide on two hands (only count it if you stayed in control)", metric: "hold_s", target: 90, cues: ["Coaches suggest reaching this before the one-arm handstand."], src: "HF" },
    ],
  ),
  skill(
    {
      id: "PR", name: "Press to handstand", kind: "mixed", equipment: ["W"], priority: "secondary", straightArm: false,
      notes: "These steps are different ways to practise, not a strict order. Tips: push the floor away hard with straight arms, lift your hips high, and open your legs wide to the sides.",
    },
    [
      { id: "PR1", name: "Hips-high starting hold", criterion: "Hold 5 seconds, building up to 30 seconds", metric: "hold_s", target: 30, requires: [], cues: ["Shoulders right over your hands.", "Push tall through your shoulders, toward your ears.", "Fingers turned out a little."], src: "GMB" },
      { id: "PR2", name: "Knees-on-elbows toe lift", criterion: "5 slow, controlled goes", metric: "reps", target: 5, requires: [], cues: ["This also tests whether your wrists and shoulders are ready for pressing."], src: "GMB" },
      { id: "PR3", name: "Straight-leg lifts, 4 levels", criterion: "Level 1: 3 rounds of 1 minute non-stop, with 1 minute rest; then levels 2, 3 and 4", metric: "check", target: 1, requires: ["PR2"], cues: ["One coach says these alone can take you all the way to a full press.", "You need strength to lift your legs up toward your body."], src: "GMB" },
      { id: "PR4", name: "Roll up the wall, then lower down slowly", criterion: "5 good-form goes with full rest between", metric: "reps", target: 5, requires: ["PR2", "HS2"], cues: ["Move your hands further from the wall as you get better."], src: "GMB" },
      { id: "PR5", name: "Hop into a wide-leg handstand, then lower slowly", criterion: "5 good-form goes", metric: "reps", target: 5, requires: ["PR4", "HS4"], cues: ["A few good ones beat lots of sloppy ones. Stop when your form slips."], src: "GMB" },
      { id: "PR6", name: "Wide-leg press to handstand", criterion: "1 good-form press, then 3 in a row", metric: "reps", target: 3, requires: ["PR3", "PR5"], cues: ["You need this before starting the one-arm handstand."], src: "HF, D" },
      { id: "PR7", name: "Legs-together press to handstand", criterion: "3 good-form presses in a row, leaning forward as little as you can", metric: "reps", target: 3, requires: ["PR6"], cues: ["Coaches suggest this before the harder one-arm handstand shapes."], src: "HF" },
    ],
  ),
  skill(
    {
      id: "HSU", name: "Handstand push-up", kind: "strength", equipment: ["W", "P"], priority: "secondary", straightArm: false,
      notes: "Your next big goal is wall handstand push-ups, all the way down (you can change this in setup). Do these first in a session, with a day or two of rest between sessions.",
    },
    [
      { id: "HSU1", name: "Pike push-up, feet on a box", criterion: "3 sets of 6", metric: "reps", sets: 3, target: 6, regression: "Hands on a bench, then hands on the floor.", src: "FB" },
      { id: "HSU2", name: "Wall handstand hold", criterion: "30 seconds, arms and body straight", metric: "hold_s", target: 30, cues: ["The same straight body as the chest-to-wall handstand."], src: "FB" },
      { id: "HSU3", name: "Slow lowering at the wall", criterion: "5 goes, each taking 3-5 seconds to lower", metric: "reps", target: 5, cues: ["Lower onto a mat, then walk your feet down the wall to start again."], src: "FB" },
      { id: "HSU4", name: "Part-way wall handstand push-ups", criterion: "3 in a row, lowering onto a single mat", metric: "reps", target: 3, cues: ["Start from a stack of mats, and take one away at a time."], src: "FB" },
      { id: "HSU5", name: "Wall handstand push-ups, all the way down", criterion: "3 sets of 3-5, head lightly touching the floor", metric: "reps", sets: 3, target: 3, cues: ["This is your next big goal."], src: "D" },
      { id: "HSU6", name: "Wall handstand push-ups, hands raised", criterion: "3 sets of 5", metric: "reps", sets: 3, target: 5, cues: ["Hands on parallettes, so your head can go lower than your hands."], src: "D" },
      { id: "HSU7", name: "Slow lowering with no wall", criterion: "1-3 slow, controlled goes", metric: "reps", target: 1, extra: ["HS5"], cues: ["You need a steady 30-60 second handstand without a wall first.", "Do only a few."], src: "CF, D" },
      { id: "HSU8", name: "Handstand push-up with no wall", criterion: "1 good-form push-up", metric: "reps", target: 1, extra: ["HS6"], cues: ["A long-term goal; it can take years."], src: "CF" },
    ],
  ),
  skill(
    {
      id: "OA", name: "One-arm handstand", kind: "technique", equipment: ["W", "P"], priority: "parked", straightArm: false,
      notes: "The big long-term goal. Learn it with legs wide first, hands close together, on a firm floor. Point your index fingers forward, keep your shoulders over your hands, and look at the floor between your index finger and thumb. Try each step at the wall first, then go back one step when you try it without the wall. For most people the first wide-leg one-arm handstand takes 1.5-3 years. Check the readiness list before starting.",
    },
    [
      { id: "OA1", name: "Wide legs, hands close together", criterion: "3 holds of 20-30 seconds at the wall", metric: "hold_s", sets: 3, target: 20, requires: ["HS6", "PR6"], cues: ["Start every one-arm session with this."], src: "GMB, D" },
      { id: "OA2", name: "Shifting your weight hand to hand", criterion: "3-5 sets of 10 slow shifts each side", metric: "reps_each_side", sets: 3, target: 10, cues: ["Your shoulder stays over your hand.", "Keep a straight line from your hand up to your hip."], src: "GMB, BKM" },
      { id: "OA3", name: "Dropping a hip to the side", criterion: "5 controlled goes each side", metric: "reps_each_side", target: 5, cues: ["Move from your hip, not your shoulder."], src: "GMB, D" },
      { id: "OA4", name: "Free hand on five fingertips", criterion: "10 seconds each side", metric: "hold_s_each_side", target: 10, cues: ["Move on only once your fingertips are barely pressing."], src: "GMB, BM" },
      { id: "OA5", name: "Free hand on three fingertips", criterion: "10 seconds each side", metric: "hold_s_each_side", target: 10, src: "BM" },
      { id: "OA6", name: "Free hand on two fingertips", criterion: "10 seconds each side", metric: "hold_s_each_side", target: 10, src: "BM" },
      { id: "OA7", name: "Free hand on one fingertip", criterion: "10 seconds each side", metric: "hold_s_each_side", target: 10, src: "BM" },
      { id: "OA8", name: "Free hand off the floor", criterion: "5 seconds each side", metric: "hold_s_each_side", target: 5, cues: ["Your free hand floats just above the floor."], src: "GMB" },
      { id: "OA9", name: "Free arm out to the side", criterion: "3-5 seconds each side", metric: "hold_s_each_side", target: 3, cues: ["Straighten your elbow and slowly reach the arm out.", "Don't pull your shoulder back or fling your arm out."], src: "GMB, D" },
      { id: "OA10", name: "One-arm handstand, legs wide", criterion: "At least 10 seconds each side; 15-20 seconds is better", metric: "hold_s_each_side", target: 10, cues: ["For most people this takes 1.5-3 years.", "For extra balance practice early on, try the one-arm elbow lever."], src: "HF" },
      { id: "OA11", name: "One-arm handstand, legs together", criterion: "Several one-arm handstands in a row, switching arms", metric: "check", target: 1, extra: ["HS7", "PR7"], cues: ["You need a 90-second straight handstand and several legs-together presses in a row first."], src: "HF" },
    ],
  ),
  skill(
    {
      id: "PL", name: "Planche", kind: "strength", equipment: ["P"], priority: "secondary", straightArm: true,
      notes: "Hard on your wrists and the front of your elbows. Do it first in a strength session. Rough guesses from other people's experience: tucked planche in 1-6 months, flat-back tucked planche in 3-9 months, wide-leg planche in 6 months to 2 years.",
    },
    [
      { id: "PL1", name: "Planche lean", criterion: "3 holds of 10-12 seconds, shoulders past your wrists, arms straight", metric: "hold_s", sets: 3, target: 10, cues: ["This also builds strength for the crane.", "Leaning with your legs wide apart is an easier version."], src: "AN, SK" },
      { id: "PL2", name: "Leaning push-up, hands by your hips", criterion: "3 sets of 6-10", metric: "reps", sets: 3, target: 6, straightArm: false, cues: ["Builds the pushing strength the planche needs."], src: "U" },
      { id: "PL3", name: "Tuck planche", criterion: "First holds of 3-5 seconds, then 3 holds of 10-15 seconds", metric: "hold_s", sets: 3, target: 10, cues: ["Knees to your chest, feet off the floor, arms straight."], src: "GMB, D" },
      { id: "PL4", name: "Flat-back tuck planche", criterion: "10 seconds with a flat back", metric: "hold_s", target: 10, cues: ["Lots of people get stuck here for a while. Build up with plenty of 10-20 second holds."], src: "FV" },
      { id: "PL4b", name: "One-leg planche", criterion: "5 seconds", metric: "hold_s", target: 5, optional: true, cues: ["An extra step you can skip."], src: "FV, AN" },
      { id: "PL5", name: "Wide-leg planche", criterion: "5 seconds", metric: "hold_s", target: 5, cues: ["The wider your legs, the easier it is."], src: "FV, AN" },
      { id: "PL6", name: "Full planche", criterion: "5 seconds, legs together", metric: "hold_s", target: 5, src: "FV" },
    ],
  ),
  skill(
    {
      id: "FL", name: "Front lever", kind: "strength", equipment: ["B", "R"], priority: "parked", straightArm: true,
      notes: "Mostly works your back, with straight arms. Being good at pull-ups doesn't mean you're ready for it. Taller people have more body to hold level, so it takes them longer. Fits into Day 2.",
    },
    [
      { id: "FL1", name: "Hanging with shoulders pulled down", criterion: "3 sets of 8-10 shoulder pulls; hang with your shoulders pulled down for 30 seconds", metric: "check", target: 1, cues: ["Arms straight; pull your shoulders down and back."], src: "FV, D" },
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
      id: "BL", name: "Back lever", kind: "strength", equipment: ["B", "R"], priority: "parked", straightArm: true,
      notes: "Hard on your elbows and shoulders. Often easier to learn than the front lever. Rings are kinder to your wrists. Palms facing away puts more strain on your biceps and elbows; palms facing you puts more on your shoulders.",
    },
    [
      { id: "BL1", name: "Turning over and hanging behind", criterion: "5 slow turns through your arms (skin the cat); 30 seconds in the stretched hang behind you (German hang) with no pain", metric: "check", target: 1, cues: ["Stop at a strong stretch, never at pain.", "How far you can go grows over weeks."], src: "FV, BKM" },
      { id: "BL2", name: "Tuck back lever", criterion: "3 holds of 5-10 seconds (another coach says 30 seconds)", metric: "hold_s", sets: 3, target: 5, altTarget: 30, cues: ["Lower into it from hanging upside down, with straight arms."], src: "FV" },
      { id: "BL3", name: "Flat-back tuck back lever", criterion: "10 seconds, flat back", metric: "hold_s", target: 10, src: "FV" },
      { id: "BL4", name: "One-leg back lever", criterion: "5-10 seconds each side", metric: "hold_s_each_side", target: 5, optional: true, cues: ["An extra step you can skip."], src: "AN, SK" },
      { id: "BL5", name: "Wide-leg back lever", criterion: "5 seconds", metric: "hold_s", target: 5, src: "FV" },
      { id: "BL6", name: "Full back lever", criterion: "5 seconds, legs together", metric: "hold_s", target: 5, cues: ["Bending at the hips is the most common first mistake."], src: "FV" },
    ],
  ),
  skill(
    {
      id: "MU", name: "Muscle-up", kind: "strength", equipment: ["B", "R"], priority: "parked", straightArm: false,
      notes: "What usually holds people back is pulling high enough (chest or lower to the bar) and getting over the top. 15 pull-ups and 15 dips is a rough guide, not a rule. A loose guess: 2-6 months once you can do 5-8 pull-ups.",
    },
    [
      { id: "MU1", name: "Pull-up and dip strength", criterion: "10-15 pull-ups and 10-15 dips, all with good form", metric: "check", target: 1, cues: ["A rough guide, not something you must hit.", "Write down your real best numbers."], src: "CF, BX" },
      { id: "MU2", name: "Chest-to-bar pull-ups", criterion: "5 with good form", metric: "reps", target: 5, cues: ["Pull high and lean back a little.", "Use a band if you need to (mark it as having help)."], src: "BKM, BX" },
      { id: "MU3", name: "Weighted pull-up", criterion: "1-2 pull-ups with extra weight of 20-30% of your body weight", metric: "reps", target: 1, minAddedPctBW: 20, cues: ["Builds pulling power.", "Type the extra kg when you log the set."], src: "BX" },
      { id: "MU4", name: "Dips on a single bar", criterion: "3-5 in a row", metric: "reps", target: 3, cues: ["Dips on two parallel bars aren't enough for a muscle-up on a bar."], src: "BX" },
      { id: "MU5", name: "Fast, high pull-ups", criterion: "3 sets of 6, chest or lower chest to the bar", metric: "reps", sets: 3, target: 6, cues: ["Aim for height, not lots of them."], src: "SK, BX" },
      { id: "MU6", name: "Getting-over-the-bar drills", criterion: "Curved pulls on a low bar, slow lowering from on top, and jumping muscle-ups", metric: "check", target: 1, cues: ["Practise the move over the top of the bar on its own."], src: "SK, BX" },
      { id: "MU7", name: "First bar muscle-up", criterion: "1 muscle-up", metric: "reps", target: 1, src: "-" },
      { id: "MU8", name: "Ring muscle-up", criterion: "5 pull-ups to your chest on rings with your wrists over the rings (false grip); 5 ring dips with a pause", metric: "check", target: 1, optional: true, cues: ["You need rings, and to learn the false grip."], src: "BKM" },
    ],
  ),
  skill(
    {
      id: "CP", name: "L-sit and V-sit", kind: "strength", equipment: ["P"], priority: "secondary", straightArm: false,
      notes: "If your L-sit is stuck, it's usually the muscles that lift your legs, not your stomach. Spend about half your time on holds and half on leg-lifting drills. The V-sit and manna also need flexible hamstrings and hips.",
    },
    [
      { id: "CP1", name: "Tuck L-sit", criterion: "3 holds of 20 seconds", metric: "hold_s", sets: 3, target: 20, src: "D" },
      { id: "CP2", name: "L-sit", criterion: "3 holds of 30 seconds", metric: "hold_s", sets: 3, target: 30, regression: "One leg straight, the other tucked, as an in-between step.", src: "BT, D" },
      { id: "CP3", name: "L-sit with hips forward", criterion: "3 holds of 5-10 seconds; also push up out of the L-sit, building from 3 sets of 3 to 3 sets of 8", metric: "hold_s", sets: 3, target: 5, cues: ["Builds shoulder strength that helps you go from L-sit to handstand."], src: "AN" },
      { id: "CP4", name: "Tuck V-sit", criterion: "3 holds of 10 seconds", metric: "hold_s", sets: 3, target: 10, cues: ["Push your hips forward and up."], src: "AN, D" },
      { id: "CP5", name: "One-leg V-sit", criterion: "3 holds of 5 seconds each side", metric: "hold_s_each_side", sets: 3, target: 5, cues: ["Straighten your knee slowly. Tight hamstrings (back of the thighs) usually hold people back."], src: "AN" },
      { id: "CP6", name: "V-sit", criterion: "3 holds of 5-10 seconds, legs lifted high", metric: "hold_s", sets: 3, target: 5, cues: ["A wide-leg V-sit is an in-between step."], src: "AN, NM" },
      { id: "CP7", name: "Manna (hips behind the hands)", criterion: "2 seconds, legs level with the floor", metric: "hold_s", target: 2, optional: true, cues: ["Very hard. You can skip it."], src: "NM" },
    ],
  ),
  skill(
    {
      id: "AB", name: "Arm balances: crow, crane, elbow lever", kind: "mixed", equipment: ["P"], priority: "secondary", straightArm: false,
      notes: "Hard on the wrists. The crane needs more bend in your wrists and more strength leaning forward; planche leans help.",
    },
    [
      { id: "AB1", name: "Crow (bent arms)", criterion: "3 holds of 30 seconds", metric: "hold_s", sets: 3, target: 30, cues: ["Press into the heels of your hands to tip further forward."], src: "AN, D" },
      { id: "AB2", name: "Crane (straight arms)", criterion: "3 holds of 10 seconds, building to 15 seconds", metric: "hold_s", sets: 3, target: 10, straightArm: true, cues: ["Knees high on your upper arms, back rounded, eyes a little ahead.", "Practise with a cushion in front of you."], regression: "The crow, or planche leans.", src: "U, AN" },
      { id: "AB3", name: "Crow to tucked handstand", criterion: "3 good-form goes (use a wall to be safe)", metric: "reps", target: 3, straightArm: true, extra: ["HS2"], cues: ["Helps you learn the press to handstand."], src: "AN, D" },
      { id: "AB4", name: "Elbow lever", criterion: "2 holds of 15-20 seconds", metric: "hold_s", sets: 2, target: 15, requires: [], cues: ["Dig both elbows into your stomach, just inside your hips, then lean forward until your feet lift."], src: "U" },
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
      { id: "HFL2", name: "Upright flag hold", criterion: "10-20 seconds", metric: "hold_s", target: 10, cues: ["Don't skip it: it teaches one arm to push while the other pulls."], src: "CFAM" },
      { id: "HFL3", name: "Tucked flag", criterion: "10-15 seconds", metric: "hold_s", target: 10, regression: "A flag at a slant, using two bars.", src: "SK, CFAM" },
      { id: "HFL4", name: "One-leg flag", criterion: "5-10 seconds each side", metric: "hold_s_each_side", target: 5, src: "SK" },
      { id: "HFL5", name: "Wide-leg flag", criterion: "5 seconds each side", metric: "hold_s_each_side", target: 5, optional: true, cues: ["You can skip it if your hips are tight."], src: "FV" },
      { id: "HFL6", name: "Full human flag", criterion: "5 seconds each side, legs together", metric: "hold_s_each_side", target: 5, src: "FV" },
    ],
  ),
  skill(
    {
      id: "OAP", name: "One-arm pull-up", kind: "strength", equipment: ["B"], priority: "parked", straightArm: false, optionalSkill: true,
      notes: "Hard on the elbows. Train both arms the same amount. Never drop quickly into a one-arm hang. One coach suggests starting one-arm work only once you can do about 15 chin-ups (pull-ups with palms facing you).",
    },
    [
      { id: "OAP1", name: "Pull-ups, no swinging", criterion: "12 in a row, starting from a full hang", metric: "reps", target: 12, src: "FV" },
      { id: "OAP2", name: "Archer pull-ups", criterion: "5 each side, plus 15 normal pull-ups", metric: "reps_each_side", target: 5, cues: ["Use the straight arm less and less over time."], src: "FV" },
      { id: "OAP3", name: "One-arm pull-ups with a little help (towel or band)", criterion: "3 each side, with the helping hand on the towel at eye level or lower", metric: "reps_each_side", target: 3, cues: ["Move the helping hand lower over time."], src: "FV" },
      { id: "OAP4", name: "One-arm slow lowering", criterion: "Take 10 seconds to lower, each arm", metric: "hold_s_each_side", target: 10, cues: ["Stop the set before you lose control."], src: "FV" },
      { id: "OAP5", name: "One-arm pull-up", criterion: "1 each side", metric: "reps_each_side", target: 1, src: "-" },
    ],
  ),
  skill(
    {
      id: "OPU", name: "One-arm push-up", kind: "strength", equipment: [], priority: "parked", straightArm: false, optionalSkill: true,
      notes: "Hard on the elbows. Train both arms the same amount. If your whole body twists, it's too early.",
    },
    [
      { id: "OPU1", name: "Archer push-ups", criterion: "3 sets of 6-8 each side", metric: "reps_each_side", sets: 3, target: 6, cues: ["Get good at normal push-ups and close-hands (diamond) push-ups first."], src: "SK, D" },
      { id: "OPU2", name: "One-arm push-ups on a wall, then a bench", criterion: "3 sets of 6-8 each side at each height", metric: "reps_each_side", sets: 3, target: 6, cues: ["If your whole body twists, it's too early."], src: "SF, D" },
      { id: "OPU3", name: "One-arm push-ups on the floor", criterion: "3 sets of 3-5 each side", metric: "reps_each_side", sets: 3, target: 3, src: "SF, SK" },
    ],
  ),
  skill(
    {
      id: "PS", name: "Pistol squat", kind: "strength", equipment: [], priority: "parked", straightArm: false, optionalSkill: true,
      notes: "Balance and bendy ankles matter as much as strength. If one leg is weaker, working up from the bottom of the squat helps.",
    },
    [
      { id: "PS1", name: "Squat strength check", criterion: "10 squats all the way down; 3 sets of 10 split squats on each leg", metric: "check", target: 1, cues: ["Check how far your ankles bend."], src: "SK, D" },
      { id: "PS2", name: "Pistol squat onto a box", criterion: "3 sets of 5 each leg, lowering slowly", metric: "reps_each_side", sets: 3, target: 5, cues: ["Sit back onto a box with your other leg held out in front."], src: "TH" },
      { id: "PS3", name: "Pistol squat holding on", criterion: "3 sets of 5 each leg, holding a support with one hand only", metric: "reps_each_side", sets: 3, target: 5, cues: ["Use as little help as you can."], src: "TH, D" },
      { id: "PS4", name: "Slow-lowering pistol squat", criterion: "3 sets of 3-5 each leg", metric: "reps_each_side", sets: 3, target: 3, cues: ["Lower down on one leg, stand up on both."], src: "RF" },
      { id: "PS5", name: "Full pistol squat", criterion: "3 sets of 3-5 each leg", metric: "reps_each_side", sets: 3, target: 3, src: "GMB" },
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
