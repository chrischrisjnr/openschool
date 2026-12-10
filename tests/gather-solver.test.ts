import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  classFigures,
  findIssues,
  scorePlacement,
  seededRandom,
  solve,
  type SolverInput,
  type SolverStudent,
} from "../src/lib/gather/solver";
import { buildGraph } from "../src/lib/gather/graph";

/** A realistic year level: n students with mixed genders, levels and needs, each nominating 3 friends. */
function cohort(n: number, classCount: number, seed = 7): SolverInput {
  const rand = seededRandom(seed);
  const students: SolverStudent[] = Array.from({ length: n }, (_, i) => ({
    id: `s${i}`,
    gender: i % 2 ? "f" : "m",
    academic: ((i % 3) + 1) as 1 | 2 | 3,
    learningSupport: i % 7 === 0,
    behaviour: i % 9 === 0,
    eal: i % 5 === 0,
    placed: null,
    locked: false,
  }));
  const friends: Record<string, string[]> = {};
  for (const s of students) {
    const picks = new Set<string>();
    while (picks.size < 3) {
      const j = Math.floor(rand() * n);
      if (`s${j}` !== s.id) picks.add(`s${j}`);
    }
    friends[s.id] = [...picks];
  }
  return { classCount, students, friends, together: [], apart: [] };
}

describe("Gather solver", () => {
  test("places every student and keeps class sizes within one", () => {
    const input = cohort(50, 2);
    const { placement } = solve(input);
    assert.equal(Object.keys(placement).length, 50);
    const sizes = classFigures(input.students, placement, 2).map((f) => f.size);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `sizes ${sizes}`);
  });

  test("never breaks keep-apart rules and honours keep-together", () => {
    const input = cohort(48, 3);
    input.apart = [["s1", "s2"], ["s3", "s4"], ["s5", "s6"], ["s1", "s4"]];
    input.together = [["s10", "s11"], ["s12", "s13"]];
    // Make the apart pairs best friends to tempt the solver.
    input.friends.s1 = ["s2", "s4"];
    input.friends.s2 = ["s1"];
    const { placement } = solve(input);
    const issues = findIssues(input, placement);
    assert.deepEqual(issues.apartBroken, []);
    assert.deepEqual(issues.togetherBroken, []);
  });

  test("gives (almost) every student at least one nominated friend", () => {
    const input = cohort(60, 3);
    const { placement } = solve(input);
    const { friendless } = findIssues(input, placement);
    assert.ok(friendless.length <= 1, `${friendless.length} friendless`);
  });

  test("balances gender and needs across classes", () => {
    const input = cohort(60, 3);
    const { placement } = solve(input);
    const figs = classFigures(input.students, placement, 3);
    const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
    assert.ok(spread(figs.map((f) => f.girls)) <= 2, "girls balanced");
    assert.ok(spread(figs.map((f) => f.behaviour)) <= 1, "behaviour needs spread");
    assert.ok(spread(figs.map((f) => f.learningSupport)) <= 1, "learning support spread");
  });

  test("locked students stay where staff put them", () => {
    const input = cohort(30, 2);
    input.students[0] = { ...input.students[0]!, placed: 1, locked: true };
    input.students[1] = { ...input.students[1]!, placed: 1, locked: true };
    input.apart = [["s0", "s1"]]; // impossible to satisfy without moving a locked student
    const { placement, cost } = solve(input);
    assert.equal(placement.s0, 1);
    assert.equal(placement.s1, 1);
    assert.equal(cost.apart, 1000, "the clash is reported, not hidden");
  });

  test("is repeatable and beats a naive split", () => {
    const input = cohort(40, 2);
    const a = solve(input, { seed: 1 });
    const b = solve(input, { seed: 1 });
    assert.deepEqual(a.placement, b.placement);
    const naive = Object.fromEntries(input.students.map((s, i) => [s.id, i < 20 ? 0 : 1]));
    assert.ok(a.cost.total < scorePlacement(input, naive).total);
  });

  test("handles empty and single-class rounds", () => {
    assert.deepEqual(solve({ classCount: 2, students: [], friends: {}, together: [], apart: [] }).placement, {});
    const one = cohort(5, 1);
    assert.deepEqual(new Set(Object.values(solve(one).placement)), new Set([0]));
  });
});

describe("Gather relationship graph", () => {
  const students = [
    { id: "a", name: "Ann A", firstName: "Ann", cluster: 0 },
    { id: "b", name: "Ben B", firstName: "Ben", cluster: 0 },
    { id: "c", name: "Cat C", firstName: "Cat", cluster: 1 },
    { id: "d", name: "Dan D", firstName: "Dan", cluster: -1 },
  ];
  const friends = { a: ["b", "c"], b: ["a"], c: ["a"], d: ["zzz"] };

  test("mutual choices become one edge; one-way choices keep direction", () => {
    const g = buildGraph(students, friends, []);
    const f = g.edges.filter((e) => e.kind === "friend");
    assert.equal(f.length, 2, "a<->b and a<->c, each drawn once");
    assert.ok(f.every((e) => e.kind === "friend" && e.mutual));
    assert.equal(f.find((e) => [e.source, e.target].includes("c"))?.sameClass, false);
  });

  test("ignores unknown students and counts friends in the same class", () => {
    const g = buildGraph(students, friends, [{ a: "a", b: "c", kind: "apart" }]);
    const ann = g.nodes.find((n) => n.id === "a")!;
    assert.equal(ann.chose, 2);
    assert.equal(ann.choseTogether, 1);
    assert.equal(g.nodes.find((n) => n.id === "d")!.chose, 0, "a friend outside the round doesn't count");
    assert.equal(g.edges.filter((e) => e.kind === "apart").length, 1);
  });

  test("is deterministic, keeps nodes on the canvas and groups by class", () => {
    const one = buildGraph(students, friends, []);
    const two = buildGraph(students, friends, []);
    assert.deepEqual(one.nodes, two.nodes);
    for (const n of one.nodes) {
      assert.ok(n.x >= 0 && n.x <= one.width && n.y >= 0 && n.y <= one.height);
    }
    assert.deepEqual(one.clusters.map((c) => c.index), [-1, 0, 1], "unplaced first, then classes");
    const stacked = buildGraph(students, friends, [], { maxColumns: 1 });
    assert.ok(stacked.height > stacked.width, "phones stack classes vertically");
  });
});
