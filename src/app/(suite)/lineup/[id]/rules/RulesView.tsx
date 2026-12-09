"use client";

import { Button, FormControl, Label, Select, TextInput } from "@primer/react";
import { FormMessage, SubmitButton } from "@/components/ui";
import { Card } from "@/components/ui/Card";
import { addRule, removeRule, setRequestConsidered } from "../../actions";
import { useFormAction } from "../../_components/useFormAction";
import styles from "../../_components/lineup.module.css";

type Props = {
  roundId: string;
  readOnly: boolean;
  students: { id: string; name: string }[];
  rules: { id: string; kind: "together" | "apart"; a: string; b: string; reason: string | null }[];
  requests: { id: string; student: string; from: string | null; body: string; considered: boolean; when: string }[];
  nominations: { id: string; name: string; chose: string[] }[];
};

export function RulesView({ roundId, readOnly, students, rules, requests, nominations }: Props) {
  const { state, onSubmit, error } = useFormAction(addRule);
  const notChosen = nominations.filter((n) => n.chose.length === 0);
  const studentOptions = (
    <>
      <Select.Option value="">Choose a student…</Select.Option>
      {students.map((s) => (
        <Select.Option key={s.id} value={s.id}>
          {s.name}
        </Select.Option>
      ))}
    </>
  );

  return (
    <div className={styles.stack}>
      <Card title="Keep apart · keep together">
        <div className={styles.stack}>
          <p className={styles.muted}>
            Rules always win over balance. Keep-apart rules are never broken by Auto-arrange. Reasons are visible to staff only.
          </p>
          {!readOnly ? (
            <form onSubmit={onSubmit} className={styles.ruleForm}>
              <input type="hidden" name="roundId" value={roundId} />
              <FormMessage state={state} />
              <div className={styles.ruleRow}>
                <FormControl required>
                  <FormControl.Label>Student</FormControl.Label>
                  <Select name="studentId" defaultValue="" block>
                    {studentOptions}
                  </Select>
                  {error("studentId") ? <FormControl.Validation variant="error">{error("studentId")}</FormControl.Validation> : null}
                </FormControl>
                <FormControl required>
                  <FormControl.Label>Rule</FormControl.Label>
                  <Select name="kind" defaultValue="apart" block>
                    <Select.Option value="apart">Keep apart from</Select.Option>
                    <Select.Option value="together">Keep together with</Select.Option>
                  </Select>
                </FormControl>
                <FormControl required>
                  <FormControl.Label>Other student</FormControl.Label>
                  <Select name="otherId" defaultValue="" block>
                    {studentOptions}
                  </Select>
                  {error("otherId") ? <FormControl.Validation variant="error">{error("otherId")}</FormControl.Validation> : null}
                </FormControl>
              </div>
              <FormControl>
                <FormControl.Label>Reason (optional, staff only)</FormControl.Label>
                <TextInput name="reason" block maxLength={200} placeholder="e.g. Ongoing conflict this year" />
              </FormControl>
              <div>
                <SubmitButton pendingLabel="Adding…">Add rule</SubmitButton>
              </div>
            </form>
          ) : null}
          {rules.length ? (
            <ul className={styles.ruleList}>
              {rules.map((r) => (
                <li key={r.id}>
                  <Label variant={r.kind === "apart" ? "danger" : "success"}>{r.kind === "apart" ? "Apart" : "Together"}</Label>
                  <span>
                    <strong>{r.a}</strong> {r.kind === "apart" ? "and" : "with"} <strong>{r.b}</strong>
                    {r.reason ? <span className={styles.muted}> — {r.reason}</span> : null}
                  </span>
                  {!readOnly ? (
                    <form action={removeRule}>
                      <input type="hidden" name="roundId" value={roundId} />
                      <input type="hidden" name="linkId" value={r.id} />
                      <Button type="submit" size="small" variant="invisible">
                        Remove
                      </Button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>No rules yet.</p>
          )}
        </div>
      </Card>

      <Card title={`Notes from families (${requests.length})`}>
        {requests.length ? (
          <ul className={styles.requestList}>
            {requests.map((r) => (
              <li key={r.id} data-considered={r.considered || undefined}>
                <div>
                  <strong>{r.student}</strong>{" "}
                  <span className={styles.muted}>
                    · {r.from ?? "A family member"} · {r.when}
                  </span>
                </div>
                <p className={styles.note}>{r.body}</p>
                <form action={setRequestConsidered}>
                  <input type="hidden" name="roundId" value={roundId} />
                  <input type="hidden" name="requestId" value={r.id} />
                  <input type="hidden" name="considered" value={String(!r.considered)} />
                  <Button type="submit" size="small" variant={r.considered ? "invisible" : "default"}>
                    {r.considered ? "✓ Considered — undo" : "Mark as considered"}
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>No notes from families yet.</p>
        )}
      </Card>

      <Card title="Friend choices">
        <div className={styles.stack}>
          <p className={styles.muted}>
            {nominations.length - notChosen.length} of {nominations.length} students have chosen friends.
            {notChosen.length ? ` Still to choose: ${notChosen.map((n) => n.name).join(", ")}.` : ""}
          </p>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Chose (first choice first)</th>
                </tr>
              </thead>
              <tbody>
                {nominations
                  .filter((n) => n.chose.length)
                  .map((n) => (
                    <tr key={n.id}>
                      <th scope="row">{n.name}</th>
                      <td>{n.chose.join(", ")}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </div>
  );
}
