import type { Metadata } from "next";
import { yearLabel } from "@/lib/format";
import {
  familyNote,
  listRounds,
  nominationChoices,
  openRoundsForChildren,
  openRoundsForStudent,
} from "@/lib/lineup/queries";
import { getViewer } from "@/lib/viewer";
import { FamilyView } from "./_views/FamilyView";
import { NominateView } from "./_views/NominateView";
import { RoundsView } from "./_views/RoundsView";

export const metadata: Metadata = { title: "Lineup" };
export const dynamic = "force-dynamic";

export default async function LineupHome() {
  const viewer = await getViewer();
  const state = viewer.school.state;

  if (viewer.isStaff) {
    const rounds = listRounds(viewer.schoolId).map((r) => ({
      id: r.id,
      name: r.name,
      status: r.status,
      fromYear: yearLabel(r.fromYearLevel, state),
      classNames: r.classNames,
      studentCount: r.studentCount,
      withInput: r.withInput,
      nominated: r.nominated,
      newRequests: r.newRequests,
    }));
    return <RoundsView rounds={rounds} />;
  }

  if (viewer.role === "student") {
    const me = viewer.students[0];
    const round = me ? openRoundsForStudent(me.id)[0] : undefined;
    if (!me || !round) return <NominateView data={null} />;
    const { classmates, chosen } = nominationChoices(round.id, me.id);
    return (
      <NominateView
        data={{
          roundId: round.id,
          firstName: me.preferredName ?? me.firstName,
          max: round.friendsPerStudent,
          classmates: classmates.map((c) => ({ id: c.id, name: c.name, currentClass: c.currentClass })),
          chosen,
        }}
      />
    );
  }

  const open = openRoundsForChildren(viewer.students.map((s) => s.id));
  const children = open.map(({ round, studentId }) => {
    const child = viewer.students.find((s) => s.id === studentId)!;
    return {
      roundId: round.id,
      studentId,
      firstName: child.preferredName ?? child.firstName,
      nextYear: yearLabel(round.fromYearLevel + 1, state),
      note: familyNote(round.id, studentId, viewer.id)?.body ?? "",
    };
  });
  return <FamilyView items={children} />;
}
