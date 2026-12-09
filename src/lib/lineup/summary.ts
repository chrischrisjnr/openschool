import "server-only";
import { pluralise } from "@/lib/format";
import type { HomeSummary, SummaryProvider } from "@/lib/summary";
import { familyNote, listRounds, nominationChoices, openRoundsForChildren, openRoundsForStudent } from "./queries";

/** Home-page card for Lineup. */
export const lineupSummary: SummaryProvider = (viewer): HomeSummary => {
  if (viewer.isStaff) {
    const active = listRounds(viewer.schoolId).filter((r) => r.status !== "final");
    if (!active.length) return { highlights: [], text: "No class placements in progress." };
    const notes = active.reduce((n, r) => n + r.newRequests, 0);
    const missing = active.reduce((n, r) => n + (r.studentCount - r.withInput), 0);
    return {
      highlights: [
        { label: active.length === 1 ? "placement in progress" : "placements in progress", count: active.length, tone: "accent" },
        ...(notes ? [{ label: notes === 1 ? "new family note" : "new family notes", count: notes, tone: "attention" as const }] : []),
      ],
      text: missing ? `${pluralise(missing, "student")} still need teacher input.` : "Teacher input is complete.",
    };
  }
  if (viewer.role === "student") {
    const me = viewer.students[0];
    const round = me ? openRoundsForStudent(me.id)[0] : undefined;
    if (!me || !round) return { highlights: [] };
    const done = nominationChoices(round.id, me.id).chosen.length > 0;
    return done
      ? { highlights: [], text: "Thanks for choosing your friends for next year." }
      : { highlights: [{ label: "choose friends for next year", count: 1, tone: "attention" }] };
  }
  const open = openRoundsForChildren(viewer.students.map((s) => s.id));
  if (!open.length) return { highlights: [] };
  const sent = open.filter(({ round, studentId }) => familyNote(round.id, studentId, viewer.id)).length;
  const names = open.map(({ studentId }) => viewer.students.find((s) => s.id === studentId)?.firstName).join(" and ");
  return {
    highlights: [],
    text: sent
      ? `Thanks — the school has your note about next year.`
      : `Planning ${names}'s class for next year — share anything important.`,
  };
};
