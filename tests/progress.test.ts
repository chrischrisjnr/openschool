import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  attendanceBand,
  attendanceRate,
  expectedGrowth,
  growthBand,
  latestNaplanYear,
  median,
  naplanDistribution,
  parseNaplanLevel,
  patGrowth,
  studentFlags,
  summariseGrowth,
  wellbeingStatus,
  weeklyMoodAverages,
  type PatPoint,
  type StudentSignals,
} from "../src/lib/progress/analytics";
import { mondayOf, recentWeeks } from "../src/lib/progress/dates";
import { checkImport, normaliseName, parseDate, parseYearLevel, type RosterStudent } from "../src/lib/progress/importer";
import { familyGrowthSentence } from "../src/lib/progress/words";

const TODAY = "2026-11-23";

const pat = (subject: "Reading" | "Maths", takenOn: string, yearLevel: number, score: number): PatPoint => ({ subject, takenOn, yearLevel, score });

describe("expected growth", () => {
  test("uses the year level at the earlier test, for about a year", () => {
    assert.equal(expectedGrowth("Reading", 1), 10);
    assert.equal(expectedGrowth("Maths", 5), 5);
  });
  test("scales with time between tests, capped between half and double a year", () => {
    assert.equal(expectedGrowth("Reading", 1, 6), 5);
    assert.equal(expectedGrowth("Reading", 1, 1), 5); // never less than half a year
    assert.equal(expectedGrowth("Reading", 1, 60), 20); // never more than two years
  });
  test("clamps year levels outside the table", () => {
    assert.equal(expectedGrowth("Reading", 0), expectedGrowth("Reading", 1));
    assert.equal(expectedGrowth("Reading", 12), expectedGrowth("Reading", 9));
  });
});

describe("growth bands", () => {
  test("above, typical and below", () => {
    assert.equal(growthBand(13, 10), "above");
    assert.equal(growthBand(8, 10), "typical");
    assert.equal(growthBand(4, 10), "below");
  });
  test("small shortfalls for older students aren't flagged (test wobble)", () => {
    // Expected 4: 1 point is under half, but only 3 short — within tolerance.
    assert.equal(growthBand(1, 4), "typical");
    assert.equal(growthBand(0, 4), "below");
    assert.equal(growthBand(-3, 6), "below");
  });
});

describe("PAT growth", () => {
  test("compares the two most recent tests in a subject", () => {
    const g = patGrowth(
      [pat("Reading", "2024-11-10", 1, 100), pat("Reading", "2026-11-09", 3, 121), pat("Reading", "2025-11-11", 2, 112), pat("Maths", "2026-11-09", 3, 90)],
      "Reading",
    );
    assert.ok(g);
    assert.equal(g.from.score, 112);
    assert.equal(g.to.score, 121);
    assert.equal(g.growth, 9);
    assert.equal(g.expected, 8); // Year 2 reading
    assert.equal(g.meetsExpected, true);
    assert.equal(g.band, "typical");
  });
  test("needs two tests", () => {
    assert.equal(patGrowth([pat("Maths", "2026-11-09", 1, 100)], "Maths"), null);
  });
  test("a re-sit a few weeks later still compares with last year's test", () => {
    const g = patGrowth([pat("Maths", "2025-11-01", 2, 110), pat("Maths", "2026-11-02", 3, 119), pat("Maths", "2026-11-20", 3, 120)], "Maths");
    assert.equal(g?.from.takenOn, "2025-11-01");
    assert.equal(g?.growth, 10);
  });
  test("doesn't judge tests taken too close together", () => {
    const g = patGrowth([pat("Maths", "2026-09-01", 3, 120), pat("Maths", "2026-11-01", 3, 119)], "Maths");
    assert.equal(g?.band, null);
    assert.equal(g?.meetsExpected, null);
  });
  test("summarises a class: median growth and share meeting expected", () => {
    const a = patGrowth([pat("Reading", "2025-11-01", 4, 120), pat("Reading", "2026-11-01", 5, 126)], "Reading"); // +6, expected 5
    const b = patGrowth([pat("Reading", "2025-11-01", 4, 120), pat("Reading", "2026-11-01", 5, 122)], "Reading"); // +2
    const c = patGrowth([pat("Reading", "2025-11-01", 4, 130), pat("Reading", "2026-11-01", 5, 140)], "Reading"); // +10
    const s = summariseGrowth([126, 122, 140, 110], [a, b, c, null]);
    assert.equal(s.tested, 4);
    assert.equal(s.averageScore, 125);
    assert.equal(s.withGrowth, 3);
    assert.equal(s.medianGrowth, 6);
    assert.equal(s.meetingExpectedPct, 67);
  });
  test("median handles even and empty lists", () => {
    assert.equal(median([4, 1, 3, 2]), 2.5);
    assert.equal(median([]), null);
  });
});

describe("attendance", () => {
  test("present and late count as attended; all absences count against", () => {
    assert.equal(attendanceRate({ present: 17, late: 1, absent: 1, excused: 1 }), 90);
    assert.equal(attendanceRate({ present: 0, late: 0, absent: 0, excused: 0 }), null);
    assert.equal(attendanceRate({ present: 2, late: 0, absent: 1, excused: 0 }), 66.7);
  });
  test("bands", () => {
    assert.equal(attendanceBand(97), "95");
    assert.equal(attendanceBand(90), "90");
    assert.equal(attendanceBand(89.9), "85");
    assert.equal(attendanceBand(40), "0");
  });
});

describe("NAPLAN", () => {
  const results = [
    { domain: "Numeracy", takenOn: "2026-03-11", yearLevel: 3, level: "strong" as const },
    { domain: "Reading", takenOn: "2026-03-11", yearLevel: 3, level: "exceeding" as const },
    { domain: "Reading", takenOn: "2026-03-11", yearLevel: 3, level: "needs_support" as const },
    { domain: "Reading", takenOn: "2026-03-12", yearLevel: 5, level: "developing" as const },
  ];
  test("distribution per year level and domain, in ACARA order", () => {
    const rows = naplanDistribution(results);
    assert.deepEqual(
      rows.map((r) => `${r.yearLevel} ${r.domain} ${r.total}`),
      ["3 Reading 2", "3 Numeracy 1", "5 Reading 1"],
    );
    assert.deepEqual(rows[0]!.counts, { exceeding: 1, strong: 0, developing: 0, needs_support: 1 });
  });
  test("latest year", () => {
    assert.equal(latestNaplanYear([{ takenOn: "2023-03-10" }, { takenOn: "2025-03-12" }]), 2025);
    assert.equal(latestNaplanYear([]), null);
  });
  test("parses level names", () => {
    assert.equal(parseNaplanLevel("Needs additional support"), "needs_support");
    assert.equal(parseNaplanLevel(" EXCEEDING "), "exceeding");
    assert.equal(parseNaplanLevel("needs_support"), "needs_support");
    assert.equal(parseNaplanLevel("Band 6"), null);
  });
});

describe("wellbeing", () => {
  const weeks = recentWeeks(TODAY, 8);
  test("weeks are Mondays, oldest first", () => {
    assert.equal(mondayOf("2026-11-29"), "2026-11-23"); // Sunday → that week's Monday
    assert.equal(weeks.at(-1), "2026-11-23");
    assert.equal(weeks[0], "2026-10-05");
  });
  test("low when recent check-ins average 2 or less", () => {
    const s = wellbeingStatus(weeks.slice(-3).map((weekOf, i) => ({ weekOf, mood: [2, 1, 3][i]! })));
    assert.equal(s.recentAverage, 2);
    assert.equal(s.low, true);
    assert.equal(s.dropping, false);
  });
  test("dropping when recent is 1.5+ below earlier", () => {
    const moods = [4, 5, 4, 2, 3, 2];
    const s = wellbeingStatus(weeks.slice(0, 6).map((weekOf, i) => ({ weekOf, mood: moods[i]! })));
    assert.equal(s.earlierAverage, 4.3);
    assert.equal(s.recentAverage, 2.3);
    assert.equal(s.dropping, true);
    assert.equal(s.low, false);
  });
  test("one bad week alone is not 'low'", () => {
    assert.equal(wellbeingStatus([{ weekOf: weeks[0]!, mood: 1 }]).low, false);
  });
  test("weekly averages leave gaps for empty weeks", () => {
    const avg = weeklyMoodAverages(
      [
        { weekOf: weeks[0]!, mood: 4 },
        { weekOf: weeks[0]!, mood: 3 },
      ],
      weeks.slice(0, 2),
    );
    assert.deepEqual(avg, [
      { week: weeks[0], average: 3.5, count: 2 },
      { week: weeks[1], average: null, count: 0 },
    ]);
  });
});

describe("flags", () => {
  const quiet: StudentSignals = {
    attendance: { rate: 97, daysMissed: 1 },
    growth: [],
    latestNaplan: [],
    wellbeing: { recentAverage: 4, earlierAverage: 4, low: false, dropping: false },
    openFollowUps: [],
  };
  test("nothing stands out → no flags", () => {
    assert.deepEqual(studentFlags(quiet, TODAY), []);
  });
  test("attendance under 90% once a school week (5 days) is missed", () => {
    assert.equal(studentFlags({ ...quiet, attendance: { rate: 85, daysMissed: 5 } }, TODAY)[0]?.kind, "attendance");
    assert.deepEqual(studentFlags({ ...quiet, attendance: { rate: 84, daysMissed: 3 } }, TODAY), []);
    assert.deepEqual(studentFlags({ ...quiet, attendance: { rate: 80, daysMissed: 1 } }, TODAY), []);
  });
  test("growth, NAPLAN, wellbeing and follow-ups, most urgent first", () => {
    const growth = patGrowth([pat("Reading", "2025-11-01", 3, 121), pat("Reading", "2026-11-01", 4, 118)], "Reading");
    const flags = studentFlags(
      {
        ...quiet,
        growth: [growth],
        latestNaplan: [
          { domain: "Spelling", takenOn: "2026-03-11", yearLevel: 3, level: "needs_support" },
          { domain: "Reading", takenOn: "2026-03-11", yearLevel: 3, level: "needs_support" },
          { domain: "Numeracy", takenOn: "2026-03-11", yearLevel: 3, level: "strong" },
        ],
        wellbeing: { recentAverage: 1.7, earlierAverage: 4.3, low: true, dropping: true },
        openFollowUps: ["2026-12-01", "2026-11-20"],
      },
      TODAY,
    );
    assert.deepEqual(
      flags.map((f) => f.kind),
      ["followup", "wellbeing", "growth", "naplan"],
    );
    assert.equal(flags[0]!.detail, "Mentoring follow-up was due 20 Nov");
    assert.match(flags[1]!.detail, /dropped from 4\.3 to 1\.7/);
    assert.equal(flags[2]!.detail, "PAT Reading went down 3 points since Nov 2025 (typical is about 6)");
    assert.equal(flags[3]!.detail, "Needs additional support in NAPLAN Reading and Spelling (2026)");
  });
  test("future follow-ups don't flag", () => {
    assert.deepEqual(studentFlags({ ...quiet, openFollowUps: ["2026-11-30"] }, TODAY), []);
  });
});

describe("family wording", () => {
  test("celebrates growth without labels", () => {
    const g = patGrowth([pat("Reading", "2025-11-10", 1, 106), pat("Reading", "2026-11-09", 2, 119)], "Reading")!;
    assert.equal(familyGrowthSentence(g), "Reading grew 13 points since last year — more than typical growth for Year 1.");
    const flat = patGrowth([pat("Maths", "2025-11-10", 5, 127), pat("Maths", "2026-11-09", 6, 127)], "Maths")!;
    assert.doesNotMatch(familyGrowthSentence(flat), /below|risk|flag/i);
  });
});

describe("import checks", () => {
  const roster: RosterStudent[] = [
    { id: "mia", firstName: "Mia", lastName: "Nguyen-Walker", preferredName: null, yearLevel: 6 },
    { id: "leo", firstName: "Leo", lastName: "Nguyen-Walker", preferredName: null, yearLevel: 2 },
    { id: "sam1", firstName: "Sam", lastName: "Lee", preferredName: null, yearLevel: 4 },
    { id: "sam2", firstName: "Sam", lastName: "Lee", preferredName: null, yearLevel: 4 },
  ];
  const run = (rows: Record<string, string>[], existing = new Set<string>()) => checkImport({ kind: "pat", rows, roster, existing, today: TODAY });

  test("field parsers", () => {
    assert.equal(normaliseName("NGUYEN-WALKER, Mia"), "mia nguyen walker");
    assert.equal(parseYearLevel("Prep"), 0);
    assert.equal(parseYearLevel("Year 5"), 5);
    assert.equal(parseYearLevel("13"), null);
    assert.equal(parseDate("9/11/2026"), "2026-11-09");
    assert.equal(parseDate("31/02/2026"), null);
    assert.equal(parseDate("2026-11-09"), "2026-11-09");
  });

  test("matches by name and the year level at the time of the test", () => {
    const out = run([
      { student_name: "Mia Nguyen-Walker", year_level: "6", subject: "Reading", date: "2026-11-09", score: "150" },
      // Last year Leo was in Year 1.
      { student_name: "leo nguyen walker", year_level: "1", subject: "maths", date: "9/11/2025", score: "103" },
    ]);
    assert.equal(out.issues.length, 0, JSON.stringify(out.issues));
    assert.deepEqual(
      out.rows.map((r) => [r.studentId, r.subject, r.takenOn, r.yearLevel, r.score]),
      [
        ["mia", "Reading", "2026-11-09", 6, 150],
        ["leo", "Maths", "2025-11-09", 1, 103],
      ],
    );
  });

  test("explains every problem and never guesses", () => {
    const out = run([
      { student_name: "Nobody Here", year_level: "3", subject: "Reading", date: "2026-11-09", score: "120" },
      { student_name: "Sam Lee", year_level: "4", subject: "Reading", date: "2026-11-09", score: "120" },
      { student_name: "Mia Nguyen-Walker", year_level: "5", subject: "Reading", date: "2026-11-09", score: "120" },
      { student_name: "Mia Nguyen-Walker", year_level: "6", subject: "Science", date: "2026-11-09", score: "abc" },
      { student_id: "mia", student_name: "Leo Nguyen-Walker", subject: "Reading", date: "2026-11-09", score: "120" },
      { student_name: "Leo Nguyen-Walker", year_level: "2", subject: "Reading", date: "2027-01-01", score: "120" },
    ]);
    assert.equal(out.rows.length, 0);
    assert.deepEqual(
      out.issues.map((i) => i.line),
      [2, 3, 4, 5, 6, 7],
    );
    assert.match(out.issues[0]!.message, /couldn't find/);
    assert.match(out.issues[1]!.message, /More than one/);
    assert.match(out.issues[2]!.message, /doesn't fit Year 5/);
    assert.match(out.issues[3]!.message, /Reading or Maths/);
    assert.match(out.issues[3]!.message, /scale score/);
    assert.match(out.issues[4]!.message, /belongs to Mia/);
    assert.match(out.issues[5]!.message, /future/);
  });

  test("skips blank template rows, catches duplicates and spots updates", () => {
    const existing = new Set(["mia|pat|reading|2026-11-09"]);
    const out = run(
      [
        { student_id: "mia", student_name: "", year_level: "6", subject: "Reading", date: "", score: "" },
        { student_id: "mia", student_name: "", year_level: "6", subject: "Reading", date: "2026-11-09", score: "151" },
        { student_id: "mia", student_name: "", year_level: "6", subject: "Reading", date: "2026-11-09", score: "152" },
      ],
      existing,
    );
    assert.equal(out.blank, 1);
    assert.equal(out.rows.length, 1);
    assert.equal(out.rows[0]!.action, "update");
    assert.match(out.issues[0]!.message, /same result as line 3/);
  });

  test("rejects a file without the needed columns", () => {
    const out = run([{ student_name: "Mia Nguyen-Walker", result: "150" }]);
    assert.match(out.fileError ?? "", /missing the subject, date, score columns/);
  });

  test("NAPLAN and grades have their own rules", () => {
    const naplan = checkImport({
      kind: "naplan",
      rows: [
        { student_id: "mia", year_level: "5", domain: "Grammar & Punctuation", date: "2025-03-12", level: "Strong" },
        { student_id: "leo", year_level: "2", domain: "Reading", date: "2026-03-12", level: "Strong" },
      ],
      roster,
      existing: new Set(),
      today: TODAY,
    });
    assert.equal(naplan.rows[0]?.subject, "Grammar and Punctuation");
    assert.match(naplan.issues[0]!.message, /Years 3, 5, 7 and 9/);

    const grades = checkImport({
      kind: "grade",
      rows: [{ student_id: "leo", subject: "English", period: "2026 Semester 1", date: "2026-06-26", grade: "b" }],
      roster,
      existing: new Set(),
      today: TODAY,
    });
    assert.equal(grades.rows[0]?.level, "B");
    assert.equal(grades.rows[0]?.yearLevel, 2);
  });
});
