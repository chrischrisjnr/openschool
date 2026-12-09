import { and, asc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { classes, students, type AssessmentKind } from "@/db/schema";
import { todayKey } from "@/lib/assemble/dates";
import { getCurrentUser } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { NAPLAN_DOMAINS, NAPLAN_YEARS, PAT_SUBJECTS, REPORT_SUBJECTS } from "@/lib/progress/constants";
import { IMPORT_KINDS, TEMPLATE_COLUMNS } from "@/lib/progress/importer";
import { getViewer } from "@/lib/viewer";

/**
 * A CSV template for importing results, pre-filled with the school's current
 * students (with their ids, so matching is exact). Staff only.
 */
export async function GET(req: NextRequest) {
  if (!(await getCurrentUser())) return new NextResponse("Please sign in.", { status: 401 });
  const viewer = await getViewer();
  if (!viewer.isStaff) return new NextResponse("Staff only.", { status: 403 });
  const raw = req.nextUrl.searchParams.get("kind") ?? "pat";
  if (!(raw in IMPORT_KINDS)) return new NextResponse("Unknown template.", { status: 400 });
  const kind = raw as AssessmentKind;

  const roster = db
    .select({ id: students.id, first: students.firstName, preferred: students.preferredName, last: students.lastName, yearLevel: students.yearLevel })
    .from(students)
    .leftJoin(classes, eq(classes.id, students.classId))
    .where(and(eq(students.schoolId, viewer.schoolId), eq(students.active, true)))
    .orderBy(asc(students.yearLevel), asc(classes.name), asc(students.lastName), asc(students.firstName))
    .all();

  const today = todayKey(viewer.school.timezone);
  const period = `${today.slice(0, 4)} Semester ${Number(today.slice(5, 7)) >= 7 ? 2 : 1}`;
  const name = (s: (typeof roster)[number]) => `${s.preferred ?? s.first} ${s.last}`;
  const year = (n: number) => (n === 0 ? "F" : String(n));

  const rows: string[][] = [];
  for (const s of roster) {
    if (kind === "pat" && s.yearLevel >= 1) {
      for (const subject of PAT_SUBJECTS) rows.push([s.id, name(s), year(s.yearLevel), subject, "", ""]);
    } else if (kind === "naplan" && (NAPLAN_YEARS as readonly number[]).includes(s.yearLevel)) {
      for (const domain of NAPLAN_DOMAINS) rows.push([s.id, name(s), year(s.yearLevel), domain, "", "", ""]);
    } else if (kind === "grade") {
      for (const subject of REPORT_SUBJECTS) rows.push([s.id, name(s), year(s.yearLevel), subject, period, "", ""]);
    }
  }

  return new NextResponse("\uFEFF" + toCsv([TEMPLATE_COLUMNS[kind], ...rows]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="progress-${kind}-template.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
