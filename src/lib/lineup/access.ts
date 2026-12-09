import "server-only";
import { notFound, redirect } from "next/navigation";
import { getViewer, type Viewer } from "@/lib/viewer";
import { getRound, type Round } from "./queries";

/**
 * Permission checks for Lineup. Placement information is sensitive (teacher
 * judgements, family notes, who must be kept apart), so only staff can see a
 * round. Use these in every page *and* every server action.
 */
export async function requireLineupStaff(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer.isStaff) redirect("/lineup");
  return viewer;
}

/** A round at the staff member's own school, or 404. */
export async function requireStaffRound(roundId: string): Promise<{ viewer: Viewer; round: Round }> {
  const viewer = await requireLineupStaff();
  const round = getRound(roundId);
  if (!round || round.schoolId !== viewer.schoolId) notFound();
  return { viewer, round };
}
