import "server-only";
import { notFound, redirect } from "next/navigation";
import { getViewer, type Viewer } from "@/lib/viewer";
import { findStudent } from "./queries";

/**
 * Permission checks for Progress. Use them at the top of every page *and*
 * every server action — never trust an id from a form or URL.
 *
 * - Staff (admin + staff) see every student at their school.
 * - Parents see only their own children, and only family-appropriate views.
 * - Students see only themselves.
 * - Mentoring notes, wellbeing notes and "check in on" flags are staff only.
 */

export async function requireProgressStaff(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer.isStaff) redirect("/progress");
  return viewer;
}

/** A student at the staff member's school, or 404. */
export async function requireStaffStudent(studentId: string) {
  const viewer = await requireProgressStaff();
  const student = findStudent(viewer.schoolId, studentId);
  if (!student) notFound();
  return { viewer, student };
}
