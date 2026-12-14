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
      notes: "Base for the press, the HSPU and the one-arm handstand. Short, frequent, low-fatigue practice (T1). Early on about 70% wall drills, 30% freestanding (T7). Wrist warm-up first (T6).",
    },
    [
      { id: "HS1", name: "Foundation checks", criterion: "60 s wall plank (shoulders pushed up); 45 s hollow body hold; 15+ pike shoulder taps per side", metric: "check", target: 1, cues: ["Joint prep first.", "Wrist warm-up every session."], src: "D" },
      { id: "HS2", name: "Chest-to-wall handstand", criterion: "3 x 20-30 s clean, arms locked", metric: "hold_s", sets: 3, target: 20, cues: ["Walk up from plank and wedge into the wall.", "Bring hands under hips.", "Arms locked, shoulders pushed up."], regression: "Lower the angle and hold 20-30 s there.", src: "HF" },
      { id: "HS3", name: "Kick-up and bail-out control", criterion: "Kick-up only brushes the wall on 5 of 5 reps; cartwheel exit on both sides", metric: "check", target: 1, cues: ["Kick softly.", "Fear of falling blocks balance: practise cartwheel exits and floor cartwheels."], src: "HF" },
      { id: "HS4", name: "First freestanding holds", criterion: "10 s freestanding hold", metric: "hold_s", target: 10, cues: ["Scissor into balance from the wall.", "Use the fingers to control over-balance."], src: "FV, HF" },
      { id: "HS5", name: "Freestanding 30 s", criterion: "30 s freestanding, no big back arch", metric: "hold_s", target: 30, cues: ["End each hold when the back starts to arch.", "Film yourself.", "Keep the 70/30 wall/free split early."], src: "FV, HF" },
      { id: "HS6", name: "Freestanding 60 s", criterion: "60 s, available on most kick-ups", metric: "hold_s", target: 60, cues: ["Gate for press and one-arm training.", "Sources range from 30-60 s up to 60+ s."], src: "HF, BM" },
      { id: "HS7", name: "90 s and shape control", criterion: "90 s freestanding; move between straight, tuck and straddle on two hands (mark clean only if shapes were controlled)", metric: "hold_s", target: 90, cues: ["Recommended readiness level for one-arm handstand."], src: "HF" },
    ],
  ),
  skill(
    {
      id: "PR", name: "Press to handstand", kind: "mixed", equipment: ["W"], priority: "secondary", straightArm: false,
      notes: "Lifts and negatives are variations, not a strict ladder. Cues: arm drive (screw hands into the floor, elbows locked), hip lift, leg abduction.",
    },
    [
      { id: "PR1", name: "Hip-lift set-up hold", criterion: "5 s building to 30 s", metric: "hold_s", target: 30, requires: [], cues: ["Shoulders stacked over hands.", "Scapulae elevated.", "Fingers angled out slightly."], src: "GMB" },
      { id: "PR2", name: "Slow frogger toe pull", criterion: "5 controlled reps", metric: "reps", target: 5, requires: [], cues: ["Also the wrist and shoulder readiness test for pressing."], src: "GMB" },
      { id: "PR3", name: "Straight-leg frogger versions 1-4", criterion: "Version 1: 3 rounds of 1 min continuous, 1 min rest; then versions 2, 3, 4", metric: "check", target: 1, requires: ["PR2"], cues: ["One GMB coach says these alone can lead to a full press.", "Needs compression strength."], src: "GMB" },
      { id: "PR4", name: "Wall roll-up to handstand + wall negative", criterion: "5 quality reps with full rest", metric: "reps", target: 5, requires: ["PR2", "HS2"], cues: ["Adjust hand distance from the wall as you progress."], src: "GMB" },
      { id: "PR5", name: "Straddle jump to handstand + freestanding negative", criterion: "5 quality reps", metric: "reps", target: 5, requires: ["PR4", "HS4"], cues: ["Quality over quantity; stop when form fades."], src: "GMB" },
      { id: "PR6", name: "Straddle press to handstand", criterion: "1 clean rep, then 3 in a row", metric: "reps", target: 3, requires: ["PR3", "PR5"], cues: ["Minimum entry requirement for one-arm handstand training."], src: "HF, D" },
      { id: "PR7", name: "Pike press, minimal forward lean", criterion: "3 clean reps in a row", metric: "reps", target: 3, requires: ["PR6"], cues: ["Recommended readiness for one-arm handstand shapes."], src: "HF" },
    ],
  ),
  skill(
    {
      id: "HSU", name: "Handstand push-up", kind: "strength", equipment: ["W", "P"], priority: "secondary", straightArm: false,
      notes: "Near-term milestone: HSU5 full-range wall HSPU (default meaning; confirm at onboarding). Train first in the session, 24-48 h between sessions.",
    },
    [
      { id: "HSU1", name: "Pike push-up, feet on box", criterion: "3 x 6", metric: "reps", sets: 3, target: 6, regression: "Hands raised on a bench, then hands on floor.", src: "FB" },
      { id: "HSU2", name: "Wall handstand hold", criterion: "30 s, straight arms and body", metric: "hold_s", target: 30, cues: ["Same line as HS2."], src: "FB" },
      { id: "HSU3", name: "Wall negatives", criterion: "5 reps, each lowering takes 3-5 s", metric: "reps", target: 5, cues: ["Lower onto a mat, then reset by walking feet down."], src: "FB" },
      { id: "HSU4", name: "Partial wall push-ups", criterion: "3 reps down to a single mat", metric: "reps", target: 3, cues: ["Start from a stack of mats; remove one at a time."], src: "FB" },
      { id: "HSU5", name: "Full-range wall HSPU", criterion: "3 x 3-5 reps, head lightly touching the floor", metric: "reps", sets: 3, target: 3, cues: ["Near-term milestone (default)."], src: "D" },
      { id: "HSU6", name: "Deficit wall HSPU", criterion: "3 x 5", metric: "reps", sets: 3, target: 5, cues: ["Hands on parallettes for extra range."], src: "D" },
      { id: "HSU7", name: "Freestanding negative / headstand push-up", criterion: "1-3 controlled reps", metric: "reps", target: 1, extra: ["HS5"], cues: ["Needs HS5-HS6 first.", "Do low volume."], src: "CF, D" },
      { id: "HSU8", name: "Freestanding HSPU", criterion: "1 clean rep", metric: "reps", target: 1, extra: ["HS6"], cues: ["Stretch goal; can take years."], src: "CF" },
    ],
  ),
  skill(
    {
      id: "OA", name: "One-arm handstand", kind: "technique", equipment: ["W", "P"], priority: "parked", straightArm: false,
      notes: "Ultimate goal. Straddle first, hands close together, on a firm surface. Index fingers forward, shoulders over hands, gaze between index finger and thumb. Practise each step on the wall first, then drop one level when going freestanding. Realistic band: 1.5-3 years for a first straddle one-arm. Check gate OA0 before starting.",
    },
    [
      { id: "OA1", name: "Close-hands straddle handstand", criterion: "3 x 20-30 s on the wall", metric: "hold_s", sets: 3, target: 20, requires: ["HS6", "PR6"], cues: ["Start of every one-arm session."], src: "GMB, D" },
      { id: "OA2", name: "Weight shift", criterion: "3-5 sets of 10 slow shifts per side", metric: "reps_each_side", sets: 3, target: 10, cues: ["Shoulder stays over the hand.", "Stack a line from hand to hip."], src: "GMB, BKM" },
      { id: "OA3", name: "Side flexion (hip drop)", criterion: "5 controlled reps per side", metric: "reps_each_side", target: 5, cues: ["Move from the hip, not the shoulder."], src: "GMB, D" },
      { id: "OA4", name: "Tent: all five fingers", criterion: "10 s each side", metric: "hold_s_each_side", target: 10, cues: ["Move on only when pressure through the fingers is small."], src: "GMB, BM" },
      { id: "OA5", name: "Tent: three fingers", criterion: "10 s each side", metric: "hold_s_each_side", target: 10, src: "BM" },
      { id: "OA6", name: "Tent: two fingers", criterion: "10 s each side", metric: "hold_s_each_side", target: 10, src: "BM" },
      { id: "OA7", name: "Tent: one finger", criterion: "10 s each side", metric: "hold_s_each_side", target: 10, src: "BM" },
      { id: "OA8", name: "Hover / finger taps", criterion: "5 s each side", metric: "hold_s_each_side", target: 5, cues: ["Free hand floats just above the floor."], src: "GMB" },
      { id: "OA9", name: "Arm extension", criterion: "3-5 s each side", metric: "hold_s_each_side", target: 3, cues: ["Extend at the elbow and roll out.", "Do not pull the shoulder back or fling the arm out."], src: "GMB, D" },
      { id: "OA10", name: "Straddle one-arm handstand", criterion: "10 s minimum, 15-20 s recommended, each side", metric: "hold_s_each_side", target: 10, cues: ["Average person: 1.5-3 years.", "Optional early balance work: one-arm elbow lever (AB5)."], src: "HF" },
      { id: "OA11", name: "Closed-leg one-arm shapes", criterion: "Multiple one-arm holds in a row, switching arms", metric: "check", target: 1, extra: ["HS7", "PR7"], cues: ["Requires 90 s straight handstand and multiple pike presses in a row."], src: "HF" },
    ],
  ),
  skill(
    {
      id: "PL", name: "Planche", kind: "strength", equipment: ["P"], priority: "secondary", straightArm: true,
      notes: "Wrist and biceps-tendon sensitive. Train it first in a strength session. Community timeline guess (low confidence): tuck 1-6 months, advanced tuck 3-9 months, straddle 6 months to 2 years.",
    },
    [
      { id: "PL1", name: "Planche lean", criterion: "3 x 10-12 s, shoulders past wrists, arms straight", metric: "hold_s", sets: 3, target: 10, cues: ["Also builds crane.", "Straddle-leg lean is an easier variant."], src: "AN, SK" },
      { id: "PL2", name: "Pseudo planche push-up", criterion: "3 x 6-10", metric: "reps", sets: 3, target: 6, straightArm: false, cues: ["Strength base from your current plan."], src: "U" },
      { id: "PL3", name: "Tuck planche", criterion: "3-5 s first holds, then 3 x 10-15 s", metric: "hold_s", sets: 3, target: 10, cues: ["Knees to chest, feet off floor, arms straight."], src: "GMB, D" },
      { id: "PL4", name: "Advanced tuck planche", criterion: "10 s with a flat back", metric: "hold_s", target: 10, cues: ["A common plateau; build volume with 10-20 s holds."], src: "FV" },
      { id: "PL4b", name: "One-leg / half-lay planche", criterion: "5 s", metric: "hold_s", target: 5, optional: true, cues: ["Optional rung (T8)."], src: "FV, AN" },
      { id: "PL5", name: "Straddle planche", criterion: "5 s", metric: "hold_s", target: 5, cues: ["Wider straddle is easier."], src: "FV, AN" },
      { id: "PL6", name: "Full planche", criterion: "5 s, legs together", metric: "hold_s", target: 5, src: "FV" },
    ],
  ),
  skill(
    {
      id: "FL", name: "Front lever", kind: "strength", equipment: ["B", "R"], priority: "parked", straightArm: true,
      notes: "Back-dominant straight-arm pull. Pulling strength alone does not decide lever ability. Taller athletes have longer levers and need more time. Slots into Day 2.",
    },
    [
      { id: "FL1", name: "Active hang + scapular pulls", criterion: "3 x 8-10 scapular pulls; 30 s active hang", metric: "check", target: 1, cues: ["Straight arms; pull shoulders down and back."], src: "FV, D" },
      { id: "FL2", name: "Tuck front lever", criterion: "3 x 10-15 s (alt source: 30 s)", metric: "hold_s", sets: 3, target: 10, altTarget: 30, cues: ["Elbows locked.", "Drop hold time rather than let hips sag."], src: "FB, FV" },
      { id: "FL3", name: "Advanced tuck front lever", criterion: "10 s, flat back", metric: "hold_s", target: 10, cues: ["Open the hips; thighs at a right angle to the torso."], src: "FB, FV" },
      { id: "FL3b", name: "Bent-knee front lever", criterion: "10 s", metric: "hold_s", target: 10, optional: true, cues: ["Optional step before one-leg (T8)."], src: "BKM" },
      { id: "FL4", name: "One-leg front lever", criterion: "10 s each side", metric: "hold_s_each_side", target: 10, cues: ["Alternate legs each set."], src: "FV, BKM" },
      { id: "FL5", name: "Straddle front lever", criterion: "5-10 s", metric: "hold_s", target: 5, cues: ["Wider straddle is easier.", "Keep hips level, avoid piking."], src: "FV, FB" },
      { id: "FL6", name: "Full front lever", criterion: "5 s", metric: "hold_s", target: 5, cues: ["Glutes tight, toes pointed."], src: "FV" },
      { id: "FL-H", name: "Helpers", criterion: "Tuck rows, negatives, band-assisted holds", metric: "check", target: 1, optional: true, requires: ["FL1"], cues: ["Best used once close to the next step."], src: "BKM, SK" },
    ],
  ),
  skill(
    {
      id: "BL", name: "Back lever", kind: "strength", equipment: ["B", "R"], priority: "parked", straightArm: true,
      notes: "Elbow and shoulder sensitive. Often more accessible than front lever. Rings are friendlier on wrists. Overhand grip stresses biceps and elbows more; underhand stresses the shoulder more.",
    },
    [
      { id: "BL1", name: "Skin the cat + German hang", criterion: "5 controlled skin-the-cat reps; 30 s German hang with no pain", metric: "check", target: 1, cues: ["Stop at a strong stretch, not pain.", "Range grows over weeks."], src: "FV, BKM" },
      { id: "BL2", name: "Tuck back lever", criterion: "3 x 5-10 s (alt: 30 s)", metric: "hold_s", sets: 3, target: 5, altTarget: 30, cues: ["Lower in from an inverted hang with straight arms."], src: "FV" },
      { id: "BL3", name: "Advanced tuck back lever", criterion: "10 s, flat back", metric: "hold_s", target: 10, src: "FV" },
      { id: "BL4", name: "One-leg back lever", criterion: "5-10 s each side", metric: "hold_s_each_side", target: 5, optional: true, cues: ["Optional rung."], src: "AN, SK" },
      { id: "BL5", name: "Straddle back lever", criterion: "5 s", metric: "hold_s", target: 5, src: "FV" },
      { id: "BL6", name: "Full back lever", criterion: "5 s, legs together", metric: "hold_s", target: 5, cues: ["Bent hips are the usual first fault."], src: "FV" },
    ],
  ),
  skill(
    {
      id: "MU", name: "Muscle-up", kind: "strength", equipment: ["B", "R"], priority: "parked", straightArm: false,
      notes: "The usual gap is pulling high enough (chest or lower chest to the bar), plus the transition. 15 strict pull-ups + 15 dips is a guideline, not a rule. Low-confidence timeline: 2-6 months from 5-8 pull-ups.",
    },
    [
      { id: "MU1", name: "Strict pull-up and dip base", criterion: "10-15 strict pull-ups; 10-15 strict dips", metric: "check", target: 1, cues: ["Guideline, not a gate.", "Record your real maxes."], src: "CF, BX" },
      { id: "MU2", name: "Chest-to-bar pull-ups", criterion: "5 strict", metric: "reps", target: 5, cues: ["Pull high, lean back slightly.", "Band-assist if needed (mark assisted)."], src: "BKM, BX" },
      { id: "MU3", name: "Weighted pull-up", criterion: "1-2 reps at +20-30% bodyweight", metric: "reps", target: 1, minAddedPctBW: 20, cues: ["Builds pulling power.", "Enter added kg on the set."], src: "BX" },
      { id: "MU4", name: "Straight-bar dips", criterion: "3-5 reps", metric: "reps", target: 3, cues: ["Parallel bar dips are not enough for a bar muscle-up."], src: "BX" },
      { id: "MU5", name: "Explosive high pull-ups", criterion: "3 x 6, chest or lower chest to bar", metric: "reps", sets: 3, target: 6, cues: ["Focus on height, not reps."], src: "SK, BX" },
      { id: "MU6", name: "Transition drills", criterion: "Low-bar C-shape pulls, negative muscle-ups, jumping muscle-ups", metric: "check", target: 1, cues: ["Train the transition directly."], src: "SK, BX" },
      { id: "MU7", name: "First bar muscle-up", criterion: "1 rep", metric: "reps", target: 1, src: "-" },
      { id: "MU8", name: "Ring muscle-up", criterion: "5 false-grip chest-to-ring pull-ups; 5 ring dips with a pause", metric: "check", target: 1, optional: true, cues: ["Needs rings and a false grip."], src: "BKM" },
    ],
  ),
  skill(
    {
      id: "CP", name: "Compression: L-sit, V-sit, manna", kind: "strength", equipment: ["P"], priority: "secondary", straightArm: false,
      notes: "A stalled L-sit is usually a compression problem rather than an abs problem. Split volume about 50/50 between holds and compression work. V-sit and manna need pike and pancake flexibility (T10).",
    },
    [
      { id: "CP1", name: "Tuck L-sit", criterion: "3 x 20 s", metric: "hold_s", sets: 3, target: 20, src: "D" },
      { id: "CP2", name: "L-sit", criterion: "3 x 30 s", metric: "hold_s", sets: 3, target: 30, regression: "One-leg L-sit as a bridge.", src: "BT, D" },
      { id: "CP3", name: "Advanced L-sit (hips ahead of hands)", criterion: "3 x 5-10 s; L-sit pushes 3 x 3 up to 3 x 8", metric: "hold_s", sets: 3, target: 5, cues: ["Builds shoulder strength useful for L-sit to handstand."], src: "AN" },
      { id: "CP4", name: "Tuck V-sit", criterion: "3 x 10 s", metric: "hold_s", sets: 3, target: 10, cues: ["Push hips forward and up."], src: "AN, D" },
      { id: "CP5", name: "One-leg V-sit", criterion: "3 x 5 s each side", metric: "hold_s_each_side", sets: 3, target: 5, cues: ["Straighten the knee slowly; hamstring flexibility is the common limiter."], src: "AN" },
      { id: "CP6", name: "V-sit (high to 90 degrees)", criterion: "3 x 5-10 s", metric: "hold_s", sets: 3, target: 5, cues: ["Straddle high V-sit and high V-sit are intermediate rungs."], src: "AN, NM" },
      { id: "CP7", name: "Manna", criterion: "2 s (legs horizontal)", metric: "hold_s", target: 2, optional: true, cues: ["Very advanced; optional."], src: "NM" },
    ],
  ),
  skill(
    {
      id: "AB", name: "Arm balances: crow, crane, elbow lever", kind: "mixed", equipment: ["P"], priority: "secondary", straightArm: false,
      notes: "Wrist-heavy. Crane needs more wrist extension and shoulder lean strength; planche leans help.",
    },
    [
      { id: "AB1", name: "Crow (bent arms)", criterion: "3 x 30 s", metric: "hold_s", sets: 3, target: 30, cues: ["Press weight into the heel of the hand to go forward."], src: "AN, D" },
      { id: "AB2", name: "Crane (straight arms)", criterion: "3 x 10 s, building to 15 s", metric: "hold_s", sets: 3, target: 10, straightArm: true, cues: ["Knees high on upper arms, back rounded, gaze slightly forward.", "Practise over a cushion."], regression: "Crow (AB1), or planche leans (PL1).", src: "U, AN" },
      { id: "AB3", name: "Crane/crow to tuck handstand (wall for safety)", criterion: "3 clean reps", metric: "reps", target: 3, straightArm: true, extra: ["HS2"], cues: ["Feeds the press."], src: "AN, D" },
      { id: "AB4", name: "Elbow lever (full)", criterion: "2 x 15-20 s weekly", metric: "hold_s", sets: 2, target: 15, requires: [], cues: ["Already achieved. Maintenance only."], src: "U" },
      { id: "AB5", name: "One-arm elbow lever", criterion: "3 x 5 s each side", metric: "hold_s_each_side", sets: 3, target: 5, optional: true, requires: ["AB4"], cues: ["Wrist-intensive, low priority.", "One coach lists it before one-arm weight shifts."], src: "SJ" },
    ],
  ),
  skill(
    {
      id: "HFL", name: "Human flag", kind: "strength", equipment: ["V"], requiresEquipment: ["V"], priority: "parked", straightArm: true, optionalSkill: true,
      notes: "Needs a vertical pole or wall bars. Push with the bottom arm and pull with the top arm; arms stay straight.",
    },
    [
      { id: "HFL1", name: "Side plank", criterion: "3 x 20-45 s per side", metric: "hold_s_each_side", sets: 3, target: 20, straightArm: false, cues: ["Base for oblique strength."], src: "SK(low)" },
      { id: "HFL2", name: "Vertical flag hold", criterion: "10-20 s", metric: "hold_s", target: 10, cues: ["Do not skip: teaches one arm pushing and one pulling."], src: "CFAM" },
      { id: "HFL3", name: "Tucked flag", criterion: "10-15 s", metric: "hold_s", target: 10, regression: "45-degree flag using two bars.", src: "SK, CFAM" },
      { id: "HFL4", name: "One-leg flag", criterion: "5-10 s each side", metric: "hold_s_each_side", target: 5, src: "SK" },
      { id: "HFL5", name: "Straddle flag", criterion: "5 s each side", metric: "hold_s_each_side", target: 5, optional: true, cues: ["Optional if hips are tight."], src: "FV" },
      { id: "HFL6", name: "Full human flag", criterion: "5 s each side, legs together", metric: "hold_s_each_side", target: 5, src: "FV" },
    ],
  ),
  skill(
    {
      id: "OAP", name: "One-arm pull-up", kind: "strength", equipment: ["B"], priority: "parked", straightArm: false, optionalSkill: true,
      notes: "Elbow sensitive. Train both sides equally. Do not drop fast into a one-arm hang. One coach suggests starting one-arm work only after about 15 chin-ups.",
    },
    [
      { id: "OAP1", name: "Strict pull-ups", criterion: "12 reps from a full hang", metric: "reps", target: 12, src: "FV" },
      { id: "OAP2", name: "Archer pull-ups", criterion: "5 each side, plus 15 strict pull-ups", metric: "reps_each_side", target: 5, cues: ["Straight arm helps less over time."], src: "FV" },
      { id: "OAP3", name: "Assisted one-arm pull-ups (towel or band)", criterion: "3 reps each side, towel hand at eye level or lower", metric: "reps_each_side", target: 3, cues: ["Lower the assisting hand over time."], src: "FV" },
      { id: "OAP4", name: "One-arm negatives", criterion: "10 s lowering each arm", metric: "hold_s_each_side", target: 10, cues: ["Stop the set before control is lost."], src: "FV" },
      { id: "OAP5", name: "One-arm pull-up", criterion: "1 rep each side", metric: "reps_each_side", target: 1, src: "-" },
    ],
  ),
  skill(
    {
      id: "OPU", name: "One-arm push-up", kind: "strength", equipment: [], priority: "parked", straightArm: false, optionalSkill: true,
      notes: "Elbow sensitive. Train both sides equally. Twisting the whole body means it is too early.",
    },
    [
      { id: "OPU1", name: "Archer push-ups", criterion: "3 x 6-8 each side", metric: "reps_each_side", sets: 3, target: 6, cues: ["Full push-ups and diamond push-ups come before."], src: "SK, D" },
      { id: "OPU2", name: "One-arm plank, wall, then elevated push-ups", criterion: "3 x 6-8 each side per level", metric: "reps_each_side", sets: 3, target: 6, cues: ["Twisting the whole body means it is too early."], src: "SF, D" },
      { id: "OPU3", name: "Band-assisted, then negative, then full one-arm push-up", criterion: "3 x 3-5 each side", metric: "reps_each_side", sets: 3, target: 3, src: "SF, SK" },
    ],
  ),
  skill(
    {
      id: "PS", name: "Pistol squat", kind: "strength", equipment: [], priority: "parked", straightArm: false, optionalSkill: true,
      notes: "Balance and ankle mobility matter as much as strength. Bottom-up progression works well when one side is weaker.",
    },
    [
      { id: "PS1", name: "Deep squat and split squat base", criterion: "10 deep squats; 3 x 10 split squats per leg", metric: "check", target: 1, cues: ["Check ankle mobility."], src: "SK, D" },
      { id: "PS2", name: "Box pistol", criterion: "3 x 5 per leg, slow lowering", metric: "reps_each_side", sets: 3, target: 5, cues: ["Sit back onto a box with the other leg held out."], src: "TH" },
      { id: "PS3", name: "Assisted pistol", criterion: "3 x 5 per leg, one hand only on a support", metric: "reps_each_side", sets: 3, target: 5, cues: ["Use as little help as possible."], src: "TH, D" },
      { id: "PS4", name: "Eccentric-only pistol", criterion: "3 x 3-5 per leg", metric: "reps_each_side", sets: 3, target: 3, cues: ["Lower on one leg, stand up with both."], src: "RF" },
      { id: "PS5", name: "Full pistol", criterion: "3 x 3-5 per leg", metric: "reps_each_side", sets: 3, target: 3, src: "GMB" },
    ],
  ),
];

export const GATES: Gate[] = [
  {
    id: "OA0", name: "One-arm handstand readiness",
    description: "Do not start one-arm training before this. Starting early is the commonly cited mistake. Gates inform; they never block.",
    requires: ["HS6", "PR6"], recommended: ["HS7", "PR7"],
    manualChecks: ["Tuck and straddle handstand control", "Wide straddle and pancake flexibility"],
  },
  {
    id: "PRESS", name: "Press to handstand readiness",
    description: "Slow frogger control, compression strength and a comfortable handstand.",
    requires: ["PR2", "CP2", "HS5"], manualChecks: ["Pike compression: seated pike compressions feel controlled"],
  },
  {
    id: "MUG", name: "Muscle-up readiness",
    description: "Pull high enough, straight-bar dip strength, and the transition. 15/15 pull-ups/dips is a guideline, not a rule.",
    requires: ["MU2", "MU4", "MU5"], recommended: ["MU1", "MU3"],
    manualChecks: ["Transition drills practised (C-shape pulls, negatives)"],
  },
  {
    id: "OAPG", name: "One-arm pull-up readiness",
    description: "12 strict pull-ups and archers before one-arm work.",
    requires: ["OAP1", "OAP2"], manualChecks: ["About 15 strict chin-ups (one coach's suggestion)"],
  },
  {
    id: "HSPUG", name: "Handstand push-up readiness",
    description: "30 s wall handstand and pike push-ups before wall negatives.",
    requires: ["HSU1", "HSU2"], manualChecks: [],
  },
];

export const HABITS: Habit[] = [
  { id: "PREP1", name: "Wrist warm-up", dose: "Every session that loads wrists: circles, palm rocks, finger push-ups, frogger test. 10-15 min total wrist work per session is cited as protective.", frequency: "daily", src: "GMB, D" },
  { id: "PREP2", name: "Daily handstand balance practice", dose: "5-10 min of low-fatigue kick-ups, wall holds, scissor entries.", frequency: "daily", src: "BKM, SK" },
  { id: "PREP3", name: "German hang / shoulder mobility", dose: "30 s German hang 2-3x weekly, as shoulders allow.", frequency: "weekly", weeklyTarget: 2, src: "FV, D" },
  { id: "PREP4", name: "Straddle, pancake, pike flexibility", dose: "About 10 min per week per stretch minimum (tick once per stretch).", frequency: "weekly", weeklyTarget: 3, src: "HF, SK(low)" },
  { id: "PREP5", name: "Compression drills", dose: "Seated pike compressions: 3 sets of 2 holds of 10-20 s.", frequency: "weekly", weeklyTarget: 2, src: "L-sit program doc" },
  { id: "PREP6", name: "Hollow body hold", dose: "3 x 30 s.", frequency: "weekly", weeklyTarget: 2, src: "U" },
];

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  P: "Parallettes", B: "Pull-up bar", W: "Wall", R: "Rings", V: "Vertical pole / wall bars", D: "Straight bar for dips",
};
