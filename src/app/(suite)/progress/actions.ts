"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { newId } from "@/db/ids";
import { assessments, mentorNotes, students, wellbeingCheckins } from "@/db/schema";
import { parseCsvObjects } from "@/lib/csv";
import { zodToFormState, type FormState } from "@/lib/form";
import { pluralise } from "@/lib/format";
import { requireProgressStaff } from "@/lib/progress/access";
import { NOTE_CATEGORY_KEYS } from "@/lib/progress/constants";
import { daysBetween, isDayKey, mondayOf } from "@/lib/progress/dates";
import { assessmentKey, checkImport, IMPORT_KINDS, type ImportPreview } from "@/lib/progress/importer";
import { findStudent } from "@/lib/progress/queries";
import { todayKey } from "@/lib/assemble/dates";
import { getViewer } from "@/lib/viewer";

const refresh = () => {
  revalidatePath("/progress", "layout");
  revalidatePath("/");
};

/* ---------------- Students: weekly wellbeing check-in ---------------- */

const checkinSchema = z.object({
  mood: z.coerce.number({ error: "Choose how your week is going." }).int().min(1, "Choose how your week is going.").max(5),
  note: z.string().trim().max(500, "Keep your note under 500 characters.").optional(),
});

export async function saveCheckin(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await getViewer();
  const me = viewer.role === "student" ? viewer.students[0] : undefined;
  if (!me) return { error: "Only students can do a wellbeing check-in." };
  const parsed = checkinSchema.safeParse({ mood: formData.get("mood") ?? "", note: formData.get("note") || undefined });
  if (!parsed.success) return zodToFormState(parsed.error);

  const weekOf = mondayOf(todayKey(viewer.school.timezone));
  const values = { mood: parsed.data.mood, note: parsed.data.note || null, recordedBy: viewer.id };
  db.insert(wellbeingCheckins)
    .values({ id: newId(), studentId: me.id, weekOf, ...values })
    .onConflictDoUpdate({ target: [wellbeingCheckins.studentId, wellbeingCheckins.weekOf], set: { ...values, createdAt: new Date() } })
    .run();
  refresh();
  return { ok: true, message: "Thanks for checking in! You can change it any time this week." };
}

/* ---------------- Staff: mentoring notes ---------------- */

const noteSchema = z.object({
  studentId: z.string().min(1),
  category: z.enum(NOTE_CATEGORY_KEYS as [string, ...string[]], { error: "Choose a category." }),
  body: z.string().trim().min(1, "Write a short note.").max(2000, "Keep the note under 2,000 characters."),
  followUpOn: z
    .string()
    .optional()
    .refine((v) => !v || isDayKey(v), "Choose a valid date."),
});

export async function addMentorNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireProgressStaff();
  const parsed = noteSchema.safeParse({
    studentId: formData.get("studentId") ?? "",
    category: formData.get("category") ?? "",
    body: formData.get("body") ?? "",
    followUpOn: formData.get("followUpOn") || undefined,
  });
  if (!parsed.success) return zodToFormState(parsed.error);
  const v = parsed.data;
  if (!findStudent(viewer.schoolId, v.studentId)) return { error: "We couldn't find that student." };
  const today = todayKey(viewer.school.timezone);
  if (v.followUpOn && (v.followUpOn < today || daysBetween(today, v.followUpOn) > 366)) {
    return { error: "Choose a follow-up date in the next year.", fieldErrors: { followUpOn: "Choose a date in the next year" } };
  }
  db.insert(mentorNotes)
    .values({
      id: newId(),
      studentId: v.studentId,
      authorId: viewer.id,
      category: v.category as (typeof NOTE_CATEGORY_KEYS)[number],
      body: v.body,
      followUpOn: v.followUpOn ?? null,
    })
    .run();
  refresh();
  return { ok: true, message: "Note saved." };
}

export async function setMentorNoteResolved(formData: FormData): Promise<void> {
  const viewer = await requireProgressStaff();
  const noteId = String(formData.get("noteId") ?? "");
  const resolved = formData.get("resolved") === "true";
  // Only notes about students at the staff member's own school.
  const note = db
    .select({ id: mentorNotes.id })
    .from(mentorNotes)
    .innerJoin(students, eq(students.id, mentorNotes.studentId))
    .where(and(eq(mentorNotes.id, noteId), eq(students.schoolId, viewer.schoolId)))
    .get();
  if (!note) return;
  db.update(mentorNotes).set({ resolved }).where(eq(mentorNotes.id, note.id)).run();
  refresh();
}

/* ---------------- Staff: importing results ---------------- */

export type ImportState = {
  error?: string;
  preview?: ImportPreview;
  kind?: keyof typeof IMPORT_KINDS;
  /** The checked file, sent back with "Save" so we import exactly what was previewed. */
  csv?: string;
  fileName?: string;
  saved?: { added: number; updated: number; skipped: number };
} | null;

const MAX_BYTES = 1_000_000;
const kindSchema = z.enum(Object.keys(IMPORT_KINDS) as [keyof typeof IMPORT_KINDS, ...(keyof typeof IMPORT_KINDS)[]], {
  error: "Choose what you're importing.",
});

function roster(schoolId: string) {
  return db
    .select({ id: students.id, firstName: students.firstName, lastName: students.lastName, preferredName: students.preferredName, yearLevel: students.yearLevel })
    .from(students)
    .where(and(eq(students.schoolId, schoolId), eq(students.active, true)))
    .all();
}

function existingKeys(schoolId: string, kind: keyof typeof IMPORT_KINDS): Set<string> {
  const rows = db
    .select({ studentId: assessments.studentId, kind: assessments.kind, subject: assessments.subject, takenOn: assessments.takenOn, period: assessments.period })
    .from(assessments)
    .where(and(eq(assessments.schoolId, schoolId), eq(assessments.kind, kind)))
    .all();
  return new Set(rows.map(assessmentKey));
}

function check(schoolId: string, kind: keyof typeof IMPORT_KINDS, csv: string, today: string): ImportPreview {
  return checkImport({ kind, rows: parseCsvObjects(csv), roster: roster(schoolId), existing: existingKeys(schoolId, kind), today });
}

/** Step 1: read the file and show what would be saved, and every problem. Saves nothing. */
export async function previewImport(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const viewer = await requireProgressStaff();
  const kind = kindSchema.safeParse(formData.get("kind"));
  if (!kind.success) return { error: "Choose what you're importing." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file to upload.", kind: kind.data };
  if (file.size > MAX_BYTES) return { error: "That file is over 1 MB. Please split it into smaller files.", kind: kind.data };
  if (!/\.csv$/i.test(file.name) && !file.type.includes("csv") && file.type !== "text/plain") {
    return { error: "Please upload a .csv file. In Excel or Google Sheets, choose File → Download → CSV.", kind: kind.data };
  }
  const csv = await file.text();
  const preview = check(viewer.schoolId, kind.data, csv, todayKey(viewer.school.timezone));
  return { preview, kind: kind.data, csv, fileName: file.name };
}

/**
 * Step 2: re-check the same file (the roster may have changed) and save it in
 * one transaction. If any row has a problem, nothing is saved unless the
 * person ticked "skip the rows with problems".
 */
export async function commitImport(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const viewer = await requireProgressStaff();
  const kind = kindSchema.safeParse(formData.get("kind"));
  const csv = String(formData.get("csv") ?? "");
  if (!kind.success || !csv) return { error: "Something went wrong — please upload the file again." };
  if (csv.length > MAX_BYTES) return { error: "That file is over 1 MB. Please split it into smaller files." };
  const skipProblems = formData.get("skipProblems") === "on";
  const preview = check(viewer.schoolId, kind.data, csv, todayKey(viewer.school.timezone));
  const fileName = String(formData.get("fileName") ?? "");

  if (preview.fileError) return { preview, kind: kind.data, csv, fileName };
  if (preview.issues.length && !skipProblems) {
    return { error: `${pluralise(preview.issues.length, "row")} still need fixing. Nothing has been saved.`, preview, kind: kind.data, csv, fileName };
  }
  if (!preview.rows.length) return { error: "There are no results to save in that file.", preview, kind: kind.data, csv, fileName };

  const ids = [...new Set(preview.rows.map((r) => r.studentId))];
  db.transaction((tx) => {
    // Replace any matching result (same student, test, subject and date/period) rather than duplicating it.
    const existing = tx
      .select({ id: assessments.id, studentId: assessments.studentId, kind: assessments.kind, subject: assessments.subject, takenOn: assessments.takenOn, period: assessments.period })
      .from(assessments)
      .where(and(eq(assessments.schoolId, viewer.schoolId), eq(assessments.kind, kind.data), inArray(assessments.studentId, ids)))
      .all();
    const byKey = new Map(existing.map((e) => [assessmentKey(e), e.id]));
    for (const r of preview.rows) {
      const values = { subject: r.subject, takenOn: r.takenOn, yearLevel: r.yearLevel, score: r.score, level: r.level, period: r.period, source: "import" as const };
      const id = byKey.get(assessmentKey(r));
      if (id) tx.update(assessments).set(values).where(eq(assessments.id, id)).run();
      else tx.insert(assessments).values({ id: newId(), schoolId: viewer.schoolId, studentId: r.studentId, kind: r.kind, ...values }).run();
    }
  });
  refresh();
  const updated = preview.rows.filter((r) => r.action === "update").length;
  return { saved: { added: preview.rows.length - updated, updated, skipped: preview.issues.length }, kind: kind.data };
}
