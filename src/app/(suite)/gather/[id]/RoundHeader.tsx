"use client";

import { DownloadIcon } from "@primer/octicons-react";
import { Button, LinkButton, UnderlineNav } from "@primer/react";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { icons } from "@/components/icons";
import { PageTitle } from "@/components/ui";
import type { PlacementStatus } from "@/db/schema";
import { setRoundStatus } from "../actions";
import { StatusLabel } from "../_views/RoundsView";
import styles from "../_components/gather.module.css";

const TABS = [
  { path: "", label: "Board", icon: icons.columns },
  { path: "/graph", label: "Graph", icon: icons.workflow },
  { path: "/students", label: "Students", icon: icons.table },
  { path: "/rules", label: "Rules & notes", icon: icons.note },
  { path: "/settings", label: "Settings", icon: icons.gear },
];

function StatusButton({ id, to, children, variant }: { id: string; to: PlacementStatus; children: string; variant?: "primary" | "default" }) {
  return (
    <form action={setRoundStatus}>
      <input type="hidden" name="roundId" value={id} />
      <input type="hidden" name="status" value={to} />
      <Button type="submit" variant={variant ?? "default"}>
        {children}
      </Button>
    </form>
  );
}

export function RoundHeader({ id, name, status, description }: { id: string; name: string; status: PlacementStatus; description: string }) {
  const pathname = usePathname();
  const base = `/gather/${id}`;
  return (
    <div className={styles.header}>
      <PageTitle
        back={{ href: "/gather", label: "All placements" }}
        title={
          <span className={styles.titleRow}>
            {name} <StatusLabel status={status} />
          </span>
        }
        description={description}
        actions={
          <>
            <LinkButton href={`/api/gather/${id}/export`} leadingVisual={DownloadIcon}>
              Export CSV
            </LinkButton>
            {status === "final" ? (
              <StatusButton id={id} to="arranging">
                Reopen
              </StatusButton>
            ) : status === "arranging" ? (
              <StatusButton id={id} to="final" variant="primary">
                Mark as final
              </StatusButton>
            ) : null}
          </>
        }
      />
      <UnderlineNav aria-label="Placement sections">
        {TABS.map((t) => {
          const href = `${base}${t.path}`;
          return (
            <UnderlineNav.Item
              key={t.path}
              as={NextLink}
              href={href}
              icon={t.icon}
              aria-current={(t.path ? pathname.startsWith(href) : pathname === base) ? "page" : undefined}
            >
              {t.label}
            </UnderlineNav.Item>
          );
        })}
      </UnderlineNav>
    </div>
  );
}
