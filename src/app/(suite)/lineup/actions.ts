"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { newId } from "@/db/ids";
import {
  placementLinks,
  placementRequests,
  placementRounds,
  placementStudents,
  type PlacementStatus,
} from "@/db/schema";
import { zodToFormState, type FormState } from "@/lib/form";
import { requireLineupStaff, requireStaffRound } from "@/lib/lineup/access";
import { familyNote, getRound, roundStudents, solverInput, studentsInYear } from "@/lib/lineup/queries";
import { solve } from "@/lib/lineup/solver";
import {
  familyNoteSchema,
  roundSchema,
  ruleSchema,
  settingsSchema,
  studentInputSchema,
} from "@/lib/lineup/validation";
import { getViewer } from "@/lib/viewer";

const refresh = (roundId?: string) => {
  revalidatePath("/lineup", "layout");
  if (roundId) revalidatePath(`/lineup/${roundId}`, "layout");
  revalidatePath("/");
};

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : "");

/* ---------------- Rounds ---------------- */

export async function createRound(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireLineupStaff();
  const parsed = roundSchema.safeParse({
    name: str(formData.get("name")),
    fromYearLevel: str(formData.get("fromYearLevel")),
    classNames: str(formData.get("classNames")),
    friendsPerStudent: str(formData.get("friendsPerStudent")) || "3",
    studentsOpen: formData.get("studentsOpen") ?? "",
    familiesOpen: formData.get("familiesOpen") ?? "",
  });
  if (!parsed.success) return zodToFormState(parsed.error);
  const v = parsed.data;
  const kids = studentsInYear(viewer.schoolId, v.fromYearLevel);
  if (!kids.length) return { error: "There are no students in that year level yet.", fieldErrors: { fromYearLevel: "No students" } };

  const id = newId();
  db.transaction((tx) => {
    tx.insert(placementRounds)
      .values({
        id,
        schoolId: viewer.schoolId,
        name: v.name,
        fromYearLevel: v.fromYearLevel,
        classNames: v.classNames,
        friendsPerStudent: v.friendsPerStudent,
        studentsOpen: v.studentsOpen,
        familiesOpen: v.familiesOpen,
        createdBy: viewer.id,
      })
      .run();
    tx.insert(placementStudents)
      .values(kids.map((k) => ({ roundId: id, studentId: k.id })))
      .run();
  });
  refresh();
  redirect(`/lineup/${id}/students`);
}

export async function updateRound(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = settingsSchema.safeParse({
    roundId: str(formData.get("roundId")),
    name: str(formData.get("name")),
    classNames: str(formData.get("classNames")),
    friendsPerStudent: str(formData.get("friendsPerStudent")) || "0",
    studentsOpen: formData.get("studentsOpen") ?? "",
    familiesOpen: formData.get("familiesOpen") ?? "",
  });
  if (!parsed.success) return zodToFormState(parsed.error);
  const { round } = await requireStaffRound(parsed.data.roundId);
  const v = parsed.data;
  db.transaction((tx) => {
    tx.update(placementRounds)
      .set({
        name: v.name,
        classNames: v.classNames,
        friendsPerStudent: v.friendsPerStudent,
        studentsOpen: v.studentsOpen,
        familiesOpen: v.familiesOpen,
      })
      .where(eq(placementRounds.id, round.id))
      .run();
    // Fewer classes than before: anyone placed in a removed class goes back to "not placed".
    if (v.classNames.length < round.classNames.length) {
      const removed = Array.from({ length: round.classNames.length - v.classNames.length }, (_, i) => v.classNames.length + i);
      tx.update(placementStudents)
        .set({ placedClass: null, locked: false })
        .where(and(eq(placementStudents.roundId, round.id), inArray(placementStudents.placedClass, removed)))
        .run();
    }
  });
  refresh(round.id);
  return { ok: true, message: "Settings saved." };
}

export async function setRoundStatus(formData: FormData) {
  const { round } = await requireStaffRound(str(formData.get("roundId")));
  const status = str(formData.get("status")) as PlacementStatus;
  if (!["collecting", "arranging", "final"].includes(status)) return;
  db.update(placementRounds)
    .set({
      status,
      finalisedAt: status === "final" ? new Date() : null,
      // Leaving "collecting" closes nominations and family notes; going back reopens them.
      ...(status === "collecting"
        ? { studentsOpen: round.friendsPerStudent > 0, familiesOpen: true }
        : { studentsOpen: false, familiesOpen: false }),
    })
    .where(eq(placementRounds.id, round.id))
    .run();
  refresh(round.id);
}

export async function deleteRound(formData: FormData) {
  const { round } = await requireStaffRound(str(formData.get("roundId")));
  db.delete(placementRounds).where(eq(placementRounds.id, round.id)).run();
  refresh();
  redirect("/lineup");
}

/* ---------------- Teacher input ---------------- */

/** Saves one student's row from the teacher input table (auto-saved on change). */
export async function saveStudentInput(formData: FormData): Promise<FormState> {
  const parsed = studentInputSchema.safeParse({
    roundId: str(formData.get("roundId")),
    studentId: str(formData.get("studentId")),
    gender: str(formData.get("gender")),
    academic: str(formData.get("academic")),
    learningSupport: formData.get("learningSupport") ?? "",
    behaviour: formData.get("behaviour") ?? "",
    eal: formData.get("eal") ?? "",
    notes: str(formData.get("notes")),
  });
  if (!parsed.success) return zodToFormState(parsed.error);
  const { round } = await requireStaffRound(parsed.data.roundId);
  const { studentId, roundId: _r, ...values } = parsed.data;
  const res = db
    .update(placementStudents)
    .set({ ...values, gender: values.gender ?? null, academic: values.academic ?? null })
    .where(and(eq(placementStudents.roundId, round.id), eq(placementStudents.studentId, studentId)))
    .run();
  if (!res.changes) return { error: "That student isn't in this placement." };
  revalidatePath(`/lineup/${round.id}`, "layout");
  return { ok: true };
}

/* ---------------- Rules (keep together / apart) ---------------- */

export async function addRule(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = ruleSchema.safeParse({
    roundId: str(formData.get("roundId")),
    studentId: str(formData.get("studentId")),
    otherId: str(formData.get("otherId")),
    kind: str(formData.get("kind")),
    reason: str(formData.get("reason")),
  });
  if (!parsed.success) return zodToFormState(parsed.error);
  const { viewer, round } = await requireStaffRound(parsed.data.roundId);
  const v = parsed.data;
  const inRound = new Set(roundStudents(round.id).map((s) => s.id));
  if (!inRound.has(v.studentId) || !inRound.has(v.otherId)) return { error: "Both students must be in this placement." };

  // One rule per pair: replace any existing together/apart rule between them.
  const existing = db
    .select({ id: placementLinks.id, studentId: placementLinks.studentId, otherId: placementLinks.otherId })
    .from(placementLinks)
    .where(and(eq(placementLinks.roundId, round.id), inArray(placementLinks.kind, ["together", "apart"])))
    .all()
    .filter(
      (l) =>
        (l.studentId === v.studentId && l.otherId === v.otherId) || (l.studentId === v.otherId && l.otherId === v.studentId),
    );
  db.transaction((tx) => {
    if (existing.length) tx.delete(placementLinks).where(inArray(placementLinks.id, existing.map((e) => e.id))).run();
    tx.insert(placementLinks)
      .values({
        id: newId(),
        roundId: round.id,
        studentId: v.studentId,
        otherId: v.otherId,
        kind: v.kind,
        reason: v.reason,
        createdBy: viewer.id,
      })
      .run();
  });
  refresh(round.id);
  return { ok: true, message: v.kind === "apart" ? "They'll be kept apart." : "They'll be kept together." };
}

export async function removeRule(formData: FormData) {
  const { round } = await requireStaffRound(str(formData.get("roundId")));
  db.delete(placementLinks)
    .where(
      and(
        eq(placementLinks.id, str(formData.get("linkId"))),
        eq(placementLinks.roundId, round.id),
        inArray(placementLinks.kind, ["together", "apart"]),
      ),
    )
    .run();
  refresh(round.id);
}

export async function setRequestConsidered(formData: FormData) {
  const { round } = await requireStaffRound(str(formData.get("roundId")));
  db.update(placementRequests)
    .set({ considered: str(formData.get("considered")) === "true" })
    .where(and(eq(placementRequests.id, str(formData.get("requestId"))), eq(placementRequests.roundId, round.id)))
    .run();
  refresh(round.id);
}

/* ---------------- The board ---------------- */

/** Move one student to a class (index), or back to "not placed" (null). */
export async function moveStudent(roundId: string, studentId: string, classIndex: number | null): Promise<FormState> {
  const { round } = await requireStaffRound(roundId);
  if (round.status === "final") return { error: "This placement is final. Reopen it to make changes." };
  if (classIndex !== null && (!Number.isInteger(classIndex) || classIndex < 0 || classIndex >= round.classNames.length)) {
    return { error: "That class doesn't exist." };
  }
  db.update(placementStudents)
    .set({ placedClass: classIndex, ...(classIndex === null ? { locked: false } : {}) })
    .where(and(eq(placementStudents.roundId, round.id), eq(placementStudents.studentId, studentId)))
    .run();
  revalidatePath(`/lineup/${round.id}`, "layout");
  return { ok: true };
}

export async function setLocked(roundId: string, studentId: string, locked: boolean): Promise<FormState> {
  const { round } = await requireStaffRound(roundId);
  if (round.status === "final") return { error: "This placement is final. Reopen it to make changes." };
  db.update(placementStudents)
    .set({ locked })
    .where(and(eq(placementStudents.roundId, round.id), eq(placementStudents.studentId, studentId)))
    .run();
  revalidatePath(`/lineup/${round.id}`, "layout");
  return { ok: true };
}

/** Runs the solver for the whole round. Locked students stay put. */
export async function autoArrange(roundId: string): Promise<FormState> {
  const { round } = await requireStaffRound(roundId);
  if (round.status === "final") return { error: "This placement is final. Reopen it to make changes." };
  const input = solverInput(round);
  const { placement } = solve(input);
  db.transaction((tx) => {
    for (const [studentId, cls] of Object.entries(placement)) {
      tx.update(placementStudents)
        .set({ placedClass: cls })
        .where(and(eq(placementStudents.roundId, round.id), eq(placementStudents.studentId, studentId)))
        .run();
    }
    if (round.status === "collecting") {
      tx.update(placementRounds)
        .set({ status: "arranging", studentsOpen: false, familiesOpen: false })
        .where(eq(placementRounds.id, round.id))
        .run();
    }
  });
  refresh(round.id);
  return { ok: true, message: "Classes arranged." };
}

/* ---------------- Students: nominate friends ---------------- */

export async function saveNominations(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await getViewer();
  const me = viewer.role === "student" ? viewer.students[0] : undefined;
  const round = getRound(str(formData.get("roundId")));
  if (!me || !round || round.schoolId !== viewer.schoolId) return { error: "You can't choose friends for this one." };
  if (round.status !== "collecting" || !round.studentsOpen) return { error: "Friend choices have closed — thanks!" };

  const inRound = new Set(roundStudents(round.id).map((s) => s.id));
  if (!inRound.has(me.id)) return { error: "You can't choose friends for this one." };
  const picks = [...new Set(formData.getAll("friend").map(String))].filter((id) => id !== me.id && inRound.has(id));
  if (picks.length === 0) return { error: "Choose at least one friend." };
  if (picks.length > round.friendsPerStudent) return { error: `You can choose up to ${round.friendsPerStudent} friends.` };

  db.transaction((tx) => {
    tx.delete(placementLinks)
      .where(
        and(eq(placementLinks.roundId, round.id), eq(placementLinks.studentId, me.id), eq(placementLinks.kind, "friend")),
      )
      .run();
    tx.insert(placementLinks)
      .values(
        picks.map((otherId, i) => ({
          id: newId(),
          roundId: round.id,
          studentId: me.id,
          otherId,
          kind: "friend" as const,
          rank: i + 1,
          createdBy: viewer.id,
        })),
      )
      .run();
  });
  refresh(round.id);
  return { ok: true, message: "Saved! Your teachers will do their best." };
}

/* ---------------- Families: a private note ---------------- */

export async function saveFamilyNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = familyNoteSchema.safeParse({
    roundId: str(formData.get("roundId")),
    studentId: str(formData.get("studentId")),
    body: str(formData.get("body")),
  });
  if (!parsed.success) return zodToFormState(parsed.error);
  const viewer = await getViewer();
  const v = parsed.data;
  const child = viewer.role === "parent" ? viewer.students.find((s) => s.id === v.studentId) : undefined;
  const round = getRound(v.roundId);
  if (!child || !round || round.schoolId !== viewer.schoolId) return { error: "You can't send a note for this child." };
  if (round.status !== "collecting" || !round.familiesOpen) return { error: "Notes for this placement have closed." };
  if (!roundStudents(round.id).some((s) => s.id === child.id)) return { error: "You can't send a note for this child." };

  const existing = familyNote(round.id, child.id, viewer.id);
  if (existing) {
    db.update(placementRequests)
      .set({ body: v.body, considered: false })
      .where(eq(placementRequests.id, existing.id))
      .run();
  } else {
    db.insert(placementRequests)
      .values({ id: newId(), roundId: round.id, studentId: child.id, userId: viewer.id, body: v.body })
      .run();
  }
  refresh(round.id);
  return { ok: true, message: "Thanks — only school staff can read this." };
}
