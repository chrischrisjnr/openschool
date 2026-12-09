import type { ReactNode } from "react";
import { ProductLayout, type NavItem } from "@/components/shell/ProductLayout";
import { listRounds } from "@/lib/lineup/queries";
import { getViewer } from "@/lib/viewer";

export default async function LineupLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  const nav: NavItem[] = [];
  if (viewer.isStaff) {
    nav.push({ href: "/lineup", label: "Placements", icon: "columns", exact: true });
    for (const r of listRounds(viewer.schoolId).filter((r) => r.status !== "final")) {
      nav.push({ href: `/lineup/${r.id}`, label: r.name, icon: "people", section: "In progress", count: r.newRequests });
    }
    nav.push({ href: "/lineup/new", label: "New placement", icon: "plus", section: "Manage" });
  } else if (viewer.role === "student") {
    nav.push({ href: "/lineup", label: "Choose friends", icon: "heart", exact: true });
  } else {
    nav.push({ href: "/lineup", label: "Next year's classes", icon: "columns", exact: true });
  }
  return (
    <ProductLayout product="lineup" nav={nav}>
      {children}
    </ProductLayout>
  );
}
