import { Bar as RBar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { addDays, toDay, weekStart } from "../../engine/dates";
import { cx, fmtDate, fmtValue, Page, Section } from "../components/ui";
import { metricOf, stepLabel, useApp } from "../data";
import { navigate } from "../router";

const AXIS = { stroke: "#a3a3a3", fontSize: 11, tickLine: false } as const;
const TIP = { contentStyle: { background: "#1c1c1c", border: "1px solid #2b2b2b", borderRadius: 10 }, cursor: { fill: "#2b2b2b88" } };

export function ProgressScreen({ stepId }: { stepId?: string }) {
  const data = useApp();
  const { entries, habitLogs, today, skills, settings } = data;

  // An exercise stopped by pain before the first set has nothing to show here.
  const loggedSteps = [...new Set(entries.filter((e) => e.sets.length).map((e) => e.stepId))];
  const selected = stepId && loggedSteps.includes(stepId) ? stepId : loggedSteps[loggedSteps.length - 1];
  const metric = selected ? metricOf(data, selected) : "reps";
  const series = entries
    .filter((e) => e.stepId === selected && e.sets.length)
    .map((e) => ({ date: fmtDate(e.date), best: Math.max(0, ...e.sets.filter((s) => s.clean && !s.assisted).map((s) => s.value)) }));

  // Weekly volume per active skill over the last 8 weeks (seconds for holds, reps for reps).
  const thisWeek = weekStart(today);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(thisWeek, -7 * (7 - i)));
  const active = skills.filter((s) => s.active);
  const volume = weeks.map((w) => {
    const row: Record<string, number | string> = { week: fmtDate(w) };
    for (const s of active) {
      const ids = new Set(s.steps.map((x) => x.id));
      row[s.id] = entries
        .filter((e) => ids.has(e.stepId) && weekStart(toDay(e.date)) === w)
        .reduce((a, e) => a + e.sets.length, 0);
    }
    return row;
  });
  const palette = ["#f0b44c", "#8fc4a3", "#a5b7c8", "#d39acb", "#e8e0a0", "#ec7666", "#9fd3d6", "#c7a27c"];

  // Consistency: last 12 weeks, Monday-first.
  const trained = new Set(entries.map((e) => toDay(e.date)));
  const own = new Set(settings.trackAll ? data.ownDone.filter((d) => !trained.has(d)) : []);
  const practiced = new Set(habitLogs.filter((h) => h.habitId === "PREP2").map((h) => h.day));
  const calStart = addDays(thisWeek, -7 * 11);
  const days = Array.from({ length: 84 }, (_, i) => addDays(calStart, i));

  // Personal records per step.
  const records = loggedSteps
    .map((id) => {
      let best = 0;
      let on = "";
      for (const e of entries.filter((x) => x.stepId === id)) {
        for (const s of e.sets) if (s.clean && !s.assisted && s.value > best) { best = s.value; on = e.date; }
      }
      return { id, best, on };
    })
    .filter((r) => r.best > 0)
    .sort((a, b) => b.on.localeCompare(a.on));

  if (!entries.length && !habitLogs.length && !own.size) {
    return (
      <Page title="Progress" back="/more">
        <p className="text-mute">Log your first session, and your personal bests, how much you train each week and your training calendar will show up here.</p>
      </Page>
    );
  }

  return (
    <Page title="Progress" back="/more">
      {selected && (
        <Section title="Your best in each session">
          <select value={selected} onChange={(e) => navigate(`/progress/${encodeURIComponent(e.target.value)}`)} aria-label="Choose exercise" className="mb-3">
            {loggedSteps.map((id) => (
              <option key={id} value={id}>{stepLabel(data, id)}</option>
            ))}
          </select>
          <div className="h-48">
            <ResponsiveContainer>
              <LineChart data={series} margin={{ left: -20, right: 8, top: 8 }}>
                <CartesianGrid stroke="#2b2b2b" vertical={false} />
                <XAxis dataKey="date" {...AXIS} />
                <YAxis {...AXIS} allowDecimals={false} />
                <Tooltip {...TIP} formatter={(v) => fmtValue(metric, Number(v))} />
                <Line type="monotone" dataKey="best" name="Best set, good form" stroke="#f0b44c" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Section>
      )}

      <Section title="Sets each week, per skill">
        <div className="h-52">
          <ResponsiveContainer>
            <BarChart data={volume} margin={{ left: -20, right: 8, top: 8 }}>
              <CartesianGrid stroke="#2b2b2b" vertical={false} />
              <XAxis dataKey="week" {...AXIS} />
              <YAxis {...AXIS} allowDecimals={false} />
              <Tooltip {...TIP} />
              {active.map((s, i) => (
                <RBar key={s.id} dataKey={s.id} name={s.name} stackId="v" fill={palette[i % palette.length]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-mute">
          {active.map((s, i) => (
            <li key={s.id} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: palette[i % palette.length] }} />
              {s.name}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="How often you train" aside="Last 12 weeks">
        <div className="grid grid-flow-col grid-rows-7 gap-1" role="img" aria-label={`Trained on ${days.filter((d) => trained.has(d) || own.has(d)).length} of the last 84 days`}>
          {days.map((d) => {
            const t = trained.has(d);
            const p = practiced.has(d);
            return (
              <span
                key={d}
                title={fmtDate(d)}
                className={cx("aspect-square rounded-[3px]", d > today ? "bg-transparent" : t ? "bg-amber" : own.has(d) ? "bg-sage" : p ? "bg-amber/35" : "bg-surface", d === today && "ring-1 ring-chalk")}
              />
            );
          })}
        </div>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber" /> Session logged</span>
          {settings.trackAll && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-sage" /> Your own workout</span>}
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber/35" /> Handstand practice only</span>
        </p>
      </Section>

      <Section title="Personal bests">
        <ul className="divide-y divide-line rounded-2xl bg-surface">
          {records.map((r) => (
            <li key={r.id}>
              <button className="flex min-h-12 w-full items-baseline justify-between gap-2 px-4 py-2 text-left" onClick={() => navigate(`/progress/${encodeURIComponent(r.id)}`)}>
                <span>
                  {!r.id.startsWith("free:") && <span className="num mr-1.5 text-mute">{r.id}</span>}
                  {stepLabel(data, r.id)}
                </span>
                <span className="shrink-0">
                  <span className="num text-xl font-600">{fmtValue(metricOf(data, r.id), r.best)}</span>
                  <span className="ml-2 text-xs text-mute">{fmtDate(r.on)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Section>
    </Page>
  );
}
