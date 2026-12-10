import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { ACADEMIC_LABELS, GENDER_LABELS } from "@/lib/gather/labels";
import { getRound, roundLinks, roundStudents } from "@/lib/gather/queries";

export const dynamic = "force-dynamic";

/**
 * Staff-only CSV of the class lists: one row per student, sorted by new class.
 * Staff notes and family notes are deliberately left out so the file is safe
 * to share with next year's teachers or import into the school's admin system.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) return new NextResponse("Not allowed", { status: 403 });
  const round = getRound(id);
  if (!round || round.schoolId !== user.schoolId) return new NextResponse("Not found", { status: 404 });

  const students = roundStudents(round.id);
  const placedIn = new Map(students.map((s) => [s.id, s.placedClass]));
  const name = new Map(students.map((s) => [s.id, s.name]));
  const friends = roundLinks(round.id).filter((l) => l.kind === "friend");
  const sorted = [...students].sort(
    (a, b) => (a.placedClass ?? 99) - (b.placedClass ?? 99) || a.name.localeCompare(b.name),
  );
  const rows: unknown[][] = [
    ["New class", "Student", "Current class", "Gender", "Learning", "Learning support", "Behaviour support", "EAL", "Friends in new class"],
    ...sorted.map((s) => [
      s.placedClass !== null ? (round.classNames[s.placedClass] ?? "") : "Not placed",
      s.name,
      s.currentClass ?? "",
      s.gender ? GENDER_LABELS[s.gender] : "",
      s.academic ? ACADEMIC_LABELS[s.academic] : "",
      s.learningSupport ? "yes" : "",
      s.behaviour ? "yes" : "",
      s.eal ? "yes" : "",
      friends
        .filter((f) => f.studentId === s.id && s.placedClass !== null && placedIn.get(f.otherId) === s.placedClass)
        .map((f) => name.get(f.otherId))
        .join("; "),
    ]),
  ];
  const slug = round.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return new NextResponse(`﻿${toCsv(rows)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug || "class-lists"}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
