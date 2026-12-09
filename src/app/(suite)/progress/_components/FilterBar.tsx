"use client";

import { Button, Checkbox, FormControl, Select, TextInput } from "@primer/react";
import { SearchIcon } from "@primer/octicons-react";
import { useRouter } from "next/navigation";
import { useRef, useTransition, type FormEvent, type ReactNode } from "react";
import type { ScopeOption } from "./scope";
import styles from "./progress.module.css";

/**
 * One filter row above everything it scopes. It's a plain GET form (works
 * without JavaScript); with JavaScript, changes apply straight away and the
 * current results stay on screen, dimmed, until the new ones arrive.
 */
export function FilterBar({
  path,
  options,
  scope,
  search,
  flaggedOnly,
  children,
}: {
  path: string;
  options: ScopeOption[];
  scope: string;
  /** Show a name search box with this value. */
  search?: string;
  /** Show a "only students to check in on" checkbox with this value. */
  flaggedOnly?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const groups = [...new Set(options.map((o) => o.group))];

  const apply = (e?: FormEvent) => {
    e?.preventDefault();
    if (!form.current) return;
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form.current)) {
      if (typeof value === "string" && value && !(key === "scope" && value === "school")) params.set(key, value);
    }
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `${path}?${qs}` : path, { scroll: false }));
  };

  return (
    <>
      <form ref={form} method="get" action={path} className={styles.filters} onSubmit={apply} role="search">
        <FormControl>
          <FormControl.Label>Showing</FormControl.Label>
          <Select name="scope" defaultValue={scope} onChange={() => apply()}>
            {groups.map((g) => (
              <Select.OptGroup key={g} label={g}>
                {options
                  .filter((o) => o.group === g)
                  .map((o) => (
                    <Select.Option key={o.value} value={o.value}>
                      {o.label}
                    </Select.Option>
                  ))}
              </Select.OptGroup>
            ))}
          </Select>
        </FormControl>
        {search !== undefined ? (
          <FormControl>
            <FormControl.Label>Search by name</FormControl.Label>
            <TextInput name="q" type="search" defaultValue={search} leadingVisual={SearchIcon} placeholder="e.g. Mia" />
          </FormControl>
        ) : null}
        {flaggedOnly !== undefined ? (
          <FormControl layout="horizontal" className={styles.filterCheck}>
            <Checkbox name="flagged" value="1" defaultChecked={flaggedOnly} onChange={() => apply()} />
            <FormControl.Label>Only students to check in on</FormControl.Label>
          </FormControl>
        ) : null}
        {search !== undefined ? (
          <Button type="submit" className={styles.filterButton}>
            Search
          </Button>
        ) : (
          <noscript>
            <Button type="submit">Show</Button>
          </noscript>
        )}
      </form>
      <div className={styles.results} data-pending={pending || undefined} aria-busy={pending}>
        {children}
      </div>
    </>
  );
}
