/**
 * Checks an uploaded CSV of assessment results before anything is saved.
 *
 * Pure: give it the parsed rows (`parseCsvObjects` from lib/csv), the school's
 * students and the keys of results already stored, and it returns the rows
 * ready to save plus a clear message for every row that can't be used.
 * Nothing is half-imported — the caller saves all good rows in one
 * transaction, and only when the person has seen every problem.
 */
import type { AssessmentKind } from "@/db/schema";
import { parseNaplanLevel } from "./analytics";
import { isDayKey } from "./dates";
import { GRADE_LEVELS, NAPLAN_DOMAINS, NAPLAN_YEARS, PAT_SUBJECTS } from "./constants";

export const MAX_IMPORT_ROWS = 5000;

export const IMPORT_KINDS: Record<AssessmentKind, string> = {
  pat: "PAT results",
  naplan: "NAPLAN results",
  grade: "Report grades",
};

/** Template columns per kind, in order. `student_id` is optional when the name and year level are given. */
export const TEMPLATE_COLUMNS: Record<AssessmentKind, string[]> = {
  pat: ["student_id", "student_name", "year_level", "subject", "date", "score"],
  naplan: ["student_id", "student_name", "year_level", "domain", "date", "level", "score"],
  grade: ["student_id", "student_name", "year_level", "subject", "period", "date", "grade"],
};

export type RosterStudent = { id: string; firstName: string; lastName: string; preferredName: string | null; yearLevel: number };

export type ImportRow = {
  /** Spreadsheet line number (the header is line 1). */
  line: number;
  studentId: string;
  studentName: string;
  kind: AssessmentKind;
  subject: string;
  takenOn: string;
  yearLevel: number;
  score: number | null;
  level: string | null;
  period: string | null;
  action: "new" | "update";
};

export type ImportIssue = { line: number; who: string; message: string };

export type ImportPreview = {
  rows: ImportRow[];
  issues: ImportIssue[];
  /** Rows with no result filled in (e.g. a pre-filled template) — skipped, not errors. */
  blank: number;
  /** A problem with the whole file (missing columns, too many rows…). */
  fileError: string | null;
};

/** Identifies "the same result" so re-importing a file updates rather than duplicates. */
export function assessmentKey(r: { studentId: string; kind: AssessmentKind; subject: string; takenOn: string; period: string | null }): string {
  const when = r.kind === "grade" && r.period ? r.period.toLowerCase() : r.takenOn;
  return `${r.studentId}|${r.kind}|${r.subject.toLowerCase()}|${when}`;
}

/* ---------- Field parsers ---------- */

/** "Mia Nguyen-Walker" / "NGUYEN-WALKER, Mia" → "mia nguyen walker" */
export function normaliseName(name: string): string {
  let s = name.trim();
  const comma = s.match(/^([^,]+),\s*(.+)$/); // "Last, First"
  if (comma) s = `${comma[2]} ${comma[1]}`;
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** "3", "Year 3", "Yr 3", "F", "Foundation", "Prep" → year level number, or null. */
export function parseYearLevel(input: string): number | null {
  const s = input.trim().toLowerCase();
  if (["f", "foundation", "prep", "p", "k", "kinder", "kindergarten", "reception", "transition", "0"].includes(s)) return 0;
  const m = s.match(/^(?:year|yr|y)?\s*(\d{1,2})$/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 0 && n <= 12 ? n : null;
}

/** "2026-03-11", "11/3/2026" or "11-03-2026" (Australian day-first) → "2026-03-11", or null. */
export function parseDate(input: string): string | null {
  const s = input.trim();
  const direct: unknown = s; // isDayKey narrows `unknown`, so keep `s` a string below
  if (isDayKey(direct)) return direct;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return null;
  const key = `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  // Reject impossible dates like 31/02/2026 (Date.parse would roll them over).
  return isDayKey(key) && new Date(`${key}T00:00:00Z`).toISOString().startsWith(key) ? key : null;
}

function parseWhole(input: string): number | null {
  const s = input.trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s));
}

const PAT_ALIASES: Record<string, (typeof PAT_SUBJECTS)[number]> = {
  reading: "Reading",
  "pat reading": "Reading",
  patr: "Reading",
  maths: "Maths",
  math: "Maths",
  mathematics: "Maths",
  "pat maths": "Maths",
  "pat mathematics": "Maths",
  patm: "Maths",
};

function parseNaplanDomain(input: string): string | null {
  const s = input.trim().toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ");
  const found = NAPLAN_DOMAINS.find((d) => d.toLowerCase() === s);
  if (found) return found;
  if (s === "grammar" || s === "grammar and punctuation" || s === "conventions of language") return "Grammar and Punctuation";
  return null;
}

/** Picks the first non-empty column out of a few accepted spellings. */
const pick = (row: Record<string, string>, ...keys: string[]) => {
  for (const k of keys) if (row[k]?.trim()) return row[k].trim();
  return "";
};

/* ---------- Matching students ---------- */

function namesOf(s: RosterStudent): string[] {
  const names = [normaliseName(`${s.firstName} ${s.lastName}`)];
  if (s.preferredName) names.push(normaliseName(`${s.preferredName} ${s.lastName}`));
  return names;
}

type Match = { student: RosterStudent } | { error: string };

function matchStudent(
  roster: RosterStudent[],
  byId: Map<string, RosterStudent>,
  id: string,
  name: string,
  yearAtTest: number | null,
  testYear: number,
  currentYear: number,
): Match {
  if (id) {
    const student = byId.get(id);
    if (!student) return { error: `There's no student with id “${id}” at this school.` };
    if (name && !namesOf(student).includes(normaliseName(name))) {
      return { error: `Student id ${id} belongs to ${student.firstName} ${student.lastName}, not “${name}”.` };
    }
    return { student };
  }
  if (!name) return { error: "Add the student's name (or their student_id)." };
  if (yearAtTest === null) return { error: "Add the year level the student was in for this result." };
  const target = normaliseName(name);
  const named = roster.filter((s) => namesOf(s).includes(target));
  if (!named.length) return { error: `We couldn't find a student called “${name}”. Check the spelling, or add their student_id.` };
  // Students move up a year each year, so a 2025 result for a Year 2 student belongs to today's Year 3.
  const nowYear = yearAtTest + (currentYear - testYear);
  const matches = named.filter((s) => s.yearLevel === nowYear);
  if (matches.length === 1) return { student: matches[0]! };
  if (matches.length > 1) return { error: `More than one “${name}” in that year level — add their student_id to tell them apart.` };
  const s = named[0]!;
  return {
    error: `${s.firstName} ${s.lastName} is in ${s.yearLevel === 0 ? "Foundation" : `Year ${s.yearLevel}`} now, which doesn't fit Year ${yearAtTest} in ${testYear}. Check the year level and date.`,
  };
}

/* ---------- The whole file ---------- */

const REQUIRED: Record<AssessmentKind, { label: string; keys: string[] }[]> = {
  pat: [
    { label: "subject", keys: ["subject", "test"] },
    { label: "date", keys: ["date", "taken_on", "test_date"] },
    { label: "score", keys: ["score", "scale_score"] },
  ],
  naplan: [
    { label: "domain", keys: ["domain", "subject"] },
    { label: "date", keys: ["date", "taken_on", "test_date"] },
    { label: "level", keys: ["level", "proficiency", "proficiency_level"] },
  ],
  grade: [
    { label: "subject", keys: ["subject"] },
    { label: "period", keys: ["period", "report_period", "semester"] },
    { label: "date", keys: ["date", "taken_on", "report_date"] },
    { label: "grade", keys: ["grade", "level"] },
  ],
};

export function checkImport({
  kind,
  rows,
  roster,
  existing,
  today,
}: {
  kind: AssessmentKind;
  rows: Record<string, string>[];
  roster: RosterStudent[];
  /** assessmentKey() of results already saved. */
  existing: ReadonlySet<string>;
  today: string;
}): ImportPreview {
  const empty: ImportPreview = { rows: [], issues: [], blank: 0, fileError: null };
  if (!rows.length) return { ...empty, fileError: "That file has no rows under the header. Fill in the template and try again." };
  if (rows.length > MAX_IMPORT_ROWS) {
    return { ...empty, fileError: `That file has ${rows.length.toLocaleString("en-AU")} rows. Please split it into files of up to ${MAX_IMPORT_ROWS.toLocaleString("en-AU")} rows.` };
  }
  const header = new Set(Object.keys(rows[0]!));
  const hasStudent = ["student_id", "student_name", "name", "full_name"].some((k) => header.has(k)) || (header.has("first_name") && header.has("last_name"));
  const missing = REQUIRED[kind].filter((c) => !c.keys.some((k) => header.has(k))).map((c) => c.label);
  if (!hasStudent) missing.unshift("student_name (or student_id)");
  if (missing.length) {
    return { ...empty, fileError: `This file is missing the ${missing.join(", ")} column${missing.length === 1 ? "" : "s"}. Download the ${IMPORT_KINDS[kind]} template to see the layout.` };
  }

  const byId = new Map(roster.map((s) => [s.id, s]));
  const currentYear = Number(today.slice(0, 4));
  const seen = new Map<string, number>();
  const out: ImportPreview = { ...empty };

  rows.forEach((row, i) => {
    const line = i + 2;
    const id = pick(row, "student_id", "id");
    const name = pick(row, "student_name", "name", "full_name") || [pick(row, "first_name"), pick(row, "last_name")].filter(Boolean).join(" ");
    const who = name || id || "(no name)";
    const scoreRaw = pick(row, "score", "scale_score", "scaled_score");
    const levelRaw = kind === "grade" ? pick(row, "grade", "level") : pick(row, "level", "proficiency", "proficiency_level");

    // A pre-filled template row nobody filled in.
    if (!scoreRaw && !levelRaw) {
      out.blank++;
      return;
    }
    const problems: string[] = [];
    const fail = (message: string) => problems.push(message);

    const dateRaw = pick(row, "date", "taken_on", "test_date", "report_date");
    const takenOn = parseDate(dateRaw);
    if (!dateRaw) fail("Add the date (e.g. 2026-11-09 or 9/11/2026).");
    else if (!takenOn) fail(`“${dateRaw}” isn't a date we understand — use 2026-11-09 or 9/11/2026.`);
    else if (takenOn > today) fail("The date is in the future.");
    else if (takenOn < "2000-01-01") fail("The date is too far in the past.");

    const yearRaw = pick(row, "year_level", "year");
    const yearLevel = yearRaw ? parseYearLevel(yearRaw) : null;
    if (yearRaw && yearLevel === null) fail(`“${yearRaw}” isn't a year level — use F or a number from 1 to 12.`);

    let subject = "";
    let score: number | null = null;
    let level: string | null = null;
    let period: string | null = null;

    if (kind === "pat") {
      const raw = pick(row, "subject", "test");
      subject = PAT_ALIASES[raw.toLowerCase()] ?? "";
      if (!subject) fail(raw ? `“${raw}” isn't a PAT test we track — use Reading or Maths.` : "Add the subject (Reading or Maths).");
      score = parseWhole(scoreRaw);
      if (score === null || score < 0 || score > 250) fail(`“${scoreRaw}” isn't a PAT scale score (a number from 0 to 250).`);
    } else if (kind === "naplan") {
      const raw = pick(row, "domain", "subject");
      subject = parseNaplanDomain(raw) ?? "";
      if (!subject) fail(raw ? `“${raw}” isn't a NAPLAN domain — use ${NAPLAN_DOMAINS.join(", ")}.` : "Add the NAPLAN domain.");
      level = parseNaplanLevel(levelRaw);
      if (!level) fail(levelRaw ? `“${levelRaw}” isn't a NAPLAN level — use Exceeding, Strong, Developing or Needs additional support.` : "Add the proficiency level.");
      if (scoreRaw) {
        score = parseWhole(scoreRaw);
        if (score === null || score < 0 || score > 1000) fail(`“${scoreRaw}” isn't a NAPLAN scaled score (0 to 1000). Leave it blank if you don't have it.`);
      }
      if (yearLevel !== null && !(NAPLAN_YEARS as readonly number[]).includes(yearLevel)) fail("NAPLAN is only sat in Years 3, 5, 7 and 9.");
    } else {
      subject = pick(row, "subject");
      if (!subject) fail("Add the subject.");
      else if (subject.length > 40) fail("Keep the subject under 40 characters.");
      const grade = levelRaw.toUpperCase();
      if ((GRADE_LEVELS as readonly string[]).includes(grade)) level = grade;
      else fail(levelRaw ? `“${levelRaw}” isn't a report grade — use A, B, C, D or E.` : "Add the grade (A to E).");
      period = pick(row, "period", "report_period", "semester") || null;
      if (!period) fail("Add the report period (e.g. 2026 Semester 2).");
      else if (period.length > 40) fail("Keep the period under 40 characters.");
    }

    let match: Match | null = null;
    if (takenOn) {
      match = matchStudent(roster, byId, id, name, yearLevel, Number(takenOn.slice(0, 4)), currentYear);
      if ("error" in match) fail(match.error);
    }

    if (problems.length || !match || "error" in match || !takenOn) {
      out.issues.push({ line, who, message: problems.join(" ") });
      return;
    }
    const student = match.student;
    const year = yearLevel ?? Math.max(0, student.yearLevel - (currentYear - Number(takenOn.slice(0, 4))));
    const key = assessmentKey({ studentId: student.id, kind, subject, takenOn, period });
    const dup = seen.get(key);
    if (dup) {
      out.issues.push({ line, who, message: `This is the same result as line ${dup}. Remove one of them.` });
      return;
    }
    seen.set(key, line);
    out.rows.push({
      line,
      studentId: student.id,
      studentName: `${student.preferredName ?? student.firstName} ${student.lastName}`,
      kind,
      subject,
      takenOn,
      yearLevel: year,
      score,
      level,
      period,
      action: existing.has(key) ? "update" : "new",
    });
  });
  return out;
}
