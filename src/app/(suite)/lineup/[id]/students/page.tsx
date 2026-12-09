import type { Metadata } from "next";
import { requireStaffRound } from "@/lib/lineup/access";
import { roundStudents } from "@/lib/lineup/queries";
import { InputTable } from "./InputTable";

export const metadata: Metadata = { title: "Students · Lineup" };
export const dynamic = "force-dynamic";

export default async function StudentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { round } = await requireStaffRound(id);
  return <InputTable roundId={round.id} readOnly={round.status === "final"} students={roundStudents(round.id)} />;
}
