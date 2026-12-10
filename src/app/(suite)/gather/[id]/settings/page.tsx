import type { Metadata } from "next";
import { requireStaffRound } from "@/lib/gather/access";
import { RoundForm } from "../../_components/RoundForm";
import { DangerZone } from "./DangerZone";

export const metadata: Metadata = { title: "Settings · Gather" };

export default async function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { round } = await requireStaffRound(id);
  return (
    <>
      <RoundForm
        mode="edit"
        values={{
          roundId: round.id,
          name: round.name,
          classNames: round.classNames.join(", "),
          friendsPerStudent: round.friendsPerStudent,
          studentsOpen: round.studentsOpen,
          familiesOpen: round.familiesOpen,
        }}
      />
      <DangerZone roundId={round.id} status={round.status} />
    </>
  );
}
