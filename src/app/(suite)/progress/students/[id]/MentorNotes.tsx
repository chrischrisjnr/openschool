"use client";

import { Button, FormControl, Label, Select, TextInput, Textarea } from "@primer/react";
import { CheckIcon, LockIcon } from "@primer/octicons-react";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { FormMessage, SubmitButton } from "@/components/ui";
import { Card, RichText } from "@/components/ui/Card";
import type { MentorNoteCategory } from "@/db/schema";
import { formatDate } from "@/lib/format";
import { NOTE_CATEGORIES, NOTE_CATEGORY_KEYS } from "@/lib/progress/constants";
import { formatDayMonthYear } from "@/lib/progress/dates";
import { addMentorNote, setMentorNoteResolved } from "../../actions";
import styles from "../../_components/progress.module.css";

export type NoteItem = {
  id: string;
  category: MentorNoteCategory;
  body: string;
  followUpOn: string | null;
  resolved: boolean;
  createdAt: string;
  authorName: string | null;
};

/** Staff-only mentoring notes: never shown to families or students. */
export function MentorNotes({ studentId, firstName, notes, today }: { studentId: string; firstName: string; notes: NoteItem[]; today: string }) {
  const [state, action] = useActionState(addMentorNote, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);
  const open = notes.filter((n) => !n.resolved).length;

  return (
    <Card title={`Mentoring notes${open ? ` · ${open} open` : ""}`}>
      <div className={styles.stack}>
        <p className={styles.staffOnly}>
          <LockIcon size={16} /> Staff only — families and {firstName} never see these notes.
        </p>

        <form ref={form} action={action} className={styles.noteForm}>
          <input type="hidden" name="studentId" value={studentId} />
          <h3 className={styles.panelTitle}>Add a note</h3>
          <div className={styles.noteFormRow}>
            <FormControl required>
              <FormControl.Label>Category</FormControl.Label>
              <Select name="category" defaultValue="academic">
                {NOTE_CATEGORY_KEYS.map((k) => (
                  <Select.Option key={k} value={k}>
                    {NOTE_CATEGORIES[k]}
                  </Select.Option>
                ))}
              </Select>
            </FormControl>
            <FormControl>
              <FormControl.Label>Follow up on (optional)</FormControl.Label>
              <TextInput name="followUpOn" type="date" min={today} />
              {state?.fieldErrors?.followUpOn ? (
                <FormControl.Validation variant="error">{state.fieldErrors.followUpOn}</FormControl.Validation>
              ) : null}
            </FormControl>
          </div>
          <FormControl required>
            <FormControl.Label>Note</FormControl.Label>
            <Textarea name="body" rows={3} block resize="vertical" maxLength={2000} placeholder={`What happened, and what's the plan for ${firstName}?`} />
            {state?.fieldErrors?.body ? <FormControl.Validation variant="error">{state.fieldErrors.body}</FormControl.Validation> : null}
          </FormControl>
          <FormMessage state={state} />
          <div>
            <SubmitButton pendingLabel="Saving…">Save note</SubmitButton>
          </div>
        </form>

        {notes.length ? (
          <ul className={styles.notes}>
            {notes.map((n) => {
              const overdue = !n.resolved && n.followUpOn !== null && n.followUpOn <= today;
              return (
                <li key={n.id} className={styles.note} data-resolved={n.resolved || undefined}>
                  <div className={styles.noteHead}>
                    <Label variant="secondary">{NOTE_CATEGORIES[n.category]}</Label>
                    {n.resolved ? (
                      <Label variant="success">
                        <CheckIcon size={12} /> Resolved
                      </Label>
                    ) : n.followUpOn ? (
                      <Label variant={overdue ? "attention" : "accent"}>
                        {overdue ? (n.followUpOn === today ? "Follow up today" : `Follow-up was due ${formatDayMonthYear(n.followUpOn)}`) : `Follow up by ${formatDayMonthYear(n.followUpOn)}`}
                      </Label>
                    ) : null}
                    <span className={styles.muted}>
                      {n.authorName ?? "Former staff"} · {formatDate(n.createdAt)}
                    </span>
                  </div>
                  <RichText text={n.body} />
                  <form action={setMentorNoteResolved}>
                    <input type="hidden" name="noteId" value={n.id} />
                    <input type="hidden" name="resolved" value={String(!n.resolved)} />
                    <ResolveButton resolved={n.resolved} />
                  </form>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.muted}>No notes yet.</p>
        )}
      </div>
    </Card>
  );
}

function ResolveButton({ resolved }: { resolved: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="small" variant={resolved ? "invisible" : "default"} loading={pending}>
      {resolved ? "Reopen" : "Mark resolved"}
    </Button>
  );
}
