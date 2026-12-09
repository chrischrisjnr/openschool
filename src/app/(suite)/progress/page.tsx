import type { Metadata } from "next";
import { todayKey } from "@/lib/assemble/dates";
import { yearLabel } from "@/lib/format";
import { mondayOf } from "@/lib/progress/dates";
import { learnerSnapshot } from "@/lib/progress/learner";
import { checkinForWeek, listClasses, loadCohort, parseScope, scopeLabel, scopeValue } from "@/lib/progress/queries";
import { getViewer } from "@/lib/viewer";
import { scopeOptions } from "./_components/scope";
import { FamilyView } from "./_views/FamilyView";
import { StaffDashboardView } from "./_views/StaffDashboardView";
import { StudentHomeView } from "./_views/StudentHomeView";

export const metadata: Metadata = { title: "Progress" };
export const dynamic = "force-dynamic";

export default async function ProgressHome({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const viewer = await getViewer();
  const state = viewer.school.state;
  const today = todayKey(viewer.school.timezone);

  if (viewer.isStaff) {
    const classes = listClasses(viewer.schoolId);
    const scope = parseScope((await searchParams).scope, classes);
    const cohort = loadCohort(viewer.schoolId, scope, today);
    return (
      <StaffDashboardView
        scope={scopeValue(scope)}
        scopeLabel={scopeLabel(scope, classes, state)}
        scopeOptions={scopeOptions(classes, state)}
        cohort={cohort}
        today={today}
        yearLabels={Object.fromEntries([...new Set(cohort.naplan.rows.map((r) => r.yearLevel))].map((y) => [y, yearLabel(y, state)]))}
      />
    );
  }

  if (viewer.role === "student") {
    const me = viewer.students[0];
    if (!me) return <StudentHomeView snapshot={null} checkin={null} />;
    return (
      <StudentHomeView
        snapshot={learnerSnapshot(me, today, "student", state)}
        checkin={checkinForWeek(me.id, mondayOf(today))}
      />
    );
  }

  return <FamilyView learners={viewer.students.map((s) => learnerSnapshot(s, today, "family", state))} schoolName={viewer.school.shortName} />;
}
