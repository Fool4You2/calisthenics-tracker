import type { GoalView } from "../../engine/goal";
import { Bar, lowerFirst } from "./ui";

/** How far along the end goal's steps someone is. */
export function GoalProgress({ view }: { view: GoalView }) {
  const text = view.reached ? "You've reached it." : `${view.done} of ${view.steps.length} steps done`;
  return (
    <div>
      <Bar value={view.reached ? 1 : view.done / view.steps.length} tone={view.reached ? "sage" : "amber"} label={text} />
      <p className="mt-2 text-sm">
        <span className={view.reached ? "font-600 text-sage" : "font-600"}>{text}</span>
        {view.comesFirst.length > 0 && <span className="text-mute">. Build up first: {view.comesFirst.map((s) => lowerFirst(s.name.split(":")[0])).join(" and ")}</span>}
        {view.next && <span className="text-mute">. Next: {lowerFirst(view.next.name)}</span>}
      </p>
    </div>
  );
}
