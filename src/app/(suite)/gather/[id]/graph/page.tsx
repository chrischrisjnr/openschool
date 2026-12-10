import type { Metadata } from "next";
import { requireStaffRound } from "@/lib/gather/access";
import { roundLinks, roundRequests, roundStudents } from "@/lib/gather/queries";
import { GraphView } from "./GraphView";

export const metadata: Metadata = { title: "Graph · Gather" };
export const dynamic = "force-dynamic";

export default async function GraphPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { round } = await requireStaffRound(id);
  const k = round.classNames.length;
  const links = roundLinks(round.id);
  const friends: Record<string, string[]> = {};
  for (const l of links.filter((l) => l.kind === "friend")) (friends[l.studentId] ??= []).push(l.otherId);
  return (
    <GraphView
      classNames={round.classNames}
      students={roundStudents(round.id).map((s) => ({
        ...s,
        placedClass: s.placedClass !== null && s.placedClass < k ? s.placedClass : null,
      }))}
      friends={friends}
      rules={links
        .filter((l) => l.kind !== "friend")
        .map((l) => ({ id: l.id, a: l.studentId, b: l.otherId, kind: l.kind as "together" | "apart", reason: l.reason }))}
      requests={roundRequests(round.id).map((r) => ({ studentId: r.studentId, from: r.from, body: r.body }))}
    />
  );
}
