"use client";

import { Label } from "@primer/react";
import { GraphIcon } from "@primer/octicons-react";
import type { LearnerSnapshot } from "@/lib/progress/learner";
import { ChartTable } from "./charts/ChartParts";
import { LineChart } from "./charts/LineChart";
import { SERIES_COLOURS } from "./charts/palette";
import styles from "./progress.module.css";

/**
 * One child's results for families (or a student's own, for students):
 * growth in plain words, latest report, attendance, NAPLAN and PAT history.
 * Never shows staff notes or flags.
 */
export function LearnerCard({ learner, audience, headingLevel = 2 }: { learner: LearnerSnapshot; audience: "family" | "student"; headingLevel?: 2 | 3 }) {
  const H = `h${headingLevel}` as const;
  const Sub = `h${headingLevel + 1}` as "h3" | "h4";
  const pat = learner.pat;
  const you = audience === "student";

  return (
    <section className={styles.learner} aria-labelledby={`learner-${learner.id}`}>
      <header className={styles.learnerHead}>
        <H id={`learner-${learner.id}`} className={styles.learnerName}>
          {you ? "Your learning" : learner.firstName}
        </H>
        <span className={styles.muted}>{learner.detail}</span>
      </header>

      {learner.growth.length ? (
        <ul className={styles.growthList}>
          {learner.growth.map((g) => (
            <li key={g.subject}>
              <span className={styles.growthIcon} aria-hidden>
                <GraphIcon size={16} />
              </span>
              <span>{g.sentence}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className={styles.learnerGrid}>
        <div className={styles.panel}>
          <Sub className={styles.panelTitle}>{learner.grades.period ? `${learner.grades.period} report` : "Latest report"}</Sub>
          {learner.grades.items.length ? (
            <dl className={styles.grades}>
              {learner.grades.items.map((g) => (
                <div key={g.subject} className={styles.gradeRow}>
                  <dt>{g.subject}</dt>
                  <dd>
                    <span className={styles.gradeLetter}>{g.grade}</span>
                    <span className={styles.muted}>{g.meaning}</span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className={styles.muted}>No report grades yet.</p>
          )}
        </div>

        <div className={styles.panel}>
          <Sub className={styles.panelTitle}>Attendance this year</Sub>
          <p className={styles.bigNumber}>{learner.attendance.rate === null ? "—" : `${learner.attendance.rate}%`}</p>
          <p className={styles.muted}>{you ? attendanceForStudent(learner.attendance.rate) : learner.attendance.words}</p>
        </div>

        {learner.naplan ? (
          <div className={styles.panel}>
            <Sub className={styles.panelTitle}>
              NAPLAN {learner.naplan.year} (Year {learner.naplan.yearLevel})
            </Sub>
            <dl className={styles.grades}>
              {learner.naplan.results.map((r) => (
                <div key={r.domain} className={styles.gradeRow}>
                  <dt>{r.domain}</dt>
                  <dd>
                    <Label variant="secondary">{r.label}</Label>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {pat && pat.xLabels.length > 1 ? (
        <div className={styles.panel}>
          <Sub className={styles.panelTitle}>PAT scores over the years</Sub>
          <p className={styles.chartNote}>
            PAT is a short reading and maths test {you ? "you do" : "students do"} each year. Scores rise as {you ? "you learn" : "children learn"}, so the
            lines should climb over time.
          </p>
          <LineChart
            label={`PAT scores for ${learner.firstName}: ${pat.xLabels
              .map((x, i) => `${x}: Reading ${pat.values.Reading[i] ?? "not tested"}, Maths ${pat.values.Maths[i] ?? "not tested"}`)
              .join("; ")}`}
            xLabels={pat.xLabels}
            xDetail={pat.xDetail}
            series={[
              { key: "Reading", label: "Reading", colour: SERIES_COLOURS.Reading, values: pat.values.Reading },
              { key: "Maths", label: "Maths", colour: SERIES_COLOURS.Maths, values: pat.values.Maths },
            ]}
            height={220}
          />
          <ChartTable
            caption={`PAT scale scores for ${learner.firstName}`}
            columns={["Test", "Reading", "Maths"]}
            rows={pat.xDetail.map((x, i) => [x, pat.values.Reading[i] ?? "—", pat.values.Maths[i] ?? "—"])}
          />
        </div>
      ) : null}
    </section>
  );
}

function attendanceForStudent(rate: number | null): string {
  if (rate === null) return "Nothing recorded yet this year.";
  if (rate >= 95) return "Amazing — you’ve hardly missed a day!";
  if (rate >= 90) return "Great effort getting to school.";
  return "Every day at school counts. If something makes it hard to come, your teacher would love to help.";
}
