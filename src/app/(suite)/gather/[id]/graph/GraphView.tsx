"use client";

import { DashIcon, PlusIcon, SyncIcon } from "@primer/octicons-react";
import { Checkbox, FormControl, IconButton } from "@primer/react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { pluralise } from "@/lib/format";
import { buildGraph, NODE_RADIUS, UNPLACED, type GraphEdge, type GraphNode } from "@/lib/gather/graph";
import type { RoundStudent } from "@/lib/gather/queries";
import { Details, type Request, type Rule } from "../BoardView";
import styles from "./graph.module.css";

/**
 * Class colours — Primer display tokens (they flip for dark mode). Validated
 * with the dataviz palette checker on #ffffff and #0d1117. Clusters are always
 * labelled with the class name, so colour is never the only cue; a seventh
 * class onwards falls back to neutral grey rather than inventing a hue.
 */
const CLASS_COLOURS = [
  "var(--display-blue-scale-5)",
  "var(--display-orange-scale-5)",
  "var(--display-purple-scale-5)",
  "var(--display-yellow-scale-5)",
  "var(--display-pink-scale-5)",
  "var(--display-cyan-scale-5)",
];
const colourFor = (cluster: number) =>
  cluster === UNPLACED ? "var(--fgColor-muted)" : (CLASS_COLOURS[cluster] ?? "var(--fgColor-muted)");

type Props = {
  classNames: string[];
  students: RoundStudent[];
  friends: Record<string, string[]>;
  rules: Rule[];
  requests: Request[];
};

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

export function GraphView({ classNames, students, friends, rules, requests }: Props) {
  // Narrow screens stack the classes vertically so each one stays readable.
  const canvasRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(4);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const fit = () => setColumns(el.clientWidth < 560 ? 1 : el.clientWidth < 900 ? 2 : 4);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(
    () =>
      buildGraph(
        students.map((s) => ({ id: s.id, name: s.name, firstName: s.firstName, cluster: s.placedClass ?? UNPLACED })),
        friends,
        rules.map((r) => ({ a: r.a, b: r.b, kind: r.kind })),
        { maxColumns: columns },
      ),
    [students, friends, rules, columns],
  );

  const [show, setShow] = useState({ friends: true, apart: true, together: true });
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // Positions people have dragged nodes to (layout positions otherwise).
  const [moved, setMoved] = useState<Record<string, { x: number; y: number }>>({});
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string | null; startX: number; startY: number; ox: number; oy: number; moved: boolean } | null>(null);

  const pos = (n: GraphNode) => moved[n.id] ?? { x: n.x, y: n.y };
  const byId = useMemo(() => new Map(layout.nodes.map((n) => [n.id, n])), [layout]);
  const clusterName = (c: number) => (c === UNPLACED ? "Not placed" : (classNames[c] ?? "?"));

  // Who to emphasise: the hovered (or selected) student and everyone they're connected to.
  const focus = hovered ?? selected;
  const neighbours = useMemo(() => {
    if (!focus) return null;
    const set = new Set([focus]);
    for (const e of layout.edges) {
      if (e.source === focus) set.add(e.target);
      if (e.target === focus) set.add(e.source);
    }
    return set;
  }, [focus, layout.edges]);

  const visible = (e: GraphEdge) => (e.kind === "friend" ? show.friends : e.kind === "apart" ? show.apart : show.together);

  /* ---------- Summary in words (also the chart's text alternative) ---------- */
  const friendEdges = layout.edges.filter((e) => e.kind === "friend");
  const choices = Object.entries(friends).reduce((n, [id, list]) => n + (byId.has(id) ? list.filter((t) => byId.has(t)).length : 0), 0);
  const sameClassChoices = layout.nodes.reduce((n, s) => n + s.choseTogether, 0);
  const lonely = layout.nodes.filter((n) => n.chose > 0 && n.choseTogether === 0 && n.cluster !== UNPLACED);
  const apartBroken = layout.edges.filter((e) => e.kind === "apart" && e.sameClass).length;
  const togetherBroken = layout.edges.filter((e) => e.kind === "together" && !e.sameClass).length;
  const mutual = friendEdges.filter((e) => e.kind === "friend" && e.mutual).length;

  /* ---------- Pointer: drag nodes, pan the background ---------- */
  const toSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current!;
    const r = svg.getBoundingClientRect();
    const scale = layout.width / r.width;
    return { x: (clientX - r.left) * scale, y: (clientY - r.top) * scale };
  };
  const onPointerDown = (e: PointerEvent, id: string | null) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = toSvg(e.clientX, e.clientY);
    const n = id ? byId.get(id) : null;
    const start = n ? pos(n) : { x: view.x, y: view.y };
    drag.current = { id, startX: p.x, startY: p.y, ox: start.x, oy: start.y, moved: false };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toSvg(e.clientX, e.clientY);
    const dx = p.x - d.startX;
    const dy = p.y - d.startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (d.id) setMoved((m) => ({ ...m, [d.id!]: { x: d.ox + dx / view.k, y: d.oy + dy / view.k } }));
    else setView((v) => ({ ...v, x: d.ox + dx, y: d.oy + dy }));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) setSelected(d.id && d.id !== selected ? d.id : null);
  };
  const zoom = (factor: number) =>
    setView((v) => {
      const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.k * factor));
      // Zoom around the centre of the drawing.
      const cx = layout.width / 2;
      const cy = layout.height / 2;
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
    });
  const onNodeKey = (e: KeyboardEvent, id: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSelected(selected === id ? null : id);
    }
  };

  const showLabels = layout.nodes.length <= 40 || view.k >= 1.4;
  const sel = selected ? students.find((s) => s.id === selected) : undefined;
  const hoverNode = hovered ? byId.get(hovered) : undefined;

  return (
    <div className={styles.wrap}>
      <p className={styles.summary}>
        {pluralise(layout.nodes.length, "student")} in {pluralise(classNames.length, "class", "classes")}.{" "}
        {pluralise(choices, "friend choice")}: {choices ? Math.round((sameClassChoices / choices) * 100) : 0}% are in the same class,{" "}
        {pluralise(mutual, "pair")} chose each other.{" "}
        {lonely.length ? `${pluralise(lonely.length, "student")} without a chosen friend in their class. ` : "Everyone who chose friends has one in their class. "}
        {rules.length
          ? apartBroken + togetherBroken
            ? `${pluralise(apartBroken + togetherBroken, "rule")} broken.`
            : `All ${pluralise(rules.length, "rule")} kept.`
          : ""}
      </p>

      <div className={styles.controls}>
        <fieldset className={styles.toggles}>
          <legend className={styles.srOnly}>Show</legend>
          <FormControl>
            <Checkbox checked={show.friends} onChange={() => setShow((s) => ({ ...s, friends: !s.friends }))} />
            <FormControl.Label>
              <span className={styles.key} data-kind="friend" aria-hidden /> Friend choices
            </FormControl.Label>
          </FormControl>
          <FormControl>
            <Checkbox checked={show.apart} onChange={() => setShow((s) => ({ ...s, apart: !s.apart }))} />
            <FormControl.Label>
              <span className={styles.key} data-kind="apart" aria-hidden /> Keep apart
            </FormControl.Label>
          </FormControl>
          <FormControl>
            <Checkbox checked={show.together} onChange={() => setShow((s) => ({ ...s, together: !s.together }))} />
            <FormControl.Label>
              <span className={styles.key} data-kind="together" aria-hidden /> Keep together
            </FormControl.Label>
          </FormControl>
        </fieldset>
        <div className={styles.zoom}>
          <IconButton icon={DashIcon} aria-label="Zoom out" size="small" onClick={() => zoom(1 / 1.25)} disabled={view.k <= MIN_ZOOM} />
          <IconButton icon={PlusIcon} aria-label="Zoom in" size="small" onClick={() => zoom(1.25)} disabled={view.k >= MAX_ZOOM} />
          <IconButton
            icon={SyncIcon}
            aria-label="Reset view"
            size="small"
            onClick={() => {
              setView({ k: 1, x: 0, y: 0 });
              setMoved({});
            }}
          />
        </div>
      </div>

      <ul className={styles.legend} aria-label="Classes">
        {layout.clusters.map((c) => (
          <li key={c.index}>
            <span className={styles.swatch} style={{ background: colourFor(c.index) }} aria-hidden />
            {clusterName(c.index)} <span className={styles.muted}>({c.size})</span>
          </li>
        ))}
        <li>
          <span className={styles.ringKey} aria-hidden /> No chosen friend in class
        </li>
      </ul>

      <div className={styles.canvas} ref={canvasRef}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className={styles.svg}
          role="img"
          aria-label={`Relationship graph. Each dot is a student, grouped by class. Lines show friend choices and staff rules. Use Tab to move between students and Enter to see details.`}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => {
            drag.current = null;
            setHovered(null);
          }}
        >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX={NODE_RADIUS + 9} refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 1 L9 5 L0 9 z" fill="var(--fgColor-muted)" />
            </marker>
            <marker id="arrow-focus" viewBox="0 0 10 10" refX={NODE_RADIUS + 9} refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 1 L9 5 L0 9 z" fill="var(--fgColor-accent)" />
            </marker>
          </defs>
          <rect
            width={layout.width}
            height={layout.height}
            className={styles.background}
            onPointerDown={(e) => onPointerDown(e, null)}
          />
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            {layout.clusters.map((c) => (
              <g key={c.index} aria-hidden>
                <circle cx={c.x} cy={c.y} r={Math.max(70, 22 * Math.sqrt(c.size) + 40)} className={styles.halo} style={{ fill: colourFor(c.index) }} />
                <text x={c.x} y={c.y - Math.max(70, 22 * Math.sqrt(c.size) + 40) - 10} className={styles.clusterLabel}>
                  {clusterName(c.index)}
                </text>
              </g>
            ))}
            {layout.edges.filter(visible).map((e, i) => {
              const a = byId.get(e.source)!;
              const b = byId.get(e.target)!;
              const pa = pos(a);
              const pb = pos(b);
              const lit = focus ? e.source === focus || e.target === focus : false;
              const dim = focus && !lit;
              return (
                <line
                  key={`${e.kind}-${i}`}
                  x1={pa.x}
                  y1={pa.y}
                  x2={pb.x}
                  y2={pb.y}
                  className={styles.edge}
                  data-kind={e.kind}
                  data-mutual={e.kind === "friend" && e.mutual ? "" : undefined}
                  data-across={!e.sameClass ? "" : undefined}
                  data-lit={lit ? "" : undefined}
                  data-dim={dim ? "" : undefined}
                  markerEnd={e.kind === "friend" && !e.mutual ? (lit ? "url(#arrow-focus)" : "url(#arrow)") : undefined}
                />
              );
            })}
            {layout.nodes.map((n) => {
              const p = pos(n);
              const lonelyNode = n.chose > 0 && n.choseTogether === 0 && n.cluster !== UNPLACED;
              const dim = neighbours && !neighbours.has(n.id);
              const label = `${n.name}, ${clusterName(n.cluster)}${n.chose ? `, ${n.choseTogether} of ${n.chose} chosen friends in the same class` : ", hasn't chosen friends"}`;
              return (
                <g
                  key={n.id}
                  transform={`translate(${p.x} ${p.y})`}
                  className={styles.node}
                  data-dim={dim ? "" : undefined}
                  data-selected={selected === n.id ? "" : undefined}
                  role="button"
                  tabIndex={0}
                  aria-label={label}
                  aria-pressed={selected === n.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onPointerDown(e, n.id);
                  }}
                  onPointerEnter={() => setHovered(n.id)}
                  onPointerLeave={() => setHovered((h) => (h === n.id ? null : h))}
                  onFocus={() => setHovered(n.id)}
                  onBlur={() => setHovered((h) => (h === n.id ? null : h))}
                  onKeyDown={(e) => onNodeKey(e, n.id)}
                >
                  {/* Larger invisible hit target than the dot itself. */}
                  <circle r={NODE_RADIUS + 8} className={styles.hit} />
                  {lonelyNode ? <circle r={NODE_RADIUS + 4} className={styles.ring} /> : null}
                  <circle r={NODE_RADIUS} className={styles.dot} style={{ fill: colourFor(n.cluster) }} />
                  {showLabels || (neighbours?.has(n.id) ?? false) ? (
                    <text y={NODE_RADIUS + 14} className={styles.nodeLabel}>
                      {n.firstName}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        </svg>
        {hoverNode && !drag.current ? (
          <div className={styles.tooltip} role="status">
            <strong>{hoverNode.name}</strong> · {clusterName(hoverNode.cluster)}
            <br />
            {hoverNode.chose
              ? `${hoverNode.choseTogether} of ${hoverNode.chose} chosen friends in the same class`
              : "Hasn't chosen friends"}
          </div>
        ) : null}
      </div>
      <p className={styles.hint}>
        Hover or tab to a student to light up their connections. Click for details, drag dots to untangle, drag the background to move around.
      </p>

      {sel ? (
        <Details
          student={sel}
          className={clusterName(sel.placedClass ?? UNPLACED)}
          friends={(friends[sel.id] ?? []).map((f) => {
            const other = byId.get(f);
            return {
              name: other?.name ?? "Unknown",
              together: !!other && other.cluster !== UNPLACED && other.cluster === (sel.placedClass ?? UNPLACED),
              where: other ? clusterName(other.cluster) : undefined,
            };
          })}
          chosenBy={students.filter((o) => (friends[o.id] ?? []).includes(sel.id)).map((o) => o.name)}
          rules={rules
            .filter((r) => r.a === sel.id || r.b === sel.id)
            .map((r) => ({ ...r, other: byId.get(r.a === sel.id ? r.b : r.a)?.name ?? "Unknown" }))}
          requests={requests.filter((r) => r.studentId === sel.id)}
          onClose={() => setSelected(null)}
        />
      ) : null}

      <details className={styles.table}>
        <summary>Show as a list</summary>
        <div className={styles.tableWrap}>
          <table>
            <thead>
              <tr>
                <th scope="col">Student</th>
                <th scope="col">Class</th>
                <th scope="col">Chose</th>
                <th scope="col">Rules</th>
              </tr>
            </thead>
            <tbody>
              {layout.nodes.map((n) => (
                <tr key={n.id}>
                  <th scope="row">{n.name}</th>
                  <td>{clusterName(n.cluster)}</td>
                  <td>
                    {(friends[n.id] ?? [])
                      .map((f) => byId.get(f))
                      .filter((f): f is GraphNode => !!f)
                      .map((f) => `${f.name} (${clusterName(f.cluster)})`)
                      .join(", ") || "—"}
                  </td>
                  <td>
                    {rules
                      .filter((r) => r.a === n.id || r.b === n.id)
                      .map((r) => `${r.kind === "apart" ? "Apart from" : "With"} ${byId.get(r.a === n.id ? r.b : r.a)?.name ?? "?"}`)
                      .join(", ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
