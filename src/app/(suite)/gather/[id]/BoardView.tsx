"use client";

import {
  AlertIcon,
  CheckCircleIcon,
  KebabHorizontalIcon,
  LockIcon,
  PeopleIcon,
  SparkleIcon,
  StopIcon,
} from "@primer/octicons-react";
import { ActionList, ActionMenu, Banner, Button, IconButton, Label, useConfirm } from "@primer/react";
import { useEffect, useMemo, useState, useTransition, type DragEvent } from "react";
import type { PlacementStatus } from "@/db/schema";
import { pluralise } from "@/lib/format";
import { ACADEMIC_LABELS, ACADEMIC_SHORT, GENDER_LABELS } from "@/lib/gather/labels";
import type { RoundStudent } from "@/lib/gather/queries";
import {
  classFigures,
  findIssues,
  type ClassFigures,
  type Placement,
  type SolverInput,
} from "@/lib/gather/solver";
import { autoArrange, moveStudent, setLocked } from "../actions";
import styles from "../_components/gather.module.css";

export type Rule = { id: string; a: string; b: string; kind: "together" | "apart"; reason: string | null };
export type Request = { studentId: string; from: string | null; body: string };

type Props = {
  roundId: string;
  status: PlacementStatus;
  classNames: string[];
  students: RoundStudent[];
  friends: Record<string, string[]>;
  rules: Rule[];
  requests: Request[];
};

/** Column index used for students who aren't in a class yet. */
const UNPLACED = -1;

export function BoardView({ roundId, status, classNames, students, friends, rules, requests }: Props) {
  const k = classNames.length;
  const readOnly = status === "final";
  const confirm = useConfirm();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  // Local copy of placements for instant feedback; re-synced whenever the server sends new data.
  const serverPlacement = useMemo(
    () => Object.fromEntries(students.map((s) => [s.id, s.placedClass ?? UNPLACED])) as Record<string, number>,
    [students],
  );
  const serverLocked = useMemo(() => Object.fromEntries(students.map((s) => [s.id, s.locked])), [students]);
  const [placement, setPlacement] = useState(serverPlacement);
  const [locked, setLockedState] = useState(serverLocked);
  useEffect(() => setPlacement(serverPlacement), [serverPlacement]);
  useEffect(() => setLockedState(serverLocked), [serverLocked]);

  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const input: SolverInput = useMemo(
    () => ({
      classCount: k,
      students: students.map((s) => ({ ...s, placed: null })),
      friends,
      together: rules.filter((r) => r.kind === "together").map((r) => [r.a, r.b]),
      apart: rules.filter((r) => r.kind === "apart").map((r) => [r.a, r.b]),
    }),
    [students, friends, rules, k],
  );
  const placed: Placement = useMemo(
    () => Object.fromEntries(Object.entries(placement).filter(([, c]) => c !== UNPLACED)),
    [placement],
  );
  const figures = classFigures(input.students, placed, k);
  const issues = findIssues(input, placed);
  const friendless = new Set(issues.friendless);
  const clashes = new Set(issues.apartBroken.flat());
  const split = new Set(issues.togetherBroken.flat());
  const unplaced = students.filter((s) => placement[s.id] === UNPLACED);
  const nominatedCount = students.filter((s) => (friends[s.id] ?? []).length > 0).length;

  const move = (studentId: string, to: number) => {
    const from = placement[studentId];
    if (from === to || readOnly) return;
    setError(null);
    setPlacement((p) => ({ ...p, [studentId]: to }));
    startTransition(async () => {
      const res = await moveStudent(roundId, studentId, to === UNPLACED ? null : to);
      if (res?.error) {
        setError(res.error);
        setPlacement((p) => ({ ...p, [studentId]: from ?? UNPLACED }));
      }
    });
  };

  const toggleLock = (studentId: string) => {
    const next = !locked[studentId];
    setLockedState((l) => ({ ...l, [studentId]: next }));
    startTransition(async () => {
      const res = await setLocked(roundId, studentId, next);
      if (res?.error) {
        setError(res.error);
        setLockedState((l) => ({ ...l, [studentId]: !next }));
      }
    });
  };

  const arrange = async () => {
    const anyPlaced = Object.keys(placed).length > 0;
    if (
      anyPlaced &&
      !(await confirm({
        title: "Auto-arrange classes?",
        content: "Gather will rearrange every student who isn't locked. Lock anyone you've placed on purpose first.",
        confirmButtonContent: "Auto-arrange",
      }))
    ) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await autoArrange(roundId);
      if (res?.error) setError(res.error);
    });
  };

  const onDrop = (e: DragEvent, to: number) => {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData("text/plain");
    if (byId.has(id)) move(id, to);
  };

  const sel = selected ? byId.get(selected) : undefined;
  const selFriends = new Set(sel ? (friends[sel.id] ?? []) : []);
  const selApart = new Set(
    sel ? rules.filter((r) => r.kind === "apart" && (r.a === sel.id || r.b === sel.id)).map((r) => (r.a === sel.id ? r.b : r.a)) : [],
  );

  const column = (index: number, title: string, list: RoundStudent[], figs?: ClassFigures) => (
    <section
      key={index}
      className={styles.column}
      data-over={dragOver === index || undefined}
      data-unplaced={index === UNPLACED || undefined}
      aria-label={title}
      onDragOver={(e) => {
        if (readOnly) return;
        e.preventDefault();
        setDragOver(index);
      }}
      onDragLeave={() => setDragOver((d) => (d === index ? null : d))}
      onDrop={(e) => onDrop(e, index)}
    >
      <header className={styles.columnHead}>
        <h2 className={styles.columnTitle}>
          {title} <span className={styles.count}>{list.length}</span>
        </h2>
        {figs ? <Figures f={figs} /> : <p className={styles.small}>Drag students into a class, or use Auto-arrange.</p>}
      </header>
      <ul className={styles.cards}>
        {list.map((s) => {
          const flags = {
            friend: selFriends.has(s.id),
            apart: selApart.has(s.id),
          };
          return (
            <li
              key={s.id}
              className={styles.card}
              draggable={!readOnly}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", s.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              data-selected={selected === s.id || undefined}
              data-friend={flags.friend || undefined}
              data-apart={flags.apart || undefined}
              data-clash={clashes.has(s.id) || undefined}
            >
              <button type="button" className={styles.cardMain} onClick={() => setSelected(selected === s.id ? null : s.id)} aria-pressed={selected === s.id}>
                <span className={styles.cardName}>
                  {locked[s.id] ? <LockIcon size={12} aria-label="Locked" /> : null} {s.name}
                </span>
                <span className={styles.cardMeta}>
                  {s.academic ? (
                    <Label size="small" variant={s.academic === 1 ? "attention" : s.academic === 3 ? "success" : "secondary"}>
                      {ACADEMIC_SHORT[s.academic]}
                    </Label>
                  ) : null}
                  {s.learningSupport ? <Label size="small" variant="accent">Support</Label> : null}
                  {s.behaviour ? <Label size="small" variant="severe">Behaviour</Label> : null}
                  {s.eal ? <Label size="small" variant="done">EAL</Label> : null}
                  {s.gender ? <span className={styles.small}>{GENDER_LABELS[s.gender].split(" ")[0]}</span> : null}
                </span>
                <span className={styles.cardStatus}>
                  {clashes.has(s.id) ? (
                    <span className={styles.danger}>
                      <StopIcon size={12} /> Must be kept apart
                    </span>
                  ) : split.has(s.id) ? (
                    <span className={styles.attention}>
                      <AlertIcon size={12} /> Should be kept together
                    </span>
                  ) : friendless.has(s.id) ? (
                    <span className={styles.attention}>
                      <AlertIcon size={12} /> No chosen friend
                    </span>
                  ) : (friends[s.id] ?? []).length && placement[s.id] !== UNPLACED ? (
                    <span className={styles.success}>
                      <PeopleIcon size={12} /> With a friend
                    </span>
                  ) : null}
                </span>
              </button>
              {!readOnly ? (
                <ActionMenu>
                  <ActionMenu.Anchor>
                    <IconButton icon={KebabHorizontalIcon} aria-label={`Move ${s.name}`} variant="invisible" size="small" />
                  </ActionMenu.Anchor>
                  <ActionMenu.Overlay width="small">
                    <ActionList>
                      <ActionList.Group>
                        <ActionList.GroupHeading>Move to</ActionList.GroupHeading>
                        {classNames.map((c, j) => (
                          <ActionList.Item key={c} disabled={placement[s.id] === j} onSelect={() => move(s.id, j)}>
                            {c}
                          </ActionList.Item>
                        ))}
                        <ActionList.Item disabled={placement[s.id] === UNPLACED} onSelect={() => move(s.id, UNPLACED)}>
                          Not placed
                        </ActionList.Item>
                      </ActionList.Group>
                      <ActionList.Divider />
                      <ActionList.Item disabled={placement[s.id] === UNPLACED} onSelect={() => toggleLock(s.id)}>
                        {locked[s.id] ? "Unlock" : "Lock in this class"}
                      </ActionList.Item>
                    </ActionList>
                  </ActionMenu.Overlay>
                </ActionMenu>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <div className={styles.board}>
      <div className={styles.toolbar}>
        <ul className={styles.checks} aria-label="How the classes look">
          <li data-ok={issues.apartBroken.length === 0 && issues.togetherBroken.length === 0}>
            {issues.apartBroken.length + issues.togetherBroken.length === 0 ? <CheckCircleIcon /> : <StopIcon />}
            {issues.apartBroken.length + issues.togetherBroken.length === 0
              ? `All ${pluralise(rules.length, "rule")} kept`
              : `${pluralise(issues.apartBroken.length + issues.togetherBroken.length, "rule")} broken`}
          </li>
          <li data-ok={friendless.size === 0}>
            {friendless.size === 0 ? <CheckCircleIcon /> : <AlertIcon />}
            {friendless.size === 0
              ? `Everyone who chose friends has one (${nominatedCount} chose)`
              : `${pluralise(friendless.size, "student")} without a chosen friend`}
          </li>
          {unplaced.length ? (
            <li data-ok={false}>
              <AlertIcon /> {pluralise(unplaced.length, "student")} not placed yet
            </li>
          ) : null}
        </ul>
        {!readOnly ? (
          <Button variant={Object.keys(placed).length ? "default" : "primary"} leadingVisual={SparkleIcon} onClick={arrange} loading={pending}>
            Auto-arrange
          </Button>
        ) : null}
      </div>
      {error ? <Banner variant="critical" title="Couldn't save" description={error} hideTitle /> : null}
      {readOnly ? (
        <Banner variant="info" title="Final" description="This placement is final. Reopen it to make changes." hideTitle />
      ) : null}

      {sel ? (
        <Details
          student={sel}
          className={placement[sel.id] === UNPLACED ? "Not placed" : classNames[placement[sel.id]!]!}
          friends={(friends[sel.id] ?? []).map((f) => ({
            name: byId.get(f)?.name ?? "Unknown",
            together: placement[f] !== UNPLACED && placement[f] === placement[sel.id],
            where: placement[f] === UNPLACED ? "not placed" : classNames[placement[f]!],
          }))}
          chosenBy={students.filter((o) => (friends[o.id] ?? []).includes(sel.id)).map((o) => o.name)}
          rules={rules
            .filter((r) => r.a === sel.id || r.b === sel.id)
            .map((r) => ({ ...r, other: byId.get(r.a === sel.id ? r.b : r.a)?.name ?? "Unknown" }))}
          requests={requests.filter((r) => r.studentId === sel.id)}
          onClose={() => setSelected(null)}
        />
      ) : null}

      <div className={styles.columns} style={{ "--cols": k + (unplaced.length ? 1 : 0) } as React.CSSProperties}>
        {unplaced.length ? column(UNPLACED, "Not placed", unplaced) : null}
        {classNames.map((c, j) =>
          column(
            j,
            c,
            students.filter((s) => placement[s.id] === j),
            figures[j],
          ),
        )}
      </div>
    </div>
  );
}

/** The balance figures at the top of each class column. */
function Figures({ f }: { f: ClassFigures }) {
  const known = f.academic[0] + f.academic[1] + f.academic[2];
  return (
    <div className={styles.figures}>
      <span>
        {f.girls} girls · {f.boys} boys
      </span>
      {known ? (
        <div
          className={styles.levels}
          role="img"
          aria-label={`${ACADEMIC_LABELS[1]} ${f.academic[0]}, ${ACADEMIC_LABELS[2]} ${f.academic[1]}, ${ACADEMIC_LABELS[3]} ${f.academic[2]}`}
        >
          {f.academic.map((n, i) =>
            n ? (
              <span key={i} data-level={i + 1} style={{ flexGrow: n }} title={`${ACADEMIC_LABELS[(i + 1) as 1 | 2 | 3]}: ${n}`}>
                {n}
              </span>
            ) : null,
          )}
        </div>
      ) : null}
      <span className={styles.small}>
        Support {f.learningSupport} · Behaviour {f.behaviour} · EAL {f.eal}
      </span>
    </div>
  );
}

/** The "about this student" panel, shared by the board and the graph. */
export function Details({
  student,
  className,
  friends,
  chosenBy,
  rules,
  requests,
  onClose,
}: {
  student: RoundStudent;
  className: string;
  friends: { name: string; together: boolean; where: string | undefined }[];
  chosenBy: string[];
  rules: (Rule & { other: string })[];
  requests: Request[];
  onClose: () => void;
}) {
  const needs = [
    student.academic ? ACADEMIC_LABELS[student.academic] : "No academic level yet",
    student.learningSupport && "Learning support",
    student.behaviour && "Behaviour support",
    student.eal && "EAL",
  ].filter(Boolean);
  return (
    <section className={styles.details} aria-label={`About ${student.name}`}>
      <header className={styles.detailsHead}>
        <h2 className={styles.detailsTitle}>
          {student.name} <span className={styles.muted}>· now {student.currentClass ?? "—"} → {className}</span>
        </h2>
        <Button size="small" variant="invisible" onClick={onClose}>
          Close
        </Button>
      </header>
      <div className={styles.detailsGrid}>
        <div>
          <h3 className={styles.h3}>Chose</h3>
          {friends.length ? (
            <ul className={styles.plain}>
              {friends.map((f) => (
                <li key={f.name}>
                  {f.together ? <CheckCircleIcon className={styles.success} aria-label="Together" /> : <span aria-hidden>·</span>} {f.name}{" "}
                  <span className={styles.muted}>({f.where})</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>No friends chosen.</p>
          )}
          {chosenBy.length ? <p className={styles.small}>Chosen by {chosenBy.join(", ")}</p> : null}
        </div>
        <div>
          <h3 className={styles.h3}>Teacher input</h3>
          <p>{needs.join(" · ")}</p>
          {student.notes ? <p className={styles.note}>{student.notes}</p> : null}
        </div>
        <div>
          <h3 className={styles.h3}>Rules</h3>
          {rules.length ? (
            <ul className={styles.plain}>
              {rules.map((r) => (
                <li key={r.id}>
                  {r.kind === "apart" ? "Keep apart from" : "Keep with"} {r.other}
                  {r.reason ? <span className={styles.muted}> — {r.reason}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>None.</p>
          )}
        </div>
        {requests.length ? (
          <div>
            <h3 className={styles.h3}>From the family</h3>
            {requests.map((r, i) => (
              <p key={i} className={styles.note}>
                “{r.body}”{r.from ? <span className={styles.muted}> — {r.from}</span> : null}
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
