"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { ChartTooltip, Legend, niceTicks, type TooltipState } from "./ChartParts";
import styles from "./charts.module.css";
import { useChartWidth } from "./useChartWidth";

export type LineSeries = { key: string; label: string; colour: string; values: (number | null)[] };

/**
 * A small multi-series line chart on one y-axis. Points sit at evenly spaced
 * x positions (tests, weeks). Hover or arrow keys move a crosshair that reads
 * out every series at that point; lines break where a value is missing.
 */
export function LineChart({
  label,
  xLabels,
  xDetail,
  series,
  domain,
  height = 220,
  format = (n) => String(n),
}: {
  /** Accessible summary of what the chart shows. */
  label: string;
  /** Short axis labels, one per point. */
  xLabels: string[];
  /** Longer labels for the tooltip (defaults to xLabels). */
  xDetail?: string[];
  series: LineSeries[];
  /** Fixed y range, e.g. [1, 5] for moods; otherwise fitted to the data. */
  domain?: [number, number];
  height?: number;
  format?: (n: number) => string;
}) {
  const { ref, width } = useChartWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);

  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const lo = domain?.[0] ?? Math.min(...all);
  const hi = domain?.[1] ?? Math.max(...all);
  const pad = domain ? 0 : Math.max(2, (hi - lo) * 0.1);
  const ticks = domain ? niceTicks(lo, hi, hi - lo <= 4 ? hi - lo : 4) : niceTicks(lo - pad, hi + pad);
  const yMin = Math.min(ticks[0] ?? lo, lo);
  const yMax = Math.max(ticks.at(-1) ?? hi, hi);

  const showEndLabels = series.length > 1 && width >= 360;
  const margin = { top: 12, right: showEndLabels ? 72 : 16, bottom: 28, left: 40 };
  const plotW = Math.max(40, width - margin.left - margin.right);
  const plotH = height - margin.top - margin.bottom;
  const n = xLabels.length;
  const x = (i: number) => margin.left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => margin.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  // Thin the x labels so they never collide (~56px each), always keeping the latest.
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 56))));

  const paths = series.map((s) => {
    let d = "";
    let pen = false;
    s.values.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  });

  // End labels: only when they sit well apart (otherwise the legend carries identity).
  const ends = series.map((s) => {
    const i = s.values.findLastIndex((v) => v !== null);
    return i === -1 ? null : { i, y: y(s.values[i]!) };
  });
  const endsApart = ends.every((a, i) => !a || ends.every((b, j) => i === j || !b || Math.abs(a.y - b.y) >= 16));

  const indexAt = (clientX: number, rect: DOMRect) => {
    const px = clientX - rect.left - margin.left;
    return Math.min(n - 1, Math.max(0, Math.round(n <= 1 ? 0 : (px / plotW) * (n - 1))));
  };
  const onMove = (e: PointerEvent<SVGRectElement>) => setActive(indexAt(e.clientX, e.currentTarget.ownerSVGElement!.getBoundingClientRect()));
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === "ArrowRight") setActive((a) => Math.min(n - 1, (a ?? -1) + 1));
    else if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? n) - 1));
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  };

  const tooltip: TooltipState =
    active === null
      ? null
      : {
          x: x(active),
          y: margin.top,
          content: (
            <>
              <div className={styles.tooltipTitle}>{xDetail?.[active] ?? xLabels[active]}</div>
              {series.map((s) => (
                <div key={s.key} className={styles.tooltipRow}>
                  <span className={styles.keyLine} style={{ background: s.colour }} />
                  <strong>{s.values[active] === null || s.values[active] === undefined ? "—" : format(s.values[active]!)}</strong>
                  <span className={styles.tooltipLabel}>{s.label}</span>
                </div>
              ))}
            </>
          ),
        };

  return (
    <div className={styles.chart}>
      {series.length > 1 ? <Legend items={series.map((s) => ({ key: s.key, label: s.label, colour: s.colour, shape: "line" }))} /> : null}
      <div ref={ref} className={styles.plot}>
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={label}
          tabIndex={0}
          className={styles.svg}
          onKeyDown={onKey}
          onFocus={() => setActive((a) => a ?? n - 1)}
          onBlur={() => setActive(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={margin.left} x2={margin.left + plotW} y1={y(t)} y2={y(t)} className={styles.grid} />
              <text x={margin.left - 8} y={y(t)} className={styles.axisText} textAnchor="end" dominantBaseline="middle">
                {format(t)}
              </text>
            </g>
          ))}
          {xLabels.map((l, i) =>
            (n - 1 - i) % every === 0 ? (
              <text key={i} x={x(i)} y={height - 8} className={styles.axisText} textAnchor="middle">
                {l}
              </text>
            ) : null,
          )}
          {active !== null ? <line x1={x(active)} x2={x(active)} y1={margin.top} y2={margin.top + plotH} className={styles.crosshair} /> : null}
          {series.map((s, si) => (
            <g key={s.key}>
              <path d={paths[si]} fill="none" stroke={s.colour} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {s.values.map((v, i) =>
                v === null ? null : (
                  <circle key={i} cx={x(i)} cy={y(v)} r={active === i ? 5 : 4} fill={s.colour} className={styles.dot} />
                ),
              )}
              {showEndLabels && endsApart && ends[si] ? (
                <text x={x(ends[si]!.i) + 10} y={ends[si]!.y} className={styles.endLabel} dominantBaseline="middle">
                  {s.label}
                </text>
              ) : null}
            </g>
          ))}
          <rect
            x={margin.left - 12}
            y={margin.top}
            width={plotW + 24}
            height={plotH}
            fill="transparent"
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setActive(null)}
          />
        </svg>
        <ChartTooltip state={tooltip} width={width} />
      </div>
    </div>
  );
}
