// Short help for each screen, opened from the "?" at the top. Everyday words only.
export interface HelpTopic {
  title: string;
  points: string[];
}

/** Shown before someone's first session, and from the "?" during any session. */
export const HOW_SESSIONS_WORK: string[] = [
  "Start with the warm-up. Tap it to see what to do.",
  "Each exercise says exactly what to do, like \"3 sets of 7\". That means do 7, rest, do 7, rest, do 7.",
  "After each set, tap Add set. A rest timer starts by itself.",
  "Too hard? Tap \"Too hard?\" and swap it for an easier one. That is not failing.",
  "At the end, say how it felt. The app uses that to set the right amount next time.",
];

export const HELP = {
  home: {
    title: "Home",
    points: [
      "The top shows what day it is. A tick means you trained that day, and a circle means a workout is planned.",
      "Below that is today's workout. Tap Start and follow it from top to bottom.",
      "Easy, Medium and Hard change how much you do today.",
      "The app picks the exercises from your goal, what you can do now and the equipment you have.",
      "On rest days, do nothing. Resting is when you get stronger.",
      "Under Your next steps, tap a skill to read what it is and what finishes the step.",
      "Do you have your own workouts too? They show on their days, and calisthenics is planned around them. In Settings, under Your week, you choose if your week counts all of them or only calisthenics. To change them, go to More, then Setup.",
    ],
  },
  session: { title: "How a session works", points: HOW_SESSIONS_WORK },
  skills: {
    title: "Skills",
    points: [
      "A skill is a move you work toward, like a handstand. Each one is split into small steps, easiest first.",
      "The basics (push-up, pull-up, dip, squat and core) are where everyone starts.",
      "Tap a skill to see its steps. Tap a step to see how to do it.",
      "Training means it can show up in your workouts. On hold means not now.",
    ],
  },
  skill: {
    title: "Working on a skill",
    points: [
      "Work on one step at a time, from the top down. The app tells you when to move to the next.",
      "Locked means something easier comes first. You can still look at it.",
      "Focus is your main skill. Training means it can show up in your workouts. On hold means not now.",
    ],
  },
  goals: {
    title: "Goals",
    points: [
      "Your end goal is the big thing you want to do one day. Your workouts are built to lead there.",
      "You can change it any time. Nothing you've logged is lost.",
      "The lists further down show what to have before you try the hardest moves.",
    ],
  },
} satisfies Record<string, HelpTopic>;
export type HelpKey = keyof typeof HELP;
