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
 *   1. highest attention quality;
 *   2. tie → fewer obeyed distractions;
 *   3. tie → more actual minutes worked.
 * Requires at least one block; with exactly one block it is reported as the
 * only block, not a comparative judgment.
 */
export function bestBlock(sessions: DeepWorkSession[]): DeepWorkSession | null {
  if (sessions.length === 0) return null;
  return [...sessions].sort((a, b) => {
    if (b.attentionQuality !== a.attentionQuality) {
      return b.attentionQuality - a.attentionQuality;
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
  /** The grouping identity — the trimmed project name (case preserved). */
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
 * The grouping key is the trimmed project name. It is intentionally
 * case-sensitive: "Thesis" and "Thesis " merge (a stray space is a typo), but
 * "thesis" and "Thesis" stay separate, because silently folding case would
 * surprise the user. projectType and priority resolve from the most recent
 * session ("latest wins"). Pure and derived on render from the sessions already
 * in storage — nothing new is persisted.
 */
export function summarizeProjects(
  sessions: DeepWorkSession[],
): ProjectSummary[] {
  const groups = new Map<string, DeepWorkSession[]>();
  for (const session of sessions) {
    const key = session.setup.projectName.trim();
    const existing = groups.get(key);
    if (existing) existing.push(session);
    else groups.set(key, [session]);
  }

  const summaries: ProjectSummary[] = [];
  for (const group of groups.values()) {
    const newestFirst = [...group].sort((a, b) => b.endedAt - a.endedAt);
    const mostRecent = newestFirst[0];
    summaries.push({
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
      a.projectName.localeCompare(b.projectName),
  );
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
