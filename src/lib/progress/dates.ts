/**
 * Day-key helpers for Progress ("YYYY-MM-DD" strings in the school's
 * timezone). Pure — safe on server, client and in tests.
 */
import { addDays, daysBetween, weekdayOf } from "@/lib/assemble/dates";

export { addDays, daysBetween, isDayKey } from "@/lib/assemble/dates";

/** The Monday of the week containing `key` (wellbeing check-ins are per week). */
export function mondayOf(key: string): string {
  const offset = (weekdayOf(key) + 6) % 7; // Mon → 0 … Sun → 6
  return addDays(key, -offset);
}

/** The Mondays of the last `count` weeks, oldest first, ending with this week. */
export function recentWeeks(today: string, count: number): string[] {
  const thisWeek = mondayOf(today);
  return Array.from({ length: count }, (_, i) => addDays(thisWeek, (i - count + 1) * 7));
}

/** Whole months between two day keys (fractional, using an average month). */
export const monthsBetween = (from: string, to: string) => daysBetween(from, to) / 30.44;

const utcNoon = (key: string) => new Date(`${key}T12:00:00Z`);

/** "Nov 2025" */
export const formatMonthYear = (key: string) =>
  new Intl.DateTimeFormat("en-AU", { month: "short", year: "numeric", timeZone: "UTC" }).format(utcNoon(key));

/** "3 Mar" */
export const formatDayMonth = (key: string) =>
  new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" }).format(utcNoon(key));

/** "3 Mar 2026" */
export const formatDayMonthYear = (key: string) =>
  new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(utcNoon(key));

/** First day of the calendar (school) year containing `key`. */
export const startOfYear = (key: string) => `${key.slice(0, 4)}-01-01`;
