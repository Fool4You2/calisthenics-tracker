import { COACH_NOTES, WARMUP } from "../../data/coach";
import { GLOSSARY } from "../../data/plain";
import { weightSummary } from "../../engine/plain";
import { FORM_3D } from "../components/FormFigure";
import { Page, Section } from "../components/ui";
import { useApp } from "../data";
import { href } from "../router";

export function MoreScreen() {
  const { entries, bodyweightKg, settings } = useApp();
  const groups = [
    {
      title: "Learn",
      links: [
        { to: "/form", title: "Form guide", sub: FORM_3D ? "Every move on a moving 3D body, with the muscles it works" : "Every move drawn and moving, with the muscles it works" },
        { to: "/words", title: "Words explained", sub: "Set, rep, tuck, good form and the rest, in plain language" },
        { to: "/coach", title: "Coach's notes", sub: "Warming up, ordering a session, and looking after your joints" },
      ],
    },
    {
      title: "You",
      links: [
        { to: "/progress", title: "Progress", sub: `${entries.length} ${entries.length === 1 ? "exercise" : "exercises"} logged, personal bests and calendar` },
        { to: "/body", title: "Body weight", sub: weightSummary(bodyweightKg, settings.targetWeightKg) },
      ],
    },
    {
      title: "The app",
      links: [
        { to: "/onboarding", title: "Setup", sub: settings.onboarded ? "Change your goal, your other workouts, equipment, level or days" : "Not finished yet" },
        { to: "/settings", title: "Settings", sub: "Your week, bodyweight, your own plans, timers and backup" },
      ],
    },
  ];
  return (
    <Page title="More">
      {groups.map((g) => (
        <Section key={g.title} title={g.title}>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
            {g.links.map((l) => (
              <li key={l.to}>
                <a href={href(l.to)} className="flex items-center gap-3 p-4">
                  <span className="min-w-0 flex-1">
                    <span className="block font-600">{l.title}</span>
                    <span className="block text-sm text-mute">{l.sub}</span>
                  </span>
                  <span aria-hidden="true" className="text-2xl text-mute">›</span>
                </a>
              </li>
            ))}
          </ul>
        </Section>
      ))}
      <p className="text-sm text-mute">
        All data stays on this device. Export a backup from Settings now and then. This app gives training guidance only; it is not medical software and cannot diagnose or treat anything.
      </p>
      {FORM_3D && <p className="mt-3 text-xs text-mute">3D body: “Male Muscular Anatomy 3D model” by dakarmirajendra, from Sketchfab.</p>}
    </Page>
  );
}

export function WordsScreen() {
  return (
    <Page title="Words explained" back="/more">
      <p className="-mt-1 mb-4 text-mute">The training words this app uses, in plain language.</p>
      <dl className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
        {GLOSSARY.map((t) => (
          <div key={t.term} className="p-4">
            <dt className="font-600">{t.term}</dt>
            <dd className="mt-0.5 text-sm text-chalk/85">{t.meaning}</dd>
          </div>
        ))}
      </dl>
    </Page>
  );
}

export function CoachScreen() {
  return (
    <Page title="Coach's notes" back="/more">
      <p className="-mt-1 mb-4 text-mute">What a coach would tell you before you start. Guidance only, not medical advice.</p>

      <h2 className="num mb-2 text-xl font-600">A warm-up to follow</h2>
      <div className="mb-6 space-y-3">
        {WARMUP.map((part) => (
          <section key={part.title} className="rounded-2xl bg-surface p-4">
            <h3 className="font-600">{part.title}<span className="font-400 text-mute">, about {part.minutes} minutes</span></h3>
            <p className="mb-2 text-sm text-mute">{part.why}</p>
            <ul className="space-y-2 text-sm">
              {part.moves.map((m) => (
                <li key={m.name}>
                  <span className="font-600">{m.name}.</span> <span className="text-chalk/85">{m.how}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="space-y-3">
        {COACH_NOTES.map((note) => (
          <section key={note.title} className="rounded-2xl bg-surface p-4">
            <h3 className="mb-1.5 font-600">{note.title}</h3>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-chalk/85">
              {note.points.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </Page>
  );
}
