// "Find my level": asks about one move at a time, in plain words, until the first "Not yet".
import { useEffect, useState } from "react";
import { SKILL_PLAIN, STEP_PLAIN } from "../../data/plain";
import { plainTarget } from "../../engine/plain";
import type { Skill, Step } from "../../engine/types";
import { FormFigure } from "./FormFigure";
import { Button, cx, lowerFirst } from "./ui";

export function LevelFinder({ skill, initialLevel, bodyweightKg, onDone, onCancel }: {
  skill: Skill;
  initialLevel: string;
  bodyweightKg?: number;
  onDone: (level: string) => void;
  onCancel: () => void;
}) {
  const steps = skill.steps.filter((s) => !s.optional).sort((a, b) => a.order - b.order);
  const startAt = initialLevel ? steps.findIndex((s) => s.id === initialLevel) + 1 : 0;
  const [idx, setIdx] = useState(startAt);
  const [result, setResult] = useState<string | null>(startAt >= steps.length ? steps[steps.length - 1].id : null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const levelIdx = result === null ? idx - 1 : steps.findIndex((s) => s.id === result);
  const answerYes = () => (idx + 1 >= steps.length ? setResult(steps[idx].id) : setIdx(idx + 1));
  const answerNo = () => setResult(idx > 0 ? steps[idx - 1].id : "");
  const restart = () => {
    setResult(null);
    setIdx(0);
  };

  const q: Step | undefined = steps[idx];
  const next = result !== null ? steps[levelIdx + 1] : undefined;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-bg" role="dialog" aria-modal="true" aria-label={`Find your level: ${skill.name}`}>
      <div className="pt-safe pb-safe mx-auto flex min-h-full max-w-[480px] flex-col px-4">
        <header className="flex items-center gap-2 py-3">
          <p className="min-w-0 flex-1 truncate text-mute">{skill.name}</p>
          <button onClick={onCancel} className="-mr-2 h-11 w-11 rounded-full text-2xl text-mute" aria-label="Close without saving">×</button>
        </header>

        <Ladder steps={steps} levelIdx={levelIdx} askingIdx={result === null ? idx : -1} />

        {result === null && q ? (
          <div key={q.id} className="rise flex flex-1 flex-col">
            <p className="mt-6 text-sm text-mute">Step {idx + 1} of {steps.length}</p>
            <h2 className="num mt-1 text-[2.1rem] font-700 leading-[1.05]">{q.name}</h2>
            <div className="mt-3 rounded-2xl bg-surface/60 p-1">
              <FormFigure stepId={q.id} label={q.name} className="h-44" />
            </div>
            <p className="mt-3 text-lg leading-snug text-chalk/90">{STEP_PLAIN[q.id]?.look ?? q.criterion}</p>
            <div className="mt-5 rounded-2xl bg-surface p-4">
              <p className="text-sm text-mute">The test</p>
              <p className="mt-1 text-lg font-600 leading-snug">{plainTarget(q, bodyweightKg)}</p>
            </div>
            {idx > 0 && idx === startAt && (
              <p className="mt-3 text-sm text-mute">You already said you can do {lowerFirst(steps[idx - 1].name)}. Tap "Check an easier step" to go over it again.</p>
            )}
            <div className="mt-auto pt-8">
              <p className="mb-3 text-center font-600">Can you do this today, with good form?</p>
              <div className="grid grid-cols-2 gap-2">
                <Button size="lg" onClick={answerNo}>Not yet</Button>
                <Button size="lg" variant="primary" onClick={answerYes}>Yes, I can</Button>
              </div>
              <div className="mt-2 flex justify-between">
                <Button variant="ghost" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>Check an easier step</Button>
                <Button variant="ghost" onClick={answerNo}>Not sure</Button>
              </div>
              <p className="pb-4 text-center text-xs text-mute">Not sure counts as not yet. Test it next session and log it.</p>
            </div>
          </div>
        ) : (
          <div className="rise flex flex-1 flex-col">
            <p className="mt-6 text-sm text-mute">{result ? "You can already do" : "You're starting at the beginning"}</p>
            <h2 className="num mt-1 text-[2.1rem] font-700 leading-[1.05]">{result ? steps[levelIdx].name : SKILL_PLAIN[skill.id] ?? skill.name}</h2>
            {next ? (
              <div className="mt-5 rounded-2xl bg-amber/10 p-4 ring-1 ring-amber/50">
                <p className="text-sm text-amber">First thing to train</p>
                <p className="mt-1 text-lg font-600">{next.name}</p>
                <FormFigure stepId={next.id} label={next.name} className="my-2 h-36" />
                <p className="mt-1 text-chalk/85">{STEP_PLAIN[next.id]?.look}</p>
                <p className="mt-2 text-sm text-mute">Target: {plainTarget(next, bodyweightKg)}</p>
              </div>
            ) : (
              <p className="mt-5 rounded-2xl bg-sage/15 p-4 text-sage ring-1 ring-sage/50">You've reached the top of this ladder. It'll be kept up with lighter training.</p>
            )}
            <div className="mt-auto grid grid-cols-2 gap-2 pt-8 pb-4">
              <Button size="lg" onClick={restart}>Start over</Button>
              <Button size="lg" variant="primary" onClick={() => onDone(result ?? "")}>Save</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Rungs of a skill, filled up to the current level. */
export function Ladder({ steps, levelIdx, askingIdx = -1, compact }: { steps: Step[]; levelIdx: number; askingIdx?: number; compact?: boolean }) {
  return (
    <ol className={cx("flex items-end gap-1", compact ? "h-5" : "h-10")} aria-label={`${levelIdx + 1} of ${steps.length} steps done`}>
      {steps.map((s, k) => (
        <li
          key={s.id}
          className={cx(
            "flex-1 rounded-sm transition-colors",
            k <= levelIdx ? "bg-sage" : k === askingIdx ? "bg-amber" : "bg-line",
          )}
          style={{ height: `${30 + (70 * (k + 1)) / steps.length}%` }}
        />
      ))}
    </ol>
  );
}
