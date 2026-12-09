"use client";

import { Banner, Checkbox, FormControl, Label, LinkButton, Select } from "@primer/react";
import { DownloadIcon } from "@primer/octicons-react";
import { useActionState, useState } from "react";
import { ButtonLink, PageTitle, SubmitButton } from "@/components/ui";
import { Card } from "@/components/ui/Card";
import type { AssessmentKind } from "@/db/schema";
import { pluralise } from "@/lib/format";
import { IMPORT_KINDS, TEMPLATE_COLUMNS, type ImportRow } from "@/lib/progress/importer";
import { formatDayMonthYear } from "@/lib/progress/dates";
import { NAPLAN_LEVEL_LABELS } from "@/lib/progress/constants";
import type { NaplanLevel } from "@/db/schema";
import { commitImport, previewImport, type ImportState } from "../actions";
import styles from "../_components/progress.module.css";

const PREVIEW_ROWS = 50;
const KIND_HELP: Record<AssessmentKind, string> = {
  pat: "One row per student per test. subject is Reading or Maths; score is the PAT scale score.",
  naplan: "One row per student per domain. level is Exceeding, Strong, Developing or Needs additional support; score is optional.",
  grade: "One row per student per subject. grade is A to E; period is e.g. “2026 Semester 2”.",
};

/** Saving runs the same checks again on the server, so both steps share one action. */
async function importAction(prev: ImportState, formData: FormData): Promise<ImportState> {
  return formData.get("intent") === "save" ? commitImport(prev, formData) : previewImport(prev, formData);
}

export function ImportView() {
  const [state, dispatch] = useActionState(importAction, null);
  const [kind, setKind] = useState<AssessmentKind>("pat");
  const preview = state?.preview;
  const ready = preview?.rows ?? [];
  const issues = preview?.issues ?? [];
  const updates = ready.filter((r) => r.action === "update").length;

  return (
    <>
      <PageTitle
        title="Import results"
        description="Bring in PAT, NAPLAN or report grades from a spreadsheet. You'll see every row checked before anything is saved."
      />
      <div className={styles.stack}>
        {state?.saved ? (
          <Banner
            variant="success"
            title="Results saved"
            description={`${pluralise(state.saved.added, "new result")} added and ${pluralise(state.saved.updated, "result")} updated${state.saved.skipped ? `; ${pluralise(state.saved.skipped, "row")} with problems skipped` : ""}.`}
            primaryAction={<Banner.PrimaryAction as="a" href="/progress">See the overview</Banner.PrimaryAction>}
          />
        ) : null}

        <Card title="1. Choose a file">
          <form action={dispatch} className={styles.stackSmall}>
            <input type="hidden" name="intent" value="preview" />
            <div className={styles.noteFormRow}>
              <FormControl required>
                <FormControl.Label>What are you importing?</FormControl.Label>
                <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as AssessmentKind)}>
                  {(Object.keys(IMPORT_KINDS) as AssessmentKind[]).map((k) => (
                    <Select.Option key={k} value={k}>
                      {IMPORT_KINDS[k]}
                    </Select.Option>
                  ))}
                </Select>
              </FormControl>
              <FormControl required>
                <FormControl.Label htmlFor="import-file">CSV file</FormControl.Label>
                <input id="import-file" name="file" type="file" accept=".csv,text/csv" required className={styles.fileInput} />
              </FormControl>
            </div>
            <div className={styles.templateHelp}>
              <p>
                <strong>Columns:</strong> <code>{TEMPLATE_COLUMNS[kind].join(", ")}</code>. {KIND_HELP[kind]} Dates can be 2026-11-09 or
                9/11/2026.
              </p>
              <p className={styles.muted}>
                We match each row by <code>student_id</code> if it’s there, otherwise by full name and year level (the year level the student
                was in when they sat it). Rows with no result are skipped, and results already saved are updated rather than doubled up.
              </p>
              <LinkButton href={`/api/progress/template?kind=${kind}`} leadingVisual={DownloadIcon} size="small" download="">
                Download the {IMPORT_KINDS[kind]} template (with your students filled in)
              </LinkButton>
            </div>
            {state?.error && !preview ? <Banner variant="critical" title="Something needs fixing" description={state.error} hideTitle /> : null}
            <div>
              <SubmitButton pendingLabel="Checking…">Check file</SubmitButton>
            </div>
          </form>
        </Card>

        {preview ? (
          <Card title={`2. Check and save${state?.fileName ? ` · ${state.fileName}` : ""}`}>
            <div className={styles.stack}>
              {preview.fileError ? (
                <Banner variant="critical" title="We can't read this file" description={preview.fileError} />
              ) : (
                <>
                  <ul className={styles.importSummary}>
                    <li>
                      <strong>{ready.length}</strong> ready to save ({updates ? `${ready.length - updates} new, ${updates} updating existing` : "all new"})
                    </li>
                    <li data-problem={issues.length ? "" : undefined}>
                      <strong>{issues.length}</strong> {issues.length === 1 ? "row needs" : "rows need"} fixing
                    </li>
                    {preview.blank ? (
                      <li>
                        <strong>{preview.blank}</strong> blank {preview.blank === 1 ? "row" : "rows"} skipped
                      </li>
                    ) : null}
                  </ul>

                  {issues.length ? (
                    <section aria-labelledby="issues-title" className={styles.stackSmall}>
                      <h3 id="issues-title" className={styles.panelTitle}>
                        Rows that need fixing
                      </h3>
                      <div className={`${styles.tableScroll} ${styles.tableCard}`}>
                        <table className={styles.table}>
                          <thead>
                            <tr>
                              <th scope="col" data-numeric>
                                Line
                              </th>
                              <th scope="col">Student</th>
                              <th scope="col">What’s wrong</th>
                            </tr>
                          </thead>
                          <tbody>
                            {issues.slice(0, 200).map((i) => (
                              <tr key={i.line}>
                                <td data-numeric>{i.line}</td>
                                <th scope="row">{i.who}</th>
                                <td className={styles.wrapCell}>{i.message}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {issues.length > 200 ? <p className={styles.muted}>…and {issues.length - 200} more.</p> : null}
                    </section>
                  ) : null}

                  {ready.length ? (
                    <section aria-labelledby="ready-title" className={styles.stackSmall}>
                      <h3 id="ready-title" className={styles.panelTitle}>
                        Ready to save{ready.length > PREVIEW_ROWS ? ` (first ${PREVIEW_ROWS} of ${ready.length})` : ""}
                      </h3>
                      <div className={`${styles.tableScroll} ${styles.tableCard}`}>
                        <table className={styles.table}>
                          <thead>
                            <tr>
                              <th scope="col">Student</th>
                              <th scope="col">Subject</th>
                              <th scope="col">Date</th>
                              <th scope="col" data-numeric>
                                Year
                              </th>
                              <th scope="col">Result</th>
                              <th scope="col">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {ready.slice(0, PREVIEW_ROWS).map((r) => (
                              <tr key={r.line}>
                                <th scope="row">{r.studentName}</th>
                                <td>{r.subject}</td>
                                <td>{formatDayMonthYear(r.takenOn)}</td>
                                <td data-numeric>{r.yearLevel === 0 ? "F" : r.yearLevel}</td>
                                <td>{resultText(r)}</td>
                                <td>
                                  <Label variant={r.action === "new" ? "success" : "accent"}>{r.action === "new" ? "New" : "Update"}</Label>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  ) : null}

                  {ready.length ? (
                    <form action={dispatch} className={styles.stackSmall}>
                      <input type="hidden" name="intent" value="save" />
                      <input type="hidden" name="kind" value={state?.kind ?? kind} />
                      <input type="hidden" name="csv" value={state?.csv ?? ""} />
                      <input type="hidden" name="fileName" value={state?.fileName ?? ""} />
                      {issues.length ? (
                        <FormControl layout="horizontal">
                          <Checkbox name="skipProblems" />
                          <FormControl.Label>
                            Save the {pluralise(ready.length, "good row")} and skip the {pluralise(issues.length, "row")} with problems
                          </FormControl.Label>
                        </FormControl>
                      ) : null}
                      {state?.error ? <Banner variant="critical" title="Not saved" description={state.error} hideTitle /> : null}
                      <div className={styles.row}>
                        <SubmitButton pendingLabel="Saving…">Save {pluralise(ready.length, "result")}</SubmitButton>
                        <span className={styles.muted}>
                          {issues.length ? "Or fix the file and check it again — nothing is saved until you choose." : "Everything checks out."}
                        </span>
                      </div>
                    </form>
                  ) : null}
                </>
              )}
            </div>
          </Card>
        ) : null}

        {state?.saved ? (
          <div>
            <ButtonLink href="/progress/students" leadingIcon="people">
              View students
            </ButtonLink>
          </div>
        ) : null}
      </div>
    </>
  );
}

function resultText(r: ImportRow): string {
  if (r.kind === "naplan") return `${NAPLAN_LEVEL_LABELS[r.level as NaplanLevel] ?? r.level}${r.score !== null ? ` (${r.score})` : ""}`;
  if (r.kind === "grade") return `${r.level} · ${r.period}`;
  return String(r.score ?? "—");
}
