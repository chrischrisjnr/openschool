/**
 * Progress settings a school may want to tune. Pure — safe on server, client
 * and in tests.
 */
import type { MentorNoteCategory, NaplanLevel } from "@/db/schema";

/* ------------------------------------------------------------------ */
/* NAPLAN                                                              */
/* ------------------------------------------------------------------ */

/** The four NAPLAN proficiency levels (since 2023), from highest to lowest. */
export const NAPLAN_LEVELS = ["exceeding", "strong", "developing", "needs_support"] as const satisfies readonly NaplanLevel[];

export const NAPLAN_LEVEL_LABELS: Record<NaplanLevel, string> = {
  exceeding: "Exceeding",
  strong: "Strong",
  developing: "Developing",
  needs_support: "Needs additional support",
};

/** NAPLAN domains in the order ACARA reports them. */
export const NAPLAN_DOMAINS = ["Reading", "Writing", "Spelling", "Grammar and Punctuation", "Numeracy"] as const;
export type NaplanDomain = (typeof NAPLAN_DOMAINS)[number];

/** NAPLAN is sat in Years 3, 5, 7 and 9. */
export const NAPLAN_YEARS = [3, 5, 7, 9] as const;

/* ------------------------------------------------------------------ */
/* PAT                                                                 */
/* ------------------------------------------------------------------ */

export const PAT_SUBJECTS = ["Reading", "Maths"] as const;
export type PatSubject = (typeof PAT_SUBJECTS)[number];

/**
 * Expected PAT growth: the scale-score points a typical student gains in
 * about twelve months, keyed by the year level they were in at the *earlier*
 * test.
 *
 * These are rounded approximations of the shape of ACER's published norms —
 * growth is fastest in the early years and slows as students get older. They
 * are deliberately simple so a school can change them here in one place (for
 * example, to match the norm tables for the PAT edition they use).
 */
export const EXPECTED_ANNUAL_PAT_GROWTH: Record<PatSubject, Record<number, number>> = {
  Reading: { 1: 10, 2: 8, 3: 6, 4: 5, 5: 4, 6: 4, 7: 3, 8: 3, 9: 2 },
  Maths: { 1: 11, 2: 9, 3: 7, 4: 6, 5: 5, 6: 4, 7: 3, 8: 3, 9: 2 },
};

/**
 * Two tests closer together than this are too close to judge growth fairly
 * (PAT scores wobble by a few points from test to test).
 */
export const MIN_MONTHS_FOR_GROWTH = 4;

/**
 * Growth below this share of the expected amount is flagged for staff
 * ("well below typical")… Growth at or above the expected amount counts as
 * "meeting expected growth"; at or above ABOVE_TYPICAL_SHARE it is described
 * to families as "more than typical".
 */
export const LOW_GROWTH_SHARE = 0.5;
/**
 * …and it must also fall at least this many points short. PAT scores move a
 * few points between sittings just by chance, so a small shortfall for an
 * older student (whose typical growth is only 4–5 points) isn't a worry.
 */
export const GROWTH_TOLERANCE = 3;
export const ABOVE_TYPICAL_SHARE = 1.25;

/* ------------------------------------------------------------------ */
/* Attendance & wellbeing                                              */
/* ------------------------------------------------------------------ */

/** Students attending less than this share of days are flagged (90% ≈ one day missed a fortnight). */
export const ATTENDANCE_THRESHOLD = 90;
/**
 * …but only once they've missed at least a school week, so a couple of sick
 * days early in the year (already "85%") don't put a child on the list.
 */
export const ATTENDANCE_MIN_DAYS_MISSED = 5;

/** How many recent weeks the wellbeing views look at. */
export const WELLBEING_WEEKS = 8;
/** A recent average at or below this is flagged. */
export const LOW_MOOD_AVERAGE = 2;
/** A fall of at least this much between earlier and recent check-ins is flagged. */
export const MOOD_DROP = 1.5;
/** How many of the latest check-ins count as "recent". */
export const RECENT_CHECKINS = 3;

export type Mood = 1 | 2 | 3 | 4 | 5;
export const MOODS: { value: Mood; label: string; face: string }[] = [
  { value: 1, label: "Really tough", face: "😣" },
  { value: 2, label: "Not great", face: "🙁" },
  { value: 3, label: "Okay", face: "😐" },
  { value: 4, label: "Good", face: "🙂" },
  { value: 5, label: "Great", face: "😄" },
];
export const moodLabel = (mood: number) => MOODS.find((m) => m.value === Math.round(mood))?.label ?? "—";

/* ------------------------------------------------------------------ */
/* Report grades & mentoring                                           */
/* ------------------------------------------------------------------ */

export const GRADE_LEVELS = ["A", "B", "C", "D", "E"] as const;
export type Grade = (typeof GRADE_LEVELS)[number];
export const GRADE_LABELS: Record<Grade, string> = {
  A: "Well above the expected standard",
  B: "Above the expected standard",
  C: "At the expected standard",
  D: "Below the expected standard",
  E: "Well below the expected standard",
};
export const REPORT_SUBJECTS = ["English", "Mathematics", "Science", "HASS"] as const;

export const NOTE_CATEGORIES: Record<MentorNoteCategory, string> = {
  academic: "Learning",
  wellbeing: "Wellbeing",
  behaviour: "Behaviour",
  family: "Family contact",
  goal: "Goal",
};
export const NOTE_CATEGORY_KEYS = Object.keys(NOTE_CATEGORIES) as MentorNoteCategory[];
