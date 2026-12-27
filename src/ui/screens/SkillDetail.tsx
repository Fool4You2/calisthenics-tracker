import { useEffect, useRef, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { SKILL_PLAIN, STEP_PLAIN } from "../../data/plain";
import { EQUIPMENT_LABELS } from "../../data/skills";
import { evaluateGate } from "../../engine/gates";
import { currentStep, neighboursOf } from "../../engine/ladder";
import { levelUpStatus, plainTarget, readAmounts } from "../../engine/plain";
import { inGoes, isEarned, isPassed } from "../../engine/progress";
import type { Metric, Priority, Skill, Step } from "../../engine/types";
import { deloadTarget, wouldExceedCap } from "../../engine/warnings";
import { clearOverride, deleteEntry, setLevel, setOverride, setSkillPriority, updateStep } from "../actions";
import {
  Button, ConfirmSheet, cx, Field, fmtDate, fmtTarget, fmtValue, isHoldMetric, LinkButton, Page, Panel, Section, StatusChip, stripRefs,
} from "../components/ui";
import { mistakesFor, STARTING_EASIER } from "../../data/coach";
import { FormViewer } from "../components/FormFigure";
import { LevelFinder } from "../components/LevelFinder";
import { stepLabel, useApp } from "../data";
import { href } from "../router";
import { hasEquipment } from "./Skills";

export const SKILL_GATE: Record<string, string> = { OA: "OA0", PR: "PRESS", MU: "MUG", OAP: "OAPG", HSU: "HSPUG" };

const PRIORITIES: { p: Priority; label: string }[] = [
  { p: "focus", label: "Focus" },
  { p: "secondary", label: "Training" },
  { p: "maintenance", label: "Keep it" },
  { p: "parked", label: "On hold" },
];

export function SkillDetailScreen({ skillId, stepId }: { skillId?: string; stepId?: string }) {
  const data = useApp();
  const skill = skillId ? data.skillById.get(skillId) : undefined;
  const [pending, setPending] = useState<Priority | null>(null);
  const [finding, setFinding] = useState(false);
  if (!skill) return <Page title="Not found" back="/skills"><p className="text-mute">That skill no longer exists.</p></Page>;

  const eqOk = hasEquipment(skill, data.settings.equipment);
  const dose = data.dose.find((d) => d.skillId === skill.id);
  const gate = data.gates.find((g) => g.id === SKILL_GATE[skill.id]);
  const gateResult = gate && evaluateGate(gate, data.progress, (id) => stepLabel(data, id), data.gateManual);

  const choose = (p: Priority) => {
    if (p === skill.priority) return;
    const activating = p !== "parked" && p !== "maintenance";
    if (activating && wouldExceedCap(data.skills, skill.id, data.settings.maxActiveStrengthSkills) && skill.priority !== "secondary" && skill.priority !== "focus") {
      setPending(p);
      return;
    }
    void setSkillPriority(skill, p, data.settings.focusSkillId);
  };

  return (
    <Page title={skill.name} back="/skills" help="skill">
      {SKILL_PLAIN[skill.id] && <p className="-mt-1 mb-4 text-mute">{SKILL_PLAIN[skill.id]}</p>}
      <Button className="mb-4 w-full" onClick={() => setFinding(true)}>Find my level</Button>
      {finding && (
        <LevelFinder
          skill={skill}
          initialLevel=""
          bodyweightKg={data.bodyweightKg}
          onCancel={() => setFinding(false)}
          onDone={async (level) => {
            setFinding(false);
            await setLevel(skill, level, data.progress, data.overrides);
          }}
        />
      )}
      <div className="mb-4 grid grid-cols-4 gap-1 rounded-xl bg-surface p-1" role="radiogroup" aria-label="Priority">
        {PRIORITIES.map(({ p, label }) => {
          const disabled = !eqOk && p !== "parked";
          return (
            <button
              key={p}
              role="radio"
              aria-checked={skill.priority === p}
              disabled={disabled}
              onClick={() => choose(p)}
              className={cx("min-h-11 rounded-lg text-sm font-600 disabled:opacity-30", skill.priority === p ? (p === "focus" ? "bg-amber text-bg" : "bg-raised text-chalk") : "text-mute")}
            >
              {label}
            </button>
          );
        })}
      </div>
      {!eqOk && (
        <p className="mb-4 rounded-xl border border-coral/50 bg-coral/10 p-3 text-sm">
          Equipment needed: {skill.requiresEquipment!.map((e) => EQUIPMENT_LABELS[e].toLowerCase()).join(" or ")}. If you have one, <a className="underline" href={href("/settings/equipment")}>tick it in Settings</a> to start this skill.
        </p>
      )}

      <p className="mb-2 text-chalk/90">{stripRefs(skill.notes)}</p>
      {dose && (
        <ul className="mb-4 space-y-1 text-sm text-mute">
          {dose.hints.map((h) => (
            <li key={h} className={cx(dose.tooSoon && h.startsWith("Trained") && "text-amber")}>{h}</li>
          ))}
        </ul>
      )}
      {gateResult && (
        <a href={href("/goals")} className="mb-5 flex items-center justify-between rounded-xl bg-surface p-3">
          <span>
            <span className="block font-600">{gateResult.gate.name}</span>
            <span className="text-sm text-mute">{gateResult.metCount} of {gateResult.total} things on the list done</span>
          </span>
          <span className={cx("num text-3xl font-700", gateResult.passed ? "text-sage" : "text-amber")}>{gateResult.percent}%</span>
        </a>
      )}

      <LevelCard skill={skill} />

      <Section title="All the steps" aside={`${skill.steps.filter((s) => isPassed(data.progress[s.id]) && !s.optional).length}/${skill.steps.filter((s) => !s.optional).length} done`}>
        <p className="-mt-1 mb-3 text-sm text-mute">Easiest at the top, hardest at the bottom. Tap a step to open it.</p>
        <ol className="relative">
          {[...skill.steps].sort((a, b) => a.order - b.order).map((step, i, arr) => (
            <Rung key={step.id} skill={skill} step={step} open={step.id === stepId} last={i === arr.length - 1} />
          ))}
        </ol>
      </Section>

      <ConfirmSheet
        open={pending !== null}
        title="Add a fourth strength skill?"
        body={
          <>
            <p className="mb-2">
              You already train {data.settings.maxActiveStrengthSkills} strength skills. More goals means slower progress on each, and your focus skill gets less of your best energy.
            </p>
            <p className="text-sm text-mute">You could put another strength skill on hold first. You can change this limit in Settings.</p>
          </>
        }
        confirm="Start it anyway"
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending) void setSkillPriority(skill, pending, data.settings.focusSkillId);
          setPending(null);
        }}
      />
    </Page>
  );
}

/** One step as a tappable row, with how far along it is. */
function StepLink({ step, from }: { step: Step; from: Skill }) {
  const { progress, skillById } = useApp();
  const p = progress[step.id];
  const other = step.skillId !== from.id ? skillById.get(step.skillId) : undefined;
  return (
    <a href={href(`/skill/${step.skillId}/${step.id}`)} className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-bg/50 px-3 py-2 active:bg-bg">
      <span className="min-w-0">
        <span className="block font-600 leading-tight">{step.name}</span>
        {other && <span className="block text-xs text-mute">in {other.name}</span>}
      </span>
      {p && <StatusChip status={p.status} skipped={p.skipped} />}
    </a>
  );
}

/** What to do if a step is too hard, and what it leads to. */
function EasierHarder({ skill, step }: { skill: Skill; step: Step }) {
  const { skills } = useApp();
  const { easier, harder } = neighboursOf(step, skills);
  return (
    <div className="mb-4 space-y-3">
      <div>
        <p className="mb-1.5 text-sm font-600 text-steel">Easier: too hard for now?</p>
        {step.regression && <p className="mb-2 text-sm">{step.regression}</p>}
        {easier.length > 0 ? (
          <>
            <p className="mb-1.5 text-sm text-mute">{easier.length > 1 ? "Be able to do all of these first:" : "Be able to do this first:"}</p>
            <ul className="space-y-1.5">
              {easier.map((e) => (
                <li key={e.id}>
                  <StepLink step={e} from={skill} />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-chalk/85">{STARTING_EASIER[step.id] ?? "This is the first step."}</p>
        )}
      </div>
      <div>
        <p className="mb-1.5 text-sm font-600 text-amber">Harder: what this leads to</p>
        {harder.length > 0 ? (
          <ul className="space-y-1.5">
            {harder.map((h) => (
              <li key={h.id}>
                <StepLink step={h} from={skill} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-chalk/85">Nothing harder after this one. It's the last step.</p>
        )}
      </div>
    </div>
  );
}

/** Where you are on this skill, with the step below you and the step above you. */
function LevelCard({ skill }: { skill: Skill }) {
  const { progress, skills } = useApp();
  const { step, finished } = currentStep(skill, progress);
  const { easier, harder } = neighboursOf(step, skills);
  const p = progress[step.id];
  return (
    <Section title="Where you are" aside={finished ? "All done" : undefined}>
      <div className="rounded-2xl bg-surface p-3">
        <p className="mb-1.5 text-sm font-600 text-steel">Easier</p>
        {easier.length > 0 ? (
          <ul className="mb-3 space-y-1.5">
            {easier.map((e) => (
              <li key={e.id}>
                <StepLink step={e} from={skill} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-3 text-sm text-mute">Nothing easier here. This is the first step.</p>
        )}
        {step.regression && <p className="-mt-1 mb-3 text-sm"><span className="text-mute">If it is too hard: </span>{step.regression}</p>}

        <a href={href(`/skill/${skill.id}/${step.id}`)} className="mb-3 block rounded-xl border-2 border-amber bg-raised p-3">
          <span className="mb-0.5 flex items-start justify-between gap-2">
            <span className="text-sm font-600 text-amber">{finished ? "The last step" : "You are here"}</span>
            {p && <StatusChip status={p.status} skipped={p.skipped} />}
          </span>
          <span className="num block text-xl font-600 leading-tight">{step.name}</span>
          <span className="mt-0.5 block text-sm text-mute">{STEP_PLAIN[step.id]?.look ?? step.criterion}</span>
        </a>

        <p className="mb-1.5 text-sm font-600 text-amber">Harder</p>
        {harder.length > 0 ? (
          <ul className="space-y-1.5">
            {harder.map((h) => (
              <li key={h.id}>
                <StepLink step={h} from={skill} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-mute">Nothing harder than this. It's the last step.</p>
        )}
      </div>
    </Section>
  );
}

function Rung({ skill, step, open, last }: { skill: Skill; step: Step; open: boolean; last: boolean }) {
  const { progress } = useApp();
  const p = progress[step.id];
  const passed = isPassed(p);
  const ref = useRef<HTMLLIElement>(null);
  // Opening a step (from the ladder, a search result or an easier/harder link) brings it into view.
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: "start" });
  }, [open]);
  return (
    <li ref={ref} className="relative scroll-mt-20 pl-8">
      {/* the ladder rail */}
      <span aria-hidden="true" className={cx("absolute left-[11px] top-0 w-0.5", last ? "h-6" : "h-full", passed ? "bg-sage/60" : "bg-line")} />
      <span aria-hidden="true" className={cx("absolute left-[5px] top-[18px] h-3.5 w-3.5 rounded-full border-2", passed ? "border-sage bg-sage" : p?.status === "in_progress" ? "border-amber bg-bg" : "border-line bg-bg")} />
      <a
        href={href(open ? `/skill/${skill.id}` : `/skill/${skill.id}/${step.id}`)}
        aria-expanded={open}
        className={cx("mb-2 block rounded-2xl p-3", open ? "bg-raised" : "bg-surface")}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="font-600">{step.name}</span>
            {step.optional && <span className="ml-1.5 text-xs text-mute">can skip</span>}
          </div>
          {p && <StatusChip status={p.status} skipped={p.skipped} />}
        </div>
        <p className="mt-0.5 text-sm text-mute">{STEP_PLAIN[step.id]?.look ?? step.criterion}</p>
      </a>
      {open && <StepPanel skill={skill} step={step} />}
    </li>
  );
}

function StepPanel({ skill, step }: { skill: Skill; step: Step }) {
  const data = useApp();
  const { progress, settings, deload, overrides } = data;
  const p = progress[step.id];
  const ov = overrides.find((o) => o.stepId === step.id);
  const history = data.entries.filter((e) => e.stepId === step.id);
  const [editing, setEditing] = useState(false);
  const [del, setDel] = useState<number | null>(null);

  const chart = history.filter((e) => e.sets.length).map((e) => ({
    date: fmtDate(e.date),
    best: Math.max(0, ...e.sets.filter((s) => s.clean && !s.assisted).map((s) => s.value)),
    any: Math.max(0, ...e.sets.map((s) => s.value)),
  }));

  return (
    <Panel className="mb-3 bg-raised/60">
      <div className="mb-4">
        <FormViewer stepId={step.id} label={step.name} />
      </div>
      <p className="mb-1 text-sm text-mute">The test</p>
      <p className="mb-3 font-600">{plainTarget(step, data.bodyweightKg, deload.isDeload ? deloadTarget(step) : step.target)}</p>
      <dl className="mb-2 grid grid-cols-3 gap-2 text-center">
        <div>
          <dt className="text-xs text-mute">Aim</dt>
          <dd className="num text-lg font-600 leading-tight">{fmtTarget(step, deload.isDeload ? deloadTarget(step) : step.target)}</dd>
        </div>
        <div>
          <dt className="text-xs text-mute">Your best</dt>
          <dd className="num text-lg font-600">{p.best ? fmtValue(step.metric, p.best) : "None yet"}</dd>
        </div>
        <div>
          <dt className="text-xs text-mute">Good sessions</dt>
          <dd className="num text-lg font-600">{p.cleanSessionsAtTarget}/{settings.achieveAfterCleanSessions}</dd>
        </div>
      </dl>
      {!isPassed(p) && <p className="mb-3 text-center text-sm text-amber">{levelUpStatus(p.cleanSessionsAtTarget, settings.achieveAfterCleanSessions)}</p>}
      {step.metric !== "check" && <p className="mb-2 text-xs text-mute">What the coach looks for: {step.criterion}</p>}
      {step.altTarget !== undefined && <p className="mb-2 text-sm text-mute">Also counts if you do one good-form set of {fmtValue(step.metric, step.altTarget)} (another coach's target).</p>}
      {deload.isDeload && isHoldMetric(step.metric) && <p className="mb-2 text-sm text-steel">Easy week: hold target halved from {step.target} s.</p>}
      {p.achievedOn && <p className="mb-2 text-sm text-sage">Achieved {fmtDate(p.achievedOn, { day: "numeric", month: "long", year: "numeric" })}.</p>}

      {step.cues.length > 0 && (
        <ul className="mb-3 list-disc space-y-0.5 pl-5 text-sm">
          {step.cues.map((c) => <li key={c}>{stripRefs(c)}</li>)}
        </ul>
      )}
      {mistakesFor(step.id, step.skillId).length > 0 && (
        <div className="mb-3 rounded-xl bg-bg/60 p-3">
          <p className="mb-1 text-sm font-600 text-amber">Watch out for</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-chalk/85">
            {mistakesFor(step.id, step.skillId).map((m) => <li key={m}>{m}</li>)}
          </ul>
        </div>
      )}
      <EasierHarder skill={skill} step={step} />

      {chart.length > 1 && (
        <div className="mb-4 h-40" aria-label={`History chart for ${step.name}`}>
          <ResponsiveContainer>
            <LineChart data={chart} margin={{ left: -24, right: 8, top: 8 }}>
              <CartesianGrid stroke="#2b2b2b" vertical={false} />
              <XAxis dataKey="date" stroke="#a3a3a3" fontSize={11} tickLine={false} />
              <YAxis stroke="#a3a3a3" fontSize={11} tickLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ background: "#1c1c1c", border: "1px solid #2b2b2b", borderRadius: 10 }} />
              <Line type="monotone" dataKey="best" name="Best with good form" stroke="#f0b44c" strokeWidth={2.5} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="any" name="Best, any form" stroke="#a3a3a3" strokeDasharray="4 4" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {(data.pain.barred(step) || data.pain.hurt(step).length > 0) && <p className="mb-2 text-sm text-coral">Best left alone for now: it's hard on something that hurt lately. It comes back once that has been fine for two weeks.</p>}
      {p.skipped && !p.prereqsMet && <p className="mb-2 text-sm text-mute">You skipped this step. That opens the next one once everything before it is done.</p>}
      <div className="mb-3 flex flex-wrap gap-2">
        <LinkButton to={`/log?step=${step.id}`} variant="primary" className="flex-1">Log now</LinkButton>
        {!isEarned(p) && <Button onClick={() => setOverride(step.id, { status: "achieved" })}>I can already do this</Button>}
        {p.status === "achieved" && <Button onClick={() => setOverride(step.id, { status: "maintenance" })}>Just keep it</Button>}
        {p.skipped ? <Button variant="ghost" onClick={() => setOverride(step.id, { skipped: false })}>Don't skip it after all</Button>
          // A locked step isn't up for skipping: what comes before it has to be done first.
          : !isPassed(p) && p.prereqsMet && <Button variant="ghost" onClick={() => setOverride(step.id, { skipped: true })}>Skip this step</Button>}
        {ov?.status && <Button variant="ghost" onClick={() => clearOverride(step.id)}>Undo my change</Button>}
      </div>

      {history.length > 0 && (
        <details className="mb-2">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-600 text-mute">Sessions ({history.length})</summary>
          <ul className="space-y-1">
            {[...history].reverse().map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  <span className="text-mute">{fmtDate(e.date)}</span>{" "}
                  {e.sets.map((s, i) => (
                    <span key={i} className={cx("num mr-1", s.clean ? "text-chalk" : "text-mute line-through")}>
                      {s.side ? `${s.side} ` : ""}{s.value}{s.addedKg ? `+${s.addedKg}kg` : ""}
                    </span>
                  ))}
                  {e.deload && <span className="text-steel"> easy week</span>}
                  {e.pain?.some((x) => x.level > 0) && <span className="text-coral">{e.sets.length ? " pain" : "stopped: it hurt"}</span>}
                </span>
                <button className="min-h-11 px-2 text-mute" onClick={() => setDel(e.id!)} aria-label="Delete session">Delete</button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Button variant="ghost" className="-ml-4" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
        {editing ? "Close" : "Change this step"}
      </Button>
      {editing && <StepEditor step={step} onDone={() => setEditing(false)} />}

      <ConfirmSheet
        open={del !== null}
        title="Delete this session?"
        body={`The ${skill.name} session will be removed and your progress worked out again. This cannot be undone.`}
        confirm="Delete session"
        danger
        onCancel={() => setDel(null)}
        onConfirm={() => {
          if (del !== null) void deleteEntry(del);
          setDel(null);
        }}
      />
    </Panel>
  );
}

const METRICS: { m: Metric; label: string }[] = [
  { m: "hold_s", label: "Hold (seconds)" },
  { m: "hold_s_each_side", label: "Hold each side" },
  { m: "reps", label: "Reps" },
  { m: "reps_each_side", label: "Reps each side" },
  { m: "check", label: "Checklist (done or not yet)" },
];

export function StepEditor({ step, onDone }: { step: Step; onDone: () => void }) {
  const [f, setF] = useState({
    name: step.name,
    criterion: step.criterion,
    metric: step.metric,
    sets: String(step.sets ?? 1),
    target: String(step.target),
    altTarget: step.altTarget !== undefined ? String(step.altTarget) : "",
    minAddedPctBW: step.minAddedPctBW !== undefined ? String(step.minAddedPctBW) : "",
    optional: !!step.optional,
    regression: step.regression ?? "",
    cues: step.cues.join("\n"),
  });
  const [problem, setProblem] = useState("");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF((x) => ({ ...x, [k]: v })); setProblem(""); };

  return (
    <form
      className="mt-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const amounts = readAmounts(f);
        if ("problem" in amounts) return setProblem(amounts.problem);
        await updateStep(step, {
          name: f.name.trim() || step.name,
          criterion: f.criterion,
          metric: f.metric,
          ...amounts,
          optional: f.optional || undefined,
          regression: f.regression.trim() || undefined,
          cues: f.cues.split("\n").map((c) => c.trim()).filter(Boolean),
        });
        onDone();
      }}
    >
      <Field label="Step name"><input value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
      <Field label="What counts as done (in words)"><textarea rows={2} value={f.criterion} onChange={(e) => set("criterion", e.target.value)} /></Field>
      <Field label="How it's measured">
        <select value={f.metric} onChange={(e) => set("metric", e.target.value as Metric)}>
          {METRICS.map((m) => <option key={m.m} value={m.m}>{m.label}</option>)}
        </select>
      </Field>
      {f.metric !== "check" && (
        <div className="grid grid-cols-3 gap-2">
          {!(inGoes({ ...step, metric: f.metric })) && <Field label="Sets"><input inputMode="numeric" value={f.sets} onChange={(e) => set("sets", e.target.value)} /></Field>}
          <Field label={isHoldMetric(f.metric) ? "Seconds" : "Reps"}><input inputMode="decimal" value={f.target} onChange={(e) => set("target", e.target.value)} /></Field>
          <Field label="Or one set of"><input inputMode="decimal" value={f.altTarget} onChange={(e) => set("altTarget", e.target.value)} placeholder="None" /></Field>
        </div>
      )}
      <Field label="Extra weight, as % of your body weight" hint="Leave empty if there's no extra weight.">
        <input inputMode="decimal" value={f.minAddedPctBW} onChange={(e) => set("minAddedPctBW", e.target.value)} placeholder="None" />
      </Field>
      <Field label="Easier version, if it's too hard"><input value={f.regression} onChange={(e) => set("regression", e.target.value)} /></Field>
      <Field label="Tips, one per line"><textarea rows={3} value={f.cues} onChange={(e) => set("cues", e.target.value)} /></Field>
      <label className="mb-4 flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={f.optional} onChange={(e) => set("optional", e.target.checked)} />
        You can skip this step (it never holds up later steps)
      </label>
      {problem && <p role="alert" className="mb-3 text-sm text-coral">{problem}</p>}
      <div className="flex gap-2">
        <Button type="button" onClick={onDone} className="flex-1">Cancel</Button>
        <Button type="submit" variant="primary" className="flex-1">Save</Button>
      </div>
    </form>
  );
}
