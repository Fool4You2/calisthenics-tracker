// The choice between counting every workout in the week or only calisthenics.
import { countDays } from "../../engine/week";
import type { Settings } from "../../engine/types";
import { cx } from "./ui";

export function TrackChoice({ schedule, plans, value, onChange }: { schedule: Settings["schedule"]; plans: string[]; value?: boolean; onChange: (all: boolean) => void }) {
  const { own, calisthenics } = countDays({ schedule }, plans);
  return (
    <div className="space-y-2" role="radiogroup" aria-label="Which workouts to track">
      {([
        [true, `All ${own + calisthenics} workouts`, `Each week: ${own} of your own and ${calisthenics} of calisthenics. You tick off your own with one tap.`],
        [false, "Only calisthenics", `Each week: ${calisthenics} of calisthenics. Your own workouts still show on their days, but don't count.`],
      ] as const).map(([all, name, what]) => (
        <button key={name} type="button" role="radio" aria-checked={value === all} onClick={() => onChange(all)} className={cx("block w-full rounded-2xl p-4 text-left", value === all ? "bg-amber/15 ring-2 ring-amber" : "bg-raised")}>
          <span className="block font-600">{name}</span>
          <span className="block text-sm text-mute">{what}</span>
        </button>
      ))}
    </div>
  );
}
