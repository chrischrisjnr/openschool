"use client";

import { ColumnsIcon, CommentDiscussionIcon, GraphIcon, HeartIcon, MegaphoneIcon } from "@primer/octicons-react";
import styles from "./shell.module.css";
import type { ProductKey } from "./products";

const ICONS = {
  assemble: MegaphoneIcon,
  quad: CommentDiscussionIcon,
  fete: HeartIcon,
  lineup: ColumnsIcon,
  progress: GraphIcon,
};

/** The coloured square logo used for each Open Schools product. */
export function ProductMark({ product, size = 28 }: { product: ProductKey; size?: number }) {
  const Icon = ICONS[product];
  return (
    <span
      className={styles.mark}
      data-product={product}
      style={{ width: size, height: size, borderRadius: Math.round(size / 4) }}
      aria-hidden
    >
      <Icon size={Math.round(size * 0.58)} />
    </span>
  );
}

/**
 * The Open Schools suite logo: a square, a circle and a triangle — simple
 * shapes, like building blocks in a classroom.
 */
export function SuiteMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={styles.suiteMark}>
      <rect x="2.5" y="2.5" width="12" height="12" rx="2.5" fill="var(--os-assemble)" />
      <circle cx="23.5" cy="8.5" r="6.25" fill="var(--os-quad)" />
      <path d="M16 17.6 23.4 29.5H8.6Z" fill="var(--os-fete)" stroke="var(--os-fete)" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
