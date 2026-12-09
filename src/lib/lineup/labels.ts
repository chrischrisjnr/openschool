/** Shared words for Lineup, so every screen says the same thing. */
import type { PlacementStatus } from "@/db/schema";

export const ACADEMIC_LABELS = { 1: "Working towards", 2: "At level", 3: "Above level" } as const;
export const ACADEMIC_SHORT = { 1: "Towards", 2: "At level", 3: "Above" } as const;
export const GENDER_LABELS = { f: "Girl", m: "Boy", x: "Another / not stated" } as const;

export const STATUS_LABELS: Record<PlacementStatus, string> = {
  collecting: "Collecting input",
  arranging: "Arranging",
  final: "Final",
};

/** Suggests next year's class names, e.g. year 4, 3 classes → 4A, 4B, 4C. */
export function suggestClassNames(toYearLevel: number, count: number): string[] {
  const prefix = toYearLevel === 0 ? "F" : String(toYearLevel);
  return Array.from({ length: count }, (_, i) => `${prefix}${String.fromCharCode(65 + i)}`);
}
