import { useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { kgToGoal, pctOfBodyweight, progressToTarget, sevenDayAverage } from "../../engine/body";
import { addDays } from "../../engine/dates";
import { deleteBodyEntry, logBodyweight } from "../actions";
import { Bar, Button, Field, fmtDate, Page, Panel, Section } from "../components/ui";
import { stepLabel, useApp } from "../data";
import { href } from "../router";

export function BodyScreen() {
  const data = useApp();
  const { body, settings, today, bodyweightKg } = data;
  const [kg, setKg] = useState("");
  const [date, setDate] = useState(today);
  const goalKg = settings.targetWeightKg;
  const start = body[0]?.kg ?? bodyweightKg;
  const avg = sevenDayAverage(body, today);
  // Only once there's both a weight and a goal weight to compare it with.
  const toGoal = start && bodyweightKg && goalKg
    ? { start, goalKg, pct: progressToTarget(start, bodyweightKg, goalKg), left: kgToGoal(start, bodyweightKg, goalKg) }
    : undefined;

  const chart = body.map((b) => ({
    date: fmtDate(b.date),
    kg: b.kg,
    avg: Number((sevenDayAverage(body, b.date) ?? b.kg).toFixed(2)),
  }));

  // Most recent weighted set (E10: uses the latest bodyweight).
  const weighted = [...data.entries]
    .reverse()
    .flatMap((e) => e.sets.filter((s) => s.addedKg).map((s) => ({ e, s })))[0];
  const mu3 = data.stepById.get("MU3");

  const lastWeek = body.filter((b) => b.date >= addDays(today, -6));

  return (
    <Page title="Body" back="/more">
      <div className="mb-5 grid grid-cols-3 gap-2">
        <Panel className="p-3">
          <p className="text-xs text-mute">Latest</p>
          <p className="num text-3xl font-700">{bodyweightKg ?? "–"}{bodyweightKg !== undefined && <span className="text-base text-mute"> kg</span>}</p>
        </Panel>
        <Panel className="p-3">
          <p className="text-xs text-mute">7-day average</p>
          <p className="num text-3xl font-700">{avg ? avg.toFixed(1) : "–"}</p>
          <p className="text-xs text-mute">{lastWeek.length} {lastWeek.length === 1 ? "entry" : "entries"}</p>
        </Panel>
        <Panel className="p-3">
          <p className="text-xs text-mute">Goal</p>
          <p className="num text-3xl font-700">{goalKg ?? "–"}</p>
          <p className="text-xs text-mute">{toGoal && `${toGoal.left.toFixed(1)} kg to go`}</p>
        </Panel>
      </div>
      <div className="mb-6">
        {toGoal ? (
          <>
            <Bar value={toGoal.pct / 100} tone={toGoal.pct >= 100 ? "sage" : "amber"} label="Progress toward goal weight" />
            <p className="mt-1 text-sm text-mute">
              {toGoal.pct >= 100 ? `You've reached your goal weight of ${toGoal.goalKg} kg.` : `${Math.round(toGoal.pct)}% of the way from ${toGoal.start} kg to ${toGoal.goalKg} kg.`}
            </p>
          </>
        ) : (
          <p className="text-sm text-mute">
            {!bodyweightKg && "Save your weight below to start tracking it. "}
            {!goalKg && <>Want to gain or lose weight? <a className="underline" href={href("/settings/weight")}>Set a goal weight in Settings</a>.</>}
          </p>
        )}
      </div>

      {chart.length > 1 && (
        <Section title="Trend">
          <div className="h-48">
            <ResponsiveContainer>
              <LineChart data={chart} margin={{ left: -20, right: 8, top: 8 }}>
                <CartesianGrid stroke="#2b2b2b" vertical={false} />
                <XAxis dataKey="date" stroke="#a3a3a3" fontSize={11} tickLine={false} />
                <YAxis stroke="#a3a3a3" fontSize={11} tickLine={false} domain={[(min: number) => Math.min(min, goalKg ?? min) - 1, (max: number) => Math.max(max, goalKg ?? max) + 0.5]} />
                <Tooltip contentStyle={{ background: "#1c1c1c", border: "1px solid #2b2b2b", borderRadius: 10 }} />
                {goalKg && <ReferenceLine y={goalKg} stroke="#8fc4a3" strokeDasharray="4 4" />}
                <Line dataKey="kg" name="Weight" stroke="#a3a3a3" dot={{ r: 2 }} />
                <Line dataKey="avg" name="7-day average" stroke="#f0b44c" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Section>
      )}

      <Section title="Log weight">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const n = Number(kg.replace(",", "."));
            if (!n || n < 25 || n > 250) return;
            await logBodyweight(n, date);
            setKg("");
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <Field label="Weight (kg)"><input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="Like 70.5" /></Field>
            <Field label="Date"><input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></Field>
          </div>
          <Button type="submit" variant="primary" className="w-full">Save weight</Button>
        </form>
      </Section>

      <Section title="Pull-ups with extra weight">
        <Panel>
          {weighted ? (
            <p>
              Last weighted set: <span className="num text-xl font-600">+{weighted.s.addedKg} kg</span> on {stepLabel(data, weighted.e.stepId)} ({fmtDate(weighted.e.date)})
              {bodyweightKg ? (
                <>, which is <span className="num text-xl font-600 text-amber">{pctOfBodyweight(weighted.s.addedKg!, bodyweightKg)?.toFixed(0)}%</span> of your current bodyweight.</>
              ) : "."}
            </p>
          ) : (
            <p className="text-mute">No pull-ups with extra weight logged yet. Type the extra kg when you log a pull-up set.</p>
          )}
          {mu3?.minAddedPctBW && bodyweightKg && (
            <p className="mt-2 text-sm text-mute">
              For the weighted pull-up step, aim for {((mu3.minAddedPctBW / 100) * bodyweightKg).toFixed(1)}-{(0.3 * bodyweightKg).toFixed(1)} kg extra. That goes up if your body weight does.
            </p>
          )}
        </Panel>
      </Section>

      {body.length > 0 && (
        <Section title="History">
          <ul className="divide-y divide-line rounded-2xl bg-surface">
            {[...body].reverse().map((b) => (
              <li key={b.id} className="flex items-center justify-between px-4">
                <span className="text-mute">{fmtDate(b.date, { day: "numeric", month: "short", year: "numeric" })}</span>
                <span className="flex items-center gap-2">
                  <span className="num text-lg font-600">{b.kg} kg</span>
                  <button className="min-h-11 px-2 text-sm text-mute" onClick={() => deleteBodyEntry(b.id!)} aria-label={`Delete ${b.kg} kg on ${b.date}`}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}
