/**
 * Gather's class placement solver.
 *
 * Pure functions only (no database, no "server-only") so they run in tests,
 * on the server for "Auto-arrange", and in the browser to show live balance
 * figures while staff drag students between classes.
 *
 * How it works
 * ------------
 * A placement is scored by a *cost*: lower is better. Rules are weighted so
 * that hard rules (keep apart / keep together) always outweigh balance:
 *
 *   keep-apart broken      1000 each      (never acceptable)
 *   keep-together broken    400 each
 *   friendless student       60 each      (nominated friends, but none placed with them)
 *   each friend missed     4 / rank       (first choices matter most)
 *   class size             30 × (size − ideal)²
 *   balance             weight × (count − ideal)²  for gender, academic level,
 *                                          learning support, behaviour, EAL
 *
 * The solver starts from a sensible spread ("deal the cards" by need and
 * level), then improves it with simulated annealing: thousands of random
 * moves and swaps, keeping improvements and occasionally accepting a worse
 * step early on so it doesn't get stuck. A seeded random generator makes
 * results repeatable. Locked students never move.
 */

export type Gender = "f" | "m" | "x";
export type Academic = 1 | 2 | 3;

export type SolverStudent = {
  id: string;
  gender: Gender | null;
  academic: Academic | null;
  learningSupport: boolean;
  behaviour: boolean;
  eal: boolean;
  /** Current class index, or null if not placed yet. */
  placed: number | null;
  locked: boolean;
};

export type SolverInput = {
  classCount: number;
  students: SolverStudent[];
  /** studentId → nominated friend ids, best first. */
  friends: Record<string, string[]>;
  together: [string, string][];
  apart: [string, string][];
};

/** studentId → class index */
export type Placement = Record<string, number>;

export const WEIGHTS = {
  apart: 1000,
  together: 400,
  friendless: 60,
  friendMissed: 4,
  size: 30,
  gender: 8,
  academic: 6,
  learningSupport: 15,
  behaviour: 20,
  eal: 6,
} as const;

export type CostBreakdown = {
  total: number;
  apart: number;
  together: number;
  friendless: number;
  friendMissed: number;
  size: number;
  balance: number;
};

/* ------------------------------------------------------------------ */
/* Compiled form: integer indexes so scoring is fast in the hot loop.   */
/* ------------------------------------------------------------------ */

type Compiled = {
  n: number;
  k: number;
  ids: string[];
  /** Per balance feature: per student 0/1 membership, its weight and ideal per class. */
  features: { member: Uint8Array; weight: number; ideal: number }[];
  friends: number[][];
  together: [number, number][];
  apart: [number, number][];
  locked: Uint8Array;
};

function compile(input: SolverInput): Compiled {
  const { students, classCount: k } = input;
  const n = students.length;
  const index = new Map(students.map((s, i) => [s.id, i]));
  const feature = (weight: number, test: (s: SolverStudent) => boolean) => {
    const member = new Uint8Array(n);
    let count = 0;
    students.forEach((s, i) => {
      if (test(s)) {
        member[i] = 1;
        count++;
      }
    });
    return { member, weight, ideal: count / k };
  };
  const pairs = (list: [string, string][]) =>
    list
      .map(([a, b]) => [index.get(a), index.get(b)] as const)
      .filter((p): p is readonly [number, number] => p[0] !== undefined && p[1] !== undefined && p[0] !== p[1])
      .map(([a, b]) => [a, b] as [number, number]);

  return {
    n,
    k,
    ids: students.map((s) => s.id),
    features: [
      feature(WEIGHTS.gender, (s) => s.gender === "f"),
      feature(WEIGHTS.gender, (s) => s.gender === "m"),
      feature(WEIGHTS.academic, (s) => s.academic === 1),
      feature(WEIGHTS.academic, (s) => s.academic === 2),
      feature(WEIGHTS.academic, (s) => s.academic === 3),
      feature(WEIGHTS.learningSupport, (s) => s.learningSupport),
      feature(WEIGHTS.behaviour, (s) => s.behaviour),
      feature(WEIGHTS.eal, (s) => s.eal),
    ],
    friends: students.map((s) =>
      (input.friends[s.id] ?? []).map((f) => index.get(f)).filter((i): i is number => i !== undefined),
    ),
    together: pairs(input.together),
    apart: pairs(input.apart),
    locked: Uint8Array.from(students.map((s) => (s.locked && s.placed !== null ? 1 : 0))),
  };
}

function cost(c: Compiled, cls: Int32Array): CostBreakdown {
  const out: CostBreakdown = { total: 0, apart: 0, together: 0, friendless: 0, friendMissed: 0, size: 0, balance: 0 };
  for (const [a, b] of c.apart) if (cls[a] === cls[b]) out.apart += WEIGHTS.apart;
  for (const [a, b] of c.together) if (cls[a] !== cls[b]) out.together += WEIGHTS.together;
  for (let i = 0; i < c.n; i++) {
    const list = c.friends[i]!;
    if (!list.length) continue;
    let any = false;
    for (let r = 0; r < list.length; r++) {
      if (cls[list[r]!] === cls[i]) any = true;
      else out.friendMissed += WEIGHTS.friendMissed / (r + 1);
    }
    if (!any) out.friendless += WEIGHTS.friendless;
  }
  const size = new Float64Array(c.k);
  for (let i = 0; i < c.n; i++) size[cls[i]!]!++;
  const idealSize = c.n / c.k;
  for (let j = 0; j < c.k; j++) out.size += WEIGHTS.size * (size[j]! - idealSize) ** 2;
  const counts = new Float64Array(c.k);
  for (const f of c.features) {
    if (f.ideal === 0) continue;
    counts.fill(0);
    for (let i = 0; i < c.n; i++) if (f.member[i]) counts[cls[i]!]!++;
    for (let j = 0; j < c.k; j++) out.balance += f.weight * (counts[j]! - f.ideal) ** 2;
  }
  out.total = out.apart + out.together + out.friendless + out.friendMissed + out.size + out.balance;
  return out;
}

/** Deterministic PRNG (mulberry32). */
export function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A sensible first spread: locked students stay put; everyone else is dealt
 * out like cards — highest needs first — to whichever class is smallest.
 */
function initial(c: Compiled, input: SolverInput): Int32Array {
  const cls = new Int32Array(c.n).fill(-1);
  const size = new Array<number>(c.k).fill(0);
  input.students.forEach((s, i) => {
    if (c.locked[i]) {
      cls[i] = s.placed!;
      size[s.placed!]!++;
    }
  });
  const need = (s: SolverStudent) =>
    (s.behaviour ? 8 : 0) + (s.learningSupport ? 4 : 0) + (s.eal ? 2 : 0) + (s.academic ?? 2);
  const order = input.students
    .map((s, i) => ({ s, i }))
    .filter(({ i }) => !c.locked[i])
    .sort((a, b) => need(b.s) - need(a.s) || (a.s.gender ?? "").localeCompare(b.s.gender ?? "") || a.i - b.i);
  for (const { i } of order) {
    let best = 0;
    for (let j = 1; j < c.k; j++) if (size[j]! < size[best]!) best = j;
    cls[i] = best;
    size[best]!++;
  }
  return cls;
}

export type SolveOptions = {
  seed?: number;
  /** Number of improvement steps. 40k takes well under a second for a year level. */
  iterations?: number;
};

export type SolveResult = { placement: Placement; cost: CostBreakdown };

/** Arrange students into classes. Locked students keep their class. */
export function solve(input: SolverInput, { seed = 2027, iterations = 40_000 }: SolveOptions = {}): SolveResult {
  const c = compile(input);
  if (c.n === 0 || c.k < 1) return { placement: {}, cost: cost(c, new Int32Array(0)) };
  if (c.k === 1) {
    const placement = Object.fromEntries(c.ids.map((id) => [id, 0]));
    return { placement, cost: cost(c, new Int32Array(c.n)) };
  }

  const rand = seededRandom(seed);
  const movable = [...Array(c.n).keys()].filter((i) => !c.locked[i]);
  let cls = initial(c, input);
  let current = cost(c, cls).total;
  let best = cls.slice();
  let bestCost = current;

  const t0 = 25;
  const t1 = 0.05;
  for (let step = 0; step < iterations && movable.length; step++) {
    const temp = t0 * (t1 / t0) ** (step / iterations);
    const a = movable[Math.floor(rand() * movable.length)]!;
    const from = cls[a]!;
    let b = -1;
    let to: number;
    if (rand() < 0.5 && movable.length > 1) {
      // Swap two students in different classes (keeps sizes the same).
      b = movable[Math.floor(rand() * movable.length)]!;
      if (cls[b] === from) continue;
      to = cls[b]!;
      cls[a] = to;
      cls[b] = from;
    } else {
      // Move one student to another class.
      to = (from + 1 + Math.floor(rand() * (c.k - 1))) % c.k;
      cls[a] = to;
    }
    const next = cost(c, cls).total;
    const delta = next - current;
    if (delta <= 0 || rand() < Math.exp(-delta / temp)) {
      current = next;
      if (current < bestCost) {
        bestCost = current;
        best = cls.slice();
      }
    } else {
      cls[a] = from;
      if (b >= 0) cls[b] = to;
    }
  }
  cls = best;
  return {
    placement: Object.fromEntries(c.ids.map((id, i) => [id, cls[i]!])),
    cost: cost(c, cls),
  };
}

/** Score any placement (e.g. after a manual drag) with the same rules. */
export function scorePlacement(input: SolverInput, placement: Placement): CostBreakdown {
  const c = compile(input);
  const cls = Int32Array.from(c.ids.map((id) => placement[id] ?? 0));
  return cost(c, cls);
}

/* ------------------------------------------------------------------ */
/* Plain-English checks and per-class figures for the board             */
/* ------------------------------------------------------------------ */

export type ClassFigures = {
  size: number;
  girls: number;
  boys: number;
  /** Students at academic level 1, 2 and 3 (unknown not counted). */
  academic: [number, number, number];
  learningSupport: number;
  behaviour: number;
  eal: number;
};

export function classFigures(students: SolverStudent[], placement: Placement, classCount: number): ClassFigures[] {
  const out: ClassFigures[] = Array.from({ length: classCount }, () => ({
    size: 0,
    girls: 0,
    boys: 0,
    academic: [0, 0, 0],
    learningSupport: 0,
    behaviour: 0,
    eal: 0,
  }));
  for (const s of students) {
    const j = placement[s.id];
    if (j === undefined || j < 0 || j >= classCount) continue;
    const f = out[j]!;
    f.size++;
    if (s.gender === "f") f.girls++;
    if (s.gender === "m") f.boys++;
    if (s.academic) f.academic[s.academic - 1] = f.academic[s.academic - 1]! + 1;
    if (s.learningSupport) f.learningSupport++;
    if (s.behaviour) f.behaviour++;
    if (s.eal) f.eal++;
  }
  return out;
}

export type PlacementIssues = {
  /** Students who nominated friends but have none in their class. */
  friendless: string[];
  /** Keep-apart pairs placed together. */
  apartBroken: [string, string][];
  /** Keep-together pairs split up. */
  togetherBroken: [string, string][];
  /** Students not placed in any class. */
  unplaced: string[];
};

export function findIssues(input: SolverInput, placement: Placement): PlacementIssues {
  const at = (id: string) => placement[id];
  const known = new Set(input.students.map((s) => s.id));
  return {
    friendless: input.students
      .filter((s) => {
        const list = (input.friends[s.id] ?? []).filter((f) => known.has(f));
        return list.length > 0 && at(s.id) !== undefined && !list.some((f) => at(f) === at(s.id));
      })
      .map((s) => s.id),
    apartBroken: input.apart.filter(([a, b]) => at(a) !== undefined && at(a) === at(b)),
    togetherBroken: input.together.filter(([a, b]) => at(a) !== undefined && at(b) !== undefined && at(a) !== at(b)),
    unplaced: input.students.filter((s) => at(s.id) === undefined).map((s) => s.id),
  };
}
