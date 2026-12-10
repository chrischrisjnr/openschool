"use client";

import { CheckIcon } from "@primer/octicons-react";
import { Checkbox, Select, TextInput, VisuallyHidden } from "@primer/react";
import { useRef, useState, useTransition } from "react";
import { ACADEMIC_LABELS, GENDER_LABELS } from "@/lib/gather/labels";
import type { RoundStudent } from "@/lib/gather/queries";
import { saveStudentInput } from "../../actions";
import styles from "../../_components/gather.module.css";

/**
 * What teachers know about each student. Every change saves automatically,
 * so a teacher can fill it in a few rows at a time.
 */
export function InputTable({ roundId, readOnly, students }: { roundId: string; readOnly: boolean; students: RoundStudent[] }) {
  const done = students.filter((s) => s.academic !== null).length;
  return (
    <div className={styles.stack}>
      <p className={styles.muted}>
        <strong>
          {done} of {students.length}
        </strong>{" "}
        students have teacher input. Changes save as you go. Everything here is visible to staff only.
      </p>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Student</th>
              <th scope="col">Gender</th>
              <th scope="col">Learning</th>
              <th scope="col">
                <abbr title="Needs learning support">Support</abbr>
              </th>
              <th scope="col">
                <abbr title="Needs a calm, structured room or behaviour support">Behaviour</abbr>
              </th>
              <th scope="col">
                <abbr title="English as an additional language">EAL</abbr>
              </th>
              <th scope="col">Notes (staff only)</th>
              <th scope="col">
                <VisuallyHidden>Saved</VisuallyHidden>
              </th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <Row key={s.id} roundId={roundId} student={s} readOnly={readOnly} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Row({ roundId, student: s, readOnly }: { roundId: string; student: RoundStudent; readOnly: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [message, setMessage] = useState<string>("");
  const formId = `input-${s.id}`;

  const save = () => {
    if (!form.current || readOnly) return;
    const data = new FormData(form.current);
    start(async () => {
      const res = await saveStudentInput(data);
      setStatus(res?.error ? "error" : "saved");
      setMessage(res?.error ?? "");
    });
  };

  return (
    <tr>
      <th scope="row">
        <form id={formId} ref={form} onSubmit={(e) => e.preventDefault()}>
          <input type="hidden" name="roundId" value={roundId} />
          <input type="hidden" name="studentId" value={s.id} />
        </form>
        <span className={styles.rowName}>{s.name}</span>
        <span className={styles.small}>{s.currentClass ?? ""}</span>
      </th>
      <td>
        <Select form={formId} name="gender" defaultValue={s.gender ?? ""} onChange={save} disabled={readOnly} size="small" aria-label={`Gender for ${s.name}`}>
          <Select.Option value="">—</Select.Option>
          {(Object.keys(GENDER_LABELS) as (keyof typeof GENDER_LABELS)[]).map((g) => (
            <Select.Option key={g} value={g}>
              {GENDER_LABELS[g]}
            </Select.Option>
          ))}
        </Select>
      </td>
      <td>
        <Select form={formId} name="academic" defaultValue={s.academic ? String(s.academic) : ""} onChange={save} disabled={readOnly} size="small" aria-label={`Learning level for ${s.name}`}>
          <Select.Option value="">—</Select.Option>
          {([1, 2, 3] as const).map((a) => (
            <Select.Option key={a} value={String(a)}>
              {ACADEMIC_LABELS[a]}
            </Select.Option>
          ))}
        </Select>
      </td>
      <td>
        <Checkbox form={formId} name="learningSupport" defaultChecked={s.learningSupport} onChange={save} disabled={readOnly} aria-label={`${s.name} needs learning support`} />
      </td>
      <td>
        <Checkbox form={formId} name="behaviour" defaultChecked={s.behaviour} onChange={save} disabled={readOnly} aria-label={`${s.name} needs behaviour support`} />
      </td>
      <td>
        <Checkbox form={formId} name="eal" defaultChecked={s.eal} onChange={save} disabled={readOnly} aria-label={`${s.name} speaks English as an additional language`} />
      </td>
      <td>
        <TextInput
          form={formId}
          name="notes"
          defaultValue={s.notes ?? ""}
          onBlur={(e) => {
            if (e.target.value !== (s.notes ?? "")) save();
          }}
          disabled={readOnly}
          size="small"
          maxLength={500}
          aria-label={`Notes about ${s.name}`}
          className={styles.notesInput}
        />
      </td>
      <td aria-live="polite" className={styles.saveCell}>
        {pending ? (
          <span className={styles.small}>Saving…</span>
        ) : status === "saved" ? (
          <span className={styles.success}>
            <CheckIcon aria-label="Saved" />
          </span>
        ) : status === "error" ? (
          <span className={styles.danger}>{message}</span>
        ) : null}
      </td>
    </tr>
  );
}
