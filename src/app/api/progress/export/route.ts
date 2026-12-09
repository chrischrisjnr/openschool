import { NextResponse, type NextRequest } from "next/server";
import { todayKey } from "@/lib/assemble/dates";
import { getCurrentUser } from "@/lib/auth";
import { csvCell } from "@/lib/csv";
import type { Growth } from "@/lib/progress/analytics";
import { listClasses, loadCohort, parseScope, scopeLabel } from "@/lib/progress/queries";
import { getViewer } from "@/lib/viewer";

type Cell = string | number | null;
const growthCells = (g: Growth | null): Cell[] => [g?.growth ?? null, g?.expected ?? null, g?.band ?? null];

/**
 * Numbers are written as-is (csvCell would quote a negative growth like -3 as
 * text, to stop spreadsheet formulas); everything else goes through csvCell.
 */
const line = (cells: Cell[]) => cells.map((c) => (typeof c === "number" ? String(c) : csvCell(c))).join(",");

/** The dashboard's student list as a spreadsheet (staff only; includes "check in on" reasons). */
export async function GET(req: NextRequest) {
  if (!(await getCurrentUser())) return new NextResponse("Please sign in.", { status: 401 });
  const viewer = await getViewer();
  if (!viewer.isStaff) return new NextResponse("Staff only.", { status: 403 });

  const classes = listClasses(viewer.schoolId);
  const scope = parseScope(req.nextUrl.searchParams.get("scope") ?? undefined, classes);
  const today = todayKey(viewer.school.timezone);
  const cohort = loadCohort(viewer.schoolId, scope, today);

  const header = [
    "Student",
    "Class",
    "Year",
    "Attendance % (this year)",
    "PAT Reading (latest)",
    "Reading growth",
    "Reading expected growth",
    "Reading growth band",
    "PAT Maths (latest)",
    "Maths growth",
    "Maths expected growth",
    "Maths growth band",
    "Wellbeing (recent average, 1-5)",
    "Check in on",
  ];
  const rows: Cell[][] = cohort.students.map((s) => [
    s.name,
    s.className,
    s.yearLevel,
    s.attendanceRate,
    s.latest.Reading,
    ...growthCells(s.growth.Reading),
    s.latest.Maths,
    ...growthCells(s.growth.Maths),
    s.wellbeing.recentAverage,
    s.flags.map((f) => f.detail).join("; "),
  ]);
  const slug = scopeLabel(scope, classes).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return new NextResponse("\uFEFF" + [header, ...rows].map(line).join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="progress-${slug}-${today}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
