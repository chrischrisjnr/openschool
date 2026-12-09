import "server-only";
import { todayKey } from "@/lib/assemble/dates";
import type { HomeSummary, SummaryProvider } from "@/lib/summary";
import { listWords } from "./analytics";
import { mondayOf } from "./dates";
import { analyseOne, checkinForWeek, loadCohort } from "./queries";
import { growthHighlight } from "./words";

/**
 * Home-page card for Progress.
 * - Staff: how many students to check in on, and mentoring follow-ups due.
 * - Families: a growth highlight per child, in plain words (never flags).
 * - Students: whether this week's wellbeing check-in is done.
 */
export const progressSummary: SummaryProvider = (viewer): HomeSummary => {
  const today = todayKey(viewer.school.timezone);

  if (viewer.isStaff) {
    const cohort = loadCohort(viewer.schoolId, { type: "school" }, today);
    const flagged = cohort.students.filter((s) => s.flags.length).length;
    const followUps = cohort.students.reduce((n, s) => n + s.flags.filter((f) => f.kind === "followup").length, 0);
    return {
      highlights: [
        ...(flagged ? [{ label: flagged === 1 ? "student to check in on" : "students to check in on", count: flagged, tone: "attention" as const }] : []),
        ...(followUps ? [{ label: followUps === 1 ? "follow-up due" : "follow-ups due", count: followUps, tone: "danger" as const }] : []),
      ],
      text: cohort.attendance.rate === null ? undefined : `Attendance this year: ${cohort.attendance.rate}%`,
    };
  }

  if (viewer.role === "student") {
    const me = viewer.students[0];
    if (!me) return { highlights: [] };
    const done = checkinForWeek(me.id, mondayOf(today)) !== null;
    return done
      ? { highlights: [], text: "Thanks for checking in this week!" }
      : { highlights: [{ label: "wellbeing check-in to do", count: 1, tone: "accent" }], text: "How’s your week going? Tap to check in." };
  }

  // Families: each child's best recent growth, if any.
  const lines: string[] = [];
  for (const child of viewer.students) {
    const { growth } = analyseOne(
      {
        id: child.id,
        firstName: child.firstName,
        lastName: child.lastName,
        preferredName: child.preferredName,
        yearLevel: child.yearLevel,
        classId: child.classId,
        className: child.className,
      },
      today,
    );
    const best = [growth.Reading, growth.Maths]
      .filter((g) => g !== null && g.growth > 0 && g.band !== null)
      .sort((a, b) => b!.growth / Math.max(1, b!.expected) - a!.growth / Math.max(1, a!.expected))[0];
    if (best) lines.push(growthHighlight(child.preferredName ?? child.firstName, best));
  }
  return { highlights: [], text: lines.length ? `${listWords(lines)} 🎉` : "Report grades, growth and attendance for your children." };
};
