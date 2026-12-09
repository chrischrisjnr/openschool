"use client";

import { FormControl, Textarea } from "@primer/react";
import { EmptyState, FormMessage, PageTitle, SubmitButton } from "@/components/ui";
import { Card } from "@/components/ui/Card";
import { saveFamilyNote } from "../actions";
import { useFormAction } from "../_components/useFormAction";
import styles from "../_components/lineup.module.css";

type Item = { roundId: string; studentId: string; firstName: string; nextYear: string; note: string };

/** Families can share anything the school should know before classes are set. */
export function FamilyView({ items }: { items: Item[] }) {
  return (
    <>
      <PageTitle
        title="Next year's classes"
        description="Teachers plan classes carefully, balancing friendships, learning needs and wellbeing. If there's something important they should know about your child, tell them here."
      />
      {items.length === 0 ? (
        <EmptyState
          icon="columns"
          title="Nothing to do right now"
          description="When the school starts planning next year's classes, you'll be able to share anything important here."
        />
      ) : (
        <div className={styles.stack}>
          {items.map((item) => (
            <NoteForm key={`${item.roundId}-${item.studentId}`} item={item} />
          ))}
        </div>
      )}
    </>
  );
}

function NoteForm({ item }: { item: Item }) {
  const { state, onSubmit, error } = useFormAction(saveFamilyNote);
  return (
    <Card title={`${item.firstName} · ${item.nextYear} next year`}>
      <form onSubmit={onSubmit} className={styles.form}>
        <input type="hidden" name="roundId" value={item.roundId} />
        <input type="hidden" name="studentId" value={item.studentId} />
        <FormMessage state={state} />
        <FormControl>
          <FormControl.Label>Anything the school should know?</FormControl.Label>
          <Textarea
            name="body"
            defaultValue={item.note}
            rows={5}
            block
            placeholder={`e.g. ${item.firstName} has found it hard to settle this year and does best with a calm, structured teacher.`}
          />
          {error("body") ? (
            <FormControl.Validation variant="error">{error("body")}</FormControl.Validation>
          ) : (
            <FormControl.Caption>
              Only school staff read this. Teachers consider every note, but can't promise particular classes or teachers.
            </FormControl.Caption>
          )}
        </FormControl>
        <div>
          <SubmitButton pendingLabel="Sending…">{item.note ? "Update note" : "Send to the school"}</SubmitButton>
        </div>
      </form>
    </Card>
  );
}
