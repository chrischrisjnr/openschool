import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { assessments, attendance, classes, mentorNotes, students, users, wellbeingCheckins } from "@/db/schema";
import type { NaplanLevel } from "@/db/schema";
import { yearLabel } from "@/lib/format";
import {
  ATTENDANCE_BANDS,
  attendanceBand,
  attendanceRate,
  latestNaplanYear,
  naplanDistribution,
  patGrowth,
  studentFlags,
  summariseGrowth,
  wellbeingStatus,
  weeklyMoodAverages,
  type AttendanceCounts,
  type Flag,
  type Growth,
  type GrowthSummary,
  type NaplanResult,
  type NaplanRow,
  type PatPoint,
  type WellbeingStatus,
} from "./analytics";
import { ATTENDANCE_THRESHOLD, PAT_SUBJECTS, WELLBEING_WEEKS, type PatSubject } from "./constants";
import { recentWeeks, startOfYear } from "./dates";

/* ------------------------------------------------------------------ */
/* Scope: whole school, a year level or a class                        */
/* ------------------------------------------------------------------ */

export type Scope = { type: "school" } | { type: "year"; year: number } | { type: "class"; classId: string };
export type ClassOption = { id: string; name: string; yearLevel: number };

export function listClasses(schoolId: string): ClassOption[] {
  return db
    .select({ id: classes.id, name: classes.name, yearLevel: classes.yearLevel })
    .from(classes)
    .where(eq(classes.schoolId, schoolId))
    .orderBy(asc(classes.yearLevel), asc(classes.name))
    .all();
}

/** "class:abc" / "year:3" / anything else → whole school. Unknown classes fall back to the whole school. */
export function parseScope(raw: string | undefined, options: ClassOption[]): Scope {
  if (raw?.startsWith("class:")) {
    const id = raw.slice(6);
    if (options.some((c) => c.id === id)) return { type: "class", classId: id };
  }
  if (raw?.startsWith("year:")) {
    const year = Number(raw.slice(5));
    if (options.some((c) => c.yearLevel === year)) return { type: "year", year };
  }
  return { type: "school" };
}

export const scopeValue = (s: Scope) => (s.type === "class" ? `class:${s.classId}` : s.type === "year" ? `year:${s.year}` : "school");

export function scopeLabel(s: Scope, options: ClassOption[], state?: string): string {
  if (s.type === "class") return `Class ${options.find((c) => c.id === s.classId)?.name ?? ""}`;
  if (s.type === "year") return yearLabel(s.year, state);
  return "Whole school";
}

/* ------------------------------------------------------------------ */
/* Cohort: every student in a scope, with growth, attendance and flags */
/* ------------------------------------------------------------------ */

export type CohortStudent = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  yearLevel: number;
  classId: string | null;
  className: string | null;
  attendanceRate: number | null;
  latest: Record<PatSubject, number | null>;
  growth: Record<PatSubject, Growth | null>;
  wellbeing: WellbeingStatus;
  flags: Flag[];
};

export type ClassGrowthRow = { classId: string | null; className: string; students: number } & Record<PatSubject, GrowthSummary>;

export type Cohort = {
  students: CohortStudent[];
  naplan: { year: number | null; rows: NaplanRow[] };
  patByClass: ClassGrowthRow[];
  patOverall: Record<PatSubject, GrowthSummary>;
  attendance: { rate: number | null; under: number; recorded: number; bands: { key: string; label: string; count: number }[] };
  wellbeing: { weeks: { week: string; average: number | null; count: number }[] };
};

type StudentRow = {
  id: string;
  firstName: string;
  lastName: string;
  preferredName: string | null;
  yearLevel: number;
  classId: string | null;
  className: string | null;
};

function studentsInScope(schoolId: string, scope: Scope): StudentRow[] {
  const where = [eq(students.schoolId, schoolId), eq(students.active, true)];
  if (scope.type === "class") where.push(eq(students.classId, scope.classId));
  if (scope.type === "year") where.push(eq(students.yearLevel, scope.year));
  return db
    .select({
      id: students.id,
      firstName: students.firstName,
      lastName: students.lastName,
      preferredName: students.preferredName,
      yearLevel: students.yearLevel,
      classId: students.classId,
      className: classes.name,
    })
    .from(students)
    .leftJoin(classes, eq(classes.id, students.classId))
    .where(and(...where))
    .orderBy(asc(students.yearLevel), asc(classes.name), asc(students.lastName), asc(students.firstName))
    .all();
}

/** Everything the analytics need for a set of students, in a handful of queries. */
function loadSignals(ids: string[], today: string) {
  const weeks = recentWeeks(today, WELLBEING_WEEKS);
  const results = ids.length
    ? db
        .select({
          studentId: assessments.studentId,
          kind: assessments.kind,
          subject: assessments.subject,
          takenOn: assessments.takenOn,
          yearLevel: assessments.yearLevel,
          score: assessments.score,
          level: assessments.level,
        })
        .from(assessments)
        .where(and(inArray(assessments.studentId, ids), inArray(assessments.kind, ["pat", "naplan"])))
        .all()
    : [];
  const attendanceRows = ids.length
    ? db
        .select({ studentId: attendance.studentId, status: attendance.status, n: sql<number>`count(*)` })
        .from(attendance)
        .where(and(inArray(attendance.studentId, ids), gte(attendance.date, startOfYear(today))))
        .groupBy(attendance.studentId, attendance.status)
        .all()
    : [];
  const checkins = ids.length
    ? db
        .select({ studentId: wellbeingCheckins.studentId, weekOf: wellbeingCheckins.weekOf, mood: wellbeingCheckins.mood })
        .from(wellbeingCheckins)
        .where(and(inArray(wellbeingCheckins.studentId, ids), gte(wellbeingCheckins.weekOf, weeks[0]!)))
        .all()
    : [];
  const followUps = ids.length
    ? db
        .select({ studentId: mentorNotes.studentId, followUpOn: mentorNotes.followUpOn })
        .from(mentorNotes)
        .where(and(inArray(mentorNotes.studentId, ids), eq(mentorNotes.resolved, false), isNotNull(mentorNotes.followUpOn)))
        .all()
    : [];

  const group = <T extends { studentId: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const r of rows) map.set(r.studentId, [...(map.get(r.studentId) ?? []), r]);
    return map;
  };
  return {
    weeks,
    pat: group(
      results
        .filter((r) => r.kind === "pat" && r.score !== null && (PAT_SUBJECTS as readonly string[]).includes(r.subject))
        .map((r) => ({ studentId: r.studentId, subject: r.subject as PatSubject, takenOn: r.takenOn, yearLevel: r.yearLevel, score: r.score! })),
    ),
    naplan: group(
      results
        .filter((r) => r.kind === "naplan" && r.level)
        .map((r) => ({ studentId: r.studentId, domain: r.subject, takenOn: r.takenOn, yearLevel: r.yearLevel, level: r.level as NaplanLevel })),
    ),
    attendance: group(attendanceRows),
    checkins: group(checkins),
    followUps: group(followUps),
  };
}

type Signals = ReturnType<typeof loadSignals>;

const emptyCounts = (): AttendanceCounts => ({ present: 0, late: 0, absent: 0, excused: 0 });

function countsFor(sig: Signals, id: string): AttendanceCounts {
  const c = emptyCounts();
  for (const r of sig.attendance.get(id) ?? []) c[r.status] += r.n;
  return c;
}

/** The student's most recent NAPLAN sitting, if it was in the last two years. */
function latestSitting(results: NaplanResult[], today: string): NaplanResult[] {
  const year = latestNaplanYear(results);
  if (year === null || Number(today.slice(0, 4)) - year > 2) return [];
  return results.filter((r) => r.takenOn.startsWith(String(year)));
}

function analyseStudent(s: StudentRow, sig: Signals, today: string): CohortStudent & { counts: AttendanceCounts } {
  const pat: PatPoint[] = sig.pat.get(s.id) ?? [];
  const growth = { Reading: patGrowth(pat, "Reading"), Maths: patGrowth(pat, "Maths") };
  const latest = { Reading: latestScore(pat, "Reading"), Maths: latestScore(pat, "Maths") };
  const counts = countsFor(sig, s.id);
  const rate = attendanceRate(counts);
  const wellbeing = wellbeingStatus(sig.checkins.get(s.id) ?? []);
  const flags = studentFlags(
    {
      attendance: { rate, daysMissed: counts.absent + counts.excused },
      growth: [growth.Reading, growth.Maths],
      latestNaplan: latestSitting(sig.naplan.get(s.id) ?? [], today),
      wellbeing,
      openFollowUps: (sig.followUps.get(s.id) ?? []).map((f) => f.followUpOn!),
    },
    today,
  );
  return {
    id: s.id,
    name: `${s.preferredName ?? s.firstName} ${s.lastName}`,
    firstName: s.preferredName ?? s.firstName,
    lastName: s.lastName,
    yearLevel: s.yearLevel,
    classId: s.classId,
    className: s.className,
    attendanceRate: rate,
    latest,
    growth,
    wellbeing,
    flags,
    counts,
  };
}

function latestScore(points: PatPoint[], subject: PatSubject): number | null {
  let best: PatPoint | null = null;
  for (const p of points) if (p.subject === subject && (!best || p.takenOn > best.takenOn)) best = p;
  return best?.score ?? null;
}

/** The whole cohort dashboard for a scope. One pass over ~a dozen queries' worth of rows. */
export function loadCohort(schoolId: string, scope: Scope, today: string): Cohort {
  const rows = studentsInScope(schoolId, scope);
  const sig = loadSignals(
    rows.map((r) => r.id),
    today,
  );
  const analysed = rows.map((r) => analyseStudent(r, sig, today));

  // NAPLAN: the latest year anyone in scope sat it.
  const allNaplan = [...sig.naplan.values()].flat();
  const naplanYear = latestNaplanYear(allNaplan);
  const naplanRows = naplanYear === null ? [] : naplanDistribution(allNaplan.filter((r) => r.takenOn.startsWith(String(naplanYear))));

  // PAT by class.
  const summarise = (list: typeof analysed) =>
    Object.fromEntries(
      PAT_SUBJECTS.map((subject) => [
        subject,
        summariseGrowth(
          list.map((s) => s.latest[subject]).filter((n): n is number => n !== null),
          list.map((s) => s.growth[subject]),
        ),
      ]),
    ) as Record<PatSubject, GrowthSummary>;
  const byClass = new Map<string, typeof analysed>();
  for (const s of analysed) byClass.set(s.classId ?? "", [...(byClass.get(s.classId ?? "") ?? []), s]);
  const patByClass: ClassGrowthRow[] = [...byClass.values()]
    .map((list) => ({ classId: list[0]!.classId, className: list[0]!.className ?? "No class", students: list.length, ...summarise(list) }))
    .filter((row) => row.Reading.tested + row.Maths.tested > 0);

  // Attendance across the scope: total days attended over total days recorded.
  const total = emptyCounts();
  for (const s of analysed) for (const k of Object.keys(total) as (keyof AttendanceCounts)[]) total[k] += s.counts[k];
  const withRate = analysed.filter((s) => s.attendanceRate !== null);
  const bands = ATTENDANCE_BANDS.map((b) => ({
    key: b.key,
    label: b.label,
    count: withRate.filter((s) => attendanceBand(s.attendanceRate!) === b.key).length,
  }));

  return {
    students: analysed.map(({ counts: _counts, ...s }) => s),
    naplan: { year: naplanYear, rows: naplanRows },
    patByClass,
    patOverall: summarise(analysed),
    attendance: {
      rate: attendanceRate(total),
      under: withRate.filter((s) => s.attendanceRate! < ATTENDANCE_THRESHOLD).length,
      recorded: withRate.length,
      bands,
    },
    wellbeing: { weeks: weeklyMoodAverages([...sig.checkins.values()].flat(), sig.weeks) },
  };
}

/* ------------------------------------------------------------------ */
/* One student in depth                                                */
/* ------------------------------------------------------------------ */

export type AssessmentRow = {
  id: string;
  kind: "naplan" | "pat" | "grade";
  subject: string;
  takenOn: string;
  yearLevel: number;
  score: number | null;
  level: string | null;
  period: string | null;
};

export function findStudent(schoolId: string, studentId: string): StudentRow | null {
  return (
    db
      .select({
        id: students.id,
        firstName: students.firstName,
        lastName: students.lastName,
        preferredName: students.preferredName,
        yearLevel: students.yearLevel,
        classId: students.classId,
        className: classes.name,
      })
      .from(students)
      .leftJoin(classes, eq(classes.id, students.classId))
      .where(and(eq(students.id, studentId), eq(students.schoolId, schoolId)))
      .get() ?? null
  );
}

export function assessmentsFor(studentId: string): AssessmentRow[] {
  return db
    .select({
      id: assessments.id,
      kind: assessments.kind,
      subject: assessments.subject,
      takenOn: assessments.takenOn,
      yearLevel: assessments.yearLevel,
      score: assessments.score,
      level: assessments.level,
      period: assessments.period,
    })
    .from(assessments)
    .where(eq(assessments.studentId, studentId))
    .orderBy(asc(assessments.takenOn), asc(assessments.subject))
    .all();
}

/** Growth, attendance, wellbeing and flags for one student (same rules as the cohort). */
export function analyseOne(student: StudentRow, today: string) {
  const sig = loadSignals([student.id], today);
  const { counts, ...rest } = analyseStudent(student, sig, today);
  return { ...rest, counts };
}

/** Attendance per school week (Monday key → days attended / recorded) since a date. */
export function weeklyAttendance(studentId: string, from: string) {
  const rows = db
    .select({ date: attendance.date, status: attendance.status })
    .from(attendance)
    .where(and(eq(attendance.studentId, studentId), gte(attendance.date, from)))
    .orderBy(asc(attendance.date))
    .all();
  return rows;
}

export function checkinsFor(studentId: string, limit = 26) {
  return db
    .select({ id: wellbeingCheckins.id, weekOf: wellbeingCheckins.weekOf, mood: wellbeingCheckins.mood, note: wellbeingCheckins.note })
    .from(wellbeingCheckins)
    .where(eq(wellbeingCheckins.studentId, studentId))
    .orderBy(desc(wellbeingCheckins.weekOf))
    .limit(limit)
    .all();
}

export function checkinForWeek(studentId: string, weekOf: string) {
  return (
    db
      .select({ mood: wellbeingCheckins.mood, note: wellbeingCheckins.note })
      .from(wellbeingCheckins)
      .where(and(eq(wellbeingCheckins.studentId, studentId), eq(wellbeingCheckins.weekOf, weekOf)))
      .get() ?? null
  );
}

export function notesFor(studentId: string) {
  return db
    .select({
      id: mentorNotes.id,
      category: mentorNotes.category,
      body: mentorNotes.body,
      followUpOn: mentorNotes.followUpOn,
      resolved: mentorNotes.resolved,
      createdAt: mentorNotes.createdAt,
      authorName: users.name,
    })
    .from(mentorNotes)
    .leftJoin(users, eq(users.id, mentorNotes.authorId))
    .where(eq(mentorNotes.studentId, studentId))
    .orderBy(asc(mentorNotes.resolved), desc(mentorNotes.createdAt))
    .all();
}

/** Open mentoring follow-ups due on or before `today`, across the school. */
export function followUpsDue(schoolId: string, today: string): number {
  const row = db
    .select({ n: sql<number>`count(*)` })
    .from(mentorNotes)
    .innerJoin(students, eq(students.id, mentorNotes.studentId))
    .where(
      and(
        eq(students.schoolId, schoolId),
        eq(students.active, true),
        eq(mentorNotes.resolved, false),
        isNotNull(mentorNotes.followUpOn),
        sql`${mentorNotes.followUpOn} <= ${today}`,
      ),
    )
    .get();
  return row?.n ?? 0;
}

/** Latest report grades: the most recent period's grade in each subject. */
export function latestGrades(rows: AssessmentRow[]): { period: string | null; grades: { subject: string; level: string }[] } {
  const grades = rows.filter((r) => r.kind === "grade" && r.level);
  const last = grades.reduce<AssessmentRow | null>((best, r) => (!best || r.takenOn > best.takenOn ? r : best), null);
  if (!last) return { period: null, grades: [] };
  const inPeriod = grades.filter((r) => (last.period ? r.period === last.period : r.takenOn === last.takenOn));
  return { period: last.period, grades: inPeriod.map((r) => ({ subject: r.subject, level: r.level! })) };
}
