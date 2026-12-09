"use client";

import NextLink from "next/link";
import { EmptyState, PageTitle } from "@/components/ui";
import { InitialsAvatar } from "@/components/ui/Card";
import type { Flag } from "@/lib/progress/analytics";
import { ATTENDANCE_THRESHOLD } from "@/lib/progress/constants";
import { FilterBar } from "../_components/FilterBar";
import { FlagList } from "../_components/Flags";
import type { ScopeOption } from "../_components/scope";
import styles from "../_components/progress.module.css";

type Row = {
  id: string;
  name: string;
  className: string | null;
  yearLevel: number;
  attendanceRate: number | null;
  reading: { latest: number | null; growth: number | null };
  maths: { latest: number | null; growth: number | null };
  wellbeing: number | null;
  flags: Flag[];
};

const signed = (n: number | null) => (n === null ? "" : ` (${n > 0 ? "+" : ""}${n})`);

export function StudentsView({
  rows,
  total,
  scope,
  scopeLabel,
  scopeOptions,
  q,
  flaggedOnly,
}: {
  rows: Row[];
  total: number;
  scope: string;
  scopeLabel: string;
  scopeOptions: ScopeOption[];
  q: string;
  flaggedOnly: boolean;
}) {
  return (
    <>
      <PageTitle title="Students" description="Every student's latest results at a glance. Open a student for their full history and mentoring notes." />
      <FilterBar path="/progress/students" options={scopeOptions} scope={scope} search={q} flaggedOnly={flaggedOnly}>
        <p className={styles.resultCount} aria-live="polite">
          Showing {rows.length} of {total} students · {scopeLabel}
        </p>
        {rows.length === 0 ? (
          <EmptyState icon="search" title="No students match" description="Try a different name or filter." />
        ) : (
          <div className={`${styles.tableScroll} ${styles.tableCard}`}>
            <table className={styles.table}>
              <caption className="sr-only">Students with their latest PAT scores (and growth), attendance, wellbeing and anything to check in on</caption>
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Class</th>
                  <th scope="col" data-numeric>
                    Attendance
                  </th>
                  <th scope="col" data-numeric>
                    PAT Reading
                  </th>
                  <th scope="col" data-numeric>
                    PAT Maths
                  </th>
                  <th scope="col" data-numeric>
                    Wellbeing
                  </th>
                  <th scope="col">Check in on</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <span className={styles.personCell}>
                        <InitialsAvatar name={r.name} size={24} />
                        <NextLink href={`/progress/students/${r.id}`} className={styles.studentLink}>
                          {r.name}
                        </NextLink>
                      </span>
                    </th>
                    <td>{r.className ?? "—"}</td>
                    <td data-numeric data-low={r.attendanceRate !== null && r.attendanceRate < ATTENDANCE_THRESHOLD ? "" : undefined}>
                      {r.attendanceRate === null ? "—" : `${r.attendanceRate}%`}
                    </td>
                    <td data-numeric>{r.reading.latest === null ? "—" : `${r.reading.latest}${signed(r.reading.growth)}`}</td>
                    <td data-numeric>{r.maths.latest === null ? "—" : `${r.maths.latest}${signed(r.maths.growth)}`}</td>
                    <td data-numeric>{r.wellbeing === null ? "—" : `${r.wellbeing.toFixed(1)} / 5`}</td>
                    <td>{r.flags.length ? <FlagList flags={r.flags} compact /> : <span className={styles.muted}>—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={styles.chartNote}>PAT shows the latest scale score with growth since the previous test in brackets. Wellbeing is the average of recent check-ins.</p>
      </FilterBar>
    </>
  );
}
