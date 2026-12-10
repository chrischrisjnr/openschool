"use client";

import { Label, ProgressBar } from "@primer/react";
import NextLink from "next/link";
import { ButtonLink, EmptyState, PageTitle } from "@/components/ui";
import type { PlacementStatus } from "@/db/schema";
import { pluralise } from "@/lib/format";
import { STATUS_LABELS } from "@/lib/gather/labels";
import styles from "../_components/gather.module.css";

export function StatusLabel({ status }: { status: PlacementStatus }) {
  const variant = status === "final" ? "done" : status === "arranging" ? "accent" : "attention";
  return <Label variant={variant}>{STATUS_LABELS[status]}</Label>;
}

type RoundCard = {
  id: string;
  name: string;
  status: PlacementStatus;
  fromYear: string;
  classNames: string[];
  studentCount: number;
  withInput: number;
  nominated: number;
  newRequests: number;
};

export function RoundsView({ rounds }: { rounds: RoundCard[] }) {
  return (
    <>
      <PageTitle
        title="Class placements"
        description="Build next year's classes together: teachers add what they know, students choose friends, families can share anything important — then Gather suggests balanced classes you can fine-tune."
        actions={
          <ButtonLink href="/gather/new" variant="primary" leadingIcon="plus">
            New placement
          </ButtonLink>
        }
      />
      {rounds.length === 0 ? (
        <EmptyState
          icon="columns"
          title="Plan next year's classes"
          description="Start with one year level. Gather brings in every student, then helps you balance classes fairly — no spreadsheets or sticky notes."
          action={{ href: "/gather/new", label: "Start a placement" }}
        />
      ) : (
        <ul className={styles.roundList}>
          {rounds.map((r) => (
            <li key={r.id} className={styles.roundCard}>
              <div className={styles.roundHead}>
                <NextLink href={`/gather/${r.id}`} className={styles.roundTitle}>
                  {r.name}
                </NextLink>
                <StatusLabel status={r.status} />
              </div>
              <p className={styles.muted}>
                {pluralise(r.studentCount, "student")} from {r.fromYear} → {r.classNames.join(", ")}
              </p>
              <div className={styles.roundProgress}>
                <div>
                  <span className={styles.muted}>Teacher input</span>
                  <ProgressBar
                    progress={r.studentCount ? (r.withInput / r.studentCount) * 100 : 0}
                    aria-label={`Teacher input for ${r.withInput} of ${r.studentCount} students`}
                    barSize="small"
                  />
                  <span className={styles.small}>
                    {r.withInput} of {r.studentCount}
                  </span>
                </div>
                <div>
                  <span className={styles.muted}>Friend choices</span>
                  <ProgressBar
                    progress={r.studentCount ? (r.nominated / r.studentCount) * 100 : 0}
                    aria-label={`${r.nominated} of ${r.studentCount} students have chosen friends`}
                    barSize="small"
                  />
                  <span className={styles.small}>
                    {r.nominated} of {r.studentCount}
                  </span>
                </div>
              </div>
              <div className={styles.roundActions}>
                <ButtonLink href={`/gather/${r.id}`} variant={r.status === "final" ? "default" : "primary"} leadingIcon="columns">
                  Open board
                </ButtonLink>
                {r.newRequests ? (
                  <ButtonLink href={`/gather/${r.id}/rules`} variant="invisible" leadingIcon="note">
                    {pluralise(r.newRequests, "new family note")}
                  </ButtonLink>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
