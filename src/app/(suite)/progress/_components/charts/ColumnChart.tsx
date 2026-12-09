"use client";

import { useState } from "react";
import { ChartTooltip, niceTicks, type TooltipState } from "./ChartParts";
import styles from "./charts.module.css";
import { SERIES_COLOURS } from "./palette";
import { useChartWidth } from "./useChartWidth";

export type Column = { key: string; label: string; detail?: string; value: number };

/** One-series column chart (≤ 24px columns, value on the cap, rounded data end). */
export function ColumnChart({
  label,
  columns,
  max,
  height = 180,
  format = (n) => String(n),
}: {
  label: string;
  columns: Column[];
  max?: number;
  height?: number;
  format?: (n: number) => string;
}) {
  const { ref, width } = useChartWidth<HTMLDivElement>();
  const [tip, setTip] = useState<TooltipState>(null);
  const top = max ?? Math.max(1, ...columns.map((c) => c.value));
  const ticks = niceTicks(0, top, 2).filter((t) => t <= top);
  const margin = { top: 20, right: 8, bottom: 28, left: 40 };
  const plotW = Math.max(40, width - margin.left - margin.right);
  const plotH = height - margin.top - margin.bottom;
  const band = plotW / Math.max(1, columns.length);
  const barW = Math.min(24, band * 0.6);
  const y = (v: number) => margin.top + plotH - (v / top) * plotH;
  const every = Math.max(1, Math.ceil(columns.length / Math.max(1, Math.floor(plotW / 52))));

  return (
    <div className={styles.chart}>
      <div ref={ref} className={styles.plot} onPointerLeave={() => setTip(null)}>
        <svg width={width} height={height} role="img" aria-label={label} className={styles.svg}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={margin.left} x2={margin.left + plotW} y1={y(t)} y2={y(t)} className={styles.grid} />
              <text x={margin.left - 8} y={y(t)} className={styles.axisText} textAnchor="end" dominantBaseline="middle">
                {format(t)}
              </text>
            </g>
          ))}
          {columns.map((c, i) => {
            const cx = margin.left + band * i + band / 2;
            const h = Math.max(0, (c.value / top) * plotH);
            const r = Math.min(4, h);
            const x0 = cx - barW / 2;
            const yTop = margin.top + plotH - h;
            // Rounded at the data end, square at the baseline.
            const d = `M${x0},${margin.top + plotH}V${yTop + r}Q${x0},${yTop} ${x0 + r},${yTop}H${x0 + barW - r}Q${x0 + barW},${yTop} ${x0 + barW},${yTop + r}V${margin.top + plotH}Z`;
            return (
              <g
                key={c.key}
                onPointerMove={() => setTip({ x: cx, y: yTop, content: <><div className={styles.tooltipTitle}>{c.detail ?? c.label}</div><strong>{format(c.value)}</strong></> })}
              >
                <rect x={cx - band / 2} y={margin.top} width={band} height={plotH} fill="transparent" />
                {h > 0 ? <path d={d} fill={SERIES_COLOURS.single} /> : null}
                {columns.length <= 12 ? (
                  <text x={cx} y={yTop - 6} className={styles.valueText} textAnchor="middle">
                    {format(c.value)}
                  </text>
                ) : null}
                {i % every === 0 ? (
                  <text x={cx} y={height - 8} className={styles.axisText} textAnchor="middle">
                    {c.label}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        <ChartTooltip state={tip} width={width} />
      </div>
    </div>
  );
}
