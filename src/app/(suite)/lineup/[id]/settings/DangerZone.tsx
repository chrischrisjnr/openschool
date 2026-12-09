"use client";

import { Button, useConfirm } from "@primer/react";
import { useRef } from "react";
import { Card } from "@/components/ui/Card";
import type { PlacementStatus } from "@/db/schema";
import { deleteRound, setRoundStatus } from "../../actions";
import styles from "../../_components/lineup.module.css";

export function DangerZone({ roundId, status }: { roundId: string; status: PlacementStatus }) {
  const confirm = useConfirm();
  const del = useRef<HTMLFormElement>(null);
  return (
    <Card title="Stage">
      <div className={styles.stack}>
        <p className={styles.muted}>
          {status === "collecting"
            ? "Students and families can have their say. When you start arranging, their forms close."
            : status === "arranging"
              ? "You're arranging classes. You can reopen student and family input if you need to."
              : "This placement is final."}
        </p>
        <div className={styles.inlineButtons}>
          {status !== "collecting" ? (
            <form action={setRoundStatus}>
              <input type="hidden" name="roundId" value={roundId} />
              <input type="hidden" name="status" value="collecting" />
              <Button type="submit">Reopen student & family input</Button>
            </form>
          ) : (
            <form action={setRoundStatus}>
              <input type="hidden" name="roundId" value={roundId} />
              <input type="hidden" name="status" value="arranging" />
              <Button type="submit">Close input and start arranging</Button>
            </form>
          )}
          <form action={deleteRound} ref={del}>
            <input type="hidden" name="roundId" value={roundId} />
            <Button
              type="button"
              variant="danger"
              onClick={async () => {
                if (
                  await confirm({
                    title: "Delete this placement?",
                    content: "All teacher input, friend choices, rules and family notes for it will be deleted. This can't be undone.",
                    confirmButtonContent: "Delete",
                    confirmButtonType: "danger",
                  })
                ) {
                  del.current?.requestSubmit();
                }
              }}
            >
              Delete placement
            </Button>
          </form>
        </div>
      </div>
    </Card>
  );
}
