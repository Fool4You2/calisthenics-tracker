import { useEffect, useRef, useState } from "react";
import { EQUIPMENT_LABELS, SKILLS } from "../../data/skills";
import { SCHEDULE_LABELS } from "../../data/templates";
import { db, resetAll } from "../../db/db";
import { exportData, importData } from "../../db/backup";
import { DAYS, type Equipment, type SessionTemplate, type TemplateItem } from "../../engine/types";
import { goalView } from "../../engine/goal";
import { countDays } from "../../engine/week";
import { logBodyweight, saveSettings, setTrackAll, updateSkill } from "../actions";
import { TrackChoice } from "../components/TrackChoice";
import { Button, ConfirmSheet, cx, Field, IntensityPicker, LinkButton, Page, Panel, Section } from "../components/ui";
import { stepLabel, useApp } from "../data";
import { href } from "../router";

/** A number that saves when you leave the box. With `onClear` it may be left blank. */
function NumberSetting({ label, value, onSave, onClear, hint, min = 0 }: { label: string; value?: number; onSave: (n: number) => void; onClear?: () => void; hint?: string; min?: number }) {
  const saved = value === undefined ? "" : String(value);
  const [v, setV] = useState(saved);
  useEffect(() => {
    setV(saved);
  }, [saved]);
  return (
    <Field label={label} hint={hint}>
      <input
        inputMode="decimal"
        value={v}
        placeholder={onClear && "Not set"}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          if (onClear && v.trim() === "") return onClear();
          const n = Number(v.replace(",", "."));
          if (!Number.isNaN(n) && n >= min) onSave(n);
          else setV(saved);
        }}
      />
    </Field>
  );
}

export function SettingsScreen({ section }: { section?: string }) {
  const data = useApp();
  const { settings } = data;
  useEffect(() => {
    if (section) document.getElementById(`s-${section}`)?.scrollIntoView();
  }, [section]);
  const [sound, setSound] = useState(localStorage.getItem("calis.sound") !== "off");

  return (
    <Page title="Settings" back="/more">
      <Section title="Training rules">
        <Panel>
          <p className="mb-1 text-sm font-500 text-mute">How hard your workouts are</p>
          <div className="mb-4"><IntensityPicker value={settings.intensity ?? "medium"} onChange={(intensity) => saveSettings({ intensity, dayIntensity: undefined })} /></div>
          <Field label="Focus skill" hint="Goes first in every session, when you're freshest. One at a time.">
            <select
              value={settings.focusSkillId}
              onChange={async (e) => {
                const s = data.skillById.get(e.target.value);
                if (!s) return;
                for (const o of data.skills.filter((x) => x.priority === "focus" && x.id !== s.id)) await updateSkill(o.id, { priority: "secondary" });
                await updateSkill(s.id, { priority: "focus", active: true });
                await saveSettings({ focusSkillId: s.id });
              }}
            >
              <option value="">None</option>
              {data.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-x-3">
            <NumberSetting label="Most hard strength skills at once" value={settings.maxActiveStrengthSkills} min={1} onSave={(n) => saveSettings({ maxActiveStrengthSkills: Math.round(n) })} />
            <NumberSetting label="Good-form sessions to move up a step" value={settings.achieveAfterCleanSessions} min={1} onSave={(n) => saveSettings({ achieveAfterCleanSessions: Math.round(n) })} />
            <NumberSetting label="An easy week every how many weeks?" value={settings.deloadEveryWeeks} hint="Hold targets are halved that week. 0 turns easy weeks off." onSave={(n) => saveSettings({ deloadEveryWeeks: Math.round(n) })} />
            <NumberSetting label="Rest timer (seconds)" value={settings.restTimerSec} min={10} onSave={(n) => saveSettings({ restTimerSec: Math.round(n) })} />
          </div>
          <Field label="When you started (easy weeks are counted from this week)">
            <input type="date" value={settings.programStartDate} onChange={(e) => e.target.value && saveSettings({ programStartDate: e.target.value })} />
          </Field>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => {
                setSound(e.target.checked);
                localStorage.setItem("calis.sound", e.target.checked ? "on" : "off");
              }}
            />
            Timer beeps (useful when you can't see the screen upside down)
          </label>
        </Panel>
      </Section>

      <Section title="Goals" className="scroll-mt-20">
        <span id="s-goals" className="block scroll-mt-32" />
        <Panel>
          <p className="mb-1 text-sm font-500 text-mute">Your end goal</p>
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 break-words font-600">{goalView(settings.endGoal, data.skills, data.progress)?.label ?? "Not chosen yet"}</span>
            <LinkButton to="/goals" className="shrink-0">{settings.endGoal ? "Change" : "Choose"}</LinkButton>
          </div>
        </Panel>
      </Section>

      <BodyweightSection />

      <Section title="Equipment">
        <span id="s-equipment" className="block scroll-mt-32" />
        <Panel>
          <p className="mb-2 text-sm text-mute">Skills that need rings or a pole stay switched off until you say you have them.</p>
          {(Object.keys(EQUIPMENT_LABELS) as Equipment[]).map((k) => {
            const v = settings.equipment[k];
            return (
              <div key={k} className="flex min-h-12 items-center justify-between gap-2">
                <span>{EQUIPMENT_LABELS[k]}</span>
                <div className="flex shrink-0 overflow-hidden rounded-xl border border-line" role="radiogroup" aria-label={EQUIPMENT_LABELS[k]}>
                  {([["Yes", true], ["No", false], ["Unsure", null]] as const).map(([label, val]) => (
                    <button
                      key={label}
                      role="radio"
                      aria-checked={v === val || (val === null && v === undefined)}
                      onClick={() => saveSettings({ equipment: { ...settings.equipment, [k]: val } })}
                      className={cx("min-h-10 px-3 text-sm font-600", v === val || (val === null && v === undefined) ? "bg-raised text-chalk" : "text-mute")}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </Panel>
      </Section>

      <Section title="Your week" className="scroll-mt-20">
        <span id="s-week" className="block scroll-mt-32" />
        {countDays(settings, []).own > 0 && (
          <Panel className="mb-3">
            <p className="mb-3 font-600">Which workouts should your week count?</p>
            <TrackChoice schedule={settings.schedule} plans={data.templates.map((t) => t.id)} value={settings.trackAll} onChange={setTrackAll} />
          </Panel>
        )}
        <Panel>
          {DAYS.map((d) => (
            <div key={d} className="mb-2 flex items-center gap-3">
              <span className="num w-10 text-lg font-600">{d}</span>
              <select
                aria-label={`${d} session`}
                value={settings.schedule[d]}
                onChange={(e) => saveSettings({ schedule: { ...settings.schedule, [d]: e.target.value } })}
              >
                {data.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                {Object.entries(SCHEDULE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
          ))}
          <p className="text-sm text-mute">"Built for you" days are made fresh each time from your goal, level and equipment.</p>
        </Panel>
      </Section>

      <Section title="Your own plans">
        <p className="mb-3 text-sm text-mute">Optional. Write a fixed list of exercises, then put it on a day in Your week.</p>
        {data.templates.map((t) => <TemplateEditor key={t.id} template={t} />)}
        <Button
          className="w-full"
          onClick={() => db.templates.put({ id: `own_${Date.now()}`, name: `My plan ${data.templates.length + 1}`, duration: "", items: [{ block: "Warm-up", exercise: "Full-body warm-up", prescription: "10 minutes" }, { block: "Warm-up", exercise: "Wrist warm-up", prescription: "5 minutes", habitId: "PREP1" }] })}
        >
          Make my own plan
        </Button>
      </Section>

      <Section title="Step targets">
        <span id="s-criteria" className="block scroll-mt-32" />
        <Panel>
          <p className="mb-3 text-sm text-mute">Open a skill, tap a step, then "Change this step" to change its target, sets, tips, or whether the step can be skipped.</p>
          <ul className="grid grid-cols-2 gap-2">
            {data.skills.map((s) => (
              <li key={s.id}><a className="block rounded-xl bg-raised px-3 py-2.5 text-sm" href={href(`/skill/${s.id}`)}>{s.name}</a></li>
            ))}
          </ul>
        </Panel>
      </Section>

      <Section title="How often each week">
        <Panel>
          {data.habits.filter((h) => h.frequency === "weekly").map((h) => (
            <NumberSetting key={h.id} label={h.name} value={h.weeklyTarget ?? 1} min={1} onSave={(n) => db.habits.update(h.id, { weeklyTarget: Math.round(n) })} />
          ))}
        </Panel>
      </Section>

      <DataSection />
    </Page>
  );
}

const BLOCKS: TemplateItem["block"][] = ["Warm-up", "Skills", "Strength", "Core", "Mobility"];

function BodyweightSection() {
  const { bodyweightKg, settings } = useApp();
  const [kg, setKg] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string }>();
  return (
    <Section title="Bodyweight" aside={bodyweightKg ? `Latest ${bodyweightKg} kg` : undefined}>
      <span id="s-weight" className="block scroll-mt-32" />
      <Panel>
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const n = Number(kg.replace(",", "."));
            if (!n || n < 25 || n > 250) return setNote({ ok: false, text: "Type your weight in kg, between 25 and 250." });
            await logBodyweight(n);
            setKg("");
            setNote({ ok: true, text: "Weight saved." });
          }}
        >
          <input inputMode="decimal" placeholder="Today's weight in kg" value={kg} onChange={(e) => { setKg(e.target.value); setNote(undefined); }} aria-label="Today's bodyweight in kg" />
          <Button type="submit" className="shrink-0">Save weight</Button>
        </form>
        {note && <p role="status" className={cx("mt-1 text-sm", note.ok ? "text-sage" : "text-coral")}>{note.text}</p>}
        <div className="mt-4">
          <NumberSetting label="Goal body weight (kg)" value={settings.targetWeightKg} min={30} onSave={(n) => saveSettings({ targetWeightKg: n })} onClear={() => saveSettings({ targetWeightKg: undefined })} />
        </div>
        <LinkButton to="/body" className="w-full">See your chart and past weights</LinkButton>
      </Panel>
    </Section>
  );
}

function TemplateEditor({ template }: { template: SessionTemplate }) {
  const data = useApp();
  const [open, setOpen] = useState(false);
  const save = (items: TemplateItem[], patch: Partial<SessionTemplate> = {}) => db.templates.put({ ...template, ...patch, items });
  const steps = data.skills.flatMap((s) => s.steps);
  const items = template.items;
  const move = (i: number, d: number) => {
    const n = [...items];
    const [x] = n.splice(i, 1);
    n.splice(i + d, 0, x);
    void save(n);
  };

  return (
    <Panel className="mb-2">
      <button className="flex min-h-11 w-full items-center justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="font-600">{template.name}</span>
        <span className="text-sm text-mute">{open ? "Close" : `Edit ${items.length} ${items.length === 1 ? "exercise" : "exercises"}`}</span>
      </button>
      {open && (
        <div className="mt-3">
          <Field label="Name"><input defaultValue={template.name} onBlur={(e) => save(items, { name: e.target.value || template.name })} /></Field>
          <ul className="space-y-3">
            {items.map((it, i) => (
              <li key={`${i}-${it.exercise}`} className="rounded-xl bg-raised p-3">
                <div className="mb-2 grid grid-cols-[1fr_7rem] gap-2">
                  <input aria-label="Exercise" defaultValue={it.exercise} onBlur={(e) => save(items.map((x, k) => (k === i ? { ...x, exercise: e.target.value } : x)))} />
                  <input aria-label="Plan, like 3 sets of 10" defaultValue={it.prescription} placeholder="3 sets of 10" onBlur={(e) => save(items.map((x, k) => (k === i ? { ...x, prescription: e.target.value } : x)))} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select aria-label="Part of the session" value={it.block} onChange={(e) => save(items.map((x, k) => (k === i ? { ...x, block: e.target.value as TemplateItem["block"] } : x)))}>
                    {BLOCKS.map((b) => <option key={b} value={b}>{b === "Mobility" ? "Stretching" : b}</option>)}
                  </select>
                  <select
                    aria-label="How it's logged"
                    value={it.stepId ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      const patch: Partial<TemplateItem> =
                        v === "" ? { stepId: undefined, metric: undefined }
                        : v === "free:reps" ? { stepId: `free:${it.exercise}`, metric: "reps" }
                        : v === "free:hold" ? { stepId: `free:${it.exercise}`, metric: "hold_s" }
                        : { stepId: v, metric: undefined };
                      void save(items.map((x, k) => (k === i ? { ...x, ...patch } : x)));
                    }}
                  >
                    <option value="">Just tick it off</option>
                    <option value="free:reps">Your own exercise (count reps)</option>
                    <option value="free:hold">Your own exercise (time a hold)</option>
                    {it.stepId?.startsWith("free:") && <option value={it.stepId}>{stepLabel(data, it.stepId)} (own)</option>}
                    {steps.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div className="mt-1 flex justify-end gap-1">
                  <button className="min-h-10 px-2 text-sm text-mute disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)}>Move up</button>
                  <button className="min-h-10 px-2 text-sm text-mute disabled:opacity-30" disabled={i === items.length - 1} onClick={() => move(i, 1)}>Move down</button>
                  <button className="min-h-10 px-2 text-sm text-coral" onClick={() => save(items.filter((_, k) => k !== i))}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
          <Button className="mt-3 w-full" onClick={() => save([...items, { block: "Strength", exercise: "New exercise", prescription: "" }])}>Add exercise</Button>
          <Button
            variant="danger"
            className="mt-2 w-full"
            onClick={async () => {
              const schedule = { ...data.settings.schedule };
              for (const d of DAYS) if (schedule[d] === template.id) schedule[d] = "auto";
              await saveSettings({ schedule });
              await db.templates.delete(template.id);
            }}
          >
            Delete this plan
          </Button>
        </div>
      )}
    </Panel>
  );
}

function DataSection() {
  const data = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingImport, setPendingImport] = useState<unknown>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmLibrary, setConfirmLibrary] = useState(false);

  const doExport = async () => {
    const backup = await exportData(db);
    const name = `calisthenics-backup-${data.today}.json`;
    const blob = new Blob([JSON.stringify(backup, null, 1)], { type: "application/json" });
    const file = new File([blob], name, { type: "application/json" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        setMsg({ ok: true, text: "Backup exported." });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setMsg({ ok: true, text: "Backup exported." });
  };

  return (
    <Section title="Backup and data">
      <span id="s-data" className="block scroll-mt-32" />
      <Panel>
        <p className="mb-3 text-sm text-mute">
          Your data lives only on this device: {data.entries.length} sessions, {data.body.length} weigh-ins. Export a backup regularly, and before deleting the app.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="primary" onClick={doExport}>Export backup</Button>
          <Button onClick={() => fileRef.current?.click()}>Import backup</Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              setPendingImport(JSON.parse(await f.text()));
            } catch {
              setMsg({ ok: false, text: "That file isn't a backup from this app. Choose a file you exported with Export backup." });
            }
          }}
        />
        {msg && <p className={cx("mt-2 text-sm", msg.ok ? "text-sage" : "text-coral")} role="status">{msg.text}</p>}
        <div className="mt-5 space-y-2 border-t border-line pt-4">
          <Button className="w-full" onClick={() => setConfirmLibrary(true)}>Put back the built-in skills and steps</Button>
          <Button variant="danger" className="w-full" onClick={() => setConfirmReset(true)}>Reset everything</Button>
        </div>
      </Panel>

      <ConfirmSheet
        open={pendingImport !== null}
        title="Replace all data with this backup?"
        body="Everything on this device (sessions, weigh-ins, settings and any step targets you changed) is replaced by what's in the backup."
        confirm="Import backup"
        danger
        onCancel={() => setPendingImport(null)}
        onConfirm={async () => {
          const raw = pendingImport;
          setPendingImport(null);
          try {
            await importData(db, raw);
            setMsg({ ok: true, text: "Backup imported." });
          } catch (e) {
            setMsg({ ok: false, text: (e as Error).message });
          }
        }}
      />
      <ConfirmSheet
        open={confirmLibrary}
        title="Put back the built-in skills and steps?"
        body="Step targets, tips and steps go back to how the app came. Your sessions, your progress and which skills you're training are kept."
        confirm="Put them back"
        onCancel={() => setConfirmLibrary(false)}
        onConfirm={async () => {
          setConfirmLibrary(false);
          const current = new Map(data.skills.map((s) => [s.id, s]));
          await db.skills.bulkPut(
            structuredClone(SKILLS).map((s) => {
              const c = current.get(s.id);
              return c ? { ...s, active: c.active, priority: c.priority, activatedOn: c.activatedOn } : s;
            }),
          );
          setMsg({ ok: true, text: "Built-in skills and steps put back." });
        }}
      />
      <ConfirmSheet
        open={confirmReset}
        title="Reset everything?"
        body="All sessions, weigh-ins and settings on this device are deleted and the app starts fresh. Export a backup first if you might want them. This cannot be undone."
        confirm="Delete all data"
        danger
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          setConfirmReset(false);
          localStorage.removeItem("calis.workoutDraft");
          await resetAll();
          window.location.hash = "/onboarding";
        }}
      />
    </Section>
  );
}
