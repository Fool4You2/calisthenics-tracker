import { Page } from "../components/ui";
import { useApp } from "../data";
import { href } from "../router";

export function MoreScreen() {
  const { entries, bodyweightKg, settings } = useApp();
  const links = [
    { to: "/progress", title: "Progress", sub: `${entries.length} sessions logged, bests, weekly volume, calendar` },
    { to: "/body", title: "Body", sub: `${bodyweightKg ?? "–"} kg now, goal ${settings.targetWeightKg} kg` },
    { to: "/settings", title: "Settings", sub: "Schedule, templates, criteria, caps, backup" },
    { to: "/onboarding", title: "Setup wizard", sub: settings.onboarded ? "Re-check your levels and equipment" : "Not finished yet" },
  ];
  return (
    <Page title="More">
      <ul className="space-y-2">
        {links.map((l) => (
          <li key={l.to}>
            <a href={href(l.to)} className="block rounded-2xl bg-surface p-4">
              <span className="num block text-2xl font-600">{l.title}</span>
              <span className="text-sm text-mute">{l.sub}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-sm text-mute">
        All data stays on this device. Export a backup from Settings now and then. This app gives training guidance only; it is not medical software and cannot diagnose or treat anything.
      </p>
    </Page>
  );
}
