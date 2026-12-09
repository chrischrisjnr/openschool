"use client";

import { EmptyState, PageTitle } from "@/components/ui";
import type { LearnerSnapshot } from "@/lib/progress/learner";
import { listWords } from "@/lib/progress/analytics";
import { LearnerCard } from "../_components/LearnerCard";
import styles from "../_components/progress.module.css";

export function FamilyView({ learners, schoolName }: { learners: LearnerSnapshot[]; schoolName: string }) {
  if (!learners.length) {
    return (
      <>
        <PageTitle title="Progress" />
        <EmptyState icon="people" title="No children linked yet" description={`Ask the ${schoolName} office to link your account to your child.`} />
      </>
    );
  }
  return (
    <>
      <PageTitle
        title="Progress"
        description={`How ${listWords(learners.map((l) => l.firstName))} ${learners.length === 1 ? "is" : "are"} going — report grades, reading and maths growth, attendance and NAPLAN, all in one place.`}
      />
      <div className={styles.stack}>
        {learners.map((l) => (
          <LearnerCard key={l.id} learner={l} audience="family" />
        ))}
        <p className={styles.muted}>
          Every child grows at their own pace. If you’d like to talk about any of this, your child’s teacher is always happy to chat.
        </p>
      </div>
    </>
  );
}
