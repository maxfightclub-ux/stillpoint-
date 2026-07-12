/**
 * Centralized localStorage access for StillPoint.
 *
 * Every value is wrapped in a versioned envelope `{ version, data }` so the
 * format can be migrated later. All reads validate structure and recover
 * gracefully from malformed data (returning a safe default rather than
 * throwing). All access is guarded for SSR — on the server every read
 * returns its default and every write is a no-op.
 */

import type {
  ActiveSessionState,
  BlockingEvent,
  DeepWorkSession,
  DistractionLog,
  SessionSetup,
  StoredProjectContinuity,
} from "@/types";
import {
  COMPLETION_STATUSES,
  DISTRACTION_TYPES,
  EARLY_EXIT_REASONS,
  EXPECTED_DISTRACTIONS,
  PRIORITY_LEVELS,
  PROJECT_TYPES,
} from "@/types";

export const STORAGE_VERSION = 2;

export const STORAGE_KEYS = {
  sessions: "stillpoint.sessions",
  continuity: "stillpoint.continuity",
  active: "stillpoint.active",
  soundtrack: "stillpoint.soundtrack",
} as const;

interface Envelope<T> {
  version: number;
  data: T;
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && !!window.localStorage;
}

/* ------------------------------------------------------------------ */
/* Migrations                                                          */
/* ------------------------------------------------------------------ */

/** v1 → v2: setup.expectedDistraction (single) became expectedDistractions[]. */
function migrateSetupV1(setup: unknown): unknown {
  if (typeof setup !== "object" || setup === null) return setup;
  const s = setup as Record<string, unknown>;
  if ("expectedDistractions" in s) return s;
  const { expectedDistraction, ...rest } = s;
  return {
    ...rest,
    expectedDistractions:
      typeof expectedDistraction === "string" ? [expectedDistraction] : [],
  };
}

function migrateV1(key: string, data: unknown): unknown {
  if (key === STORAGE_KEYS.sessions && Array.isArray(data)) {
    return data.map((session) => {
      if (typeof session !== "object" || session === null) return session;
      const s = session as Record<string, unknown>;
      return { ...s, setup: migrateSetupV1(s.setup) };
    });
  }
  if (key === STORAGE_KEYS.active && typeof data === "object" && data !== null) {
    const a = data as Record<string, unknown>;
    return { ...a, setup: migrateSetupV1(a.setup) };
  }
  // Continuity is shape-compatible between v1 and v2.
  return data;
}

function readEnvelope(key: string): unknown {
  if (!isBrowser()) return undefined;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return undefined;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return undefined;
    const envelope = parsed as Envelope<unknown>;
    if (envelope.version === STORAGE_VERSION) return envelope.data;
    if (envelope.version === 1) return migrateV1(key, envelope.data);
    // Unknown or future format — treat as absent rather than crash.
    return undefined;
  } catch {
    return undefined;
  }
}

function writeEnvelope(key: string, data: unknown): void {
  if (!isBrowser()) return;
  try {
    const envelope: Envelope<unknown> = { version: STORAGE_VERSION, data };
    window.localStorage.setItem(key, JSON.stringify(envelope));
  } catch {
    // Quota exceeded or storage unavailable — the app keeps working in memory.
  }
}

function removeKey(key: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/* ------------------------------------------------------------------ */
/* Structural validation                                               */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(v: unknown): v is string {
  return typeof v === "string";
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isOneOf<T extends string>(v: unknown, options: readonly T[]): v is T {
  return isString(v) && (options as readonly string[]).includes(v);
}

function isSetup(v: unknown): v is SessionSetup {
  return (
    isRecord(v) &&
    isString(v.projectName) &&
    isOneOf(v.projectType, PROJECT_TYPES) &&
    isOneOf(v.priority, PRIORITY_LEVELS) &&
    isFiniteNumber(v.plannedMinutes) &&
    v.plannedMinutes > 0 &&
    isString(v.doneLooksLike) &&
    isString(v.nextPhysicalAction) &&
    Array.isArray(v.expectedDistractions) &&
    v.expectedDistractions.every((d) => isOneOf(d, EXPECTED_DISTRACTIONS)) &&
    isString(v.countermeasure) &&
    isFiniteNumber(v.energyBefore) &&
    isFiniteNumber(v.clarityBefore) &&
    (v.halfBell === undefined || typeof v.halfBell === "boolean")
  );
}

function isDistractionLog(v: unknown): v is DistractionLog {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isFiniteNumber(v.timestamp) &&
    isFiniteNumber(v.elapsedSeconds) &&
    isOneOf(v.type, DISTRACTION_TYPES) &&
    isString(v.description) &&
    typeof v.obeyed === "boolean"
  );
}

function isBlockingEvent(v: unknown): v is BlockingEvent {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isFiniteNumber(v.timestamp) &&
    isFiniteNumber(v.elapsedSeconds) &&
    isString(v.description) &&
    isOneOf(v.resolution, [
      "redefined-action",
      "returned-to-work",
      "moved-to-closure",
    ] as const)
  );
}

function isSession(v: unknown): v is DeepWorkSession {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isSetup(v.setup) &&
    isFiniteNumber(v.startedAt) &&
    isFiniteNumber(v.endedAt) &&
    isFiniteNumber(v.actualMinutes) &&
    isOneOf(v.completionStatus, COMPLETION_STATUSES) &&
    isString(v.outputProduced) &&
    isString(v.whatRemainsOpen) &&
    isString(v.nextPhysicalAction) &&
    isString(v.storedWhere) &&
    isFiniteNumber(v.attentionQuality) &&
    isFiniteNumber(v.energyAfter) &&
    isFiniteNumber(v.clarityAfter) &&
    Array.isArray(v.distractions) &&
    v.distractions.every(isDistractionLog) &&
    Array.isArray(v.blockingEvents) &&
    v.blockingEvents.every(isBlockingEvent) &&
    (v.earlyExitReason === undefined ||
      isOneOf(v.earlyExitReason, EARLY_EXIT_REASONS))
  );
}

function isContinuity(v: unknown): v is StoredProjectContinuity {
  return (
    isRecord(v) &&
    isString(v.projectName) &&
    isOneOf(v.projectType, PROJECT_TYPES) &&
    isOneOf(v.priority, PRIORITY_LEVELS) &&
    isString(v.nextPhysicalAction) &&
    isFiniteNumber(v.updatedAt)
  );
}

function isActiveSession(v: unknown): v is ActiveSessionState {
  return (
    isRecord(v) &&
    isSetup(v.setup) &&
    isOneOf(v.phase, [
      "setup",
      "review",
      "ritual",
      "chamber",
      "closure",
    ] as const) &&
    isFiniteNumber(v.ritualStep) &&
    (v.chamberEnteredAt === null || isFiniteNumber(v.chamberEnteredAt)) &&
    isFiniteNumber(v.plannedSeconds) &&
    isFiniteNumber(v.extendedSeconds) &&
    (v.endedAt === null || isFiniteNumber(v.endedAt)) &&
    (v.actualSeconds === null || isFiniteNumber(v.actualSeconds)) &&
    (v.earlyExitReason === null ||
      isOneOf(v.earlyExitReason, EARLY_EXIT_REASONS)) &&
    (v.microCommitment === null || isString(v.microCommitment)) &&
    (v.sweep === undefined ||
      (Array.isArray(v.sweep) && v.sweep.every(isString))) &&
    Array.isArray(v.distractions) &&
    v.distractions.every(isDistractionLog) &&
    Array.isArray(v.blockingEvents) &&
    v.blockingEvents.every(isBlockingEvent)
  );
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export function loadSessions(): DeepWorkSession[] {
  const data = readEnvelope(STORAGE_KEYS.sessions);
  if (!Array.isArray(data)) return [];
  // Keep every well-formed record; silently drop corrupted entries.
  return data.filter(isSession);
}

export function saveSessions(sessions: DeepWorkSession[]): void {
  writeEnvelope(STORAGE_KEYS.sessions, sessions);
}

export function loadContinuity(): StoredProjectContinuity | null {
  const data = readEnvelope(STORAGE_KEYS.continuity);
  return isContinuity(data) ? data : null;
}

export function saveContinuity(continuity: StoredProjectContinuity): void {
  writeEnvelope(STORAGE_KEYS.continuity, continuity);
}

export function clearContinuity(): void {
  removeKey(STORAGE_KEYS.continuity);
}

export function loadActiveSession(): ActiveSessionState | null {
  const data = readEnvelope(STORAGE_KEYS.active);
  return isActiveSession(data) ? data : null;
}

export function saveActiveSession(active: ActiveSessionState): void {
  writeEnvelope(STORAGE_KEYS.active, active);
}

export function clearActiveSession(): void {
  removeKey(STORAGE_KEYS.active);
}

/** Whether the ambient soundtrack should play. Defaults on. */
export function loadSoundtrack(): boolean {
  const data = readEnvelope(STORAGE_KEYS.soundtrack);
  return typeof data === "boolean" ? data : true;
}

export function saveSoundtrack(enabled: boolean): void {
  writeEnvelope(STORAGE_KEYS.soundtrack, enabled);
}

