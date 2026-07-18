/** Daily Closure summarization. Simple, documented heuristics — no fabricated insight. */

import type {
  DeepWorkSession,
  DistractionType,
  PriorityLevel,
  ProjectType,
} from "@/types";
import { isSameLocalDay, localDayKey } from "@/lib/time";

export interface DailySummary {
  sessions: DeepWorkSession[];
  totalProtectedMinutes: number;
  blocksCompleted: number;
  /** True when the day included at least one Sacred Priority block. */
  hadSacredPriority: boolean;
  /** True when a Sacred Priority block finished with status Complete. */
  sacredPriorityCompleted: boolean;
  /** Output produced, one entry per block. */
  evidenceProduced: { project: string; output: string }[];
  /** Most frequent captured distraction type, or null with fewer than 2 captures. */
  mostCommonDistraction: DistractionType | null;
  /** See bestBlock() for the heuristic. Null when no block qualifies. */
  bestBlock: DeepWorkSession | null;
  /** Non-empty "what remains open" notes. */
  openLoops: { project: string; note: string }[];
  /** The most recently preserved next physical action. */
  nextFirstAction: { project: string; action: string } | null;
}

export function sessionsForDay(
  sessions: DeepWorkSession[],
  dayTimestamp: number,
): DeepWorkSession[] {
  return sessions.filter((s) => isSameLocalDay(s.endedAt, dayTimestamp));
}

/**
 * Best Block heuristic, in order:
 *   1. highest attention quality — an unmeasured attention (null) ranks
 *      below any measured rating, never as an assumed value;
 *   2. tie → fewer obeyed distractions;
 *   3. tie → more actual minutes worked.
 * Requires at least one block; with exactly one block it is reported as the
 * only block, not a comparative judgment.
 */
export function bestBlock(sessions: DeepWorkSession[]): DeepWorkSession | null {
  if (sessions.length === 0) return null;
  return [...sessions].sort((a, b) => {
    const aAttention = a.attentionQuality ?? 0;
    const bAttention = b.attentionQuality ?? 0;
    if (bAttention !== aAttention) {
      return bAttention - aAttention;
    }
    const aObeyed = a.distractions.filter((d) => d.obeyed).length;
    const bObeyed = b.distractions.filter((d) => d.obeyed).length;
    if (aObeyed !== bObeyed) return aObeyed - bObeyed;
    return b.actualMinutes - a.actualMinutes;
  })[0];
}

export function mostCommonDistraction(
  sessions: DeepWorkSession[],
): DistractionType | null {
  const counts = new Map<DistractionType, number>();
  for (const s of sessions) {
    for (const d of s.distractions) {
      counts.set(d.type, (counts.get(d.type) ?? 0) + 1);
    }
  }
  // A type seen only once is an anecdote, not a pattern.
  let best: DistractionType | null = null;
  let bestCount = 0;
  for (const [type, count] of counts) {
    if (count > bestCount) {
      best = type;
      bestCount = count;
    }
  }
  return bestCount >= 2 ? best : null;
}

/** One calendar day's worth of work on a project. */
export interface ProjectDay {
  /** The most recent session's endedAt that day — a representative date. */
  date: number;
  /** Total worked minutes that day. */
  totalMinutes: number;
  distractionsCaptured: number;
  distractionsObeyed: number;
  /** That day's sessions, newest-first. */
  sessions: DeepWorkSession[];
}

/** A project's accumulated record: total time spent and the date of each session. */
export interface ProjectSummary {
  /** Stable relational identity; display names may collide or change. */
  projectId: string;
  projectName: string;
  /** Resolved from the most recent session, since type can drift. */
  projectType: ProjectType;
  /** Resolved from the most recent session. */
  priority: PriorityLevel;
  /** Sum of worked minutes across every session — the total time spent. */
  totalMinutes: number;
  sessionCount: number;
  firstWorkedAt: number;
  lastWorkedAt: number;
  /** Distractions captured across every session on this project. */
  distractionsCaptured: number;
  /** Of those, how many were followed rather than parked. */
  distractionsObeyed: number;
  /** Work grouped by calendar day, newest day first. */
  days: ProjectDay[];
  /** The project's sessions, pre-sorted newest-first by endedAt. */
  sessions: DeepWorkSession[];
}

function countCaptured(group: DeepWorkSession[]): number {
  return group.reduce((n, s) => n + s.distractions.length, 0);
}

function countObeyed(group: DeepWorkSession[]): number {
  return group.reduce(
    (n, s) => n + s.distractions.filter((d) => d.obeyed).length,
    0,
  );
}

/** Group a project's (newest-first) sessions into calendar days, newest first. */
function groupByDay(newestFirst: DeepWorkSession[]): ProjectDay[] {
  const dayMap = new Map<string, DeepWorkSession[]>();
  for (const session of newestFirst) {
    const key = localDayKey(session.endedAt);
    const existing = dayMap.get(key);
    if (existing) existing.push(session);
    else dayMap.set(key, [session]);
  }
  // Insertion order follows newestFirst, so days come out newest-first.
  return Array.from(dayMap.values()).map((daySessions) => ({
    date: daySessions[0].endedAt,
    totalMinutes: daySessions.reduce((sum, s) => sum + s.actualMinutes, 0),
    distractionsCaptured: countCaptured(daySessions),
    distractionsObeyed: countObeyed(daySessions),
    sessions: daySessions,
  }));
}

/**
 * Group completed sessions by project to show total time spent and the date of
 * each session.
 *
 * Group by stable project id. Names are display metadata: two projects may
 * share a name, and renaming one never severs its encounter history.
 */
export function summarizeProjects(
  sessions: DeepWorkSession[],
): ProjectSummary[] {
  const groups = new Map<string, DeepWorkSession[]>();
  for (const session of sessions) {
    const key = session.setup.projectId;
    const existing = groups.get(key);
    if (existing) existing.push(session);
    else groups.set(key, [session]);
  }

  const summaries: ProjectSummary[] = [];
  for (const group of groups.values()) {
    const newestFirst = [...group].sort((a, b) => b.endedAt - a.endedAt);
    const mostRecent = newestFirst[0];
    summaries.push({
      projectId: mostRecent.setup.projectId,
      projectName: mostRecent.setup.projectName.trim(),
      projectType: mostRecent.setup.projectType,
      priority: mostRecent.setup.priority,
      totalMinutes: group.reduce((sum, s) => sum + s.actualMinutes, 0),
      sessionCount: group.length,
      firstWorkedAt: group.reduce(
        (min, s) => Math.min(min, s.endedAt),
        Infinity,
      ),
      lastWorkedAt: mostRecent.endedAt,
      distractionsCaptured: countCaptured(group),
      distractionsObeyed: countObeyed(group),
      days: groupByDay(newestFirst),
      sessions: newestFirst,
    });
  }

  // Most recently touched project first, matching the history ordering. Ties
  // break on name so the order is stable across renders and engines.
  return summaries.sort(
    (a, b) =>
      b.lastWorkedAt - a.lastWorkedAt ||
      a.projectName.localeCompare(b.projectName) ||
      a.projectId.localeCompare(b.projectId),
  );
}

/* ------------------------------------------------------------------ */
/* The invitation — which work asks for attention next                  */
/* ------------------------------------------------------------------ */

/**
 * Internal ordering of the user's own declared priorities. Never displayed
 * and never aggregated — it exists only so "more sacred" is well-defined.
 * House rule: types and thresholds, never scores or rates.
 */
const PRIORITY_ORDER: Record<PriorityLevel, number> = {
  "Sacred Priority": 2,
  Important: 1,
  Maintenance: 0,
};

/** A project whose preserved next action quietly waits to be taken up. */
export interface WaitingWork {
  projectId: string;
  projectName: string;
  projectType: ProjectType;
  priority: PriorityLevel;
  /** The next physical action preserved by that project's latest closure. */
  nextPhysicalAction: string;
}

/**
 * Answer Home's question — "what deserves your full attention now?" — from
 * the user's own declarations, without ranking screens or scores:
 *
 *  - With a parked project: return other work ONLY when it is strictly more
 *    sacred than what is parked (the parked slot stays the primary
 *    invitation; this is a fact quietly noted beneath it, not a nag).
 *  - With nothing parked: return the most sacred waiting project, ties going
 *    to the most recently touched, so Home can offer a doorway back into the
 *    work instead of a blank beginning.
 *
 * Pure and derived on render; nothing new is persisted.
 */
export function nextInvitation(
  sessions: DeepWorkSession[],
  continuity: { projectId: string; priority: PriorityLevel } | null,
): WaitingWork | null {
  const floor = continuity ? PRIORITY_ORDER[continuity.priority] : -1;
  let best: ProjectSummary | null = null;
  // summarizeProjects returns most-recently-touched first, so the first
  // summary seen at the winning priority is already the tie-break winner.
  for (const project of summarizeProjects(sessions)) {
    if (continuity && project.projectId === continuity.projectId) continue;
    if (PRIORITY_ORDER[project.priority] <= floor) continue;
    if (!best || PRIORITY_ORDER[project.priority] > PRIORITY_ORDER[best.priority]) {
      best = project;
    }
  }
  if (!best) return null;
  return {
    projectId: best.projectId,
    projectName: best.projectName,
    projectType: best.projectType,
    priority: best.priority,
    nextPhysicalAction: best.sessions[0].nextPhysicalAction,
  };
}

export function summarizeDay(
  allSessions: DeepWorkSession[],
  dayTimestamp: number,
): DailySummary {
  const sessions = sessionsForDay(allSessions, dayTimestamp).sort(
    (a, b) => a.endedAt - b.endedAt,
  );
  const sacred = sessions.filter((s) => s.setup.priority === "Sacred Priority");
  const latest = sessions[sessions.length - 1];
  return {
    sessions,
    totalProtectedMinutes: sessions.reduce((sum, s) => sum + s.actualMinutes, 0),
    blocksCompleted: sessions.length,
    hadSacredPriority: sacred.length > 0,
    sacredPriorityCompleted: sacred.some(
      (s) => s.completionStatus === "Complete",
    ),
    evidenceProduced: sessions
      .filter((s) => s.outputProduced.trim() !== "")
      .map((s) => ({ project: s.setup.projectName, output: s.outputProduced })),
    mostCommonDistraction: mostCommonDistraction(sessions),
    bestBlock: sessions.length >= 1 ? bestBlock(sessions) : null,
    openLoops: sessions
      .filter((s) => s.whatRemainsOpen.trim() !== "")
      .map((s) => ({ project: s.setup.projectName, note: s.whatRemainsOpen })),
    nextFirstAction: latest
      ? { project: latest.setup.projectName, action: latest.nextPhysicalAction }
      : null,
  };
}
