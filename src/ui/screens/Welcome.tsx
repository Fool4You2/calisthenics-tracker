// The first thing everyone sees when they open the site: what the app is, and what it can lead to.
import { SKILL_PLAIN } from "../../data/plain";
import { FormFigure } from "../components/FormFigure";
import { HomeScreenNote } from "../components/HomeScreenNote";
import { cx, LinkButton } from "../components/ui";
import { useApp } from "../data";
import { href } from "../router";

/** A few of the hardest skills in the library, by the step that shows each one finished. */
const ELITE = [
  { skillId: "PL", stepId: "PL6", name: "Planche", wide: true },
  { skillId: "OA", stepId: "OA10", name: "One-arm handstand" },
  { skillId: "OAP", stepId: "OAP5", name: "One-arm pull-up" },
  { skillId: "HFL", stepId: "HFL6", name: "Human flag" },
  { skillId: "FL", stepId: "FL6", name: "Front lever" },
];

export function WelcomeScreen() {
  const { settings } = useApp();
  // Someone who hid the setup reminder isn't sent back into setup every time either.
  const goIn = settings.onboarded || settings.setupHidden;
  return (
    <div className="mx-auto max-w-[480px] px-4 pb-40">
      <h1 className="num pt-safe text-[3.25rem] font-700 leading-[0.95] tracking-tight text-balance">
        <span className="block pt-6">Your personal calisthenic app</span>
      </h1>
      <div className="mt-5"><HomeScreenNote /></div>
      <h2 className="mt-5 mb-3 text-mute">Elite skills to work toward</h2>
      <ul className="grid grid-cols-2 gap-2">
        {ELITE.map((s) => (
          // The card is the same black as the 3D picture, so its edges don't show.
          <li key={s.stepId} className={cx("overflow-hidden rounded-2xl bg-[#141414] p-3", s.wide && "col-span-2")}>
            <FormFigure stepId={s.stepId} label={s.name} className={s.wide ? "h-44" : "h-40"} />
            <p className={cx("num mt-2 font-600 leading-tight", s.wide ? "text-2xl" : "text-xl")}>{s.name}</p>
            <p className="mt-0.5 text-sm leading-snug text-mute">{SKILL_PLAIN[s.skillId]}</p>
          </li>
        ))}
      </ul>
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 pt-3 backdrop-blur">
        <div className="mx-auto max-w-[480px] px-4 pb-2">
          <LinkButton to={goIn ? "/" : "/onboarding"} variant="primary" className="w-full !min-h-14 text-lg">
            {goIn ? "Open my training" : "Get started"}
          </LinkButton>
          {!settings.onboarded && <a href={href("/settings/data")} className="flex min-h-11 items-center justify-center text-sm font-600 text-mute">I have a backup</a>}
        </div>
      </div>
    </div>
  );
}
