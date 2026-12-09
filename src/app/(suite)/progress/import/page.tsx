import type { Metadata } from "next";
import { requireProgressStaff } from "@/lib/progress/access";
import { ImportView } from "./ImportView";

export const metadata: Metadata = { title: "Import results · Progress" };

export default async function ImportPage() {
  await requireProgressStaff();
  return <ImportView />;
}
