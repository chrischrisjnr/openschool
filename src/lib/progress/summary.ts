import "server-only";
import type { HomeSummary, SummaryProvider } from "@/lib/summary";

/** Home-page card for Progress. (Placeholder — replaced by the Progress build.) */
export const progressSummary: SummaryProvider = (): HomeSummary => ({ highlights: [] });
