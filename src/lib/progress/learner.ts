import "server-only";
import type { ViewerStudent } from "@/lib/viewer";
import { yearLabel } from "@/lib/format";
import { latestNaplanYear, naplanDomainOrder } from "./analytics";
import { GRADE_LABELS, NAPLAN_LEVEL_LABELS, REPORT_SUBJECTS, type Grade } from "./constants";
import type { NaplanLevel } from "@/db/schema";
import { analyseOne, assessmentsFor, latestGrades } from "./queries";
import { patHistory, type PatHistory } from "./series";
import { familyAttendanceWords, familyGrowthSentence, studentGrowthSentence } from "./words";

/**
 * What a family (or the student themselves) sees about one child: results in
 * plain words, never staff flags or notes.
 */
export type LearnerSnapshot = {
  id: string;
  firstName: string;
  detail: string;
  attendance: { rate: number | null; words: string };
  grades: { period: string | null; items: { subject: string; grade: string; meaning: string }[] };
  growth: { subject: string; sentence: string; growth: number }[];
  pat: PatHistory | null;
  naplan: { year: number; yearLevel: number; results: { domain: string; level: NaplanLevel; label: string }[] } | null;
};

const subjectOrder = (s: string) => {
  const i = (REPORT_SUBJECTS as readonly string[]).indexOf(s);
  return i === -1 ? REPORT_SUBJECTS.length : i;
};

export function learnerSnapshot(child: ViewerStudent, today: string, audience: "family" | "student", state?: string): LearnerSnapshot {
  const rows = assessmentsFor(child.id);
  const analysed = analyseOne(
    { id: child.id, firstName: child.firstName, lastName: child.lastName, preferredName: child.preferredName, yearLevel: child.yearLevel, classId: child.classId, className: child.className },
    today,
  );
  const grades = latestGrades(rows);

  const naplanRows = rows.filter((r) => r.kind === "naplan" && r.level);
  const naplanYear = latestNaplanYear(naplanRows);
  const sitting = naplanYear === null ? [] : naplanRows.filter((r) => r.takenOn.startsWith(String(naplanYear)));

  const sentence = audience === "family" ? (g: NonNullable<typeof analysed.growth.Reading>) => familyGrowthSentence(g, state) : studentGrowthSentence;

  return {
    id: child.id,
    firstName: child.preferredName ?? child.firstName,
    detail: [yearLabel(child.yearLevel, state), child.className && `Class ${child.className}`].filter(Boolean).join(" · "),
    attendance: { rate: analysed.attendanceRate, words: familyAttendanceWords(analysed.attendanceRate) },
    grades: {
      period: grades.period,
      items: grades.grades
        .sort((a, b) => subjectOrder(a.subject) - subjectOrder(b.subject))
        .map((g) => ({ subject: g.subject, grade: g.level, meaning: GRADE_LABELS[g.level as Grade] ?? "" })),
    },
    growth: [analysed.growth.Reading, analysed.growth.Maths]
      .filter((g): g is NonNullable<typeof g> => g !== null && g.band !== null)
      .map((g) => ({ subject: g.subject, sentence: sentence(g), growth: g.growth })),
    pat: patHistory(rows.filter((r) => r.kind === "pat"), state),
    naplan:
      naplanYear === null
        ? null
        : {
            year: naplanYear,
            yearLevel: sitting[0]!.yearLevel,
            results: sitting
              .sort((a, b) => naplanDomainOrder(a.subject) - naplanDomainOrder(b.subject))
              .map((r) => ({ domain: r.subject, level: r.level as NaplanLevel, label: NAPLAN_LEVEL_LABELS[r.level as NaplanLevel] ?? r.level! })),
          },
  };
}
