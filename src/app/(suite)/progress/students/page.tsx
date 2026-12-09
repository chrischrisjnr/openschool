import type { Metadata } from "next";
import { todayKey } from "@/lib/assemble/dates";
import { requireProgressStaff } from "@/lib/progress/access";
import { normaliseName } from "@/lib/progress/importer";
import { listClasses, loadCohort, parseScope, scopeLabel, scopeValue } from "@/lib/progress/queries";
import { scopeOptions } from "../_components/scope";
import { StudentsView } from "./StudentsView";

export const metadata: Metadata = { title: "Students · Progress" };
export const dynamic = "force-dynamic";

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ scope?: string; q?: string; flagged?: string }> }) {
  const viewer = await requireProgressStaff();
  const sp = await searchParams;
  const classes = listClasses(viewer.schoolId);
  const scope = parseScope(sp.scope, classes);
  const q = (sp.q ?? "").slice(0, 80);
  const flaggedOnly = sp.flagged === "1";
  const cohort = loadCohort(viewer.schoolId, scope, todayKey(viewer.school.timezone));

  const needle = normaliseName(q);
  const rows = cohort.students
    .filter((s) => !needle || normaliseName(s.name).includes(needle) || normaliseName(`${s.firstName} ${s.lastName}`).includes(needle))
    .filter((s) => !flaggedOnly || s.flags.length > 0)
    .map((s) => ({
      id: s.id,
      name: s.name,
      className: s.className,
      yearLevel: s.yearLevel,
      attendanceRate: s.attendanceRate,
      reading: { latest: s.latest.Reading, growth: s.growth.Reading?.growth ?? null },
      maths: { latest: s.latest.Maths, growth: s.growth.Maths?.growth ?? null },
      wellbeing: s.wellbeing.recentAverage,
      flags: s.flags,
    }));

  return (
    <StudentsView
      rows={rows}
      total={cohort.students.length}
      scope={scopeValue(scope)}
      scopeLabel={scopeLabel(scope, classes, viewer.school.state)}
      scopeOptions={scopeOptions(classes, viewer.school.state)}
      q={q}
      flaggedOnly={flaggedOnly}
    />
  );
}
