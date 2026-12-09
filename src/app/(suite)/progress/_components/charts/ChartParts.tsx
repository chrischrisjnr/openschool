"use client";

import type { ReactNode } from "react";
import styles from "./charts.module.css";

/** Every chart has a table twin, so no value depends on hovering or on colour. */
export function ChartTable({
  caption,
  columns,
  rows,
  label = "Show as a table",
}: {
  caption: string;
  columns: string[];
  rows: (string | number)[][];
  label?: string;
}) {
  return (
    <details className={styles.tableToggle}>
      <summary>{label}</summary>
      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th key={c} scope="col" data-numeric={i > 0 || undefined}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, i) =>
                  i === 0 ? (
                    <th key={i} scope="row">
                      {cell}
                    </th>
                  ) : (
                    <td key={i} data-numeric>
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export type LegendItem = { key: string; label: string; colour: string; shape?: "line" | "square" };

/** Legend that mirrors the marks: a short line for lines, a square for bars. */
export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className={styles.legend}>
      {items.map((item) => (
        <li key={item.key}>
          <span className={item.shape === "line" ? styles.keyLine : styles.keySquare} style={{ background: item.colour }} aria-hidden />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export type TooltipState = { x: number; y: number; content: ReactNode } | null;

/** Positioned inside a `position: relative` chart wrapper; flips left near the right edge. */
export function ChartTooltip({ state, width }: { state: TooltipState; width: number }) {
  if (!state) return null;
  const flip = state.x > width - 180;
  return (
    <div
      className={styles.tooltip}
      style={{ top: state.y, left: flip ? undefined : state.x + 12, right: flip ? width - state.x + 12 : undefined }}
      aria-hidden
    >
      {state.content}
    </div>
  );
}

/** "Nice" round axis ticks covering [min, max]. */
export function niceTicks(min: number, max: number, target = 4): number[] {
  if (min === max) return [min];
  const raw = (max - min) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow);
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}
