"use client";

import { Label } from "@primer/react";
import { PageTitle } from "@/components/ui";
import { pluralise } from "@/lib/format";
import { Card } from "@/components/ui/Card";
import type { NaplanLevel } from "@/db/schema";
import type { Flag, Growth } from "@/lib/progress/analytics";
import { moodLabel, MOODS } from "@/lib/progress/constants";
import { formatMonthYear } from "@/lib/progress/dates";
import type { PatHistory } from "@/lib/progress/series";
import { ChartTable } from "../../_components/charts/ChartParts";
import { ColumnChart, type Column } from "../../_components/charts/ColumnChart";
import { LineChart } from "../../_components/charts/LineChart";
import { SERIES_COLOURS } from "../../_components/charts/palette";
import { ExpectedGrowthNote } from "../../_components/ExpectedGrowthNote";
import { FlagList } from "../../_components/Flags";
import styles from "../../_components/progress.module.css";
import { MentorNotes, type NoteItem } from "./MentorNotes";

type Props = {
  student: { id: string; name: string; detail: string };
  flags: Flag[];
  growth: Growth[];
  pat: PatHistory | null;
  naplan: {
    sittings: { year: string; label: string }[];
    rows: { domain: string; levels: ({ level: NaplanLevel; label: string; score: number | null } | null)[] }[];
  };
  grades: { periods: string[]; rows: { subject: string; grades: (string | null)[] }[] };
  attendance: {
    rate: number | null;
    counts: { present: number; late: number; absent: number; excused: number };
    since: string;
    weeks: Column[];
  };
  wellbeing: {
    weeks: { week: string; label: string; mood: number | null }[];
    notes: { id: string; week: string; mood: number; note: string }[];
    since: string;
  };
  notes: NoteItem[];
  today: string;
};

const BAND_WORDS = { above: "more than typical", typical: "typical range", below: "well below typical" } as const;

export function ProfileView({ student, flags, growth, pat, naplan, grades, attendance, wellbeing, notes, today }: Props) {
  const firstName = student.name.split(" ")[0];
  const moodWeeks = wellbeing.weeks;
  const hasMoods = moodWeeks.some((w) => w.mood !== null);

  return (
    <>
      <PageTitle title={student.name} description={student.detail} back={{ href: "/progress/students", label: "All students" }} />
      <div className={styles.stack}>
        {flags.length ? (
          <section className={styles.flagPanel} aria-labelledby="flags-title">
            <h2 id="flags-title" className={styles.panelTitle}>
              Worth checking in on
            </h2>
            <FlagList flags={flags} />
          </section>
        ) : null}

        <Card title="PAT Reading and Maths">
          {pat && pat.xLabels.length ? (
            <div className={styles.stackSmall}>
              {growth.length ? (
                <ul className={styles.growthFacts}>
                  {growth.map((g) => (
                    <li key={g.subject}>
                      <span className={styles.keySwatch} style={{ background: SERIES_COLOURS[g.subject] }} aria-hidden />
                      <strong>{g.subject}</strong> {g.from.score} → {g.to.score} ({g.growth > 0 ? "+" : ""}
                      {g.growth}) since {formatMonthYear(g.from.takenOn)}
                      <span className={styles.muted}>
                        {" "}
                        · typical about +{g.expected}
                        {g.band ? ` · ${BAND_WORDS[g.band]}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <LineChart
                label={`PAT scale scores for ${student.name}: ${pat.xLabels
                  .map((x, i) => `${x}: Reading ${pat.values.Reading[i] ?? "not tested"}, Maths ${pat.values.Maths[i] ?? "not tested"}`)
                  .join("; ")}`}
                xLabels={pat.xLabels}
                xDetail={pat.xDetail}
                series={[
                  { key: "Reading", label: "Reading", colour: SERIES_COLOURS.Reading, values: pat.values.Reading },
                  { key: "Maths", label: "Maths", colour: SERIES_COLOURS.Maths, values: pat.values.Maths },
                ]}
              />
              <ChartTable
                caption={`PAT scale scores for ${student.name}`}
                columns={["Test", "Reading", "Maths"]}
                rows={pat.xDetail.map((x, i) => [x, pat.values.Reading[i] ?? "—", pat.values.Maths[i] ?? "—"])}
              />
              <ExpectedGrowthNote />
            </div>
          ) : (
            <p className={styles.muted}>No PAT results yet. Students sit PAT from Year 1.</p>
          )}
        </Card>

        <div className={styles.twoUp}>
          <Card title="NAPLAN">
            {naplan.sittings.length ? (
              <div className={styles.tableScroll}>
                <table className={styles.table}>
                  <caption className="sr-only">NAPLAN proficiency levels by domain and year</caption>
                  <thead>
                    <tr>
                      <th scope="col">Domain</th>
                      {naplan.sittings.map((s) => (
                        <th key={s.year} scope="col">
                          {s.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {naplan.rows.map((r) => (
                      <tr key={r.domain}>
                        <th scope="row">{r.domain}</th>
                        {r.levels.map((l, i) => (
                          <td key={i}>
                            {l ? (
                              <span className={styles.levelCell}>
                                <Label variant={l.level === "needs_support" ? "attention" : "secondary"}>{l.label}</Label>
                                {l.score !== null ? <span className={styles.muted}>{l.score}</span> : null}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className={styles.muted}>No NAPLAN results. NAPLAN is sat in Years 3, 5, 7 and 9.</p>
            )}
          </Card>

          <Card title="Report grades">
            {grades.periods.length ? (
              <div className={styles.tableScroll}>
                <table className={styles.table}>
                  <caption className="sr-only">Report grades by subject and reporting period</caption>
                  <thead>
                    <tr>
                      <th scope="col">Subject</th>
                      {grades.periods.map((p) => (
                        <th key={p} scope="col" data-numeric>
                          {p.replace("Semester", "Sem")}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {grades.rows.map((r) => (
                      <tr key={r.subject}>
                        <th scope="row">{r.subject}</th>
                        {r.grades.map((g, i) => (
                          <td key={i} data-numeric className={styles.gradeCell}>
                            {g ?? "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className={styles.muted}>No report grades yet.</p>
            )}
          </Card>
        </div>

        <div className={styles.twoUp}>
          <Card title="Attendance">
            <div className={styles.stackSmall}>
              <p className={styles.bigNumber}>{attendance.rate === null ? "—" : `${attendance.rate}%`}</p>
              <p className={styles.muted}>
                Since {attendance.since}: {attendance.counts.present} present, {attendance.counts.late} late,{" "}
                {pluralise(attendance.counts.excused, "explained absence")}, {attendance.counts.absent} unexplained.
              </p>
              {attendance.weeks.length ? (
                <>
                  <ColumnChart
                    label={`Share of days attended each week: ${attendance.weeks.map((w) => `${w.label} ${w.value}%`).join(", ")}`}
                    columns={attendance.weeks}
                    max={100}
                    format={(n) => `${n}%`}
                  />
                  <ChartTable caption="Days attended each week" columns={["Week", "Attended"]} rows={attendance.weeks.map((w) => [w.detail ?? w.label, `${w.value}%`])} />
                </>
              ) : null}
            </div>
          </Card>

          <Card title="Wellbeing check-ins">
            {hasMoods ? (
              <div className={styles.stackSmall}>
                <p className={styles.chartNote}>Weekly mood since {wellbeing.since}, from 1 (really tough) to 5 (great). Gaps are weeks without a check-in.</p>
                <LineChart
                  label={`${firstName}'s weekly mood: ${moodWeeks.map((w) => `${w.label} ${w.mood === null ? "no check-in" : moodLabel(w.mood)}`).join(", ")}`}
                  xLabels={moodWeeks.map((w) => w.label)}
                  xDetail={moodWeeks.map((w) => `Week of ${w.label}`)}
                  series={[{ key: "mood", label: "Mood", colour: SERIES_COLOURS.single, values: moodWeeks.map((w) => w.mood) }]}
                  domain={[1, 5]}
                  height={180}
                  format={(n) => (Number.isInteger(n) ? `${n} ${MOODS[n - 1]?.face ?? ""}` : n.toFixed(1))}
                />
                <ChartTable
                  caption={`${firstName}'s weekly check-ins`}
                  columns={["Week of", "Mood"]}
                  rows={moodWeeks.filter((w) => w.mood !== null).map((w) => [w.label, `${w.mood} · ${moodLabel(w.mood!)}`])}
                />
                {wellbeing.notes.length ? (
                  <>
                    <h3 className={styles.panelTitle}>What {firstName} wrote</h3>
                    <ul className={styles.moodNotes}>
                      {wellbeing.notes.map((n) => (
                        <li key={n.id}>
                          <span aria-hidden>{MOODS[n.mood - 1]?.face}</span>
                          <div>
                            <p>“{n.note}”</p>
                            <span className={styles.muted}>
                              {n.week} · {moodLabel(n.mood)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </div>
            ) : (
              <p className={styles.muted}>No wellbeing check-ins recently.</p>
            )}
          </Card>
        </div>

        <MentorNotes studentId={student.id} firstName={firstName ?? student.name} notes={notes} today={today} />
      </div>
    </>
  );
}
