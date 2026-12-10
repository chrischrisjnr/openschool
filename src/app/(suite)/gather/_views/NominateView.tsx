"use client";

import { SearchIcon } from "@primer/octicons-react";
import { Checkbox, FormControl, TextInput } from "@primer/react";
import { useMemo, useState } from "react";
import { EmptyState, FormMessage, PageTitle, SubmitButton } from "@/components/ui";
import { Card } from "@/components/ui/Card";
import { saveNominations } from "../actions";
import { useFormAction } from "../_components/useFormAction";
import styles from "../_components/gather.module.css";

type Data = {
  roundId: string;
  firstName: string;
  max: number;
  classmates: { id: string; name: string; currentClass: string | null }[];
  chosen: string[];
};

/** Students choose the friends they'd like to be with next year. */
export function NominateView({ data }: { data: Data | null }) {
  if (!data) {
    return (
      <>
        <PageTitle title="Next year's classes" />
        <EmptyState
          icon="heart"
          title="Nothing to do right now"
          description="When your teachers start planning next year's classes, you'll be able to tell them which friends you'd like to be with."
        />
      </>
    );
  }
  return <NominateForm data={data} />;
}

function NominateForm({ data }: { data: Data }) {
  const { state, onSubmit } = useFormAction(saveNominations);
  const [chosen, setChosen] = useState<string[]>(data.chosen);
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? data.classmates.filter((c) => c.name.toLowerCase().includes(q)) : data.classmates;
  }, [data.classmates, query]);
  const full = chosen.length >= data.max;
  const toggle = (id: string) =>
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < data.max ? [...c, id] : c));

  return (
    <>
      <PageTitle
        title={`Who would you like in your class, ${data.firstName}?`}
        description={`Choose up to ${data.max} friends. Your teachers will make sure you're with at least one of them if they possibly can. Only teachers see your choices.`}
      />
      <Card>
        <form onSubmit={onSubmit} className={styles.form}>
          <input type="hidden" name="roundId" value={data.roundId} />
          <FormMessage state={state} />
          <p className={styles.chosenLine} aria-live="polite">
            {chosen.length === 0
              ? "No friends chosen yet."
              : `You chose: ${chosen.map((id) => data.classmates.find((c) => c.id === id)?.name).join(", ")}`}
          </p>
          <FormControl>
            <FormControl.Label>Find a name</FormControl.Label>
            <TextInput value={query} onChange={(e) => setQuery(e.target.value)} leadingVisual={SearchIcon} block placeholder="Start typing…" />
          </FormControl>
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>
              Friends ({chosen.length} of {data.max})
            </legend>
            <ul className={styles.pickList}>
              {shown.map((c) => {
                const on = chosen.includes(c.id);
                return (
                  <li key={c.id}>
                    <FormControl disabled={!on && full}>
                      <Checkbox name="friend" value={c.id} checked={on} onChange={() => toggle(c.id)} />
                      <FormControl.Label>{c.name}</FormControl.Label>
                      {c.currentClass ? <FormControl.Caption>Now in {c.currentClass}</FormControl.Caption> : null}
                    </FormControl>
                  </li>
                );
              })}
            </ul>
          </fieldset>
          {/* Keep hidden copies of choices filtered out by the search box. */}
          {chosen
            .filter((id) => !shown.some((c) => c.id === id))
            .map((id) => (
              <input key={id} type="hidden" name="friend" value={id} />
            ))}
          <div>
            <SubmitButton pendingLabel="Saving…">Save my choices</SubmitButton>
          </div>
        </form>
      </Card>
    </>
  );
}
