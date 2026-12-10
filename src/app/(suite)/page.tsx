import { HomeView } from "./HomeView";
import { assembleSummary } from "@/lib/assemble/summary";
import { feteSummary } from "@/lib/fete/summary";
import { gatherSummary } from "@/lib/gather/summary";
import { progressSummary } from "@/lib/progress/summary";
import { quadSummary } from "@/lib/quad/summary";
import { firstName, yearLabel } from "@/lib/format";
import { getViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

/** Time-of-day greeting in the school's timezone (not the server's). */
function greeting(timeZone: string, now = new Date()) {
  const h = Number(new Intl.DateTimeFormat("en-AU", { timeZone, hour: "numeric", hourCycle: "h23" }).format(now));
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default async function HomePage() {
  const viewer = await getViewer();
  const [assemble, quad, fete, gather, progress] = await Promise.all([
    assembleSummary(viewer),
    quadSummary(viewer),
    feteSummary(viewer),
    gatherSummary(viewer),
    progressSummary(viewer),
  ]);
  return (
    <HomeView
      greeting={greeting(viewer.school.timezone)}
      firstName={firstName(viewer.name)}
      schoolName={viewer.school.name}
      role={viewer.role}
      students={viewer.students.map((s) => ({
        id: s.id,
        name: s.displayName,
        detail: [yearLabel(s.yearLevel, viewer.school.state), s.className && `Class ${s.className}`, s.houseName && `${s.houseName} house`]
          .filter(Boolean)
          .join(" · "),
      }))}
      summaries={{ assemble, quad, fete, gather, progress }}
    />
  );
}
