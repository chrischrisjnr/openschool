/**
 * Gather demo data:
 * - "2027 classes · Year 4": the current Year 3s (3A + 3B) with full teacher
 *   input, friend choices, a few rules and family notes — ready to
 *   Auto-arrange.
 * - "2027 classes · Year 3": the current Year 2s, still collecting input, so
 *   the demo parent can leave a note about Leo.
 */
import type { DB } from "../../src/db/connection";
import { newId } from "../../src/db/ids";
import {
  placementLinks,
  placementRequests,
  placementRounds,
  placementStudents,
  type Student,
} from "../../src/db/schema";
import { rng, type SeedContext } from "./core";

const GIRLS = new Set([
  "Olivia", "Charlotte", "Amelia", "Isla", "Ava", "Matilda", "Grace", "Willow", "Ruby", "Harper",
  "Zara", "Ivy", "Sienna", "Chloe", "Aria", "Priya", "Mei", "Layla", "Sofia", "Evie",
  "Ella", "Lily", "Aisha", "Poppy", "Maya", "Mia",
]);

const NOTES = [
  "Settles best near the front; responds well to clear routines.",
  "Very capable reader — would love extension.",
  "New to the school in Term 2, still building friendships.",
  "Works well as a buddy for quieter students.",
  "Has a speech therapy session on Tuesday mornings.",
];

export async function seedGather(db: DB, ctx: SeedContext) {
  const r = rng(4040);
  const inYear = (year: number) => ctx.students.filter((s) => s.yearLevel === year);
  const classOf = new Map(ctx.classes.map((c) => [c.id, c.name]));

  /** Friend choices: mostly current classmates, sometimes someone from the other class. */
  const nominate = (roundId: string, list: Student[], who: Student[], count: number) => {
    for (const s of who) {
      const mates = list.filter((o) => o.id !== s.id && (o.classId === s.classId || r.chance(0.25)));
      const picks: Student[] = [];
      while (picks.length < count && picks.length < mates.length) {
        const p = r.pick(mates);
        if (!picks.includes(p)) picks.push(p);
      }
      db.insert(placementLinks)
        .values(
          picks.map((p, i) => ({
            id: newId(),
            roundId,
            studentId: s.id,
            otherId: p.id,
            kind: "friend" as const,
            rank: i + 1,
          })),
        )
        .run();
    }
  };

  const familyNote = (roundId: string, s: Student, body: string) => {
    const parentId = ctx.guardiansByStudent.get(s.id)?.[0];
    if (!parentId) return;
    db.insert(placementRequests).values({ id: newId(), roundId, studentId: s.id, userId: parentId, body }).run();
  };

  // ---- Year 3 → Year 4: ready to arrange --------------------------------
  const y3 = inYear(3);
  const round4 = newId();
  db.insert(placementRounds)
    .values({
      id: round4,
      schoolId: ctx.school.id,
      name: "2027 classes · Year 4",
      fromYearLevel: 3,
      classNames: ["4A", "4B"],
      friendsPerStudent: 3,
      status: "collecting",
      createdBy: ctx.principal.id,
    })
    .run();
  db.insert(placementStudents)
    .values(
      y3.map((s, i) => ({
        roundId: round4,
        studentId: s.id,
        gender: GIRLS.has(s.firstName) ? ("f" as const) : ("m" as const),
        academic: r.pick([1, 2, 2, 2, 3, 3]),
        learningSupport: r.chance(0.15),
        behaviour: i % 9 === 4,
        eal: r.chance(0.18),
        notes: r.chance(0.2) ? r.pick(NOTES) : null,
      })),
    )
    .run();
  // Two students haven't chosen yet — realistic, and shows the "still to choose" list.
  nominate(round4, y3, y3.slice(0, y3.length - 2), 3);

  // Rules: two pairs to keep apart (one from each current class), one pair to keep together.
  const fromClass = (name: string) => y3.filter((s) => classOf.get(s.classId ?? "") === name);
  const [a1, a2, a3] = fromClass("3A");
  const [b1, b2] = fromClass("3B");
  const rules: { a: Student | undefined; b: Student | undefined; kind: "apart" | "together"; reason: string }[] = [
    { a: a1, b: a2, kind: "apart", reason: "Ongoing conflict this year — both do better apart." },
    { a: b1, b: b2, kind: "apart", reason: "Distract each other; parents agree." },
    { a: a3, b: b1, kind: "together", reason: "Support each other well — recommended by the wellbeing team." },
  ];
  for (const rule of rules) {
    if (!rule.a || !rule.b) continue;
    db.insert(placementLinks)
      .values({
        id: newId(),
        roundId: round4,
        studentId: rule.a.id,
        otherId: rule.b.id,
        kind: rule.kind,
        reason: rule.reason,
        createdBy: ctx.principal.id,
      })
      .run();
  }
  const [n1, n2] = [y3[5], y3[14]];
  if (n1) familyNote(round4, n1, `${n1.firstName} has had a tricky year socially. A calm classroom and one or two kind friends would make a big difference. Thank you!`);
  if (n2) familyNote(round4, n2, `We're moving house in January but staying at Wattle Creek. ${n2.firstName} is really excited about Year 4!`);

  // ---- Year 2 → Year 3: still collecting --------------------------------
  const y2 = inYear(2);
  const round3 = newId();
  db.insert(placementRounds)
    .values({
      id: round3,
      schoolId: ctx.school.id,
      name: "2027 classes · Year 3",
      fromYearLevel: 2,
      classNames: ["3A", "3B"],
      friendsPerStudent: 3,
      status: "collecting",
      createdBy: ctx.principal.id,
    })
    .run();
  db.insert(placementStudents)
    .values(
      y2.map((s, i) => ({
        roundId: round3,
        studentId: s.id,
        // Teachers are part-way through: the first five have input.
        gender: i < 5 ? (GIRLS.has(s.firstName) ? ("f" as const) : ("m" as const)) : null,
        academic: i < 5 ? r.pick([1, 2, 2, 3]) : null,
      })),
    )
    .run();
  nominate(round3, y2, y2.slice(0, 4), 3);
}
