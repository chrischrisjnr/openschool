import type { ReactNode } from "react";
import { ProductLayout, type NavItem } from "@/components/shell/ProductLayout";
import { listRounds } from "@/lib/gather/queries";
import { getViewer } from "@/lib/viewer";

export default async function GatherLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  const nav: NavItem[] = [];
  if (viewer.isStaff) {
    nav.push({ href: "/gather", label: "Placements", icon: "columns", exact: true });
    for (const r of listRounds(viewer.schoolId).filter((r) => r.status !== "final")) {
      nav.push({ href: `/gather/${r.id}`, label: r.name, icon: "people", section: "In progress", count: r.newRequests });
    }
    nav.push({ href: "/gather/new", label: "New placement", icon: "plus", section: "Manage" });
  } else if (viewer.role === "student") {
    nav.push({ href: "/gather", label: "Choose friends", icon: "heart", exact: true });
  } else {
    nav.push({ href: "/gather", label: "Next year's classes", icon: "columns", exact: true });
  }
  return (
    <ProductLayout product="gather" nav={nav}>
      {children}
    </ProductLayout>
  );
}
