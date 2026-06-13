/** Daily Closure summarization. Simple, documented heuristics — no fabricated insight. */

import type { DeepWorkSession, DistractionType } from "@/types";
import { isSameLocalDay } from "@/lib/time";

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
