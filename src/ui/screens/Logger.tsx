import { useEffect, useMemo, useRef, useState } from "react";
import { dayKeyOf } from "../../engine/dates";
import { STEP_PLAIN } from "../../data/plain";
import { levelUpStatus } from "../../engine/plain";
import { computeProgress, isPassed, nextUp } from "../../engine/progress";
import type { Entry, Joint, Metric, PainFlag, SetRecord, Side, Step } from "../../engine/types";
import { deloadTarget } from "../../engine/warnings";
import { markHabit, saveEntries } from "../actions";
import { FORM_3D, FormViewer, hasForm } from "../components/FormFigure";
import { HoldTimer, RestBar, unlockAudio, useWakeLock } from "../components/timers";
import {
  Button, ConfirmSheet, cx, Field, fmtTarget, fmtValue, isHoldMetric, isSideMetric, LinkButton, Page, Panel, Section, Stepper, Toggle,
} from "../components/ui";
import { stepLabel, useApp, type AppData } from "../data";
import { navigate } from "../router";

// ---------- draft (kept in localStorage so a reload mid-session loses nothing) ----------

interface DraftItem {
  key: string;
  stepId?: string;
  label: string;
  metric?: Metric;
  prescription?: string;
  habitId?: string;
  sets: SetRecord[];
  pain: PainFlag[];
  done: boolean;
}
interface Draft {
  id: string;
  startedAt: string;
  templateId?: string;
  deload: boolean;
  items: DraftItem[];
}

const DRAFT_KEY = "calis.workoutDraft";
const loadDraft = (): Draft | null => {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
  } catch {
    return null;
  }
};
const uid = () => Math.random().toString(36).slice(2, 10);

function itemForStep(data: AppData, stepId: string, metric?: Metric): DraftItem {
  const step = data.stepById.get(stepId);
  return { key: uid(), stepId, label: stepLabel(data, stepId), metric: step?.metric ?? metric ?? "reps", sets: [], pain: [], done: false };
}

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
}

export function LoggerScreen({ stepId, templateId }: { stepId?: string; templateId?: string }) {
  const data = useApp();
  const [draft, setDraftState] = useState<Draft | null>(loadDraft);
  const [summary, setSummary] = useState<Summary | null>(null);
  const setDraft = (d: Draft | null) => {
    setDraftState(d);
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(DRAFT_KEY);
  };

  const start = (tplId?: string, firstStep?: string) => {
    unlockAudio();
    const tpl = data.templates.find((t) => t.id === tplId);
    const items: DraftItem[] = tpl
      ? tpl.items.map((i) => ({
          key: uid(),
          stepId: i.stepId,
          label: i.exercise,
          metric: i.stepId ? data.stepById.get(i.stepId)?.metric ?? i.metric : undefined,
          prescription: i.prescription,
          habitId: i.habitId,
          sets: [],
          pain: [],
          done: false,
        }))
      : [];
    if (firstStep && !items.some((i) => i.stepId === firstStep)) items.unshift(itemForStep(data, firstStep));
    setDraft({ id: uid(), startedAt: new Date().toISOString(), templateId: tplId, deload: data.deload.isDeload, items });
  };

  // Deep links: /log?template=x starts that template; /log?step=y adds the step to the session.
  const handled = useRef(false);
  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    if (!draft && templateId) start(templateId);
    else if (!draft && stepId) start(undefined, stepId);
    else if (draft && stepId && !draft.items.some((i) => i.stepId === stepId)) {
      setDraft({ ...draft, items: [itemForStep(data, stepId), ...draft.items] });
    }
    if (stepId || templateId) history.replaceState(null, "", "#/log");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (summary) return <SummaryView summary={summary} onClose={() => setSummary(null)} />;
  if (!draft) return <StartView onStart={start} />;
  return (
    <SessionView
      draft={draft}
      setDraft={setDraft}
      openStepId={stepId}
      onFinished={(s) => {
        setDraft(null);
        setSummary(s);
      }}
    />
  );
}

function StartView({ onStart }: { onStart: (tpl?: string) => void }) {
  const { templates, settings, today } = useApp();
  const todays = settings.schedule[dayKeyOf(today)];
  return (
    <Page title="Log a session">
      <Section title="From a session plan">
        <div className="space-y-2">
          {templates.map((t) => (
            <button key={t.id} onClick={() => onStart(t.id)} className={cx("block w-full rounded-2xl p-4 text-left", t.id === todays ? "bg-amber text-bg" : "bg-surface")}>
              <span className="num block text-2xl font-600">{t.name}</span>
              <span className={cx("text-sm", t.id === todays ? "text-bg/80" : "text-mute")}>
                {t.id === todays ? "Planned for today. " : ""}
                {t.duration}, {t.items.length} exercises
              </span>
            </button>
          ))}
        </div>
      </Section>
      <Button size="lg" className="w-full" onClick={() => onStart()}>Start an empty session</Button>
      <p className="mt-3 text-sm text-mute">Starts with nothing in it. Add any step from your skills, or your own exercise.</p>
    </Page>
  );
}

function SessionView({ draft, setDraft, openStepId, onFinished }: { draft: Draft; setDraft: (d: Draft | null) => void; openStepId?: string; onFinished: (s: Summary) => void }) {
  const data = useApp();
  const [open, setOpen] = useState<string | null>(() => draft.items.find((i) => i.stepId === openStepId)?.key ?? draft.items.find((i) => i.stepId)?.key ?? null);
  const [rest, setRest] = useState<{ endsAt: number; total: number } | null>(null);
  const [picking, setPicking] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [leadIn, setLeadIn] = useState(() => Number(localStorage.getItem("calis.leadIn") ?? 3));
  useWakeLock(true);

  const update = (key: string, fn: (i: DraftItem) => DraftItem) => setDraft({ ...draft, items: draft.items.map((i) => (i.key === key ? fn(i) : i)) });
  const logged = draft.items.filter((i) => i.stepId && i.sets.length);
  const startRest = () => setRest({ endsAt: Date.now() + data.settings.restTimerSec * 1000, total: data.settings.restTimerSec });

  const finish = async () => {
    const date = new Date().toISOString();
    const newEntries: Entry[] = logged.map((i) => {
      const e: Entry = { stepId: i.stepId!, date, sets: i.sets, workoutId: draft.id };
      const pain = i.pain.filter((p) => p.level > 0);
      if (pain.length) e.pain = pain;
      if (draft.deload) e.deload = true;
      if (i.stepId!.startsWith("free:") && i.metric) e.metric = i.metric;
      return e;
    });
    const ctx = { achieveAfterCleanSessions: data.settings.achieveAfterCleanSessions, bodyweightKg: data.bodyweightKg };
    const before = data.progress;
    const after = computeProgress(data.skills, [...data.entries, ...newEntries], data.overrides, ctx);
    const newlyAchieved = data.skills.flatMap((s) => s.steps).filter((s) => isPassed(after[s.id]) && !isPassed(before[s.id]));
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
      const clean = e.sets.filter((s) => s.clean && !s.assisted).map((s) => s.value);
      if (!clean.length) continue;
      const value = Math.max(...clean);
      const prev = Math.max(0, ...data.entries.filter((x) => x.stepId === e.stepId).flatMap((x) => x.sets.filter((s) => s.clean && !s.assisted).map((s) => s.value)), e.stepId.startsWith("free:") ? 0 : before[e.stepId]?.best ?? 0);
      if (value > prev) bests.push({ label: stepLabel(data, e.stepId), metric: data.stepById.get(e.stepId)?.metric ?? draft.items.find((i) => i.stepId === e.stepId)?.metric, value, prev });
    }
    await saveEntries(newEntries);
    for (const i of draft.items) if (i.habitId && (i.done || i.sets.length)) await markHabit(i.habitId);
    onFinished({ levelUps, closer, bests, saved: newEntries.length });
  };

  return (
    <Page
      title={data.templates.find((t) => t.id === draft.templateId)?.name.split(":")[0] ?? "Free session"}
      action={<Button variant="ghost" onClick={() => setConfirmDiscard(true)}>Discard</Button>}
    >
      <div className="-mt-1 mb-4 flex flex-wrap gap-2">
        <Toggle on={draft.deload} onChange={(v) => setDraft({ ...draft, deload: v })} tone="sage">
          Easy week {draft.deload ? "on" : "off"}
        </Toggle>
        <Toggle
          on={leadIn > 0}
          onChange={(v) => {
            const n = v ? 3 : 0;
            setLeadIn(n);
            localStorage.setItem("calis.leadIn", String(n));
          }}
        >
          3-second countdown
        </Toggle>
      </div>
      {draft.deload && <p className="mb-4 text-sm text-steel">Easy week: hold targets are halved and weighted work is skipped. These sessions don't count toward moving up a step.</p>}

      <ul className="space-y-2">
        {draft.items.map((item) => (
          <li key={item.key}>
            {item.stepId ? (
              <ExerciseItem
                item={item}
                open={open === item.key}
                deload={draft.deload}
                leadIn={leadIn}
                onToggle={() => setOpen(open === item.key ? null : item.key)}
                onChange={(fn) => update(item.key, fn)}
                onSet={startRest}
                onRemove={() => setDraft({ ...draft, items: draft.items.filter((i) => i.key !== item.key) })}
              />
            ) : (
              <button
                onClick={() => update(item.key, (i) => ({ ...i, done: !i.done }))}
                aria-pressed={item.done}
                className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-surface px-4 text-left"
              >
                <span className={cx("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-xs font-700", item.done ? "border-sage bg-sage text-bg" : "border-line")}>{item.done ? "✓" : ""}</span>
                <span className="flex-1">{item.label}</span>
                {item.prescription && <span className="text-sm text-mute">{item.prescription}</span>}
              </button>
            )}
          </li>
        ))}
      </ul>

      <Button className="mt-3 w-full" onClick={() => setPicking(true)}>Add exercise</Button>
      <Button size="lg" variant="primary" className="mt-6 w-full" disabled={!logged.length && !draft.items.some((i) => i.done)} onClick={finish}>
        Finish session{logged.length ? ` (${logged.length} logged)` : ""}
      </Button>
      <div className={rest ? "h-20" : ""} />

      {picking && (
        <Picker
          onPick={(item) => {
            setDraft({ ...draft, items: [...draft.items, item] });
            setOpen(item.key);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
      {rest && <RestBar endsAt={rest.endsAt} total={rest.total} onAdd={(s) => setRest({ endsAt: rest.endsAt + s * 1000, total: rest.total + s })} onClose={() => setRest(null)} />}
      <ConfirmSheet
        open={confirmDiscard}
        title="Discard this session?"
        body="Nothing from this session will be saved."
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

function ExerciseItem({
  item, open, deload, leadIn, onToggle, onChange, onSet, onRemove,
}: {
  item: DraftItem; open: boolean; deload: boolean; leadIn: number;
  onToggle: () => void; onChange: (fn: (i: DraftItem) => DraftItem) => void; onSet: () => void; onRemove: () => void;
}) {
  const data = useApp();
  const step = item.stepId ? data.stepById.get(item.stepId) : undefined;
  const metric = step?.metric ?? item.metric ?? "reps";
  const target = step ? (deload ? deloadTarget(step) : step.target) : 0;
  const [clean, setClean] = useState(true);
  const [assisted, setAssisted] = useState(false);
  const [side, setSide] = useState<Side>("L");
  const [reps, setReps] = useState(step && !isHoldMetric(metric) && metric !== "check" ? target : 8);
  const [kg, setKg] = useState("");
  const [manual, setManual] = useState("");
  const [painOpen, setPainOpen] = useState(item.pain.some((p) => p.level > 0));
  const [showForm, setShowForm] = useState(false);
  const weighted = !!step?.minAddedPctBW || /pull-up|chin-up|dip/i.test(item.label);

  const add = (value: number, isClean = clean) => {
    const s: SetRecord = { value, clean: isClean };
    if (assisted) s.assisted = true;
    if (isSideMetric(metric)) s.side = side;
    const n = Number(kg.replace(",", "."));
    if (weighted && n > 0) s.addedKg = n;
    onChange((i) => ({ ...i, sets: [...i.sets, s] }));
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
          <span className="block text-sm text-mute">
            {step ? `Aim: ${fmtTarget(step, target)}` : item.prescription || "Your own exercise"}
            {item.prescription && step ? `. Today's plan: ${item.prescription}` : ""}
          </span>
        </span>
        {item.sets.length > 0 && <span className="num rounded-lg bg-raised px-2 py-1 text-lg font-600">{item.sets.length}</span>}
      </button>

      {open && (
        <div className="px-4 pb-4">
          {step && p && (
            <p className="mb-3 text-sm text-mute">
              {STEP_PLAIN[step.id]?.look ?? step.criterion} Your best: {p.best ? fmtValue(metric, p.best) : "none yet"}.{" "}
              {!isPassed(p) && <span className="text-amber">{levelUpStatus(p.cleanSessionsAtTarget, data.settings.achieveAfterCleanSessions)}.</span>}
              {p.status === "locked" && " You haven't done the earlier steps yet, but you can still log it."}
            </p>
          )}
          {step && hasForm(step.id) && (
            <div className="mb-3">
              <button type="button" onClick={() => setShowForm((v) => !v)} aria-expanded={showForm} className="min-h-11 text-sm font-600 text-amber">
                {showForm ? (FORM_3D ? "Hide the 3D body" : "Hide the drawing") : "Show me how it looks"}
              </button>
              {showForm && <FormViewer stepId={step.id} label={step.name} compact />}
            </div>
          )}

          <div className="mb-3 flex flex-wrap gap-2">
            <Toggle on={clean} onChange={setClean} tone="sage">{clean ? "Good form" : "Form broke"}</Toggle>
            {metric !== "check" && <Toggle on={assisted} onChange={setAssisted}>Had help (band, spotter)</Toggle>}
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
            <Field label="Extra weight (kg)" hint={step?.minAddedPctBW && data.bodyweightKg ? `Aim for ${((step.minAddedPctBW / 100) * data.bodyweightKg).toFixed(1)} kg extra: ${step.minAddedPctBW}% of your ${data.bodyweightKg} kg` : step?.minAddedPctBW ? `Aim for ${step.minAddedPctBW}% of your body weight. Save your weight on Today first, or the app can't tell if you reached it.` : undefined}>
              <input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="0" className="mt-3" />
            </Field>
          )}

          {item.sets.length > 0 && (
            <ol className="mt-3 flex flex-wrap gap-2" aria-label="Sets">
              {item.sets.map((s, idx) => (
                <li key={idx} className={cx("flex items-center rounded-xl border", s.clean ? "border-sage/50" : "border-line")}>
                  <button
                    className={cx("num min-h-11 px-3 text-lg font-600", !s.clean && "text-mute line-through")}
                    onClick={() => onChange((i) => ({ ...i, sets: i.sets.map((x, k) => (k === idx ? { ...x, clean: !x.clean } : x)) }))}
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
          {item.sets.length > 0 && <p className="mt-1 text-xs text-mute">Tap a set to switch it between good form and form broke.</p>}

          <div className="mt-4 border-t border-line pt-3">
            <Toggle on={painOpen} onChange={setPainOpen} tone="coral">Pain or discomfort</Toggle>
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
                <p className="text-xs text-mute">Not medical advice. If you log pain, the app only suggests going back to easier steps.</p>
              </div>
            )}
          </div>
          <Button variant="ghost" className="-ml-4 mt-2" onClick={onRemove}>Remove from session</Button>
        </div>
      )}
    </div>
  );
}

function Picker({ onPick, onClose }: { onPick: (i: DraftItem) => void; onClose: () => void }) {
  const data = useApp();
  const [q, setQ] = useState("");
  const [custom, setCustom] = useState("");
  const [customMetric, setCustomMetric] = useState<Metric>("reps");
  const suggestions = useMemo(
    () => data.skills.filter((s) => s.active).map((s) => nextUp(s, data.progress)).filter((s): s is Step => !!s),
    [data],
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
              <button className="flex min-h-12 w-full items-center gap-2 py-2 text-left" onClick={() => onPick(itemForStep(data, s.id))}>
                <span className="flex-1">{s.name}</span>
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

function SummaryView({ summary, onClose }: { summary: Summary; onClose: () => void }) {
  const { levelUps, closer, bests } = summary;
  return (
    <Page title={levelUps.length ? "Level up" : "Session saved"}>
      <p className="-mt-2 mb-6 text-mute">{summary.saved} exercise{summary.saved === 1 ? "" : "s"} logged.</p>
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
        <LinkButton to="/" variant="primary" className="flex-1">Back to today</LinkButton>
        <Button onClick={onClose} className="flex-1">Log another</Button>
      </div>
    </Page>
  );
}
