import type { ReactNode } from "react";
import { pluralise, yearLabel } from "@/lib/format";
import { requireStaffRound } from "@/lib/gather/access";
import { roundStudents } from "@/lib/gather/queries";
import { RoundHeader } from "./RoundHeader";

export default async function RoundLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { viewer, round } = await requireStaffRound(id);
  const count = roundStudents(round.id).length;
  return (
    <>
      <RoundHeader
        id={round.id}
        name={round.name}
        status={round.status}
        description={`${pluralise(count, "student")} from ${yearLabel(round.fromYearLevel, viewer.school.state)} → ${round.classNames.join(", ")}`}
      />
      {children}
    </>
  );
}
