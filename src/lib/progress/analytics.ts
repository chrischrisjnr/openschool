/**
 * The maths behind Progress: growth, expected growth, attendance rates,
 * NAPLAN distributions, wellbeing trends and "check in on" flags.
 *
 * Everything here is a pure function over plain data (no database, no
 * "server-only"), so it is easy to test and safe to reuse anywhere.
 */
import type { NaplanLevel } from "@/db/schema";
import {
  ABOVE_TYPICAL_SHARE,
  ATTENDANCE_MIN_DAYS_MISSED,
  ATTENDANCE_THRESHOLD,
  EXPECTED_ANNUAL_PAT_GROWTH,
  GROWTH_TOLERANCE,
  LOW_GROWTH_SHARE,
  LOW_MOOD_AVERAGE,
  MIN_MONTHS_FOR_GROWTH,
  MOOD_DROP,
  NAPLAN_DOMAINS,
  NAPLAN_LEVELS,
  NAPLAN_LEVEL_LABELS,
  RECENT_CHECKINS,
  type PatSubject,
} from "./constants";
import { formatDayMonth, formatMonthYear, monthsBetween } from "./dates";

/* ------------------------------------------------------------------ */
/* Small statistics helpers                                            */
/* ------------------------------------------------------------------ */

export function mean(values: readonly number[]): number | null {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Rounds to one decimal place (for display-ready averages). */
export const round1 = (n: number) => Math.round(n * 10) / 10;

/** Whole-number percentage of `part` in `whole`, or null when there is nothing to divide. */
export const percent = (part: number, whole: number): number | null => (whole ? Math.round((part / whole) * 100) : null);

/* ------------------------------------------------------------------ */
/* PAT growth                                                          */
/* ------------------------------------------------------------------ */

export type PatPoint = { subject: PatSubject; takenOn: string; yearLevel: number; score: number };

/** below = flagged for staff; typical = some growth; above = more than typical. */
export type GrowthBand = "above" | "typical" | "below";

export type Growth = {
  subject: PatSubject;
  from: { takenOn: string; score: number; yearLevel: number };
  to: { takenOn: string; score: number; yearLevel: number };
  /** Scale-score points gained (negative if the score went down). */
  growth: number;
  months: number;
  /** Typical growth for the same year level over the same time, rounded to a whole point. */
  expected: number;
  /** null when the two tests are too close together to judge. */
  band: GrowthBand | null;
  meetsExpected: boolean | null;
};

/**
 * Typical growth for a student who was in `yearLevel` at their earlier test,
 * scaled to the time between tests. The scale is capped at half to double a
 * year so one very early or very late test can't swing the expectation.
 */
export function expectedGrowth(subject: PatSubject, yearLevel: number, months = 12): number {
  const table = EXPECTED_ANNUAL_PAT_GROWTH[subject];
  const levels = Object.keys(table).map(Number);
  const clamped = Math.min(Math.max(yearLevel, Math.min(...levels)), Math.max(...levels));
  const annual = table[clamped] ?? 0;
  const share = Math.min(Math.max(months / 12, 0.5), 2);
  return Math.round(annual * share);
}

/**
 * "below" needs growth under half the typical amount *and* at least
 * GROWTH_TOLERANCE points short, so normal test-to-test wobble isn't flagged.
 */
export function growthBand(growth: number, expected: number): GrowthBand {
  if (growth >= expected * ABOVE_TYPICAL_SHARE) return "above";
  if (growth < expected * LOW_GROWTH_SHARE && growth < expected - GROWTH_TOLERANCE) return "below";
  return "typical";
}

/**
 * Growth from an earlier test to a student's latest test in one subject.
 * The earlier test is the most recent one at least MIN_MONTHS_FOR_GROWTH
 * before the latest (so a re-sit a few weeks later doesn't hide a year's
 * growth); if every other test is that recent, growth is shown but not judged.
 * Returns null with fewer than two tests.
 */
export function patGrowth(points: readonly PatPoint[], subject: PatSubject): Growth | null {
  const tests = points.filter((p) => p.subject === subject).sort((a, b) => a.takenOn.localeCompare(b.takenOn));
  const to = tests.at(-1);
  if (!to || tests.length < 2) return null;
  const earlier = tests.slice(0, -1);
  const from = earlier.findLast((t) => monthsBetween(t.takenOn, to.takenOn) >= MIN_MONTHS_FOR_GROWTH) ?? earlier.at(-1)!;
  const months = monthsBetween(from.takenOn, to.takenOn);
  const growth = to.score - from.score;
  const expected = expectedGrowth(subject, from.yearLevel, months);
  const judged = months >= MIN_MONTHS_FOR_GROWTH;
  return {
    subject,
    from: { takenOn: from.takenOn, score: from.score, yearLevel: from.yearLevel },
    to: { takenOn: to.takenOn, score: to.score, yearLevel: to.yearLevel },
    growth,
    months: Math.round(months),
    expected,
    band: judged ? growthBand(growth, expected) : null,
    meetsExpected: judged ? growth >= expected : null,
  };
}

export type GrowthSummary = {
  /** Students with a latest score. */
  tested: number;
  averageScore: number | null;
  /** Students with two tests far enough apart to judge growth. */
  withGrowth: number;
  medianGrowth: number | null;
  /** Share (0–100) of students with growth who met the expected amount. */
  meetingExpectedPct: number | null;
};

/** Class / cohort summary of each student's latest score and growth in one subject. */
export function summariseGrowth(latestScores: readonly number[], growths: readonly (Growth | null)[]): GrowthSummary {
  const judged = growths.filter((g): g is Growth => g !== null && g.meetsExpected !== null);
  const avg = mean(latestScores);
  const med = median(judged.map((g) => g.growth));
  return {
    tested: latestScores.length,
    averageScore: avg === null ? null : Math.round(avg),
    withGrowth: judged.length,
    medianGrowth: med === null ? null : round1(med),
    meetingExpectedPct: percent(judged.filter((g) => g.meetsExpected).length, judged.length),
  };
}

/* ------------------------------------------------------------------ */
/* Attendance                                                          */
/* ------------------------------------------------------------------ */

export type AttendanceCounts = { present: number; late: number; absent: number; excused: number };

/**
 * Share of recorded school days a student attended, 0–100 to one decimal.
 * Present and late both count as attended; absences count against the rate
 * whether or not they were explained (the usual Australian definition).
 */
export function attendanceRate(c: AttendanceCounts): number | null {
  const total = c.present + c.late + c.absent + c.excused;
  return total ? round1(((c.present + c.late) / total) * 100) : null;
}

export const ATTENDANCE_BANDS = [
  { key: "95", label: "95% or more", min: 95 },
  { key: "90", label: "90–95%", min: 90 },
  { key: "85", label: "85–90%", min: 85 },
  { key: "0", label: "Under 85%", min: 0 },
] as const;
export type AttendanceBandKey = (typeof ATTENDANCE_BANDS)[number]["key"];

export function attendanceBand(rate: number): AttendanceBandKey {
  return (ATTENDANCE_BANDS.find((b) => rate >= b.min) ?? ATTENDANCE_BANDS[3]).key;
}

/* ------------------------------------------------------------------ */
/* NAPLAN                                                              */
/* ------------------------------------------------------------------ */

export type NaplanResult = { domain: string; takenOn: string; yearLevel: number; level: NaplanLevel };

export type NaplanRow = {
  yearLevel: number;
  domain: string;
  counts: Record<NaplanLevel, number>;
  total: number;
};

/** The most recent calendar year with any NAPLAN results, or null. */
export function latestNaplanYear(results: readonly Pick<NaplanResult, "takenOn">[]): number | null {
  let latest: number | null = null;
  for (const r of results) {
    const y = Number(r.takenOn.slice(0, 4));
    if (latest === null || y > latest) latest = y;
  }
  return latest;
}

/** Position of a NAPLAN domain in ACARA order (unknown domains last). */
export const naplanDomainOrder = (d: string) => {
  const i = (NAPLAN_DOMAINS as readonly string[]).indexOf(d);
  return i === -1 ? NAPLAN_DOMAINS.length : i;
};

/**
 * Counts of students at each proficiency level, per year level and domain,
 * for the results passed in (filter to one NAPLAN year first).
 */
export function naplanDistribution(results: readonly NaplanResult[]): NaplanRow[] {
  const rows = new Map<string, NaplanRow>();
  for (const r of results) {
    const key = `${r.yearLevel}|${r.domain}`;
    let row = rows.get(key);
    if (!row) {
      row = { yearLevel: r.yearLevel, domain: r.domain, counts: { exceeding: 0, strong: 0, developing: 0, needs_support: 0 }, total: 0 };
      rows.set(key, row);
    }
    row.counts[r.level]++;
    row.total++;
  }
  return [...rows.values()].sort((a, b) => a.yearLevel - b.yearLevel || naplanDomainOrder(a.domain) - naplanDomainOrder(b.domain));
}

/** "Exceeding" / "needs_support" / "Needs additional support" → level, or null. */
export function parseNaplanLevel(input: string): NaplanLevel | null {
  const s = input.trim().toLowerCase().replace(/[^a-z]+/g, " ").trim();
  if (!s) return null;
  for (const level of NAPLAN_LEVELS) {
    if (s === level.replace("_", " ") || s === NAPLAN_LEVEL_LABELS[level].toLowerCase()) return level;
  }
  if (s === "needs support" || s === "needs additional support" || s === "nas") return "needs_support";
  return null;
}

/* ------------------------------------------------------------------ */
/* Wellbeing                                                           */
/* ------------------------------------------------------------------ */

export type Checkin = { weekOf: string; mood: number };

export type WellbeingStatus = {
  /** Average of the latest few check-ins. */
  recentAverage: number | null;
  /** Average of the check-ins before those. */
  earlierAverage: number | null;
  low: boolean;
  dropping: boolean;
};

/**
 * Looks at a student's check-ins (already limited to the recent window) and
 * decides whether their mood is low or has dropped noticeably.
 */
export function wellbeingStatus(checkins: readonly Checkin[]): WellbeingStatus {
  const sorted = [...checkins].sort((a, b) => a.weekOf.localeCompare(b.weekOf));
  const recent = sorted.slice(-RECENT_CHECKINS);
  const earlier = sorted.slice(0, -RECENT_CHECKINS);
  const r = mean(recent.map((c) => c.mood));
  const e = mean(earlier.map((c) => c.mood));
  return {
    recentAverage: r === null ? null : round1(r),
    earlierAverage: e === null ? null : round1(e),
    // Need at least two check-ins before calling a mood "low".
    low: r !== null && recent.length >= 2 && r <= LOW_MOOD_AVERAGE,
    dropping: r !== null && e !== null && earlier.length >= 2 && e - r >= MOOD_DROP,
  };
}

/** Average mood per week (null for weeks without check-ins), in the order of `weeks`. */
export function weeklyMoodAverages(checkins: readonly Checkin[], weeks: readonly string[]) {
  const byWeek = new Map<string, number[]>();
  for (const c of checkins) byWeek.set(c.weekOf, [...(byWeek.get(c.weekOf) ?? []), c.mood]);
  return weeks.map((week) => {
    const moods = byWeek.get(week) ?? [];
    const avg = mean(moods);
    return { week, average: avg === null ? null : round1(avg), count: moods.length };
  });
}

/* ------------------------------------------------------------------ */
/* Flags: "students to check in on"                                    */
/* ------------------------------------------------------------------ */

export type FlagKind = "attendance" | "growth" | "naplan" | "wellbeing" | "followup";

export const FLAG_LABELS: Record<FlagKind, string> = {
  attendance: "Attendance",
  growth: "PAT growth",
  naplan: "NAPLAN",
  wellbeing: "Wellbeing",
  followup: "Follow-up",
};

export type Flag = { kind: FlagKind; detail: string };

export type StudentSignals = {
  attendance: { rate: number | null; daysMissed: number };
  growth: readonly (Growth | null)[];
  /** The student's most recent NAPLAN sitting only. */
  latestNaplan: readonly NaplanResult[];
  wellbeing: WellbeingStatus;
  /** Follow-up dates of open (unresolved) mentoring notes. */
  openFollowUps: readonly string[];
};

/**
 * Why a student might need a check-in, in plain words for staff. An empty
 * list means nothing stands out. Order: most time-sensitive first.
 */
export function studentFlags(s: StudentSignals, today: string): Flag[] {
  const flags: Flag[] = [];

  const due = s.openFollowUps.filter((d) => d <= today).sort();
  if (due.length) {
    const first = due[0]!;
    flags.push({
      kind: "followup",
      detail: first === today ? "Mentoring follow-up due today" : `Mentoring follow-up was due ${formatDayMonth(first)}`,
    });
  }

  if (s.wellbeing.dropping && s.wellbeing.earlierAverage !== null && s.wellbeing.recentAverage !== null) {
    flags.push({
      kind: "wellbeing",
      detail: `Wellbeing check-ins have dropped from ${s.wellbeing.earlierAverage.toFixed(1)} to ${s.wellbeing.recentAverage.toFixed(1)} out of 5`,
    });
  } else if (s.wellbeing.low && s.wellbeing.recentAverage !== null) {
    flags.push({ kind: "wellbeing", detail: `Recent wellbeing check-ins average ${s.wellbeing.recentAverage.toFixed(1)} out of 5` });
  }

  const { rate, daysMissed } = s.attendance;
  if (rate !== null && rate < ATTENDANCE_THRESHOLD && daysMissed >= ATTENDANCE_MIN_DAYS_MISSED) {
    flags.push({ kind: "attendance", detail: `Attended ${rate}% of days this year (${daysMissed} days away)` });
  }

  for (const g of s.growth) {
    if (g?.band !== "below") continue;
    const change = g.growth < 0 ? `went down ${Math.abs(g.growth)} points` : g.growth === 0 ? "didn't change" : `grew ${g.growth} point${g.growth === 1 ? "" : "s"}`;
    flags.push({
      kind: "growth",
      detail: `PAT ${g.subject} ${change} since ${formatMonthYear(g.from.takenOn)} (typical is about ${g.expected})`,
    });
  }

  const support = s.latestNaplan.filter((r) => r.level === "needs_support");
  if (support.length) {
    const year = support[0]!.takenOn.slice(0, 4);
    const domains = support.map((r) => r.domain).sort((a, b) => naplanDomainOrder(a) - naplanDomainOrder(b));
    flags.push({ kind: "naplan", detail: `Needs additional support in NAPLAN ${listWords(domains)} (${year})` });
  }

  return flags;
}

/** ["a", "b", "c"] → "a, b and c" */
export function listWords(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
