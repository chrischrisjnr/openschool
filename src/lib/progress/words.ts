/**
 * Plain-language descriptions of results for families and students. Warm and
 * non-judgemental: we describe growth, never label a child.
 */
import { yearLabel } from "@/lib/format";
import type { Growth } from "./analytics";
import { formatMonthYear } from "./dates";

const points = (n: number) => `${n} point${Math.abs(n) === 1 ? "" : "s"}`;

/** "since last year" when the earlier test was about a year ago, otherwise "since Nov 2025". */
function since(g: Growth): string {
  return g.months >= 10 && g.months <= 14 ? "since last year" : `since ${formatMonthYear(g.from.takenOn)}`;
}

/** e.g. "Reading grew 13 points since last year — more than typical growth for Year 1." */
export function familyGrowthSentence(g: Growth, state?: string): string {
  const subject = g.subject;
  if (g.growth > 0 && g.band === "above") {
    return `${subject} grew ${points(g.growth)} ${since(g)} — more than typical growth for ${yearLabel(g.from.yearLevel, state)}.`;
  }
  if (g.growth > 0 && g.band === "typical") {
    return `${subject} grew ${points(g.growth)} ${since(g)} — right in line with typical growth.`;
  }
  if (g.growth > 0) return `${subject} grew ${points(g.growth)} ${since(g)}.`;
  // No growth this time: describe the scores without judging, and point to the teacher.
  return `${subject} scored ${g.to.score} this time (${g.from.score} last time). Progress often comes in bursts — your child's teacher is always happy to chat about what's next.`;
}

/** The same idea, spoken to the student themselves. */
export function studentGrowthSentence(g: Growth): string {
  const subject = g.subject.toLowerCase();
  if (g.growth > 0 && g.band === "above") return `Your ${subject} grew ${points(g.growth)} ${since(g)} — that's more than typical. Brilliant work!`;
  if (g.growth > 0) return `Your ${subject} grew ${points(g.growth)} ${since(g)}. Keep it up!`;
  return `Your ${subject} score was ${g.to.score} this time. Everyone's progress has ups and downs — keep having a go, and ask your teacher what to work on next.`;
}

/** A short highlight for the home page, e.g. "Leo's reading grew 13 points". */
export function growthHighlight(firstName: string, g: Growth): string {
  return `${firstName}’s ${g.subject.toLowerCase()} grew ${points(g.growth)}`;
}

/** Gentle words for an attendance rate, for families. */
export function familyAttendanceWords(rate: number | null): string {
  if (rate === null) return "No attendance recorded yet this year.";
  if (rate >= 95) return "Fantastic attendance — thank you!";
  if (rate >= 90) return "Good attendance this year.";
  return "Every day at school helps. If something is making it hard to get to school, we'd love to help — just get in touch.";
}
