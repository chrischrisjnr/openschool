import type { Metadata } from "next";
import { formatDate } from "@/lib/format";
import { requireStaffRound } from "@/lib/gather/access";
import { roundLinks, roundRequests, roundStudents } from "@/lib/gather/queries";
import { RulesView } from "./RulesView";

export const metadata: Metadata = { title: "Rules & notes · Gather" };
export const dynamic = "force-dynamic";

export default async function RulesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { viewer, round } = await requireStaffRound(id);
  const students = roundStudents(round.id);
  const name = new Map(students.map((s) => [s.id, s.name]));
  const links = roundLinks(round.id);
  const nominations = students.map((s) => ({
    id: s.id,
    name: s.name,
    chose: links.filter((l) => l.kind === "friend" && l.studentId === s.id).map((l) => name.get(l.otherId) ?? "Unknown"),
  }));
  return (
    <RulesView
      roundId={round.id}
      readOnly={round.status === "final"}
      students={students.map((s) => ({ id: s.id, name: s.name }))}
      rules={links
        .filter((l) => l.kind !== "friend")
        .map((l) => ({
          id: l.id,
          kind: l.kind as "together" | "apart",
          a: name.get(l.studentId) ?? "Unknown",
          b: name.get(l.otherId) ?? "Unknown",
          reason: l.reason,
        }))}
      requests={roundRequests(round.id).map((r) => ({
        id: r.id,
        student: name.get(r.studentId) ?? "Unknown",
        from: r.from,
        body: r.body,
        considered: r.considered,
        when: formatDate(r.createdAt, viewer.school.timezone),
      }))}
      nominations={nominations}
    />
  );
}
