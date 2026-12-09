import type { Metadata } from "next";
import { todayKey } from "@/lib/assemble/dates";
import { formatDate, yearLabel } from "@/lib/format";
import { requireStaffStudent } from "@/lib/progress/access";
import { naplanDomainOrder } from "@/lib/progress/analytics";
import { NAPLAN_LEVEL_LABELS, REPORT_SUBJECTS, WELLBEING_WEEKS } from "@/lib/progress/constants";
import { formatDayMonth, mondayOf, recentWeeks, startOfYear } from "@/lib/progress/dates";
import { analyseOne, assessmentsFor, checkinsFor, notesFor, weeklyAttendance } from "@/lib/progress/queries";
import { patHistory } from "@/lib/progress/series";
import type { NaplanLevel } from "@/db/schema";
import { ProfileView } from "./ProfileView";

export const metadata: Metadata = { title: "Student · Progress" };
export const dynamic = "force-dynamic";

/** Weeks of attendance shown in the small chart. */
const ATTENDANCE_WEEKS = 10;

export default async function StudentProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { viewer, student } = await requireStaffStudent(id);
  const state = viewer.school.state;
  const tz = viewer.school.timezone;
  const today = todayKey(tz);
  const analysed = analyseOne(student, today);
  const rows = assessmentsFor(student.id);

  // NAPLAN: one column per sitting (year), one row per domain.
  const naplan = rows.filter((r) => r.kind === "naplan" && r.level);
  const sittings = [...new Map(naplan.map((r) => [r.takenOn.slice(0, 4), r.yearLevel])).entries()].sort(([a], [b]) => a.localeCompare(b));
  const domains = [...new Set(naplan.map((r) => r.subject))].sort((a, b) => naplanDomainOrder(a) - naplanDomainOrder(b));

  // Report grades: one column per period, one row per subject.
  const grades = rows.filter((r) => r.kind === "grade" && r.level);
  const periods = [...new Map(grades.map((r) => [r.period ?? r.takenOn, r.takenOn])).entries()].sort(([, a], [, b]) => a.localeCompare(b)).map(([p]) => p);
  const subjects = [...new Set(grades.map((r) => r.subject))].sort((a, b) => {
    const order = (s: string) => ((REPORT_SUBJECTS as readonly string[]).indexOf(s) + 1 || 99);
    return order(a) - order(b);
  });

  // Attendance by school week, for the last few weeks with any records.
  const days = weeklyAttendance(student.id, startOfYear(today));
  const byWeek = new Map<string, { attended: number; total: number }>();
  for (const d of days) {
    const week = mondayOf(d.date);
    const w = byWeek.get(week) ?? { attended: 0, total: 0 };
    w.total++;
    if (d.status === "present" || d.status === "late") w.attended++;
    byWeek.set(week, w);
  }
  const attendanceWeeks = [...byWeek.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-ATTENDANCE_WEEKS);

  // Wellbeing: the recent weeks (gaps where there was no check-in), plus the notes students wrote.
  const checkins = checkinsFor(student.id, 52);
  const moodByWeek = new Map(checkins.map((c) => [c.weekOf, c.mood]));
  // Up to twelve weeks, starting from the first week with a check-in (skips the holidays).
  const span = recentWeeks(today, WELLBEING_WEEKS + 4);
  const first = span.findIndex((w) => moodByWeek.has(w));
  const weeks = first === -1 ? span : span.slice(first);

  return (
    <ProfileView
      student={{
        id: student.id,
        name: analysed.name,
        detail: [yearLabel(student.yearLevel, state), student.className && `Class ${student.className}`].filter(Boolean).join(" · "),
      }}
      flags={analysed.flags}
      growth={[analysed.growth.Reading, analysed.growth.Maths].filter((g) => g !== null)}
      pat={patHistory(rows.filter((r) => r.kind === "pat"), state)}
      naplan={{
        sittings: sittings.map(([year, level]) => ({ year, label: `${year} · ${yearLabel(level, state)}` })),
        rows: domains.map((domain) => ({
          domain,
          levels: sittings.map(([year]) => {
            const r = naplan.find((n) => n.subject === domain && n.takenOn.startsWith(year));
            return r ? { level: r.level as NaplanLevel, label: NAPLAN_LEVEL_LABELS[r.level as NaplanLevel] ?? r.level!, score: r.score } : null;
          }),
        })),
      }}
      grades={{
        periods,
        rows: subjects.map((subject) => ({
          subject,
          grades: periods.map((p) => grades.find((g) => g.subject === subject && (g.period ?? g.takenOn) === p)?.level ?? null),
        })),
      }}
      attendance={{
        rate: analysed.attendanceRate,
        counts: analysed.counts,
        since: formatDate(`${startOfYear(today)}T12:00:00Z`),
        weeks: attendanceWeeks.map(([week, w]) => ({
          key: week,
          label: formatDayMonth(week),
          detail: `Week of ${formatDayMonth(week)} · ${w.attended} of ${w.total} days`,
          value: Math.round((w.attended / w.total) * 100),
        })),
      }}
      wellbeing={{
        weeks: weeks.map((w) => ({ week: w, label: formatDayMonth(w), mood: moodByWeek.get(w) ?? null })),
        notes: checkins.filter((c) => c.note).slice(0, 8).map((c) => ({ id: c.id, week: `Week of ${formatDayMonth(c.weekOf)}`, mood: c.mood, note: c.note! })),
        since: formatDayMonth(weeks[0]!),
      }}
      notes={notesFor(student.id).map((n) => ({
        id: n.id,
        category: n.category,
        body: n.body,
        followUpOn: n.followUpOn,
        resolved: n.resolved,
        createdAt: n.createdAt.toISOString(),
        authorName: n.authorName,
      }))}
      today={today}
    />
  );
}
