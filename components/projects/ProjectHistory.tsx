"use client";

/**
 * Projects — total time spent on each project, and the date of every session
 * within it. A read-only companion to Session History: list of projects →
 * detail with a dated session thread. Everything is derived on render from the
 * stored sessions; nothing project-shaped is persisted.
 */

import { useState } from "react";
import type { DeepWorkSession } from "@/types";
import type { ProjectSummary } from "@/lib/heuristics";
import { summarizeProjects } from "@/lib/heuristics";
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatMinutes,
} from "@/lib/time";
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";

interface ProjectHistoryProps {
  sessions: DeepWorkSession[];
  onBack: () => void;
  onViewSessions: () => void;
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-line py-3 last:border-b-0 sm:flex-row sm:gap-6">
      <dt className="w-52 shrink-0 font-sans text-sm text-stone">{term}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

function ProjectDetail({
  project,
  onBack,
}: {
  project: ProjectSummary;
  onBack: () => void;
}) {
  return (
    <div>
      <Button variant="quiet" onClick={onBack}>
        ← All projects
      </Button>
      <h2 className="mt-4 font-serif text-2xl text-ink">
        {project.projectName}
      </h2>
      <p className="mt-1 font-serif text-2xl text-ink">
        {formatDuration(project.totalMinutes)}
        <span className="ml-2 font-sans text-sm text-stone">
          across {project.sessionCount} session
          {project.sessionCount === 1 ? "" : "s"} of protected time
        </span>
      </p>

      <dl className="mt-6 rounded-md border border-line bg-paper px-6 py-2">
        <Row term="Project type">{project.projectType}</Row>
        <Row term="Priority">{project.priority}</Row>
        <Row term="Days worked">{project.days.length}</Row>
        <Row term="First worked">{formatDate(project.firstWorkedAt)}</Row>
        <Row term="Most recent">{formatDate(project.lastWorkedAt)}</Row>
        <Row term="Distractions">
          {project.distractionsCaptured === 0 ? (
            <span className="text-stone">None captured</span>
          ) : (
            <>
              {project.distractionsCaptured} captured ·{" "}
              {project.distractionsObeyed} followed
            </>
          )}
        </Row>
      </dl>

      <div className="mt-8">
        <h3 className="font-sans text-sm font-medium text-ink">
          Time by date
        </h3>
        <ul className="mt-4 flex flex-col">
          {project.days.map((day, i) => {
            const last = i === project.days.length - 1;
            return (
              <li key={day.date} className="flex gap-4">
                <div
                  className="flex flex-col items-center"
                  aria-hidden="true"
                >
                  <span className="mt-1.5 size-2.5 shrink-0 rounded-full border border-jade/60 bg-parchment" />
                  {!last && <span className="w-px flex-1 bg-line" />}
                </div>
                <div className={last ? "min-w-0 flex-1" : "min-w-0 flex-1 pb-6"}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                    <p className="font-serif text-lg text-ink">
                      {formatDate(day.date)}
                    </p>
                    <p className="font-serif text-ink tabular-nums">
                      {formatDuration(day.totalMinutes)}
                    </p>
                  </div>
                  <p className="mt-0.5 font-sans text-xs text-stone">
                    {day.sessions.length} session
                    {day.sessions.length === 1 ? "" : "s"}
                    {day.distractionsCaptured > 0 &&
                      ` · ${day.distractionsCaptured} distraction${
                        day.distractionsCaptured === 1 ? "" : "s"
                      } captured · ${day.distractionsObeyed} followed`}
                  </p>

                  <ul className="mt-2 flex flex-col gap-2">
                    {day.sessions.map((s) => (
                      <li
                        key={s.id}
                        className="rounded-md border border-line bg-paper px-4 py-3 text-sm"
                      >
                        <span className="font-sans text-stone">
                          {formatDateTime(s.endedAt)} ·{" "}
                          {formatMinutes(s.actualMinutes)} ·{" "}
                          {s.completionStatus}
                          {s.earlyExitReason && " · ended early"}
                        </span>
                        {s.distractions.length > 0 && (
                          <span className="font-sans text-stone">
                            {" · "}
                            {s.distractions.length} distraction
                            {s.distractions.length === 1 ? "" : "s"}
                          </span>
                        )}
                        {s.outputProduced && (
                          <p className="mt-1 text-ink">{s.outputProduced}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export default function ProjectHistory({
  sessions,
  onBack,
  onViewSessions,
}: ProjectHistoryProps) {
  const [detailName, setDetailName] = useState<string | null>(null);

  const projects = summarizeProjects(sessions);
  // A detail can vanish if its last session was deleted elsewhere — fall back
  // to the list rather than rendering a stale project.
  const detail = projects.find((p) => p.projectName === detailName) ?? null;

  return (
    <Screen width="max-w-3xl">
      {detail ? (
        <ProjectDetail project={detail} onBack={() => setDetailName(null)} />
      ) : (
        <>
          <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
            Projects
          </p>
          <h1 className="mt-3 font-serif text-2xl text-ink">
            Where the hours have gone.
          </h1>

          {projects.length === 0 ? (
            <div className="mt-10 rounded-md border border-line bg-paper px-6 py-12 text-center">
              <p className="font-serif text-lg text-ink">No projects yet.</p>
              <p className="mt-2 text-ink-soft">
                Projects gather here as you close blocks. Nothing to tend until
                then.
              </p>
            </div>
          ) : (
            <ul className="mt-8 flex flex-col gap-3">
              {projects.map((p) => (
                <li key={p.projectName}>
                  <button
                    type="button"
                    onClick={() => setDetailName(p.projectName)}
                    className="w-full rounded-md border border-line bg-paper px-5 py-4 text-left transition-colors duration-150 hover:border-stone"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <span className="font-serif text-lg text-ink">
                        {p.projectName}
                      </span>
                      <span className="font-serif text-xl text-ink tabular-nums">
                        {formatDuration(p.totalMinutes)}
                      </span>
                    </div>
                    <p className="mt-1 font-sans text-sm text-ink-soft">
                      {p.projectType} · {p.sessionCount} session
                      {p.sessionCount === 1 ? "" : "s"} · last worked{" "}
                      {formatDate(p.lastWorkedAt)}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-8 flex items-center justify-between">
            <Button variant="quiet" onClick={onBack}>
              ← Home
            </Button>
            {projects.length > 0 && (
              <Button variant="quiet" onClick={onViewSessions}>
                View sessions
              </Button>
            )}
          </div>
        </>
      )}
    </Screen>
  );
}
