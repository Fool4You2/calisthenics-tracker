import { useEffect, useMemo, useRef, useState } from "react";
import { dayKeyOf } from "../../engine/dates";
import { STARTING_EASIER, fullBodyWarmUp, minutesOf, stretchesFor, warmUpFor, wristWarmUp, type WarmupPart } from "../../data/coach";
import { HOW_SESSIONS_WORK } from "../../data/help";
import { STEP_PLAIN } from "../../data/plain";
import { EQUIPMENT_LABELS } from "../../data/skills";
import { goalView } from "../../engine/goal";
import { neighboursOf } from "../../engine/ladder";
import { doseText, levelUpStatus } from "../../engine/plain";
import { bestValue, computeProgress, didHurt, easierStep, inGoes, isEarned, isPassed, nextUp } from "../../engine/progress";
import { AUTO, canDo, changeText, easedText, onHands, whyText, type PainRules } from "../../engine/session";
import type { Feel, Joint, Metric, SetRecord, Side, Step } from "../../engine/types";
import { workload } from "../../engine/workload";
import { firstWorkoutNow } from "../../engine/week";
import { markHabit, saveEntries, setFeel } from "../actions";
import {
  addItem, COULD_NOT, DRAFT_KEY, entriesFrom, gaveUp, hurts, isFinished, loadDraft, painNow, resume, savedAt, setsDone, soreNow, swapItem, switchForm, toSave,
  type Draft, type DraftItem,
} from "../draft";
import { FormViewer, hasForm } from "../components/FormFigure";
import { HoldTimer, RestBar, unlockAudio, useWakeLock } from "../components/timers";
import {
  Button, ConfirmSheet, cx, Field, fmtDate, fmtValue, isHoldMetric, isSideMetric, LinkButton, lowerFirst, Page, Panel, Section, Stepper, Toggle,
} from "../components/ui";
import { stepLabel, useApp, type AppData } from "../data";
import { askToKeep } from "../keepSafe";
import { navigate } from "../router";

const uid = () => Math.random().toString(36).slice(2, 10);

/** How much of a step to do today, going by the person's level, log and chosen intensity. */
function planFor(data: AppData, step: Step, easyWeek: boolean) {
  return workload(step, data.entries, {
    intensity: data.intensity, today: data.today, easyWeek, best: data.progress[step.id]?.best, bodyweightKg: data.bodyweightKg, keepUp: isPassed(data.progress[step.id]),
  });
}

function itemForStep(data: AppData, stepId: string, metric?: Metric, easyWeek = data.deload.isDeload): DraftItem {
  const step = data.stepById.get(stepId);
  const item: DraftItem = { key: uid(), stepId, label: stepLabel(data, stepId), metric: step?.metric ?? metric ?? "reps", sets: [], pain: [], done: false };
  if (!step) return item;
  const w = planFor(data, step, easyWeek);
  return { ...item, plan: { sets: w.sets, value: w.value }, change: changeText(w) };
}

/** Today's session, as built for this person, with its warm-up and stretches. */
function builtItems(data: AppData): DraftItem[] {
  const { items } = data.session;
  const sore = data.pain.resting;
  const body = fullBodyWarmUp({ bar: data.settings.equipment.B === true, sore });
  const wrists = onHands(items) ? wristWarmUp(sore) : undefined;
  const stretches = stretchesFor(sore);
  const goal = goalView(data.settings.endGoal, data.skills, data.progress)?.label;
  const blank = { sets: [], pain: [], done: false };
  return [
    { key: uid(), label: "Full-body warm-up", prescription: `about ${minutesOf(body)} minutes`, parts: body, ...blank },
    ...(wrists ? [{ key: uid(), label: "Wrist warm-up", prescription: `about ${wrists.minutes} minutes`, habitId: "PREP1", parts: [wrists], ...blank }] : []),
    ...items.map((i) => ({
      key: uid(), stepId: i.step.id, label: i.step.name, metric: i.step.metric, plan: { sets: i.sets, value: i.value },
      why: [whyText(i, goal, EQUIPMENT_LABELS), easedText(i)].filter(Boolean).join(". "), change: changeText(i), ...blank,
    })),
    { key: uid(), label: "Stretches", prescription: `about ${stretches.minutes} minutes`, parts: [stretches], ...blank },
  ];
}

/** Warm-ups and stretches in people's own plans open into the moves too. */
function partsFor(data: AppData, label: string, plan: string[]): WarmupPart[] | undefined {
  const o = { bar: data.settings.equipment.B === true, sore: data.pain.resting };
  if (/wrist.*warm-?up/i.test(label)) {
    const wrists = wristWarmUp(o.sore);
    // In a plan with no other warm-up, the shoulders come along with the wrists.
    const alone = !plan.some((x) => x !== label && /warm-?up/i.test(x));
    return wrists ? [wrists, ...(alone ? fullBodyWarmUp(o).filter((p) => p.title === "Shoulders") : [])] : fullBodyWarmUp(o);
  }
  if (/full.body warm-?up/i.test(label)) return fullBodyWarmUp(o);
  if (/warm-?up/i.test(label)) return warmUpFor({ ...o, hands: true });
  return /stretch/i.test(label) ? [stretchesFor(data.pain.resting)] : undefined;
}

/** Pain rules this move out right now. */
const ruledOut = (pain: PainRules, step: Step) => pain.barred(step) || pain.hurt(step).length > 0;

interface LevelUp {
  step: Step;
  ladder: Step[];
  next?: Step;
}

interface Summary {
  levelUps: LevelUp[];
  closer: { step: Step; status: string }[];
  bests: { label: string; metric?: Metric; value: number; prev: number }[];
  saved: number;
  /** Something hurt, so what comes next will be easier on it. */
  hurt: boolean;
  workoutId: string;
}

export function LoggerScreen({ stepId, templateId }: { stepId?: string; templateId?: string }) {
  const data = useApp();
  const [draft, setDraftState] = useState<Draft | null>(loadDraft);
  /** What someone tapped to get here. An unfinished workout from another day comes up first. */
  const [asked] = useState({ stepId, templateId });
  const [old, setOld] = useState(() => resume(draft, new Date(), !!templateId) === "ask");
  /** An old workout being saved. Today's is put together once that's in the log, so any pain in it counts. */
  const [savingOld, setSavingOld] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const setDraft = (d: Draft | null) => {
    setDraftState(d);
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(DRAFT_KEY);
  };

  const start = (tplId?: string, firstStep?: string) => {
    unlockAudio();
    const tpl = data.templates.find((t) => t.id === tplId);
    const items: DraftItem[] = tplId === AUTO ? builtItems(data) : tpl
      ? tpl.items.map((i) => ({
          key: uid(),
          stepId: i.stepId,
          label: i.exercise,
          metric: i.stepId ? data.stepById.get(i.stepId)?.metric ?? i.metric : undefined,
          prescription: i.prescription,
          habitId: i.habitId,
          parts: i.stepId ? undefined : partsFor(data, i.exercise, tpl.items.map((x) => x.exercise)),
          sets: [],
          pain: [],
          done: false,
        }))
      : [];
    if (firstStep && !items.some((i) => i.stepId === firstStep)) items.unshift(itemForStep(data, firstStep));
    setDraft({ id: uid(), startedAt: new Date().toISOString(), templateId: tplId, deload: data.deload.isDeload, items });
  };

  /** Go on with a workout, or start what was asked for. */
  const begin = (current: Draft | null) => {
    if (current) {
      const { stepId: id } = asked;
      setDraft(id && !current.items.some((i) => i.stepId === id) ? { ...current, items: [itemForStep(data, id, undefined, current.deload), ...current.items] } : current);
    } else if (asked.templateId) start(asked.templateId);
    else if (asked.stepId) start(undefined, asked.stepId);
    else setDraft(null);
  };

  // Deep links: /log?template=x starts that template; /log?step=y adds the step to the session.
  const handled = useRef(false);
  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    if (!old) begin(resume(draft, new Date(), !!templateId) === "continue" ? draft : null);
    if (stepId || templateId) history.replaceState(null, "", "#/log");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!savingOld || !data.entries.some((e) => e.workoutId === savingOld)) return;
    setSavingOld(null);
    setOld(false);
    begin(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savingOld, data.entries]);

  if (summary) return <SummaryView summary={summary} onClose={() => setSummary(null)} />;
  if (draft && old) {
    return (
      <OldWorkout
        draft={draft}
        onSave={() => { setSavingOld(draft.id); void saveEntries(entriesFrom(draft, savedAt(draft, new Date()))); }}
        onContinue={() => { setOld(false); begin({ ...draft, startedAt: new Date().toISOString(), deload: data.deload.isDeload }); }}
        onDelete={() => { setOld(false); begin(null); }}
      />
    );
  }
  if (!draft) return <StartView onStart={start} />;
  return (
    <SessionView
      draft={draft}
      setDraft={setDraft}
      openStepId={asked.stepId}
      onFinished={(s) => {
        setDraft(null);
        setSummary(s);
      }}
    />
  );
}

/** An unfinished workout from another day: save it there, carry on with it today, or let it go. */
function OldWorkout({ draft, onSave, onContinue, onDelete }: { draft: Draft; onSave: () => void; onContinue: () => void; onDelete: () => void }) {
  const data = useApp();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const day = fmtDate(draft.startedAt, { weekday: "long", day: "numeric", month: "long" });
  return (
    <Page title="An unfinished workout">
      <p className="mb-3">You started this on {day} and didn't finish it.</p>
      <Panel className="mb-4">
        <ul className="space-y-1.5">
          {toSave(draft).map((i) => {
            const metric = i.metric ?? data.stepById.get(i.stepId!)?.metric;
            return <li key={i.key}><span className="font-600">{i.label}</span> <span className="text-mute">{gaveUp(i) ? "tried" : i.sets.length ? (metric === "check" ? "done" : i.sets.map((s) => fmtValue(metric, s.value)).join(", ")) : "stopped: it hurt"}</span></li>;
          })}
        </ul>
      </Panel>
      <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={() => { setBusy(true); onSave(); }}>Save it under that day</Button>
      <p className="mb-4 mt-1.5 text-sm text-mute">Then you go on to today.</p>
      <Button className="w-full" disabled={busy} onClick={onContinue}>Carry on with it now</Button>
      <p className="mb-4 mt-1.5 text-sm text-mute">It then counts as today's workout.</p>
      <Button variant="ghost" className="w-full" disabled={busy} onClick={() => setConfirm(true)}>Delete it</Button>
      <ConfirmSheet
        open={confirm} title="Delete this workout?" body={`Nothing you did on ${day} will be saved.`} confirm="Delete workout" danger
        onCancel={() => setConfirm(false)} onConfirm={onDelete}
      />
    </Page>
  );
}

function StartView({ onStart }: { onStart: (tpl?: string) => void }) {
  const { templates, settings, today, session, entries } = useApp();
  const todays = settings.schedule[dayKeyOf(today)];
  const resting = (!todays || todays === "rest") && !firstWorkoutNow({ settings, plans: templates.map((t) => t.id), trained: entries.length > 0, today });
  const big = "block w-full rounded-2xl p-4 text-left";
  return (
    <Page title="Start a workout" help="session">
      {resting && <p className="mb-4 text-mute">Today is a rest day. You can still train if you feel fresh.</p>}
      {session.items.length > 0 && (
        <button onClick={() => onStart(AUTO)} className={cx(big, "mb-6 bg-amber text-bg")}>
          <span className="num block text-2xl font-600">{resting ? "Train anyway" : "Today's workout"}</span>
          <span className="text-sm text-bg/80">Built for you: {session.items.length} exercises, about {session.minutes} minutes</span>
        </button>
      )}
      {templates.length > 0 && (
        <Section title="Your own plans">
          <div className="space-y-2">
            {templates.map((t) => (
              <button key={t.id} onClick={() => onStart(t.id)} className={cx(big, "bg-surface")}>
                <span className="num block text-2xl font-600">{t.name}</span>
                <span className="text-sm text-mute">
                  {t.id === todays ? "Planned for today. " : ""}
                  {t.duration}{t.duration && ", "}{t.items.length} {t.items.length === 1 ? "exercise" : "exercises"}
                </span>
              </button>
            ))}
          </div>
        </Section>
      )}
      <Button size="lg" className="w-full" onClick={() => onStart()}>Pick my own exercises</Button>
      <p className="mt-3 text-sm text-mute">Starts empty. Add any step from your skills, or your own exercise.</p>
    </Page>
  );
}

function SessionView({ draft, setDraft, openStepId, onFinished }: { draft: Draft; setDraft: (d: Draft | null) => void; openStepId?: string; onFinished: (s: Summary) => void }) {
  const data = useApp();
  const [open, setOpen] = useState<string | null>(() => (openStepId && draft.items.find((i) => i.stepId === openStepId)?.key) || draft.items.find((i) => (i.stepId ? !i.sets.length && !hurts(i) : !i.done))?.key || null);
  const [intro, setIntro] = useState(() => !data.entries.length && localStorage.getItem("calis.seenHow") !== "yes");
  const [rest, setRest] = useState<{ endsAt: number; total: number } | null>(null);
  const [picking, setPicking] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [leadIn, setLeadIn] = useState(() => Number(localStorage.getItem("calis.leadIn") ?? 3));
  useWakeLock(true);

  const update = (key: string, fn: (i: DraftItem) => DraftItem) => setDraft({ ...draft, items: draft.items.map((i) => (i.key === key ? fn(i) : i)) });
  const logged = toSave(draft);
  const sore = soreNow(draft, data.pain.resting);
  // Pain marked a minute ago counts for the rest of this workout too.
  const pain = useMemo(() => painNow(draft, data.skills, data.entries, data.today), [draft, data]);
  const restNow = (i: DraftItem) => {
    const step = i.stepId ? data.stepById.get(i.stepId) : undefined;
    return !!step && !i.sets.length && !hurts(i) && ruledOut(pain, step);
  };
  const saving = useRef(false);
  /** Open whatever comes after an item, once it's finished. */
  const openNext = (key: string) => {
    const rest = draft.items.slice(draft.items.findIndex((i) => i.key === key) + 1);
    const next = rest.find((i) => (i.stepId ? !i.sets.length && !hurts(i) && !restNow(i) : !i.done));
    setOpen(next?.key ?? null);
    if (next) setTimeout(() => document.getElementById(`item-${next.key}`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 50);
  };
  const setEasyWeek = (v: boolean) =>
    setDraft({
      ...draft, deload: v,
      items: draft.items.map((i) => {
        const step = i.stepId ? data.stepById.get(i.stepId) : undefined;
        if (!step || !i.plan || i.sets.length) return i;
        const w = planFor(data, step, v);
        return { ...i, plan: { sets: w.sets, value: w.value }, change: changeText(w) };
      }),
    });
  const startRest = () => setRest({ endsAt: Date.now() + data.settings.restTimerSec * 1000, total: data.settings.restTimerSec });

  const finish = async () => {
    if (saving.current) return; // a double tap
    saving.current = true;
    const newEntries = entriesFrom(draft, savedAt(draft, new Date()));
    const before = data.progress;
    const after = computeProgress(data.skills, [...data.entries, ...newEntries], data.overrides, data.rules);
    const newlyAchieved = data.skills.flatMap((s) => s.steps).filter((s) => isEarned(after[s.id]) && !isEarned(before[s.id]));
    const levelUps: LevelUp[] = newlyAchieved.map((st) => {
      const skill = data.skillById.get(st.skillId)!;
      return { step: st, ladder: skill.steps.filter((x) => !x.optional || x.id === st.id), next: nextUp(skill, after) };
    });
    const closer = newEntries
      .map((e) => data.stepById.get(e.stepId))
      .filter((st): st is Step => !!st && !isPassed(after[st.id]) && after[st.id].cleanSessionsAtTarget > (before[st.id]?.cleanSessionsAtTarget ?? 0))
      .map((st) => ({ step: st, status: levelUpStatus(after[st.id].cleanSessionsAtTarget, data.settings.achieveAfterCleanSessions) }));
    const bests: Summary["bests"] = [];
    for (const e of newEntries) {
      const step = data.stepById.get(e.stepId);
      const value = bestValue([e], step);
      const prev = Math.max(bestValue(data.entries.filter((x) => x.stepId === e.stepId), step), before[e.stepId]?.best ?? 0);
      if (value > prev) bests.push({ label: stepLabel(data, e.stepId), metric: data.stepById.get(e.stepId)?.metric ?? draft.items.find((i) => i.stepId === e.stepId)?.metric, value, prev });
    }
    await saveEntries(newEntries);
    void askToKeep(navigator.storage);
    for (const i of draft.items) if (i.habitId && (i.done || i.sets.length)) await markHabit(i.habitId);
    onFinished({ levelUps, closer, bests, saved: newEntries.length, hurt: newEntries.some(didHurt), workoutId: draft.id });
  };

  return (
    <Page
      title={draft.templateId === AUTO ? "Today's workout" : data.templates.find((t) => t.id === draft.templateId)?.name.split(":")[0] ?? "Your workout"}
      action={<Button variant="ghost" className="!px-2" onClick={() => setConfirmDiscard(true)}>Discard</Button>}
      help="session"
    >
      {intro && (
        <Panel className="mb-4 border border-amber/40">
          <p className="mb-2 font-600">Your first session: how it works</p>
          <ol className="mb-3 list-decimal space-y-1.5 pl-5 text-sm text-chalk/90">
            {HOW_SESSIONS_WORK.map((t) => <li key={t}>{t}</li>)}
          </ol>
          <Button
            variant="primary"
            className="w-full"
            onClick={() => {
              localStorage.setItem("calis.seenHow", "yes");
              setIntro(false);
            }}
          >
            Got it
          </Button>
        </Panel>
      )}
      {draft.deload && <p className="mb-4 text-sm text-steel">Easy week: you do less so your body can recover. These sessions don't count toward moving up a step.</p>}

      <ul className="space-y-2">
        {draft.items.map((item) => (
          <li key={item.key} id={`item-${item.key}`} className="scroll-mt-24">
            {item.stepId ? (
              <ExerciseItem
                key={item.stepId}
                item={item}
                pain={pain}
                restNow={restNow(item)}
                open={open === item.key}
                leadIn={leadIn}
                onToggle={() => setOpen(open === item.key ? null : item.key)}
                onChange={(fn) => update(item.key, fn)}
                onSet={startRest}
                onNext={() => openNext(item.key)}
                onSwap={(stepId) => {
                  const easier = { ...itemForStep(data, stepId, undefined, draft.deload), why: "Swapped for an easier one", change: undefined, swappedFrom: item.swappedFrom ?? item.stepId };
                  const items = swapItem(draft.items, item.key, easier);
                  setDraft({ ...draft, items });
                  setOpen(items.find((i) => i.stepId === stepId)!.key);
                }}
                onRemove={() => setDraft({ ...draft, items: draft.items.filter((i) => i.key !== item.key) })}
              />
            ) : (
              <TickItem
                // Something may have started to hurt since the workout was put together.
                item={item.parts && /stretch/i.test(item.label) ? { ...item, parts: [stretchesFor(sore)] } : item}
                careful={sore.length > 0}
                open={open === item.key}
                onToggle={() => setOpen(open === item.key ? null : item.key)}
                onDone={(done) => {
                  update(item.key, (i) => ({ ...i, done }));
                  if (done) openNext(item.key);
                }}
              />
            )}
          </li>
        ))}
      </ul>

      <Button className="mt-3 w-full" onClick={() => setPicking(true)}>Add exercise</Button>
      <Button size="lg" variant="primary" className="mt-6 w-full" disabled={!logged.length && !draft.items.some((i) => i.done)} onClick={finish}>
        Finish session{logged.length ? ` (${logged.length} logged)` : ""}
      </Button>
      <details className="mt-6">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-600 text-mute">Session options</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          <Toggle on={draft.deload} onChange={setEasyWeek} tone="sage">Easy week {draft.deload ? "on" : "off"}</Toggle>
          <Toggle
            on={leadIn > 0}
            onChange={(v) => {
              const n = v ? 3 : 0;
              setLeadIn(n);
              localStorage.setItem("calis.leadIn", String(n));
            }}
          >
            3-second countdown before holds
          </Toggle>
        </div>
      </details>
      <div className={rest ? "h-20" : ""} />

      {picking && (
        <Picker
          pain={pain}
          easyWeek={draft.deload}
          onPick={(item) => {
            const next = addItem(draft.items, item);
            setDraft({ ...draft, items: next.items });
            setOpen(next.open);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
      {rest && <RestBar endsAt={rest.endsAt} total={rest.total} onAdd={(s) => setRest({ endsAt: rest.endsAt + s * 1000, total: rest.total + s })} onClose={() => setRest(null)} />}
      <ConfirmSheet
        open={confirmDiscard}
        title="Discard this session?"
        body={draft.items.some(hurts) ? "Nothing from this session will be saved, including the pain you marked." : "Nothing from this session will be saved."}
        confirm="Discard session"
        danger
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setDraft(null);
          navigate("/");
        }}
      />
    </Page>
  );
}

const JOINTS: Joint[] = ["wrist", "elbow", "shoulder", "other"];
const PAIN_TEXT = ["None", "Slight", "Moderate", "Sharp"];

/** The warm-up, the stretches, or anything else that is only ticked off. */
function TickItem({ item, careful, open, onToggle, onDone }: { item: DraftItem; careful: boolean; open: boolean; onToggle: () => void; onDone: (done: boolean) => void }) {
  const box = <span className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-sm font-700", item.done ? "border-sage bg-sage text-bg" : "border-line")}>{item.done ? "✓" : ""}</span>;
  if (!item.parts) {
    return (
      <button onClick={() => onDone(!item.done)} aria-pressed={item.done} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-surface px-4 text-left">
        {box}
        <span className="flex-1">{item.label}</span>
        {item.prescription && <span className="text-sm text-mute">{item.prescription}</span>}
      </button>
    );
  }
  return (
    <div className="rounded-2xl bg-surface">
      <button onClick={onToggle} aria-expanded={open} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left">
        {box}
        <span className="min-w-0 flex-1">
          <span className="block font-600">{item.label}</span>
          <span className="block text-sm text-mute">{item.prescription || "Tap to see what to do"}</span>
        </span>
      </button>
      {open && (
        <div className="px-4 pb-4">
          {careful && <p className="mb-3 text-sm text-coral">Skip any move that hurts.</p>}
          {item.parts.map((part) => (
            <div key={part.title} className="mb-3">
              <p className="mb-1 text-sm font-600">{part.title}</p>
              <ul className="space-y-2 text-sm">
                {part.moves.map((m) => (
                  <li key={m.name}><span className="font-600">{m.name}.</span> <span className="text-chalk/85">{m.how}</span></li>
                ))}
              </ul>
            </div>
          ))}
          <Button variant="primary" size="lg" className="w-full" onClick={() => onDone(!item.done)}>{item.done ? "Not done yet" : "Done, next"}</Button>
        </div>
      )}
    </div>
  );
}

function ExerciseItem({
  item, pain, restNow, open, leadIn, onToggle, onChange, onSet, onNext, onSwap, onRemove,
}: {
  item: DraftItem; pain: PainRules; restNow: boolean; open: boolean; leadIn: number;
  onToggle: () => void; onChange: (fn: (i: DraftItem) => DraftItem) => void; onSet: () => void; onNext: () => void; onSwap: (stepId: string) => void; onRemove: () => void;
}) {
  const data = useApp();
  const step = item.stepId ? data.stepById.get(item.stepId) : undefined;
  const metric = step?.metric ?? item.metric ?? "reps";
  const plan = item.plan;
  const target = plan?.value ?? step?.target ?? 0;
  // The one thing to do. In someone's own plan, their words come first.
  const todo = item.prescription || (step && plan ? doseText(step, plan) : step ? doseText(step, { sets: step.sets ?? 1, value: step.target }) : "Your own exercise");
  const isNew = !!step && !data.entries.some((e) => e.stepId === step.id);
  const goes = !!step && inGoes(step);
  const count = setsDone(item, goes);
  const finished = isFinished(item, goes);
  const [clean, setClean] = useState(true);
  const [assisted, setAssisted] = useState(false);
  const [side, setSide] = useState<Side>("L");
  const [reps, setReps] = useState(target || 8);
  const [kg, setKg] = useState("");
  const [manual, setManual] = useState("");
  const [painOpen, setPainOpen] = useState(item.pain.some((p) => p.level > 0));
  const [showForm, setShowForm] = useState(isNew);
  const [tooHard, setTooHard] = useState(false);
  const weighted = !!step?.minAddedPctBW || /pull-up|chin-up|dip/i.test(item.label);

  const add = (value: number, isClean = clean) => {
    const s: SetRecord = { value, clean: isClean };
    if (assisted) s.assisted = true;
    if (isSideMetric(metric)) s.side = side;
    const n = Number(kg.replace(",", "."));
    if (weighted && n > 0) s.addedKg = n;
    onChange((i) => ({ ...i, sets: gaveUp(i) ? [s] : [...i.sets, s] }));
    if (isSideMetric(metric)) setSide(side === "L" ? "R" : "L");
    onSet();
  };
  const painLevel = (j: Joint) => item.pain.find((p) => p.joint === j)?.level ?? 0;
  const setPain = (j: Joint, level: 0 | 1 | 2 | 3) => onChange((i) => ({ ...i, pain: [...i.pain.filter((p) => p.joint !== j), { joint: j, level }] }));
  const p = step && data.progress[step.id];

  return (
    <div className={cx("rounded-2xl", open ? "bg-surface ring-1 ring-line" : "bg-surface")}>
      <button onClick={onToggle} aria-expanded={open} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block font-600">
            {item.label}
          </span>
          <span className={cx("block", finished ? "text-sm text-mute" : "text-chalk/90")}>{finished && "Done: "}{todo}</span>
        </span>
        {finished ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sage text-sm font-700 text-bg" aria-label="Done">✓</span>
        ) : hurts(item) && !item.sets.length ? (
          <span className="shrink-0 text-sm font-600 text-coral">Stopped: it hurt</span>
        ) : gaveUp(item) ? (
          <span className="shrink-0 text-sm font-600 text-mute">Not yet</span>
        ) : item.sets.length > 0 && (
          <span className="num shrink-0 rounded-lg bg-raised px-2 py-1 text-lg font-600">{count}{plan && metric !== "check" ? `/${plan.sets * (goes ? plan.value : 1)}` : ""}</span>
        )}
        {restNow && <span className="shrink-0 text-sm font-600 text-coral">Leave out</span>}
      </button>

      {open && (
        <div className="px-4 pb-4">
          {restNow && (
            <div className="mb-3 rounded-xl bg-coral/15 p-3 text-sm">
              <p className="mb-2">This is hard on something that hurts, so leave it out for now.</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={onNext}>Go to the next one</Button>
                <Button variant="ghost" onClick={onRemove}>Remove it</Button>
              </div>
            </div>
          )}
          {(item.why || item.change) && (
            <p className="mb-3 text-sm text-mute">
              {item.why}{item.why && "."} {item.change && <span className="text-chalk">{item.change}.</span>}
            </p>
          )}
          {step && (
            <div className="mb-3">
              <button type="button" onClick={() => setShowForm((v) => !v)} aria-expanded={showForm} className="min-h-11 text-sm font-600 text-amber">
                {showForm ? "Hide how to do it" : "Show me how to do it"}
              </button>
              {showForm && (
                <>
                  {hasForm(step.id) && <FormViewer stepId={step.id} label={step.name} compact />}
                  <p className="mt-3 text-sm">{STEP_PLAIN[step.id]?.look ?? step.criterion}</p>
                  {step.cues.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-chalk/90">
                      {step.cues.map((c) => <li key={c}>{c}</li>)}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}

          <div className="mb-3 flex flex-wrap gap-2">
            <Toggle on={clean} onChange={setClean} tone="sage">{clean ? "Good form" : "Form broke"}</Toggle>
            {metric !== "check" && <Toggle on={assisted} onChange={setAssisted}>I had help</Toggle>}
            {isSideMetric(metric) && (
              <div className="flex overflow-hidden rounded-xl border border-line" role="radiogroup" aria-label="Side">
                {(["L", "R"] as Side[]).map((s) => (
                  <button key={s} role="radio" aria-checked={side === s} onClick={() => setSide(s)} className={cx("min-h-11 w-12 font-600", side === s ? "bg-amber text-bg" : "text-mute")}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {isNew && <p className="-mt-1 mb-3 text-xs text-mute">Tap "Good form" to switch it off if you lost the shape. Only good sets move you up.</p>}

          {isHoldMetric(metric) && (
            <>
              <HoldTimer target={target} leadIn={leadIn} onDone={(s) => s > 0 && add(s)} />
              <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = Number(manual.replace(",", ".")); if (n > 0) { add(n); setManual(""); } }}>
                <input inputMode="decimal" placeholder="Or type seconds" value={manual} onChange={(e) => setManual(e.target.value)} aria-label="Seconds held" />
                <Button type="submit" className="shrink-0">Add set</Button>
              </form>
            </>
          )}
          {(metric === "reps" || metric === "reps_each_side") && (
            <div className="flex flex-wrap items-center gap-3">
              <Stepper value={reps} onChange={setReps} label="Reps" />
              <Button variant="primary" size="lg" className="flex-1" onClick={() => reps > 0 && add(reps)}>Add set</Button>
            </div>
          )}
          {metric === "check" && (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="primary" size="lg" onClick={() => add(1, true)}>Done, good form</Button>
              <Button size="lg" onClick={() => add(0, false)}>Not yet</Button>
            </div>
          )}
          {weighted && metric !== "check" && (
            <Field label="Extra weight (kg)" hint={step?.minAddedPctBW && data.bodyweightKg ? `Aim for ${((step.minAddedPctBW / 100) * data.bodyweightKg).toFixed(1)} kg extra: ${step.minAddedPctBW}% of your ${data.bodyweightKg} kg` : step?.minAddedPctBW ? `Aim for ${step.minAddedPctBW}% of your body weight. Save your weight in Settings first, or the app can't tell if you reached it.` : undefined}>
              <input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="0" className="mt-3" />
            </Field>
          )}

          {item.sets.length > 0 && (
            <ol className="mt-3 flex flex-wrap gap-2" aria-label="Sets">
              {item.sets.map((s, idx) => (
                <li key={idx} className={cx("flex items-center rounded-xl border", s.clean ? "border-sage/50" : "border-line")}>
                  <button
                    className={cx("num min-h-11 px-3 text-lg font-600", !s.clean && "text-mute line-through")}
                    onClick={() => onChange((i) => ({ ...i, sets: switchForm(i.sets, idx) }))}
                    aria-label={`Set ${idx + 1}: ${fmtValue(metric, s.value)}, ${s.clean ? "good form" : "form broke"}. Tap to change.`}
                  >
                    {s.side && <span className="mr-1 text-sm text-mute">{s.side}</span>}
                    {metric === "check" ? (s.value ? "Met" : "No") : s.value}
                    {s.addedKg ? <span className="text-sm text-mute"> +{s.addedKg}kg</span> : null}
                    {s.assisted && <span className="text-sm text-mute"> (help)</span>}
                  </button>
                  <button className="min-h-11 px-2 text-mute" aria-label={`Remove set ${idx + 1}`} onClick={() => onChange((i) => ({ ...i, sets: i.sets.filter((_, k) => k !== idx) }))}>
                    ×
                  </button>
                </li>
              ))}
            </ol>
          )}
          {item.sets.some((s) => s.value > 0) && <p className="mt-1 text-xs text-mute">Tap a set to switch it between good form and form broke.</p>}

          {(finished || gaveUp(item) || (hurts(item) && !item.sets.length)) && <Button variant="primary" size="lg" className="mt-3 w-full" onClick={onNext}>Next</Button>}

          <div className="mt-4 border-t border-line pt-3">
            <div className="flex flex-wrap gap-2">
              {step && !item.sets.length && <Toggle on={tooHard} onChange={setTooHard}>Too hard?</Toggle>}
              <Toggle
                on={painOpen}
                onChange={(on) => {
                  setPainOpen(on);
                  if (!on) onChange((i) => ({ ...i, pain: [] })); // switched off means nothing hurts
                }}
                tone="coral"
              >
                Something hurts
              </Toggle>
            </div>
            {tooHard && step && !item.sets.length && (
              <Easier step={step} pain={pain} onSwap={onSwap} onCouldNot={metric === "check" ? undefined : () => onChange((i) => ({ ...i, sets: [COULD_NOT] }))} />
            )}
            {gaveUp(item) && metric !== "check" && <p className="mt-3 text-sm">Saved as a try that didn't work, so the app makes it easier next time. Managed one after all? Just add it.</p>}
            {painOpen && (
              <div className="mt-3 space-y-2">
                {JOINTS.map((j) => (
                  <div key={j} className="flex items-center gap-2">
                    <span className="w-20 text-sm capitalize">{j}</span>
                    <div className="grid flex-1 grid-cols-4 gap-1" role="radiogroup" aria-label={`${j} pain`}>
                      {([0, 1, 2, 3] as const).map((lv) => (
                        <button
                          key={lv}
                          role="radio"
                          aria-checked={painLevel(j) === lv}
                          onClick={() => setPain(j, lv)}
                          className={cx("min-h-11 rounded-lg text-xs font-600", painLevel(j) === lv ? (lv === 0 ? "bg-raised text-chalk" : lv === 3 ? "bg-coral text-bg" : "bg-coral/30 text-chalk") : "bg-bg text-mute")}
                        >
                          {PAIN_TEXT[lv]}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {item.pain.some((x) => x.level === 3) && <p className="text-sm text-coral">Sharp pain: stop this exercise now. Don't train through sharp pain.</p>}
                {hurts(item) && !item.sets.length && <p className="text-sm">You don't need to add a set. This is saved when you finish the session.</p>}
                <p className="text-xs text-mute">Not medical advice. A session with moderate or sharp pain doesn't count toward moving up, and the app picks easier moves for a while.</p>
              </div>
            )}
          </div>
          {step && p && !isPassed(p) && (
            <details className="mt-2 text-sm">
              <summary className="min-h-11 cursor-pointer py-2.5 text-mute">When do I move up?</summary>
              <p>
                Do {lowerFirst(doseText(step, { sets: step.sets ?? 1, value: step.target }))} in good form, in {data.settings.achieveAfterCleanSessions} sessions.{" "}
                {p.cleanSessionsAtTarget > 0 && <span className="text-amber">{levelUpStatus(p.cleanSessionsAtTarget, data.settings.achieveAfterCleanSessions)}.</span>} The app raises the amount bit by bit until you get there.
              </p>
            </details>
          )}
          {!hurts(item) && <Button variant="ghost" className="-ml-4 mt-2" onClick={onRemove}>Remove from session</Button>}
        </div>
      )}
    </div>
  );
}

/** An easier way to do a move, or the easier move before it. */
function Easier({ step, pain, onSwap, onCouldNot }: { step: Step; pain: PainRules; onSwap: (stepId: string) => void; onCouldNot?: () => void }) {
  const data = useApp();
  const easier = [easierStep(data.skills, step), ...neighboursOf(step, data.skills).easier]
    .find((s) => s && canDo(s, data.skillById.get(s.skillId)!, data.settings.equipment) && !ruledOut(pain, s));
  const tip = step.regression ?? STARTING_EASIER[step.id];
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-raised p-3 text-sm">
      {tip && <p><span className="font-600">Make it easier:</span> {tip}</p>}
      {easier && <Button className="w-full !bg-line" onClick={() => onSwap(easier.id)}>Swap for: {easier.name}</Button>}
      {!tip && !easier && <p>Do fewer, and rest longer between sets.</p>}
      {onCouldNot && <Button className="w-full" onClick={onCouldNot}>I tried and couldn't do it</Button>}
    </div>
  );
}

function Picker({ pain, easyWeek, onPick, onClose }: { pain: PainRules; easyWeek: boolean; onPick: (i: DraftItem) => void; onClose: () => void }) {
  const data = useApp();
  const [q, setQ] = useState("");
  const [custom, setCustom] = useState("");
  const [customMetric, setCustomMetric] = useState<Metric>("reps");
  const suggestions = useMemo(
    () => data.skills.filter((s) => s.active).map((s) => nextUp(s, data.progress)).filter((s): s is Step => !!s && !ruledOut(pain, s)),
    [data, pain],
  );
  const all = data.skills.flatMap((s) => s.steps);
  const results = q.trim() ? all.filter((s) => `${s.id} ${s.name} ${STEP_PLAIN[s.id]?.look ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 20) : suggestions;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Add exercise" className="pb-safe max-h-[85vh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-surface p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="num mb-3 text-2xl font-700">Add exercise</h2>
        <input autoFocus placeholder="Search moves, e.g. tuck or wall" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search moves" />
        <p className="mb-1 mt-4 text-sm text-mute">{q.trim() ? "Matching moves" : "Next steps on the skills you're training"}</p>
        <ul className="mb-5 divide-y divide-line">
          {results.map((s) => (
            <li key={s.id}>
              <button className="flex min-h-12 w-full items-center gap-2 py-2 text-left" onClick={() => onPick(itemForStep(data, s.id, undefined, easyWeek))}>
                <span className="flex-1">{s.name}{ruledOut(pain, s) && <span className="block text-xs text-coral">Hard on something that hurts</span>}</span>
                <span className="text-xs text-mute">{data.skillById.get(s.skillId)?.name}</span>
              </button>
            </li>
          ))}
          {!results.length && <li className="py-2 text-mute">No moves match.</li>}
        </ul>
        <Panel className="bg-raised">
          <p className="mb-2 font-600">Your own exercise</p>
          <input placeholder="Name, e.g. Ring rows" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Exercise name" />
          <div className="my-2 flex gap-2">
            <Toggle on={customMetric === "reps"} onChange={() => setCustomMetric("reps")}>Reps</Toggle>
            <Toggle on={customMetric === "hold_s"} onChange={() => setCustomMetric("hold_s")}>Hold</Toggle>
          </div>
          <Button disabled={!custom.trim()} className="w-full" onClick={() => onPick(itemForStep(data, `free:${custom.trim()}`, customMetric))}>Add {custom.trim() || "exercise"}</Button>
        </Panel>
      </div>
    </div>
  );
}

const FEELS: { feel: Feel; label: string; then: string }[] = [
  { feel: "easy", label: "Too easy", then: "Thanks. You'll get more next time." },
  { feel: "right", label: "About right", then: "Thanks. The app will add a little where you finished every set." },
  { feel: "hard", label: "Too hard", then: "Thanks. Anything you couldn't finish goes down. If you finished it all, it stays the same next time." },
];

function HowItFelt({ workoutId }: { workoutId: string }) {
  const [feel, setChosen] = useState<Feel>();
  return (
    <Panel className="mb-6">
      <p className="mb-2 font-600">How did that feel?</p>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="How did that feel?">
        {FEELS.map((f) => (
          <button
            key={f.feel}
            role="radio"
            aria-checked={feel === f.feel}
            onClick={() => {
              setChosen(f.feel);
              void setFeel(workoutId, f.feel);
            }}
            className={cx("min-h-14 rounded-xl px-1 text-sm font-600", feel === f.feel ? "bg-amber text-bg" : "bg-raised")}
          >
            {f.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-mute" role="status">{FEELS.find((f) => f.feel === feel)?.then ?? "Your answer sets how much you get next time."}</p>
    </Panel>
  );
}

function SummaryView({ summary, onClose }: { summary: Summary; onClose: () => void }) {
  const { levelUps, closer, bests } = summary;
  return (
    <Page title={levelUps.length ? "Level up" : "Session saved"}>
      <p className="-mt-2 mb-4 text-mute">{summary.saved} exercise{summary.saved === 1 ? "" : "s"} logged.</p>
      {summary.hurt && <p className="mb-4 text-sm text-coral">Your pain is saved. The app will go easier on the moves that hurt.</p>}
      {summary.saved > 0 && <HowItFelt workoutId={summary.workoutId} />}
      {levelUps.length > 0 && (
        <Section>
          <ul className="space-y-3">
            {levelUps.map(({ step, ladder, next }) => {
              const idx = ladder.findIndex((x) => x.id === step.id);
              return (
                <li key={step.id} className="rounded-2xl bg-sage/12 p-4 ring-1 ring-sage/50">
                  <ol className="mb-4 flex h-24 items-end gap-1.5" aria-label={`Step ${idx + 1} of ${ladder.length} reached`}>
                    {ladder.map((x, k) => (
                      <li key={x.id} className="flex-1 overflow-hidden rounded-md bg-line" style={{ height: `${25 + (75 * (k + 1)) / ladder.length}%` }}>
                        {k <= idx && <span className={cx("block h-full w-full bg-sage", k === idx && "rung-fill")} />}
                      </li>
                    ))}
                  </ol>
                  <div className="pop">
                    <p className="text-sm text-sage">You reached step {idx + 1} of {ladder.length}</p>
                    <p className="num text-3xl font-700 leading-tight">{step.name}</p>
                    {next && (
                      <p className="mt-2 text-sm">
                        <span className="text-mute">Next step: </span>
                        <a className="font-600 underline" href={`#/skill/${next.skillId}/${next.id}`}>{next.name}</a>
                        <span className="block text-mute">{STEP_PLAIN[next.id]?.look}</span>
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      {bests.length > 0 && (
        <Section title="New personal bests">
          <ul className="divide-y divide-line rounded-2xl bg-surface">
            {bests.map((b) => (
              <li key={b.label} className="flex items-baseline justify-between gap-3 p-4">
                <span>{b.label}</span>
                <span className="shrink-0 text-right">
                  <span className="num text-2xl font-700 text-amber">{fmtValue(b.metric, b.value)}</span>
                  {b.prev > 0 && <span className="block text-sm text-sage">+{fmtValue(b.metric, Math.round((b.value - b.prev) * 10) / 10)}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {closer.length > 0 && (
        <Section title="Getting closer">
          <ul className="space-y-2">
            {closer.map(({ step, status }) => (
              <li key={step.id} className="rounded-2xl bg-surface p-4">
                <span className="block font-600">{step.name}</span>
                <span className="text-sm text-amber">{status}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {!levelUps.length && !bests.length && !closer.length && (
        <p className="mb-6">Saved. No new records today, and that's normal: steady sessions at good form are what move you up.</p>
      )}
      <div className="flex gap-2">
        <LinkButton to="/" variant="primary" className="flex-1">Back to Home</LinkButton>
        <Button onClick={onClose} className="flex-1">Log another</Button>
      </div>
    </Page>
  );
}
