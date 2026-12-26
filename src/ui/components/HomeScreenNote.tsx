// Warns people on iPhones and iPads that progress kept in the browser can be deleted, and how to stop that.
import { useState } from "react";
import { useApp } from "../data";
import { mayBeDeleted, openedFromHomeScreen } from "../keepSafe";
import { Button, LinkButton, Panel } from "./ui";

const SEEN = "calis.homeNote";

export function HomeScreenNote({ canHide }: { canHide?: boolean }) {
  const { settings, entries } = useApp();
  const [hidden, setHidden] = useState(() => !!canHide && localStorage.getItem(SEEN) === "yes");
  if (hidden || !mayBeDeleted(navigator, openedFromHomeScreen())) return null;
  // The app on the Home Screen starts empty, so anything saved here has to be brought over.
  const hasData = settings.onboarded || entries.length > 0;
  return (
    <Panel className="mb-4 border border-amber/40">
      <p className="mb-1 font-600">{hasData ? "Keep your progress from being deleted" : "Add this app to your Home Screen first"}</p>
      <p className="mb-2 text-sm text-chalk/90">On iPhone and iPad, the browser can delete everything you've saved here if you don't open it for about a week. The app on your Home Screen keeps it.</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-chalk/90">
        {hasData && <li>Save a backup in Settings with Export backup.</li>}
        <li>Come back to this page in Safari, tap Share, then Add to Home Screen.</li>
        <li>Open the app from your Home Screen{hasData ? ". It starts empty, so tap \"I have a backup\" and choose the file you saved." : " and set it up there."}</li>
      </ol>
      {(hasData || canHide) && (
        <div className="mt-3 flex gap-2">
          {hasData && <LinkButton to="/settings/data" variant="primary" className="flex-1">Save a backup</LinkButton>}
          {canHide && <Button className="flex-1" onClick={() => { localStorage.setItem(SEEN, "yes"); setHidden(true); }}>Hide this</Button>}
        </div>
      )}
    </Panel>
  );
}
