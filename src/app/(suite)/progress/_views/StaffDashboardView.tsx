"use client";

import { DownloadIcon } from "@primer/octicons-react";
import { CounterLabel, LinkButton } from "@primer/react";
import NextLink from "next/link";
import { ButtonLink, PageTitle } from "@/components/ui";
import { Card, Grid, Stat } from "@/components/ui/Card";
import { ATTENDANCE_BANDS, type FlagKind } from "@/lib/progress/analytics";
import { ATTENDANCE_MIN_DAYS_MISSED, ATTENDANCE_THRESHOLD, NAPLAN_LEVELS, NAPLAN_LEVEL_LABELS, PAT_SUBJECTS } from "@/lib/progress/constants";
import { formatDayMonth, mondayOf } from "@/lib/progress/dates";
import type { Cohort } from "@/lib/progress/queries";
import { ChartTable } from "../_components/charts/ChartParts";
import { LineChart } from "../_components/charts/LineChart";
import { SERIES_COLOURS } from "../_components/charts/palette";
import { SegmentedBars } from "../_components/charts/SegmentedBars";
import { ExpectedGrowthNote } from "../_components/ExpectedGrowthNote";
import { FilterBar } from "../_components/FilterBar";
import { FlagList } from "../_components/Flags";
import type { ScopeOption } from "../_components/scope";
import styles from "../_components/progress.module.css";

/** Most urgent first: follow-ups and wellbeing are time-sensitive; test results can wait a week. */
const URGENCY: Record<FlagKind, number> = { followup: 0, wellbeing: 1, attendance: 2, growth: 3, naplan: 4 };
const DASHBOARD_LIST = 10;

const signed = (n: number | null) => (n === null ? "—" : `${n > 0 ? "+" : ""}${n}`);

export function StaffDashboardView({
  scope,
  scopeLabel,
  scopeOptions,
  cohort,
  today,
  yearLabels,
}: {
  scope: string;
  scopeLabel: string;
  scopeOptions: ScopeOption[];
  cohort: Cohort;
  today: string;
  yearLabels: Record<number, string>;
}) {
  const flagged = cohort.students
    .filter((s) => s.flags.length)
    .sort(
      (a, b) =>
        Math.min(...a.flags.map((f) => URGENCY[f.kind])) - Math.min(...b.flags.map((f) => URGENCY[f.kind])) ||
        b.flags.length - a.flags.length ||
        a.yearLevel - b.yearLevel,
    );
  const followUps = cohort.students.reduce((n, s) => n + s.flags.filter((f) => f.kind === "followup").length, 0);
  const scopeQuery = scope === "school" ? "" : `scope=${encodeURIComponent(scope)}`;

  // Wellbeing: complete weeks only (this week is still filling up), from the first week with check-ins.
  const weeks = cohort.wellbeing.weeks.filter((w) => w.week < mondayOf(today));
  const firstWithData = weeks.findIndex((w) => w.count > 0);
  const trend = firstWithData === -1 ? [] : weeks.slice(firstWithData);
  const lastWeek = trend.at(-1);

  return (
    <>
      <PageTitle
        title="Progress"
        description="Learning growth, attendance and wellbeing across the years — and who might need a check-in."
        actions={
          <>
            <LinkButton href={`/api/progress/export${scopeQuery ? `?${scopeQuery}` : ""}`} leadingVisual={DownloadIcon} download="">
              Export CSV
            </LinkButton>
            <ButtonLink href="/progress/import" leadingIcon="upload">
              Import results
            </ButtonLink>
          </>
        }
      />
      <FilterBar path="/progress" options={scopeOptions} scope={scope}>
        <div className={styles.stack}>
          <Grid min={140} gap={12}>
            <Stat label="Students" value={cohort.students.length} hint={scopeLabel} />
            <Stat
              label="To check in on"
              value={flagged.length}
              tone={flagged.length ? "attention" : "success"}
              hint={followUps ? `${followUps} follow-up${followUps === 1 ? "" : "s"} due` : "No follow-ups due"}
            />
            <Stat
              label="Attendance this year"
              value={cohort.attendance.rate === null ? "—" : `${cohort.attendance.rate}%`}
              hint={`${cohort.attendance.under} under ${ATTENDANCE_THRESHOLD}%`}
            />
            {PAT_SUBJECTS.map((subject) => (
              <Stat
                key={subject}
                label={`PAT ${subject} growth`}
                value={signed(cohort.patOverall[subject].medianGrowth)}
                hint={
                  cohort.patOverall[subject].meetingExpectedPct === null
                    ? "Not enough tests yet"
                    : `median · ${cohort.patOverall[subject].meetingExpectedPct}% met expected`
                }
              />
            ))}
            <Stat
              label="Wellbeing"
              value={lastWeek?.average == null ? "—" : `${lastWeek.average.toFixed(1)} / 5`}
              hint={lastWeek ? `week of ${formatDayMonth(lastWeek.week)} · ${lastWeek.count} check-ins` : "No check-ins yet"}
            />
          </Grid>

          <Card
            title={
              <>
                Students to check in on <CounterLabel>{flagged.length}</CounterLabel>
              </>
            }
            action={
              flagged.length > DASHBOARD_LIST ? (
                <NextLink href={`/progress/students?flagged=1${scopeQuery ? `&${scopeQuery}` : ""}`} className={styles.cardLink}>
                  See all {flagged.length}
                </NextLink>
              ) : null
            }
            padded={false}
          >
            {flagged.length === 0 ? (
              <p className={styles.cardEmpty}>Nobody stands out right now. Lovely!</p>
            ) : (
              <ul className={styles.checkList}>
                {flagged.slice(0, DASHBOARD_LIST).map((s) => (
                  <li key={s.id} className={styles.checkItem}>
                    <div className={styles.checkWho}>
                      <NextLink href={`/progress/students/${s.id}`} className={styles.studentLink}>
                        {s.name}
                      </NextLink>
                      <span className={styles.muted}>{s.className ? `Class ${s.className}` : ""}</span>
                    </div>
                    <FlagList flags={s.flags} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className={styles.twoUp}>
            <Card title={cohort.naplan.year ? `NAPLAN ${cohort.naplan.year}: proficiency` : "NAPLAN proficiency"}>
              {cohort.naplan.rows.length === 0 ? (
                <p className={styles.muted}>No NAPLAN results for {scopeLabel.toLowerCase()} in recent years.</p>
              ) : (
                <div className={styles.stackSmall}>
                  <SegmentedBars
                    categories={NAPLAN_LEVELS.map((l) => ({ key: l, label: NAPLAN_LEVEL_LABELS[l] }))}
                    rows={cohort.naplan.rows.map((r) => ({
                      key: `${r.yearLevel}-${r.domain}`,
                      label: `${yearLabels[r.yearLevel] ?? `Year ${r.yearLevel}`} · ${r.domain}`,
                      values: r.counts,
                    }))}
                  />
                  <ChartTable
                    caption={`NAPLAN ${cohort.naplan.year} students at each proficiency level`}
                    columns={["Year · domain", ...NAPLAN_LEVELS.map((l) => NAPLAN_LEVEL_LABELS[l]), "Students"]}
                    rows={cohort.naplan.rows.map((r) => [
                      `${yearLabels[r.yearLevel] ?? `Year ${r.yearLevel}`} · ${r.domain}`,
                      ...NAPLAN_LEVELS.map((l) => r.counts[l]),
                      r.total,
                    ])}
                  />
                </div>
              )}
            </Card>

            <Card title="Wellbeing check-ins">
              {trend.length === 0 ? (
                <p className={styles.muted}>No wellbeing check-ins in the last few weeks.</p>
              ) : (
                <div className={styles.stackSmall}>
                  <p className={styles.chartNote}>Average mood each week, from 1 (really tough) to 5 (great).</p>
                  <LineChart
                    label={`Average weekly mood for ${scopeLabel}: ${trend.map((w) => `${formatDayMonth(w.week)} ${w.average ?? "no check-ins"}`).join(", ")}`}
                    xLabels={trend.map((w) => formatDayMonth(w.week))}
                    xDetail={trend.map((w) => `Week of ${formatDayMonth(w.week)} · ${w.count} check-ins`)}
                    series={[{ key: "mood", label: "Average mood", colour: SERIES_COLOURS.single, values: trend.map((w) => w.average) }]}
                    domain={[1, 5]}
                    height={200}
                    format={(n) => (Number.isInteger(n) ? String(n) : n.toFixed(1))}
                  />
                  <ChartTable
                    caption="Average wellbeing mood by week"
                    columns={["Week of", "Average mood", "Check-ins"]}
                    rows={trend.map((w) => [formatDayMonth(w.week), w.average?.toFixed(1) ?? "—", w.count])}
                  />
                </div>
              )}
            </Card>
          </div>

          <Card title="PAT by class">
            <div className={styles.stackSmall}>
              <div className={styles.tableScroll}>
                <table className={styles.table}>
                  <caption className="sr-only">PAT average scale score and growth since the previous test, by class</caption>
                  <thead>
                    <tr>
                      <th scope="col" rowSpan={2}>
                        Class
                      </th>
                      {PAT_SUBJECTS.map((s) => (
                        <th key={s} scope="colgroup" colSpan={3} className={styles.groupHead}>
                          <span className={styles.keySwatch} style={{ background: SERIES_COLOURS[s] }} aria-hidden />
                          {s}
                        </th>
                      ))}
                    </tr>
                    <tr>
                      {PAT_SUBJECTS.flatMap((s) => [
                        <th key={`${s}a`} scope="col" data-numeric>
                          Average
                        </th>,
                        <th key={`${s}g`} scope="col" data-numeric>
                          Median growth
                        </th>,
                        <th key={`${s}m`} scope="col" data-numeric>
                          Met expected
                        </th>,
                      ])}
                    </tr>
                  </thead>
                  <tbody>
                    {cohort.patByClass.map((row) => (
                      <tr key={row.classId ?? "none"}>
                        <th scope="row">
                          {row.classId ? (
                            <NextLink href={`/progress?scope=class:${row.classId}`} className={styles.studentLink}>
                              {row.className}
                            </NextLink>
                          ) : (
                            row.className
                          )}
                        </th>
                        {PAT_SUBJECTS.flatMap((s) => [
                          <td key={`${s}a`} data-numeric>
                            {row[s].averageScore ?? "—"}
                          </td>,
                          <td key={`${s}g`} data-numeric>
                            {signed(row[s].medianGrowth)}
                          </td>,
                          <td key={`${s}m`} data-numeric>
                            {row[s].meetingExpectedPct === null ? "—" : `${row[s].meetingExpectedPct}%`}
                          </td>,
                        ])}
                      </tr>
                    ))}
                    {cohort.patByClass.length > 1 ? (
                      <tr className={styles.totalRow}>
                        <th scope="row">{scopeLabel}</th>
                        {PAT_SUBJECTS.flatMap((s) => [
                          <td key={`${s}a`} data-numeric>
                            {cohort.patOverall[s].averageScore ?? "—"}
                          </td>,
                          <td key={`${s}g`} data-numeric>
                            {signed(cohort.patOverall[s].medianGrowth)}
                          </td>,
                          <td key={`${s}m`} data-numeric>
                            {cohort.patOverall[s].meetingExpectedPct === null ? "—" : `${cohort.patOverall[s].meetingExpectedPct}%`}
                          </td>,
                        ])}
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              <p className={styles.chartNote}>
                Growth is each student’s change in scale score from their previous test (at least four months earlier) to their latest. Foundation students aren’t tested, and
                Year 1 students need a second test before growth shows.
              </p>
              <ExpectedGrowthNote />
            </div>
          </Card>

          <Card title="Attendance this year">
            <div className={styles.stackSmall}>
              <p className={styles.chartNote}>
                Students by attendance rate. Present and late count as attended; every absence counts against the rate, explained or not.
                Students under {ATTENDANCE_THRESHOLD}% who have missed {ATTENDANCE_MIN_DAYS_MISSED} or more days appear in the check-in list.
              </p>
              <SegmentedBars
                categories={ATTENDANCE_BANDS.map((b) => ({ key: b.key, label: b.label }))}
                rows={[
                  {
                    key: "all",
                    label: `${scopeLabel} (${cohort.attendance.recorded})`,
                    values: Object.fromEntries(cohort.attendance.bands.map((b) => [b.key, b.count])),
                  },
                ]}
              />
              <ChartTable
                caption="Number of students in each attendance band"
                columns={["Attendance", "Students"]}
                rows={cohort.attendance.bands.map((b) => [b.label, b.count])}
              />
            </div>
          </Card>
        </div>
      </FilterBar>
    </>
  );
}
