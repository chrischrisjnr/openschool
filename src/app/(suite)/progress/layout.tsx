import type { ReactNode } from "react";
import { ProductLayout, type NavItem } from "@/components/shell/ProductLayout";
import { todayKey } from "@/lib/assemble/dates";
import { mondayOf } from "@/lib/progress/dates";
import { checkinForWeek } from "@/lib/progress/queries";
import { getViewer } from "@/lib/viewer";

export default async function ProgressLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  const nav: NavItem[] = [];

  if (viewer.isStaff) {
    nav.push(
      { href: "/progress", label: "Overview", icon: "graph", exact: true },
      { href: "/progress/students", label: "Students", icon: "people" },
      { href: "/progress/import", label: "Import results", icon: "upload", section: "Manage" },
    );
  } else if (viewer.role === "student") {
    const me = viewer.students[0];
    const done = me ? checkinForWeek(me.id, mondayOf(todayKey(viewer.school.timezone))) !== null : true;
    nav.push({ href: "/progress", label: "My progress", icon: "star", exact: true, count: done ? 0 : 1 });
  } else {
    nav.push({ href: "/progress", label: viewer.students.length > 1 ? "My children" : "My child", icon: "people", exact: true });
  }

  return (
    <ProductLayout product="progress" nav={nav}>
      {children}
    </ProductLayout>
  );
}
