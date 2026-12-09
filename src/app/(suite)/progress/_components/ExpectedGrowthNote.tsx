"use client";

import {
  ABOVE_TYPICAL_SHARE,
  EXPECTED_ANNUAL_PAT_GROWTH,
  GROWTH_TOLERANCE,
  LOW_GROWTH_SHARE,
  PAT_SUBJECTS,
} from "@/lib/progress/constants";
import styles from "./progress.module.css";

const YEARS = [1, 2, 3, 4, 5, 6];

/** Explains "expected growth" in plain words, with the numbers the school can change. */
export function ExpectedGrowthNote() {
  return (
    <details className={styles.explainer}>
      <summary>How is expected growth worked out?</summary>
      <div className={styles.explainerBody}>
        <p>
          Expected growth is roughly how many scale-score points a typical student gains in a year, which shrinks as students get
          older. It’s an approximation based on the shape of ACER’s norms — your school can change these numbers to match the PAT
          edition you use. When tests are more or less than a year apart, we scale it to match.
        </p>
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <caption className="sr-only">Expected PAT growth over twelve months, by year level at the earlier test</caption>
            <thead>
              <tr>
                <th scope="col">From</th>
                {YEARS.map((y) => (
                  <th key={y} scope="col" data-numeric>
                    Year {y}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PAT_SUBJECTS.map((s) => (
                <tr key={s}>
                  <th scope="row">{s}</th>
                  {YEARS.map((y) => (
                    <td key={y} data-numeric>
                      +{EXPECTED_ANNUAL_PAT_GROWTH[s][y]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul>
          <li>
            <strong>Met expected</strong>: grew at least the expected amount.
          </li>
          <li>
            <strong>Flagged</strong>: grew less than {Math.round(LOW_GROWTH_SHARE * 100)}% of the expected amount <em>and</em> at
            least {GROWTH_TOLERANCE} points short (scores naturally wobble a few points between tests).
          </li>
          <li>
            Families see “more than typical growth” at {Math.round(ABOVE_TYPICAL_SHARE * 100)}% of expected or more, and never see
            the word “flagged”.
          </li>
        </ul>
      </div>
    </details>
  );
}
