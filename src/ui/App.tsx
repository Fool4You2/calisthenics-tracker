import { useEffect, useState } from "react";
import { ensureSeeded } from "../db/db";
import { cx } from "./components/ui";
import { AppDataProvider } from "./data";
import { href, navigate, useRoute } from "./router";
import { BodyScreen } from "./screens/Body";
import { GoalsScreen } from "./screens/Goals";
import { LoggerScreen } from "./screens/Logger";
import { FormGuideScreen } from "./screens/FormGuide";
import { CoachScreen, MoreScreen, WordsScreen } from "./screens/More";
import { OnboardingScreen } from "./screens/Onboarding";
import { ProgressScreen } from "./screens/Progress";
import { SettingsScreen } from "./screens/Settings";
import { SkillDetailScreen } from "./screens/SkillDetail";
import { SkillsScreen } from "./screens/Skills";
import { TodayScreen } from "./screens/Today";

const TABS = [
  { path: "/", match: ["", "today"], label: "Today", icon: "M4 11.5 12 5l8 6.5V20h-5v-5h-6v5H4z" },
  { path: "/skills", match: ["skills", "skill"], label: "Skills", icon: "M6 21V3M18 21V3M6 7h12M6 12h12M6 17h12" },
  { path: "/log", match: ["log"], label: "Log", icon: "M12 5v14M5 12h14" },
  { path: "/goals", match: ["goals"], label: "Goals", icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" },
  { path: "/more", match: ["more", "progress", "body", "settings", "words", "form", "coach"], label: "More", icon: "M5 12h.01M12 12h.01M19 12h.01" },
];

export function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    ensureSeeded().then(() => setReady(true), (e: Error) => setError(e.message));
  }, []);
  if (error) return <p className="p-6 text-coral">Could not open on-device storage: {error}. Private browsing can block it.</p>;
  if (!ready) return null;
  return <AppDataProvider>{(data) => (data ? <Shell onboarded={data.settings.onboarded} /> : null)}</AppDataProvider>;
}

function Shell({ onboarded }: { onboarded: boolean }) {
  const route = useRoute();
  const [first] = useState(() => !onboarded && route.parts.length === 0);
  useEffect(() => {
    if (first) navigate("/onboarding");
  }, [first]);

  const [head, a, b] = route.parts;
  const showTabs = head !== "onboarding";
  let screen;
  switch (head) {
    case "skills": screen = <SkillsScreen />; break;
    case "skill": screen = <SkillDetailScreen skillId={a} stepId={b} />; break;
    case "log": screen = <LoggerScreen stepId={route.query.get("step") ?? undefined} templateId={route.query.get("template") ?? undefined} />; break;
    case "goals": screen = <GoalsScreen />; break;
    case "progress": screen = <ProgressScreen stepId={a} />; break;
    case "body": screen = <BodyScreen />; break;
    case "settings": screen = <SettingsScreen section={a} />; break;
    case "more": screen = <MoreScreen />; break;
    case "words": screen = <WordsScreen />; break;
    case "coach": screen = <CoachScreen />; break;
    case "form": screen = <FormGuideScreen />; break;
    case "onboarding": screen = <OnboardingScreen />; break;
    default: screen = <TodayScreen />;
  }

  return (
    <>
      <main>{screen}</main>
      {showTabs && (
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 backdrop-blur" aria-label="Main">
          <ul className="mx-auto flex max-w-[480px]">
            {TABS.map((t) => {
              const active = t.match.includes(head ?? "");
              const isLog = t.label === "Log";
              return (
                <li key={t.path} className="flex-1">
                  <a href={href(t.path)} aria-current={active ? "page" : undefined} className={cx("flex min-h-14 flex-col items-center justify-center gap-0.5 pt-1.5 text-xs font-600", active ? "text-amber" : "text-mute")}>
                    <span className={cx("flex items-center justify-center", isLog && "h-8 w-12 rounded-xl", isLog && (active ? "bg-amber text-bg" : "bg-raised text-chalk"))}>
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={isLog ? 2.5 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d={t.icon} />
                      </svg>
                    </span>
                    {t.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}
