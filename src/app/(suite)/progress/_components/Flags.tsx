"use client";

import { Label } from "@primer/react";
import { icons, type IconName } from "@/components/icons";
import { FLAG_LABELS, type Flag, type FlagKind } from "@/lib/progress/analytics";
import styles from "./progress.module.css";

const FLAG_ICONS: Record<FlagKind, IconName> = {
  followup: "note",
  wellbeing: "heart",
  attendance: "calendar",
  growth: "graph",
  naplan: "book",
};

/** A flag's short name with an icon, so it never relies on colour. */
export function FlagLabel({ kind }: { kind: FlagKind }) {
  const Icon = icons[FLAG_ICONS[kind]];
  return (
    <Label variant="attention" className={styles.flagLabel}>
      <Icon size={12} />
      {FLAG_LABELS[kind]}
    </Label>
  );
}

/** Staff only: why a student is on the "check in on" list, in plain words. */
export function FlagList({ flags, compact = false }: { flags: Flag[]; compact?: boolean }) {
  if (compact) {
    return (
      <span className={styles.flagRow}>
        {flags.map((f, i) => (
          <FlagLabel key={i} kind={f.kind} />
        ))}
      </span>
    );
  }
  return (
    <ul className={styles.flagList}>
      {flags.map((f, i) => (
        <li key={i}>
          <FlagLabel kind={f.kind} />
          <span>{f.detail}</span>
        </li>
      ))}
    </ul>
  );
}
