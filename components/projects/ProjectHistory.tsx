"use client";

/**
 * Project Scroll — a calm, chronological memory of completed encounters.
 * It preserves evidence, decisions, open loops, and the next physical action;
 * it deliberately contains no productivity totals, scores, or rankings.
 */

import { useState } from "react";
import type {
  DeepWorkSession,
  PriorityLevel,
  ProjectOpenLoop,
  ProjectType,
  StoredProjectContinuity,
} from "@/types";
import {
  PRIORITY_DESCRIPTIONS,
  PRIORITY_LEVELS,
  PROJECT_TYPES,
} from "@/types";
import type { ProjectSummary } from "@/lib/heuristics";
import { summarizeProjects } from "@/lib/heuristics";
import type { ProjectEdits } from "@/hooks/useSessionMachine";
import { validateProjectName } from "@/lib/validation";
import {
  formatAppointedTime,
  formatDate,
  formatDateTime,
  formatMinutes,
} from "@/lib/time";
import { useNow } from "@/hooks/useNow";
import Button from "@/components/ui/Button";
import Enso from "@/components/zen/Enso";
import InkStroke from "@/components/zen/InkStroke";
import Modal from "@/components/ui/Modal";
import Screen from "@/components/ui/Screen";
import { TextField } from "@/components/ui/Field";
import { RadioCardGroup } from "@/components/ui/RadioGroup";

interface ProjectHistoryProps {
  sessions: DeepWorkSession[];
  continuity: StoredProjectContinuity | null;
  persistenceError?: string | null;
  /** Open directly on this project's scroll instead of the list. */
  initialProjectId?: string | null;
  onBack: () => void;
  onViewSessions: () => void;
  onResumeProject: (session: DeepWorkSession) => void;
  onEditProject: (projectId: string, edits: ProjectEdits) => void;
  onDeleteProject: (projectId: string) => boolean;
  onSetLoopResolved: (
    sessionId: string,
    loopId: string,
    resolved: boolean,
  ) => void;
  onPromoteLoop: (sessionId: string, loopId: string) => void;
}

function MemoryRow({
  term,
  children,
}: {
  term: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-line py-3 first:border-t-0">
      <dt className="font-sans text-xs uppercase tracking-widest text-stone">
        {term}
      </dt>
      <dd className="mt-1 whitespace-pre-line leading-relaxed text-ink">
        {children}
      </dd>
    </div>
  );
}

function LoopItem({
  session,
  loop,
  isCurrentAction,
  onSetResolved,
  onPromote,
}: {
  session: DeepWorkSession;
  loop: ProjectOpenLoop;
  isCurrentAction: boolean;
  onSetResolved: (resolved: boolean) => void;
  onPromote: () => void;
}) {
  const resolved = loop.resolvedAt !== undefined;
  return (
    <li className="rounded-md border border-line bg-parchment/40 px-3 py-2.5">
      <p className={resolved ? "text-stone line-through" : "text-ink"}>
        {loop.text}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs">
        <button
          type="button"
          onClick={() => onSetResolved(!resolved)}
          className="text-jade underline-offset-4 hover:underline"
          aria-label={`${resolved ? "Reopen" : "Resolve"} “${loop.text}” from ${formatDateTime(session.endedAt)}`}
        >
          {resolved ? "Reopen" : "Mark resolved"}
        </button>
        {!resolved &&
          (isCurrentAction ? (
            <span className="text-stone">Current next action</span>
          ) : (
            <button
              type="button"
              onClick={onPromote}
              className="text-jade underline-offset-4 hover:underline"
            >
              Make next action
            </button>
          ))}
      </div>
    </li>
  );
}

function Encounter({
  session,
  index,
  currentAction,
  onSetLoopResolved,
  onPromoteLoop,
}: {
  session: DeepWorkSession;
  index: number;
  currentAction: string;
  onSetLoopResolved: (sessionId: string, loopId: string, resolved: boolean) => void;
  onPromoteLoop: (sessionId: string, loopId: string) => void;
}) {
  return (
    <li className="relative pl-7">
      <span
        aria-hidden="true"
        className="absolute left-0 top-5 size-2.5 rounded-full border border-jade/60 bg-parchment"
      />
      <span
        aria-hidden="true"
        className="absolute bottom-[-1rem] left-[0.29rem] top-7 w-px bg-line last:hidden"
      />
      <details
        className="group rounded-md border border-line bg-gradient-to-b from-paper/90 to-paper/60 shadow-sm shadow-black/20"
        open={index === 0 ? true : undefined}
      >
        <summary className="cursor-pointer list-none px-5 py-4 marker:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bronze">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <span className="font-serif text-lg text-ink">
              {formatDate(session.endedAt)}
            </span>
            <span className="font-sans text-xs text-stone">
              {formatMinutes(session.actualMinutes)} · {session.completionStatus}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-sm text-ink-soft">
            {session.outputProduced}
          </p>
          <span className="mt-2 block font-sans text-xs text-jade group-open:hidden">
            Open encounter
          </span>
          <span className="mt-2 hidden font-sans text-xs text-jade group-open:block">
            Close encounter
          </span>
        </summary>

        <dl className="border-t border-line px-5 py-1 text-sm">
          <MemoryRow term="Intended result">
            {session.setup.doneLooksLike}
          </MemoryRow>
          <MemoryRow term="Produced evidence">
            {session.outputProduced}
          </MemoryRow>
          {session.decisionsMade.trim() !== "" && (
            <MemoryRow term="Decision preserved">
              {session.decisionsMade}
            </MemoryRow>
          )}
          {session.openLoops.length > 0 && (
            <MemoryRow term="Open loops">
              <ul className="flex flex-col gap-2">
                {session.openLoops.map((loop) => (
                  <LoopItem
                    key={loop.id}
                    session={session}
                    loop={loop}
                    isCurrentAction={
                      loop.resolvedAt === undefined && loop.text === currentAction
                    }
                    onSetResolved={(resolved) =>
                      onSetLoopResolved(session.id, loop.id, resolved)
                    }
                    onPromote={() => onPromoteLoop(session.id, loop.id)}
                  />
                ))}
              </ul>
            </MemoryRow>
          )}
          <MemoryRow term="Next physical action">
            {session.nextPhysicalAction}
          </MemoryRow>
          {session.setup.nextPhysicalAction !== session.nextPhysicalAction && (
            <MemoryRow term="First movement">
              {session.setup.nextPhysicalAction}
            </MemoryRow>
          )}
          {session.storedWhere.trim() !== "" && (
            <MemoryRow term="Work rests at">{session.storedWhere}</MemoryRow>
          )}
        </dl>
      </details>
    </li>
  );
}

function ProjectDetail({
  project,
  continuity,
  onBack,
  onResume,
  onEdit,
  onDelete,
  onSetLoopResolved,
  onPromoteLoop,
}: {
  project: ProjectSummary;
  continuity: StoredProjectContinuity | null;
  onBack: () => void;
  onResume: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSetLoopResolved: (sessionId: string, loopId: string, resolved: boolean) => void;
  onPromoteLoop: (sessionId: string, loopId: string) => void;
}) {
  const now = useNow();
  const parked = continuity?.projectId === project.projectId ? continuity : null;
  const latest = project.sessions[0];
  const currentAction = parked?.nextPhysicalAction ?? latest.nextPhysicalAction;
  const unresolvedCount = project.sessions.reduce(
    (count, session) =>
      count + session.openLoops.filter((loop) => loop.resolvedAt === undefined).length,
    0,
  );

  return (
    <div>
      <Button variant="quiet" onClick={onBack}>
        ← All project scrolls
      </Button>

      <header className="relative mt-4 overflow-hidden rounded-md border border-line bg-paper/85 px-5 py-6 sm:px-7">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-bronze/70 to-transparent"
        />
        <Enso
          still
          className="pointer-events-none absolute -right-8 -top-8 h-44 w-44 text-jade opacity-[0.05]"
        />
        <p className="font-sans text-xs uppercase tracking-[0.3em] text-bronze/80">
          Project Scroll
        </p>
        <h1 className="mt-2 font-serif text-4xl text-ink">
          {project.projectName}
        </h1>

        <div className="mt-5 border-l-2 border-jade/50 pl-4">
          <p className="font-sans text-xs uppercase tracking-widest text-stone">
            Preserved next action
          </p>
          <p className="mt-1 text-lg leading-relaxed text-ink">{currentAction}</p>
        </div>

        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 font-sans text-xs text-stone">
          <span>Last encounter · {formatDate(project.lastWorkedAt)}</span>
          <span>
            {unresolvedCount === 0
              ? "No unresolved open loops"
              : `${unresolvedCount} unresolved open loop${unresolvedCount === 1 ? "" : "s"}`}
          </span>
          {parked?.returnAt !== undefined && (
            <span>Appointed return · {formatAppointedTime(parked.returnAt, now)}</span>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button onClick={onResume}>Resume Project</Button>
          <Button variant="secondary" onClick={onEdit}>
            Edit project
          </Button>
          <Button variant="quiet" onClick={onDelete}>
            Delete project
          </Button>
        </div>
      </header>

      <section className="mt-8" aria-labelledby="encounters-heading">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-sans text-xs uppercase tracking-[0.3em] text-stone">
              Newest first
            </p>
            <h2 id="encounters-heading" className="mt-1 font-serif text-3xl text-ink">
              Encounters
            </h2>
            <InkStroke className="mt-3 h-2 w-36 text-stone/50" />
          </div>
        </div>
        <ol className="mt-5 flex flex-col gap-4">
          {project.sessions.map((session, index) => (
            <Encounter
              key={session.id}
              session={session}
              index={index}
              currentAction={currentAction}
              onSetLoopResolved={onSetLoopResolved}
              onPromoteLoop={onPromoteLoop}
            />
          ))}
        </ol>
      </section>
    </div>
  );
}

function EditProjectModal({
  project,
  onSave,
  onClose,
}: {
  project: ProjectSummary;
  onSave: (edits: ProjectEdits) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(project.projectName);
  const [type, setType] = useState<ProjectType>(project.projectType);
  const [priority, setPriority] = useState<PriorityLevel>(project.priority);
  const [error, setError] = useState<string | null>(null);

  return (
    <Modal
      title="Edit project"
      subtitle="The name may change; the encounter thread stays intact."
      onClose={onClose}
    >
      <div className="flex flex-col gap-5">
        <TextField
          id="edit-project-name"
          label="Project name"
          required
          value={name}
          onChange={(value) => {
            setName(value);
            setError(null);
          }}
          error={error ?? undefined}
        />
        <RadioCardGroup
          legend="Project type"
          name="edit-project-type"
          options={PROJECT_TYPES.map((value) => ({ value, label: value }))}
          value={type}
          onChange={setType}
        />
        <RadioCardGroup
          legend="Priority"
          name="edit-priority"
          variant="cards"
          options={PRIORITY_LEVELS.map((value) => ({
            value,
            label: value,
            description: PRIORITY_DESCRIPTIONS[value],
          }))}
          value={priority}
          onChange={setPriority}
        />
        <div className="flex flex-col gap-2">
          <Button
            onClick={() => {
              const check = validateProjectName(name);
              if (!check.ok) {
                setError(check.message!);
                return;
              }
              onSave({ projectName: name.trim(), projectType: type, priority });
            }}
          >
            Save changes
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default function ProjectHistory({
  sessions,
  continuity,
  persistenceError = null,
  initialProjectId = null,
  onBack,
  onViewSessions,
  onResumeProject,
  onEditProject,
  onDeleteProject,
  onSetLoopResolved,
  onPromoteLoop,
}: ProjectHistoryProps) {
  const [detailId, setDetailId] = useState<string | null>(initialProjectId);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const projects = summarizeProjects(sessions);
  const detail = projects.find((project) => project.projectId === detailId) ?? null;

  return (
    <Screen width="max-w-3xl">
      {detail ? (
        <ProjectDetail
          project={detail}
          continuity={continuity}
          onBack={() => setDetailId(null)}
          onResume={() => onResumeProject(detail.sessions[0])}
          onEdit={() => setEditing(true)}
          onDelete={() => setConfirmDelete(true)}
          onSetLoopResolved={onSetLoopResolved}
          onPromoteLoop={onPromoteLoop}
        />
      ) : (
        <>
          <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
            Project Scrolls
          </p>
          <h1 className="mt-3 font-serif text-3xl text-ink">
            The thread each project leaves behind.
          </h1>

          {projects.length === 0 ? (
            <div className="mt-10 rounded-md border border-line bg-paper px-6 py-12 text-center">
              <p className="font-serif text-lg text-ink">No project scrolls yet.</p>
              <p className="mt-2 text-ink-soft">
                A scroll begins when a block closes. Evidence accumulates quietly.
              </p>
            </div>
          ) : (
            <ul className="mt-8 flex flex-col gap-3">
              {projects.map((project) => {
                const parked = continuity?.projectId === project.projectId;
                const nextAction = parked
                  ? continuity.nextPhysicalAction
                  : project.sessions[0].nextPhysicalAction;
                return (
                  <li key={project.projectId}>
                    <button
                      type="button"
                      onClick={() => setDetailId(project.projectId)}
                      className="group flex w-full items-center gap-4 rounded-md border border-line bg-gradient-to-b from-paper to-parchment px-5 py-4 text-left transition-all duration-200 hover:border-stone hover:shadow-lg hover:shadow-black/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bronze"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <span className="font-serif text-lg text-ink">
                            {project.projectName}
                          </span>
                          <span className="font-sans text-xs text-stone">
                            {formatDate(project.lastWorkedAt)}
                          </span>
                        </span>
                        <span className="mt-2 block text-sm text-ink-soft">
                          <span className="text-stone">Next · </span>
                          {nextAction}
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className="shrink-0 font-serif text-xl text-stone transition-colors duration-150 group-hover:text-jade"
                      >
                        ›
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-8 flex items-center justify-between gap-4">
            <Button variant="quiet" onClick={onBack}>
              ← Home
            </Button>
            {projects.length > 0 && (
              <Button variant="quiet" onClick={onViewSessions}>
                View individual sessions
              </Button>
            )}
          </div>
        </>
      )}

      {editing && detail && (
        <EditProjectModal
          project={detail}
          onClose={() => setEditing(false)}
          onSave={(edits) => {
            onEditProject(detail.projectId, edits);
            setEditing(false);
          }}
        />
      )}

      {confirmDelete && detail && (
        <Modal
          title="Delete this project?"
          subtitle={`This permanently deletes “${detail.projectName}” and its encounter record. There is no undo.`}
          onClose={() => setConfirmDelete(false)}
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
                if (onDeleteProject(detail.projectId)) {
                  setConfirmDelete(false);
                  setDetailId(null);
                }
              }}
            >
              Delete the project
            </Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
          </div>
        </Modal>
      )}
    </Screen>
  );
}
