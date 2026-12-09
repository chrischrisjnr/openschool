import type { Metadata } from "next";
import { requireStaffRound } from "@/lib/lineup/access";
import { roundLinks, roundRequests, roundStudents } from "@/lib/lineup/queries";
import { BoardView } from "./BoardView";

export const metadata: Metadata = { title: "Board · Lineup" };
export const dynamic = "force-dynamic";

export default async function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { round } = await requireStaffRound(id);
  const students = roundStudents(round.id);
  const links = roundLinks(round.id);
  const requests = roundRequests(round.id);

  const friends: Record<string, string[]> = {};
  for (const l of links.filter((l) => l.kind === "friend")) (friends[l.studentId] ??= []).push(l.otherId);

  return (
    <BoardView
      roundId={round.id}
      status={round.status}
      classNames={round.classNames}
      students={students.map((s) => ({
        ...s,
        placedClass: s.placedClass !== null && s.placedClass < round.classNames.length ? s.placedClass : null,
      }))}
      friends={friends}
      rules={links
        .filter((l) => l.kind !== "friend")
        .map((l) => ({ id: l.id, a: l.studentId, b: l.otherId, kind: l.kind as "together" | "apart", reason: l.reason }))}
      requests={requests.map((r) => ({ studentId: r.studentId, from: r.from, body: r.body }))}
    />
  );
}
