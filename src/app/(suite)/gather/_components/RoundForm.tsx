"use client";

import { Checkbox, FormControl, Select, TextInput } from "@primer/react";
import { useState } from "react";
import { FormMessage, PageTitle, SubmitButton } from "@/components/ui";
import { Card } from "@/components/ui/Card";
import { createRound, updateRound } from "../actions";
import { useFormAction } from "./useFormAction";
import styles from "./gather.module.css";

type YearOption = { value: number; label: string; name: string; classNames: string };

type EditValues = {
  roundId: string;
  name: string;
  classNames: string;
  friendsPerStudent: number;
  studentsOpen: boolean;
  familiesOpen: boolean;
};

export function RoundForm(props: { mode: "create"; years: YearOption[] } | { mode: "edit"; values: EditValues }) {
  const editing = props.mode === "edit";
  const { state, pending, onSubmit, error } = useFormAction(editing ? updateRound : createRound);
  const years = props.mode === "create" ? props.years : [];
  const first = years[0];
  const [year, setYear] = useState(first?.value ?? 0);
  const preset = years.find((y) => y.value === year);
  // Suggested name and classes follow the chosen year level until the person edits them.
  const [name, setName] = useState(editing ? props.values.name : (first?.name ?? ""));
  const [classNames, setClassNames] = useState(editing ? props.values.classNames : (first?.classNames ?? ""));
  const values = editing ? props.values : null;

  const form = (
    <form onSubmit={onSubmit} className={styles.form} noValidate>
      {values ? <input type="hidden" name="roundId" value={values.roundId} /> : null}
      <FormMessage state={state} />
      {!editing ? (
        <FormControl required>
          <FormControl.Label>Which students?</FormControl.Label>
          <Select
            name="fromYearLevel"
            value={String(year)}
            onChange={(e) => {
              const y = Number(e.target.value);
              const next = years.find((o) => o.value === y);
              setYear(y);
              if (next && (name === preset?.name || !name)) setName(next.name);
              if (next && (classNames === preset?.classNames || !classNames)) setClassNames(next.classNames);
            }}
            block
          >
            {years.map((y) => (
              <Select.Option key={y.value} value={String(y.value)}>
                {y.label}
              </Select.Option>
            ))}
          </Select>
          {error("fromYearLevel") ? (
            <FormControl.Validation variant="error">{error("fromYearLevel")}</FormControl.Validation>
          ) : (
            <FormControl.Caption>Everyone currently in this year level is brought in.</FormControl.Caption>
          )}
        </FormControl>
      ) : null}
      <FormControl required>
        <FormControl.Label>Name</FormControl.Label>
        <TextInput name="name" value={name} onChange={(e) => setName(e.target.value)} block maxLength={80} />
        {error("name") ? <FormControl.Validation variant="error">{error("name")}</FormControl.Validation> : null}
      </FormControl>
      <FormControl required>
        <FormControl.Label>Next year&apos;s classes</FormControl.Label>
        <TextInput name="classNames" value={classNames} onChange={(e) => setClassNames(e.target.value)} block placeholder="4A, 4B" />
        {error("classNames") ? (
          <FormControl.Validation variant="error">{error("classNames")}</FormControl.Validation>
        ) : (
          <FormControl.Caption>Separate with commas. You can change these later.</FormControl.Caption>
        )}
      </FormControl>
      <FormControl>
        <FormControl.Label>Friends each student can choose</FormControl.Label>
        <Select name="friendsPerStudent" defaultValue={String(values?.friendsPerStudent ?? 3)}>
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <Select.Option key={n} value={String(n)}>
              {n === 0 ? "None — don't ask students" : n}
            </Select.Option>
          ))}
        </Select>
        <FormControl.Caption>Gather makes sure every student has at least one of their friends wherever it can.</FormControl.Caption>
      </FormControl>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Who can have a say</legend>
        <FormControl>
          <Checkbox name="studentsOpen" defaultChecked={values?.studentsOpen ?? true} />
          <FormControl.Label>Students choose friends</FormControl.Label>
          <FormControl.Caption>Students with a login see a simple form in Gather.</FormControl.Caption>
        </FormControl>
        <FormControl>
          <Checkbox name="familiesOpen" defaultChecked={values?.familiesOpen ?? true} />
          <FormControl.Label>Families can send a private note</FormControl.Label>
          <FormControl.Caption>For things you should know — only staff can read them.</FormControl.Caption>
        </FormControl>
      </fieldset>
      <div>
        <SubmitButton loading={pending}>{editing ? "Save settings" : "Start placement"}</SubmitButton>
      </div>
    </form>
  );

  if (editing) return <Card title="Settings">{form}</Card>;
  return (
    <>
      <PageTitle
        back={{ href: "/gather", label: "All placements" }}
        title="New placement"
        description="Choose a year level. Next, teachers add what they know about each student while students choose friends."
      />
      <Card>{form}</Card>
    </>
  );
}
