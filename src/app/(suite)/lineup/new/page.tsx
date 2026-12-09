import type { Metadata } from "next";
import { yearLabel } from "@/lib/format";
import { requireLineupStaff } from "@/lib/lineup/access";
import { suggestClassNames } from "@/lib/lineup/labels";
import { yearLevelsWithStudents } from "@/lib/lineup/queries";
import { RoundForm } from "../_components/RoundForm";

export const metadata: Metadata = { title: "New placement · Lineup" };

export default async function NewRoundPage() {
  const viewer = await requireLineupStaff();
  const state = viewer.school.state;
  const nextYear = new Date().getFullYear() + 1;
  const all = yearLevelsWithStudents(viewer.schoolId);
  // The top year level is leaving the school, so there's nothing to place.
  const top = Math.max(...all.map((y) => y.yearLevel));
  const years = all
    .filter((y) => y.yearLevel < top)
    .map((y) => ({
      value: y.yearLevel,
      label: `${yearLabel(y.yearLevel, state)} (${y.count} students) → ${yearLabel(y.yearLevel + 1, state)}`,
      name: `${nextYear} classes · ${yearLabel(y.yearLevel + 1, state)}`,
      // Default to the same number of classes the year level has now.
      classNames: suggestClassNames(y.yearLevel + 1, Math.max(1, y.classCount)).join(", "),
    }));
  return <RoundForm mode="create" years={years} />;
}
