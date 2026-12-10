/**
 * The relationship graph for a placement: students are nodes, grouped into
 * one cluster per class, joined by their friend choices and staff rules.
 *
 * Pure (no database, no React) so it can be tested and run in the browser.
 * The layout uses d3-force, run to completion up front with a seeded random
 * source, so the same placement always draws the same picture.
 */
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import { seededRandom } from "./solver";

export const UNPLACED = -1;

export type GraphStudent = { id: string; name: string; firstName: string; cluster: number };
export type GraphRule = { a: string; b: string; kind: "together" | "apart" };

export type GraphNode = GraphStudent & {
  x: number;
  y: number;
  /** Friends this student chose. */
  chose: number;
  /** …of whom are in the same class. */
  choseTogether: number;
};

export type GraphEdge =
  | { kind: "friend"; source: string; target: string; mutual: boolean; sameClass: boolean }
  | { kind: "together" | "apart"; source: string; target: string; sameClass: boolean };

export type GraphCluster = { index: number; x: number; y: number; size: number };

export type GraphLayout = {
  width: number;
  height: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
  clusters: GraphCluster[];
};

/** Drawing space (SVG user units); the view scales it to fit. */
const ROW_HEIGHT = 420;
const COLUMN_WIDTH = 360;
export const NODE_RADIUS = 9;

type SimNode = SimulationNodeDatum & { id: string; cluster: number };

/**
 * Friend edges: one per pair. A pair that chose each other is "mutual" and
 * drawn once without an arrow; one-way choices keep their direction.
 */
export function friendEdges(friends: Record<string, string[]>, clusterOf: Map<string, number>): GraphEdge[] {
  const chosen = new Set<string>();
  for (const [from, list] of Object.entries(friends)) for (const to of list) chosen.add(`${from}>${to}`);
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();
  for (const key of chosen) {
    const [from, to] = key.split(">") as [string, string];
    if (!clusterOf.has(from) || !clusterOf.has(to)) continue;
    const mutual = chosen.has(`${to}>${from}`);
    const pair = [from, to].sort().join("|");
    if (mutual && seen.has(pair)) continue;
    seen.add(pair);
    const a = clusterOf.get(from)!;
    edges.push({ kind: "friend", source: from, target: to, mutual, sameClass: a !== UNPLACED && a === clusterOf.get(to) });
  }
  return edges;
}

/** Where each class sits: a grid with up to `maxColumns` classes per row. */
export function clusterCentres(clusterIds: number[], maxColumns = 4): Map<number, { x: number; y: number }> {
  const perRow = Math.min(maxColumns, Math.max(1, clusterIds.length));
  return new Map(
    clusterIds.map((id, i) => [
      id,
      { x: COLUMN_WIDTH * ((i % perRow) + 0.5), y: ROW_HEIGHT * (Math.floor(i / perRow) + 0.5) },
    ]),
  );
}

export function buildGraph(
  students: GraphStudent[],
  friends: Record<string, string[]>,
  rules: GraphRule[],
  {
    seed = 7,
    iterations = 300,
    maxColumns = 4,
  }: { seed?: number; iterations?: number; /** 1 stacks classes vertically (phones). */ maxColumns?: number } = {},
): GraphLayout {
  const clusterOf = new Map(students.map((s) => [s.id, s.cluster]));
  // Unplaced students (if any) get their own cluster, shown first.
  const clusterIds = [...new Set(students.map((s) => s.cluster))].sort((a, b) => a - b);
  const centres = clusterCentres(clusterIds, maxColumns);
  const perRow = Math.min(maxColumns, Math.max(1, clusterIds.length));
  const width = COLUMN_WIDTH * perRow;
  const height = ROW_HEIGHT * Math.ceil(clusterIds.length / perRow);

  const edges: GraphEdge[] = [
    ...friendEdges(friends, clusterOf),
    ...rules
      .filter((r) => clusterOf.has(r.a) && clusterOf.has(r.b))
      .map((r) => {
        const a = clusterOf.get(r.a)!;
        return { kind: r.kind, source: r.a, target: r.b, sameClass: a !== UNPLACED && a === clusterOf.get(r.b) };
      }),
  ];

  // Start everyone near their class centre (deterministic spiral), then let forces settle.
  const rand = seededRandom(seed);
  const simNodes: SimNode[] = students.map((s, i) => {
    const c = centres.get(s.cluster)!;
    const angle = i * 2.399963; // golden angle
    const r = 12 * Math.sqrt(i % 40);
    return { id: s.id, cluster: s.cluster, x: c.x + r * Math.cos(angle), y: c.y + r * Math.sin(angle) };
  });
  const byId = new Map(simNodes.map((n) => [n.id, n]));
  const simLinks: SimulationLinkDatum<SimNode>[] = edges
    .filter((e) => e.kind !== "apart")
    .map((e) => ({ source: byId.get(e.source)!, target: byId.get(e.target)! }));

  const sim = forceSimulation(simNodes)
    .randomSource(rand)
    .force(
      "link",
      forceLink<SimNode, SimulationLinkDatum<SimNode>>(simLinks)
        .distance(46)
        // Pull friends in the same class together; barely pull across classes.
        .strength((l) => ((l.source as SimNode).cluster === (l.target as SimNode).cluster ? 0.25 : 0.01)),
    )
    .force("charge", forceManyBody<SimNode>().strength(-55).distanceMax(160))
    .force("collide", forceCollide<SimNode>(NODE_RADIUS + 9))
    .force("x", forceX<SimNode>((n) => centres.get(n.cluster)!.x).strength(0.2))
    .force("y", forceY<SimNode>((n) => centres.get(n.cluster)!.y).strength(0.2))
    .stop();
  sim.tick(iterations);

  const chose = new Map<string, number>();
  const together = new Map<string, number>();
  for (const [from, list] of Object.entries(friends)) {
    if (!clusterOf.has(from)) continue;
    const mine = list.filter((t) => clusterOf.has(t));
    chose.set(from, mine.length);
    const c = clusterOf.get(from)!;
    together.set(from, c === UNPLACED ? 0 : mine.filter((t) => clusterOf.get(t) === c).length);
  }

  const nodes: GraphNode[] = students.map((s) => {
    const n = byId.get(s.id)!;
    return {
      ...s,
      // Keep nodes inside the drawing area.
      x: Math.max(NODE_RADIUS * 2, Math.min(width - NODE_RADIUS * 2, n.x ?? 0)),
      y: Math.max(NODE_RADIUS * 3, Math.min(height - NODE_RADIUS * 3, n.y ?? 0)),
      chose: chose.get(s.id) ?? 0,
      choseTogether: together.get(s.id) ?? 0,
    };
  });

  return {
    width,
    height,
    nodes,
    edges,
    clusters: clusterIds.map((index) => ({
      index,
      ...centres.get(index)!,
      size: students.filter((s) => s.cluster === index).length,
    })),
  };
}
