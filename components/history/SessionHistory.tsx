"use client";

import { useState } from "react";
import type { DeepWorkSession } from "@/types";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import Screen from "@/components/ui/Screen";
import { formatClock, formatDateTime } from "@/lib/time";

interface SessionHistoryProps {
  sessions: DeepWorkSession[];
  persistenceError?: string | null;
  onBack: () => void;
  onStartFromSession: (session: DeepWorkSession) => void;
  onDeleteSession: (id: string) => boolean;
  onClearAll: () => boolean;
  onViewProjects: () => void;
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-line py-3 last:border-b-0 sm:flex-row sm:gap-6">
      <dt className="w-52 shrink-0 font-sans text-sm text-stone">{term}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

/** An honest rating: the number the user chose, or "Not measured" — never a stand-in. */
function ratingText(value: number | null): string {
  return value === null ? "Not measured" : String(value);
}

function SessionDetail({
  session,
  onBack,
  onStartFrom,
  onDelete,
}: {
  session: DeepWorkSession;
  onBack: () => void;
  onStartFrom: () => void;
  onDelete: () => void;
}) {
  const obeyed = session.distractions.filter((d) => d.obeyed).length;
  return (
    <div>
      <Button variant="quiet" onClick={onBack}>
        ← All sessions
      </Button>
      <h2 className="mt-4 font-serif text-2xl text-ink">
        {session.setup.projectName}
      </h2>
      <p className="mt-1 text-ink-soft">{formatDateTime(session.endedAt)}</p>

      <dl className="mt-6 rounded-md border border-line bg-paper px-6 py-2">
        <Row term="Project type">{session.setup.projectType}</Row>
        <Row term="Priority">{session.setup.priority}</Row>
        <Row term="Planned / actual">
          {session.setup.plannedMinutes} min planned · {session.actualMinutes}{" "}
          min worked
        </Row>
        <Row term="Intended result">{session.setup.doneLooksLike}</Row>
        <Row term="Completion status">
          {session.completionStatus}
          {session.earlyExitReason && (
            <span className="text-ink-soft">
              {" "}
              · ended early — {session.earlyExitReason.toLowerCase()}
            </span>
          )}
        </Row>
        <Row term="Output produced">{session.outputProduced}</Row>
        {session.whatRemainsOpen && (
          <Row term="Remains open">
            <span className="whitespace-pre-line">
              {session.whatRemainsOpen}
            </span>
          </Row>
        )}
        <Row term="Attention quality">
          {session.attentionQuality === null
            ? "Not measured"
            : `${session.attentionQuality} / 5`}
        </Row>
        <Row term="Energy">
          {ratingText(session.setup.energyBefore)} →{" "}
          {ratingText(session.energyAfter)}
        </Row>
        <Row term="Clarity">
          {ratingText(session.setup.clarityBefore)} →{" "}
          {ratingText(session.clarityAfter)}
        </Row>
        <Row term="Next physical action">{session.nextPhysicalAction}</Row>
        {session.storedWhere && <Row term="Stored at">{session.storedWhere}</Row>}
        <Row term="Distractions">
          {session.distractions.length === 0 ? (
            "None captured"
          ) : (
            <span>
              {session.distractions.length} captured · {obeyed} obeyed
            </span>
          )}
        </Row>
      </dl>

      {session.distractions.length > 0 && (
        <div className="mt-6">
          <h3 className="font-sans text-sm font-medium text-ink">
            Captured distractions
          </h3>
          <ul className="mt-2 flex flex-col gap-2">
            {session.distractions.map((d) => (
              <li
                key={d.id}
                className="rounded-md border border-line bg-paper px-4 py-3 text-sm"
              >
                <span className="font-sans text-stone">
                  {formatClock(d.elapsedSeconds)} · {d.type} ·{" "}
                  {d.obeyed ? "followed" : "parked"}
                </span>
                {d.description && <p className="mt-1 text-ink">{d.description}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {session.blockingEvents.length > 0 && (
        <div className="mt-6">
          <h3 className="font-sans text-sm font-medium text-ink">
            Blocking events
          </h3>
          <ul className="mt-2 flex flex-col gap-2">
            {session.blockingEvents.map((b) => (
              <li
                key={b.id}
                className="rounded-md border border-line bg-paper px-4 py-3 text-sm"
              >
                <span className="font-sans text-stone">
                  {formatClock(b.elapsedSeconds)} ·{" "}
                  {b.resolution === "redefined-action"
                    ? "next action redefined"
                    : b.resolution === "returned-to-work"
                      ? "returned to work"
                      : "moved to closure"}
                </span>
                <p className="mt-1 text-ink">{b.description}</p>
                {b.newNextAction && (
                  <p className="mt-1 text-ink-soft">→ {b.newNextAction}</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button onClick={onStartFrom}>Begin a block from this project</Button>
        <Button variant="danger" onClick={onDelete}>
          Delete this session
        </Button>
      </div>
    </div>
  );
}

export default function SessionHistory({
  sessions,
  persistenceError = null,
  onBack,
  onStartFromSession,
  onDeleteSession,
  onClearAll,
  onViewProjects,
}: SessionHistoryProps) {
  const [detailId, setDetailId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const ordered = [...sessions].sort((a, b) => b.endedAt - a.endedAt);
  const detail = ordered.find((s) => s.id === detailId) ?? null;
  const pendingDelete = ordered.find((s) => s.id === deleteId) ?? null;

  return (
    <Screen width="max-w-3xl">
      {detail ? (
        <SessionDetail
          session={detail}
          onBack={() => setDetailId(null)}
          onStartFrom={() => onStartFromSession(detail)}
          onDelete={() => setDeleteId(detail.id)}
        />
      ) : (
        <>
          <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
            Session History
          </p>
          <h1 className="mt-3 font-serif text-2xl text-ink">
            The record of protected time.
          </h1>

          {ordered.length === 0 ? (
            <div className="mt-10 rounded-md border border-line bg-paper px-6 py-12 text-center">
              <p className="font-serif text-lg text-ink">
                No blocks recorded yet.
              </p>
              <p className="mt-2 text-ink-soft">
                The first record appears after you close your first block.
                Evidence accumulates quietly.
              </p>
            </div>
          ) : (
            <ul className="mt-8 flex flex-col gap-3">
              {ordered.map((s) => {
                const obeyed = s.distractions.filter((d) => d.obeyed).length;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setDetailId(s.id)}
                      className="w-full rounded-md border border-line bg-paper px-5 py-4 text-left transition-colors duration-150 hover:border-stone"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <span className="font-serif text-lg text-ink">
                          {s.setup.projectName}
                        </span>
                        <span className="font-sans text-xs text-stone">
                          {formatDateTime(s.endedAt)}
                        </span>
                      </div>
                      <p className="mt-1 font-sans text-sm text-ink-soft">
                        {s.setup.projectType} · {s.setup.priority} ·{" "}
                        {s.setup.plannedMinutes} min planned ·{" "}
                        {s.actualMinutes} min worked · {s.completionStatus} ·
                        attention{" "}
                        {s.attentionQuality === null
                          ? "not measured"
                          : `${s.attentionQuality}/5`}
                      </p>
                      <p className="mt-2 line-clamp-2 text-sm text-ink">
                        {s.outputProduced}
                      </p>
                      <p className="mt-2 font-sans text-xs text-stone">
                        {s.distractions.length} distraction
                        {s.distractions.length === 1 ? "" : "s"} captured ·{" "}
                        {obeyed} obeyed · next: {s.nextPhysicalAction}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-8 flex items-center justify-between">
            <Button variant="quiet" onClick={onBack}>
              ← Home
            </Button>
            <div className="flex items-center gap-4">
              <Button variant="quiet" onClick={onViewProjects}>
                View projects
              </Button>
              {ordered.length > 0 && (
                <Button variant="danger" onClick={() => setConfirmClear(true)}>
                  Clear all sessions
                </Button>
              )}
            </div>
          </div>
        </>
      )}

      {pendingDelete && (
        <Modal
          title="Delete this session?"
          subtitle={`“${pendingDelete.setup.projectName}” — ${formatDateTime(
            pendingDelete.endedAt,
          )}. This removes its record permanently.`}
          onClose={() => setDeleteId(null)}
        >
          <div className="flex flex-col gap-2">
            {persistenceError && (
              <p className="mb-2 text-sm leading-relaxed text-clay" role="status">
                {persistenceError}
              </p>
            )}
            <Button
              variant="danger"
              className="border-clay/60"
              onClick={() => {
                if (onDeleteSession(pendingDelete.id)) {
                  setDeleteId(null);
                  setDetailId(null);
                }
              }}
            >
              Delete the session
            </Button>
            <Button variant="secondary" onClick={() => setDeleteId(null)}>
              Keep it
            </Button>
          </div>
        </Modal>
      )}

      {confirmClear && (
        <Modal
          title="Clear all sessions?"
          subtitle={`This permanently deletes all ${ordered.length} recorded block${
            ordered.length === 1 ? "" : "s"
          } — the entire history of protected time. There is no undo.`}
          onClose={() => setConfirmClear(false)}
        >
          <div className="flex flex-col gap-2">
            {persistenceError && (
              <p className="mb-2 text-sm leading-relaxed text-clay" role="status">
                {persistenceError}
              </p>
            )}
            <Button
              variant="danger"
              className="border-clay/60"
              onClick={() => {
                if (onClearAll()) setConfirmClear(false);
              }}
            >
              Yes — delete the entire history
            </Button>
            <Button variant="secondary" onClick={() => setConfirmClear(false)}>
              Keep the record
            </Button>
          </div>
        </Modal>
      )}
    </Screen>
  );
}
