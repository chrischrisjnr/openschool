import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  classes,
  placementLinks,
  placementRequests,
  placementRounds,
  placementStudents,
  students,
  users,
  type PlacementStatus,
} from "@/db/schema";
import type { Academic, Gender, SolverInput, SolverStudent } from "./solver";

export type Round = typeof placementRounds.$inferSelect;

/** Display name used throughout Gather: preferred first name + surname. */
const fullName = (s: { firstName: string; preferredName: string | null; lastName: string }) =>
  `${s.preferredName ?? s.firstName} ${s.lastName}`;

export function getRound(id: string): Round | undefined {
  return db.select().from(placementRounds).where(eq(placementRounds.id, id)).get();
}

export type RoundListItem = Round & {
  studentCount: number;
  withInput: number;
  nominated: number;
  newRequests: number;
};

/** All rounds at a school with the counts shown on the Gather home page. */
export function listRounds(schoolId: string): RoundListItem[] {
  const rounds = db
    .select()
    .from(placementRounds)
    .where(eq(placementRounds.schoolId, schoolId))
    .orderBy(sql`${placementRounds.createdAt} desc`)
    .all();
  if (!rounds.length) return [];
  const ids = rounds.map((r) => r.id);
  const studentCounts = db
    .select({
      roundId: placementStudents.roundId,
      total: sql<number>`count(*)`,
      withInput: sql<number>`sum(case when ${placementStudents.academic} is not null then 1 else 0 end)`,
    })
    .from(placementStudents)
    .where(inArray(placementStudents.roundId, ids))
    .groupBy(placementStudents.roundId)
    .all();
  const nominated = db
    .select({ roundId: placementLinks.roundId, n: sql<number>`count(distinct ${placementLinks.studentId})` })
    .from(placementLinks)
    .where(and(inArray(placementLinks.roundId, ids), eq(placementLinks.kind, "friend")))
    .groupBy(placementLinks.roundId)
    .all();
  const requests = db
    .select({ roundId: placementRequests.roundId, n: sql<number>`count(*)` })
    .from(placementRequests)
    .where(and(inArray(placementRequests.roundId, ids), eq(placementRequests.considered, false)))
    .groupBy(placementRequests.roundId)
    .all();
  return rounds.map((r) => {
    const c = studentCounts.find((x) => x.roundId === r.id);
    return {
      ...r,
      studentCount: c?.total ?? 0,
      withInput: c?.withInput ?? 0,
      nominated: nominated.find((x) => x.roundId === r.id)?.n ?? 0,
      newRequests: requests.find((x) => x.roundId === r.id)?.n ?? 0,
    };
  });
}

export type RoundStudent = {
  id: string;
  name: string;
  firstName: string;
  currentClass: string | null;
  gender: Gender | null;
  academic: Academic | null;
  learningSupport: boolean;
  behaviour: boolean;
  eal: boolean;
  notes: string | null;
  placedClass: number | null;
  locked: boolean;
};

/** Every student in a round, alphabetical by surname. */
export function roundStudents(roundId: string): RoundStudent[] {
  return db
    .select({
      id: students.id,
      firstName: students.firstName,
      preferredName: students.preferredName,
      lastName: students.lastName,
      currentClass: classes.name,
      gender: placementStudents.gender,
      academic: placementStudents.academic,
      learningSupport: placementStudents.learningSupport,
      behaviour: placementStudents.behaviour,
      eal: placementStudents.eal,
      notes: placementStudents.notes,
      placedClass: placementStudents.placedClass,
      locked: placementStudents.locked,
    })
    .from(placementStudents)
    .innerJoin(students, eq(students.id, placementStudents.studentId))
    .leftJoin(classes, eq(classes.id, students.classId))
    .where(eq(placementStudents.roundId, roundId))
    .orderBy(asc(students.lastName), asc(students.firstName))
    .all()
    .map((s) => ({
      id: s.id,
      name: fullName(s),
      firstName: s.preferredName ?? s.firstName,
      currentClass: s.currentClass,
      gender: s.gender ?? null,
      academic: (s.academic as Academic | null) ?? null,
      learningSupport: s.learningSupport,
      behaviour: s.behaviour,
      eal: s.eal,
      notes: s.notes,
      placedClass: s.placedClass,
      locked: s.locked,
    }));
}

export type RoundLink = {
  id: string;
  studentId: string;
  otherId: string;
  kind: "friend" | "together" | "apart";
  rank: number;
  reason: string | null;
};

export function roundLinks(roundId: string): RoundLink[] {
  return db
    .select({
      id: placementLinks.id,
      studentId: placementLinks.studentId,
      otherId: placementLinks.otherId,
      kind: placementLinks.kind,
      rank: placementLinks.rank,
      reason: placementLinks.reason,
    })
    .from(placementLinks)
    .where(eq(placementLinks.roundId, roundId))
    .orderBy(asc(placementLinks.rank))
    .all();
}

export type RoundRequest = {
  id: string;
  studentId: string;
  from: string | null;
  body: string;
  considered: boolean;
  createdAt: Date;
};

export function roundRequests(roundId: string): RoundRequest[] {
  return db
    .select({
      id: placementRequests.id,
      studentId: placementRequests.studentId,
      from: users.name,
      body: placementRequests.body,
      considered: placementRequests.considered,
      createdAt: placementRequests.createdAt,
    })
    .from(placementRequests)
    .leftJoin(users, eq(users.id, placementRequests.userId))
    .where(eq(placementRequests.roundId, roundId))
    .orderBy(asc(placementRequests.considered), sql`${placementRequests.createdAt} desc`)
    .all();
}

/** Builds the solver's input from what's stored for a round. */
export function solverInput(round: Round, list = roundStudents(round.id), links = roundLinks(round.id)): SolverInput {
  const k = round.classNames.length;
  const solverStudents: SolverStudent[] = list.map((s) => ({
    id: s.id,
    gender: s.gender,
    academic: s.academic,
    learningSupport: s.learningSupport,
    behaviour: s.behaviour,
    eal: s.eal,
    placed: s.placedClass !== null && s.placedClass < k ? s.placedClass : null,
    locked: s.locked,
  }));
  const friends: Record<string, string[]> = {};
  for (const l of links.filter((l) => l.kind === "friend").sort((a, b) => a.rank - b.rank)) {
    (friends[l.studentId] ??= []).push(l.otherId);
  }
  const pairs = (kind: "together" | "apart") =>
    links.filter((l) => l.kind === kind).map((l) => [l.studentId, l.otherId] as [string, string]);
  return { classCount: k, students: solverStudents, friends, together: pairs("together"), apart: pairs("apart") };
}

/** Is this student in a round that's currently taking friend nominations? */
export function openRoundsForStudent(studentId: string): Round[] {
  return db
    .select({ round: placementRounds })
    .from(placementRounds)
    .innerJoin(placementStudents, eq(placementStudents.roundId, placementRounds.id))
    .where(
      and(
        eq(placementStudents.studentId, studentId),
        eq(placementRounds.status, "collecting" satisfies PlacementStatus),
        eq(placementRounds.studentsOpen, true),
      ),
    )
    .all()
    .map((r) => r.round)
    .filter((r) => r.friendsPerStudent > 0);
}

/** Open rounds (taking family notes) that include any of these children. */
export function openRoundsForChildren(studentIds: string[]): { round: Round; studentId: string }[] {
  if (!studentIds.length) return [];
  return db
    .select({ round: placementRounds, studentId: placementStudents.studentId })
    .from(placementRounds)
    .innerJoin(placementStudents, eq(placementStudents.roundId, placementRounds.id))
    .where(
      and(
        inArray(placementStudents.studentId, studentIds),
        eq(placementRounds.status, "collecting" satisfies PlacementStatus),
        eq(placementRounds.familiesOpen, true),
      ),
    )
    .all();
}

/** A family's existing note for a child in a round (one per parent per child). */
export function familyNote(roundId: string, studentId: string, userId: string) {
  return db
    .select()
    .from(placementRequests)
    .where(
      and(
        eq(placementRequests.roundId, roundId),
        eq(placementRequests.studentId, studentId),
        eq(placementRequests.userId, userId),
      ),
    )
    .get();
}

/** Classmates a student may nominate: everyone else in the round. */
export function nominationChoices(roundId: string, studentId: string) {
  const list = roundStudents(roundId).filter((s) => s.id !== studentId);
  const mine = db
    .select({ otherId: placementLinks.otherId })
    .from(placementLinks)
    .where(
      and(
        eq(placementLinks.roundId, roundId),
        eq(placementLinks.studentId, studentId),
        eq(placementLinks.kind, "friend"),
      ),
    )
    .orderBy(asc(placementLinks.rank))
    .all()
    .map((l) => l.otherId);
  return {
    classmates: list.map((s) => ({ id: s.id, name: s.name, currentClass: s.currentClass })),
    chosen: mine,
  };
}

/** Students eligible for a new round: active students currently in that year level. */
export function studentsInYear(schoolId: string, yearLevel: number) {
  return db
    .select({ id: students.id })
    .from(students)
    .where(and(eq(students.schoolId, schoolId), eq(students.yearLevel, yearLevel), eq(students.active, true)))
    .all();
}

/** Year levels that currently have students, for the "new round" form. */
export function yearLevelsWithStudents(schoolId: string): { yearLevel: number; count: number; classCount: number }[] {
  return db
    .select({
      yearLevel: students.yearLevel,
      count: sql<number>`count(*)`,
      classCount: sql<number>`count(distinct ${students.classId})`,
    })
    .from(students)
    .where(and(eq(students.schoolId, schoolId), eq(students.active, true)))
    .groupBy(students.yearLevel)
    .orderBy(asc(students.yearLevel))
    .all();
}
