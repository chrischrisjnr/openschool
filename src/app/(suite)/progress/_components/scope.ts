import { yearLabel } from "@/lib/format";
import type { ClassOption } from "@/lib/progress/queries";

export type ScopeOption = { value: string; label: string; group: string };

/** Options for the "Showing" filter: whole school, each year level, each class. */
export function scopeOptions(classes: ClassOption[], state?: string): ScopeOption[] {
  const years = [...new Set(classes.map((c) => c.yearLevel))].sort((a, b) => a - b);
  return [
    { value: "school", label: "Whole school", group: "School" },
    ...years.map((y) => ({ value: `year:${y}`, label: yearLabel(y, state), group: "Year levels" })),
    ...classes.map((c) => ({ value: `class:${c.id}`, label: `Class ${c.name}`, group: "Classes" })),
  ];
}
