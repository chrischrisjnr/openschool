/**
 * Shapes stored results into chart-ready series. Pure.
 */
import { yearLabel } from "@/lib/format";
import { PAT_SUBJECTS, type PatSubject } from "./constants";
import { formatMonthYear } from "./dates";

export type PatHistory = {
  xLabels: string[];
  xDetail: string[];
  values: Record<PatSubject, (number | null)[]>;
};

/**
 * One point per testing month, with Reading and Maths side by side (they're
 * usually sat in the same week). Null where a subject wasn't tested.
 */
export function patHistory(
  results: readonly { subject: string; takenOn: string; yearLevel: number; score: number | null }[],
  state?: string,
): PatHistory | null {
  const pat = results.filter((r) => r.score !== null && (PAT_SUBJECTS as readonly string[]).includes(r.subject));
  if (!pat.length) return null;
  const months = [...new Set(pat.map((r) => r.takenOn.slice(0, 7)))].sort();
  const values = Object.fromEntries(PAT_SUBJECTS.map((s) => [s, months.map(() => null)])) as Record<PatSubject, (number | null)[]>;
  const years = months.map(() => 0);
  for (const r of pat) {
    const i = months.indexOf(r.takenOn.slice(0, 7));
    values[r.subject as PatSubject][i] = r.score;
    years[i] = r.yearLevel;
  }
  return {
    xLabels: months.map((m) => formatMonthYear(`${m}-01`)),
    xDetail: months.map((m, i) => `${formatMonthYear(`${m}-01`)} · ${yearLabel(years[i]!, state)}`),
    values,
  };
}
