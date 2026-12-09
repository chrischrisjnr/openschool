import type { ReactNode } from "react";
import { ProductLayout } from "@/components/shell/ProductLayout";

export default function ProgressLayout({ children }: { children: ReactNode }) {
  return (
    <ProductLayout product="progress" nav={[{ href: "/progress", label: "Overview", icon: "home", exact: true }]}>
      {children}
    </ProductLayout>
  );
}
