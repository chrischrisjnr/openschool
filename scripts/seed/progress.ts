/**
 * Demo data for Progress: several years of PAT, NAPLAN and report grades,
 * eight weeks of wellbeing check-ins and a handful of mentoring notes.
 *
 * Every date is worked out from "today" (the demo clock), so the history
 * always lines up. Each student gets a hidden reading and maths "ability" and
 * a growth rate; every result is drawn from those, so a student's PAT,
 * NAPLAN and grades tell one consistent story. A few students have a fixed
 * story so the "students to check in on" list is interesting.
 */
import type { DB } from "../../src/db/connection";
import { newId } from "../../src/db/ids";
import { assessments, mentorNotes, wellbeingCheckins, type MentorNoteCategory, type NaplanLevel, type Student } from "../../src/db/schema";
import { termFor, zonedTime } from "../../src/lib/assemble/dates";
import { dayKey } from "../../src/lib/format";
import { EXPECTED_ANNUAL_PAT_GROWTH, NAPLAN_DOMAINS, REPORT_SUBJECTS, type PatSubject } from "../../src/lib/progress/constants";
import { addDays, mondayOf, recentWeeks } from "../../src/lib/progress/dates";
import { rng, type SeedContext } from "./core";

type Row = typeof assessments.$inferInsert;

/** A student's story: abilities (z-scores) and how fast they grow (1 = typical). */
type Profile = { z: Record<PatSubject, number>; pace: Record<PatSubject, number> };

/** Overrides for students with a fixed story. */
type Story = {
  profile?: Partial<Profile>;
  /** Exact PAT scores by calendar year, e.g. { Reading: { 2025: 106, 2026: 119 } }. */
  pat?: Partial<Record<PatSubject, Record<number, number>>>;
  naplan?: Partial<Record<string, NaplanLevel>>;
  grades?: Partial<Record<string, string>>;
  moods?: number[];
  notes?: string[];
};

export async function seedProgress(db: DB, ctx: SeedContext) {
  const r = rng(7311);
  const tz = ctx.school.timezone;
  const today = dayKey(new Date(), tz);
  const thisYear = Number(today.slice(0, 4));
  const normal = () => Math.sqrt(-2 * Math.log(1 - r.next())) * Math.cos(2 * Math.PI * r.next());
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

  const [mia, leo] = ctx.demoChildren as [Student, Student];
  const inClass = (name: string) => {
    const cls = ctx.classes.find((c) => c.name === name)!;
    return ctx.students.filter((s) => s.classId === cls.id && s.id !== mia.id && s.id !== leo.id);
  };
  const teacherOf = (s: Student) => ctx.classes.find((c) => c.id === s.classId)?.teacherId ?? ctx.teacher.id;

  /* ---------------- Fixed stories ---------------- */

  const [quietDrop] = inClass("4A"); // reading slipped, mood dropping, follow-up overdue
  const [needsSupport] = inClass("3B"); // NAPLAN Year 3 needs support in reading & spelling
  const [lowMood] = inClass("5A"); // tough few weeks, follow-up due today
  const [flatMaths] = inClass("6B"); // maths hasn't moved
  const sixA = inClass("6A");
  const [goalSetter, missingFriend] = [sixA[2], sixA[3]];

  const stories = new Map<string, Story>([
    [
      mia.id,
      {
        profile: { z: { Reading: 2.1, Maths: 0.7 }, pace: { Reading: 1.05, Maths: 1.35 } },
        // Reading strong all along; maths catching up fast.
        pat: { Reading: { [thisYear - 1]: 155, [thisYear]: 161 }, Maths: { [thisYear - 1]: 150, [thisYear]: 158 } },
        naplan: { Reading: "exceeding", Writing: "exceeding", Spelling: "strong", "Grammar and Punctuation": "exceeding", Numeracy: "strong" },
        grades: { English: "A", Mathematics: "B", Science: "A", HASS: "B" },
        moods: [4, 5, 4, 4, 5, 4, 5],
      },
    ],
    [
      leo.id,
      {
        profile: { z: { Reading: 0.4, Maths: 0.1 }, pace: { Reading: 1.3, Maths: 1 } },
        pat: { Reading: { [thisYear - 1]: 106, [thisYear]: 119 }, Maths: { [thisYear - 1]: 103, [thisYear]: 112 } },
        grades: { English: "B", Mathematics: "C", Science: "B", HASS: "C" },
      },
    ],
  ]);
  if (quietDrop)
    stories.set(quietDrop.id, {
      profile: { z: { Reading: -0.3, Maths: -0.2 }, pace: { Reading: 0.9, Maths: 0.9 } },
      pat: { Reading: { [thisYear - 1]: 121, [thisYear]: 118 } },
      moods: [4, 4, 5, 4, 2, 2, 1],
      notes: ["Seemed flat during reading groups and said they were tired. Mum mentioned a new baby at home."],
    });
  if (needsSupport)
    stories.set(needsSupport.id, {
      profile: { z: { Reading: -1.6, Maths: -0.6 }, pace: { Reading: 1, Maths: 1 } },
      naplan: { Reading: "needs_support", Spelling: "needs_support", Writing: "developing", "Grammar and Punctuation": "developing", Numeracy: "developing" },
      grades: { English: "D", Mathematics: "C", Science: "C", HASS: "C" },
    });
  if (lowMood) stories.set(lowMood.id, { moods: [3, 2, 2, 1, 2, 2, 2], notes: ["Friendship trouble at lunchtimes. Linked with the wellbeing team."] });
  if (flatMaths)
    stories.set(flatMaths.id, {
      profile: { z: { Reading: 0.2, Maths: -0.4 }, pace: { Reading: 1, Maths: 0.8 } },
      pat: { Maths: { [thisYear - 1]: 127, [thisYear]: 127 } },
    });
  if (missingFriend) stories.set(missingFriend.id, { moods: [5, 4, 5, 4, 3, 3, 2] });

  /* ---------------- Assessments ---------------- */

  const rows: Row[] = [];
  const latestPatYear = today >= `${thisYear}-11-09` ? thisYear : thisYear - 1;
  const latestNaplanYear = today >= `${thisYear}-03-11` ? thisYear : thisYear - 1;
  const semesters = [thisYear - 1, thisYear]
    .flatMap((y) => [
      { period: `${y} Semester 1`, date: `${y}-06-26`, year: y },
      { period: `${y} Semester 2`, date: `${y}-12-11`, year: y },
    ])
    .filter((s) => s.date <= today)
    .slice(-3);

  const base = (s: Student, row: Omit<Row, "id" | "schoolId" | "studentId" | "source">): Row => ({
    id: newId(),
    schoolId: ctx.school.id,
    studentId: s.id,
    source: "import",
    ...row,
  });

  const naplanLevel = (z: number): NaplanLevel => (z > 1 ? "exceeding" : z > -0.5 ? "strong" : z > -1.6 ? "developing" : "needs_support");
  const grade = (z: number) => (z > 1.4 ? "A" : z > 0.5 ? "B" : z > -0.9 ? "C" : z > -1.8 ? "D" : "E");

  for (const s of ctx.students) {
    const story = stories.get(s.id) ?? {};
    const zR = story.profile?.z?.Reading ?? normal();
    const zM = story.profile?.z?.Maths ?? clamp(0.6 * zR + 0.8 * normal(), -2.5, 2.5);
    const profile: Profile = {
      z: { Reading: zR, Maths: zM },
      pace: {
        Reading: story.profile?.pace?.Reading ?? clamp(1 + 0.18 * normal(), 0.6, 1.5),
        Maths: story.profile?.pace?.Maths ?? clamp(1 + 0.18 * normal(), 0.6, 1.5),
      },
    };

    // PAT Reading and Maths each November from Year 1 (Foundation isn't tested).
    for (const subject of ["Reading", "Maths"] as const) {
      let score = (subject === "Reading" ? 104 : 102) + 9 * profile.z[subject];
      for (let year = 1; year <= s.yearLevel; year++) {
        const calendarYear = thisYear - (s.yearLevel - year);
        if (year > 1) score += EXPECTED_ANNUAL_PAT_GROWTH[subject][year - 1]! * profile.pace[subject];
        if (calendarYear > latestPatYear) continue;
        const fixed = story.pat?.[subject]?.[calendarYear];
        const measured = fixed ?? Math.round(score + 1.2 * normal());
        rows.push(base(s, { kind: "pat", subject, takenOn: `${calendarYear}-11-${String(r.int(3, 13)).padStart(2, "0")}`, yearLevel: year, score: measured, level: null, period: null }));
      }
    }

    // NAPLAN in March of Years 3 and 5, for the last few years.
    for (const year of [3, 5]) {
      const calendarYear = thisYear - (s.yearLevel - year);
      if (s.yearLevel < year || calendarYear > latestNaplanYear || calendarYear < thisYear - 4) continue;
      for (const domain of NAPLAN_DOMAINS) {
        const z = (domain === "Numeracy" ? profile.z.Maths : profile.z.Reading) * 0.9 + 0.35 * normal();
        const level = story.naplan?.[domain] ?? naplanLevel(z);
        const levelZ = { exceeding: 1.4, strong: 0.2, developing: -0.9, needs_support: -1.8 }[level];
        const scaled = Math.round((year === 3 ? 420 : 500) + 65 * (levelZ + 0.25 * normal()));
        rows.push(base(s, { kind: "naplan", subject: domain, takenOn: `${calendarYear}-03-${11 + NAPLAN_DOMAINS.indexOf(domain) % 3}`, yearLevel: year, score: scaled, level, period: null }));
      }
    }

    // Report grades for the last three semesters.
    for (const sem of semesters) {
      const year = s.yearLevel - (thisYear - sem.year);
      if (year < 0) continue;
      for (const subject of REPORT_SUBJECTS) {
        const z =
          subject === "English" ? profile.z.Reading : subject === "Mathematics" ? profile.z.Maths : (profile.z.Reading + profile.z.Maths) / 2;
        const isLatest = sem === semesters.at(-1);
        const level = (isLatest ? story.grades?.[subject] : undefined) ?? grade(z * 0.8 + 0.45 * normal());
        rows.push(base(s, { kind: "grade", subject, takenOn: sem.date, yearLevel: year, score: null, level, period: sem.period }));
      }
    }
  }
  for (let i = 0; i < rows.length; i += 500) db.insert(assessments).values(rows.slice(i, i + 500)).run();

  /* ---------------- Wellbeing check-ins (Years 3–6) ---------------- */

  const termStart = mondayOf(termFor(today).start);
  const weeks = recentWeeks(today, 8);
  const pastWeeks = weeks.slice(0, -1).filter((w) => w >= termStart).slice(-7);
  const thisWeek = weeks.at(-1)!;
  // Notes match the mood they're written with.
  const LOW_NOTES = ["Tired this week", "I miss my old school friends", "My dog is sick", "Didn't sleep well", "Someone was mean at lunch"];
  const HIGH_NOTES = ["Had fun at sport today", "Excited for camp!", "Swimming was great", "I finished my chapter book"];
  const noteFor = (mood: number) => r.pick(mood <= 2 ? LOW_NOTES : mood >= 4 ? HIGH_NOTES : [...LOW_NOTES, ...HIGH_NOTES]);
  const checkins: (typeof wellbeingCheckins.$inferInsert)[] = [];
  for (const s of ctx.students) {
    if (s.yearLevel < 3) continue;
    const story = stories.get(s.id);
    const baseline = 3.4 + r.next() * 1.3;
    const recorder = s.userId ?? teacherOf(s);
    pastWeeks.forEach((weekOf, i) => {
      const fixed = story?.moods?.[story.moods.length - pastWeeks.length + i];
      if (!fixed && r.chance(0.12)) return; // the odd missed week
      const mood = fixed ?? clamp(Math.round(baseline + 0.8 * normal()), 1, 5);
      checkins.push({
        id: newId(),
        studentId: s.id,
        weekOf,
        mood,
        note: (fixed !== undefined && fixed <= 2) || r.chance(0.08) ? noteFor(mood) : null,
        recordedBy: recorder,
        createdAt: zonedTime(addDays(weekOf, r.int(0, 4)), "14:30", tz),
      });
    });
    // A few have already checked in this week (not Mia — she can try it).
    if (s.id !== mia.id && !story && r.chance(0.15) && thisWeek <= today) {
      checkins.push({ id: newId(), studentId: s.id, weekOf: thisWeek, mood: clamp(Math.round(baseline), 1, 5), note: null, recordedBy: recorder, createdAt: new Date() });
    }
  }
  for (let i = 0; i < checkins.length; i += 500) db.insert(wellbeingCheckins).values(checkins.slice(i, i + 500)).run();

  /* ---------------- Mentoring notes ---------------- */

  const daysAgo = (n: number) => zonedTime(addDays(today, -n), "15:40", tz);
  const notes: (typeof mentorNotes.$inferInsert)[] = [];
  const note = (s: Student | undefined, category: MentorNoteCategory, body: string, ago: number, followUpIn: number | null, resolved = false) => {
    if (!s) return;
    notes.push({
      id: newId(),
      studentId: s.id,
      authorId: teacherOf(s),
      category,
      body,
      followUpOn: followUpIn === null ? null : addDays(today, followUpIn),
      resolved,
      createdAt: daysAgo(ago),
    });
  };
  for (const [id, story] of stories) {
    const s = ctx.students.find((x) => x.id === id);
    story.notes?.forEach((body, i) => note(s, "wellbeing", body, 10 + i, id === lowMood?.id ? 0 : -3));
  }
  note(needsSupport, "academic", "Started the small-group phonics program (Tue/Thu). Reading recovery assessment booked.", 40, 14);
  note(needsSupport, "family", "Rang Dad to talk through NAPLAN results — keen to do home reading together each night.", 60, null, true);
  note(flatMaths, "academic", "Finding fractions and decimals hard. Trying hands-on materials and extra check-ins.", 21, 7);
  note(goalSetter, "goal", "Goal: read two chapter books this term and write a review for the class blog.", 30, 18);
  note(mia, "goal", "Mia wants to stretch herself in maths — joined the Maths Olympiad group.", 50, null, true);
  note(sixA[0], "behaviour", "Some silly behaviour at the bus stop. Chatted together and agreed on a plan — all good since.", 35, null, true);
  if (notes.length) db.insert(mentorNotes).values(notes).run();
}
