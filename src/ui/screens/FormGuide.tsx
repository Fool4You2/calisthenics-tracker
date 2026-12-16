// Every move, shown on the 3D body or drawn: tap one for the full view with muscles and cues.
import { useState } from "react";
import { SKILL_PLAIN, STEP_PLAIN } from "../../data/plain";
import { FORM_3D, FormFigure } from "../components/FormFigure";
import { cx, Page } from "../components/ui";
import { useApp } from "../data";
import { href } from "../router";

export function FormGuideScreen() {
  const { skills } = useApp();
  const [open, setOpen] = useState<string>(() => skills.find((s) => s.priority === "focus")?.id ?? skills[0]?.id);
  const ordered = [...skills.filter((s) => s.active), ...skills.filter((s) => !s.active)];
  return (
    <Page title="Form guide" back="/more">
      <p className="-mt-1 mb-4 text-mute">
        {FORM_3D
          ? "Every move, shown on a 3D body. The glowing parts are the muscles it works. Tap a move for slow motion, tips and to turn the body round."
          : "Every move, drawn. The glowing parts are the muscles it works. Tap a move for slow motion and tips."}
      </p>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Skills">
        {ordered.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={open === s.id}
            onClick={() => setOpen(s.id)}
            className={cx("min-h-11 shrink-0 rounded-full px-4 text-sm font-600", open === s.id ? "bg-amber text-bg" : "bg-surface text-mute")}
          >
            {s.name.split(":")[0]}
          </button>
        ))}
      </div>
      {skills.filter((s) => s.id === open).map((skill) => (
        <section key={skill.id} role="tabpanel" aria-label={skill.name}>
          <p className="mb-3 text-sm text-mute">{SKILL_PLAIN[skill.id]}</p>
          <ol className="grid grid-cols-2 gap-2">
            {skill.steps.map((st, i) => (
              <li key={st.id}>
                <a href={href(`/skill/${skill.id}/${st.id}`)} className="block h-full rounded-2xl bg-surface p-2">
                  <FormFigure stepId={st.id} label={st.name} className="h-36" />
                  <span className="mt-1 block px-1 text-xs text-mute">Step {i + 1}{st.optional ? ", optional" : ""}</span>
                  <span className="block px-1 text-sm font-600 leading-tight">{st.name}</span>
                  <span className="mt-0.5 line-clamp-2 block px-1 text-xs text-mute">{STEP_PLAIN[st.id]?.look}</span>
                </a>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <p className="mt-6 text-xs text-mute">Drawings show the shape to aim for, not medical advice. If something hurts, stop.</p>
    </Page>
  );
}
