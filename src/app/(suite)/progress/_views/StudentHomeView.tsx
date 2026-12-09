"use client";

import { FormControl, Textarea } from "@primer/react";
import { useActionState, useState } from "react";
import { EmptyState, FormMessage, PageTitle, SubmitButton } from "@/components/ui";
import { MOODS, moodLabel } from "@/lib/progress/constants";
import type { LearnerSnapshot } from "@/lib/progress/learner";
import { saveCheckin } from "../actions";
import { LearnerCard } from "../_components/LearnerCard";
import styles from "../_components/progress.module.css";

export function StudentHomeView({
  snapshot,
  checkin,
}: {
  snapshot: LearnerSnapshot | null;
  checkin: { mood: number; note: string | null } | null;
}) {
  if (!snapshot) {
    return (
      <>
        <PageTitle title="My progress" />
        <EmptyState icon="person" title="We couldn't find your student record" description="Please let your teacher know." />
      </>
    );
  }
  return (
    <>
      <PageTitle title={`Hi ${snapshot.firstName}!`} description="Check in about your week, and see how your learning is growing." />
      <div className={styles.stack}>
        <CheckinForm checkin={checkin} />
        <LearnerCard learner={snapshot} audience="student" />
      </div>
    </>
  );
}

function CheckinForm({ checkin }: { checkin: { mood: number; note: string | null } | null }) {
  const [state, action] = useActionState(saveCheckin, undefined);
  const [mood, setMood] = useState<number | null>(checkin?.mood ?? null);
  const done = checkin !== null;

  return (
    <form action={action} className={styles.checkin}>
      <fieldset className={styles.moodFieldset}>
        <legend className={styles.checkinTitle}>How’s your week going?</legend>
        <p className={styles.muted}>
          {done ? `You checked in this week: ${moodLabel(checkin.mood)}. You can change it any time this week.` : "Pick the face that fits best. There’s no wrong answer."}
        </p>
        <div className={styles.moods}>
          {MOODS.map((m) => (
            <label key={m.value} className={styles.moodOption}>
              <input
                type="radio"
                name="mood"
                value={m.value}
                checked={mood === m.value}
                onChange={() => setMood(m.value)}
                className={styles.moodInput}
              />
              <span className={styles.moodTile}>
                <span className={styles.moodFace} aria-hidden>
                  {m.face}
                </span>
                <span className={styles.moodText}>{m.label}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <FormControl>
        <FormControl.Label>Anything you’d like to tell us? (optional)</FormControl.Label>
        <Textarea name="note" defaultValue={checkin?.note ?? ""} rows={3} maxLength={500} block resize="vertical" />
        <FormControl.Caption>Only your teachers can see this.</FormControl.Caption>
      </FormControl>
      <FormMessage state={state} />
      <div>
        <SubmitButton pendingLabel="Saving…" disabled={mood === null}>
          {done ? "Update my check-in" : "Check in"}
        </SubmitButton>
      </div>
    </form>
  );
}
