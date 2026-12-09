"use client";

import { useState, type PointerEvent } from "react";
import { ChartTooltip, Legend, type TooltipState } from "./ChartParts";
import styles from "./charts.module.css";
import { ORDINAL_COLOURS, ORDINAL_TEXT } from "./palette";
import { useChartWidth } from "./useChartWidth";

export type SegmentCategory = { key: string; label: string };
export type SegmentRow = { key: string; label: string; values: Record<string, number> };

/**
 * 100% stacked bars for ordered levels (NAPLAN proficiency, attendance
 * bands): one tall bar per row, each part its share of the row, with the
 * percentage printed inside when it fits. Categories are listed highest
 * first and coloured with the ordinal ramp.
 */
export function SegmentedBars({ categories, rows, unit = "students" }: { categories: SegmentCategory[]; rows: SegmentRow[]; unit?: string }) {
  const { ref, width } = useChartWidth<HTMLDivElement>();
  const [tip, setTip] = useState<TooltipState>(null);
  // Phones: the row label sits above its bar instead of beside it.
  const stacked = width < 520;

  const show = (e: PointerEvent<HTMLElement>, row: SegmentRow, cat: SegmentCategory, total: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const value = row.values[cat.key] ?? 0;
    setTip({
      x: e.clientX - box.left,
      y: e.clientY - box.top + 12,
      content: (
        <>
          <div className={styles.tooltipTitle}>{row.label}</div>
          <div className={styles.tooltipRow}>
            <strong>{value}</strong>
            <span className={styles.tooltipLabel}>
              {cat.label} · {total ? Math.round((value / total) * 100) : 0}% of {total} {unit}
            </span>
          </div>
        </>
      ),
    });
  };

  return (
    <div className={styles.chart}>
      <Legend items={categories.map((c, i) => ({ key: c.key, label: c.label, colour: ORDINAL_COLOURS[i] ?? ORDINAL_COLOURS[3] }))} />
      <div ref={ref} className={styles.plot} data-stacked={stacked || undefined} onPointerLeave={() => setTip(null)}>
        <ul className={styles.segRows}>
          {rows.map((row) => {
            const total = categories.reduce((n, c) => n + (row.values[c.key] ?? 0), 0);
            const summary = categories.map((c) => `${c.label} ${row.values[c.key] ?? 0}`).join(", ");
            return (
              <li key={row.key} className={styles.segRow}>
                <span className={styles.segLabel}>{row.label}</span>
                <div className={styles.segBar} role="img" aria-label={`${row.label}: ${summary} (of ${total} ${unit})`}>
                  {categories.map((c, i) => {
                    const value = row.values[c.key] ?? 0;
                    if (!value || !total) return null;
                    const pct = (value / total) * 100;
                    return (
                      <span
                        key={c.key}
                        className={styles.segment}
                        style={{ flexGrow: value, background: ORDINAL_COLOURS[i], color: ORDINAL_TEXT[i] }}
                        onPointerMove={(e) => show(e, row, c, total)}
                      >
                        {pct >= 12 ? `${Math.round(pct)}%` : ""}
                      </span>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
        <ChartTooltip state={tip} width={width} />
      </div>
    </div>
  );
}
