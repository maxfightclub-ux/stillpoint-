/**
 * Centralized localStorage access for StillPoint.
 *
 * Every value is wrapped in a versioned envelope `{ version, data }`. Reads
 * distinguish absence, malformed bytes, supported data, and data written by
 * a future StillPoint. Loading never writes: future bytes remain untouched,
 * while malformed bytes must be quarantined before a later mutation may
 * replace them.
 *
 * Concurrency model: the legacy `stillpoint.sessions` v4 array is a read-only
 * base. New and edited sessions are independent, ID-addressed records, so two
 * tabs never replace one another's arrays. Deletes write permanent per-ID
 * tombstones, or one uniquely keyed batch tombstone for a multi-record action;
 * either marker wins over both the legacy base and stale record writes. The
 * single continuity slot is intentionally last-writer-wins.
 * `storage` events refresh other open tabs from these durable records.
 */

import type {
  ActiveSessionState,
  BlockingEvent,
  ClosureDraft,
  DeepWorkSession,
  DistractionLog,
  DraftRating,
  SessionSetup,
  SetupDraft,
  SoundtrackPrefs,
  StoredProjectContinuity,
} from "@/types";
import {
  COMPLETION_STATUSES,
  DISTRACTION_TYPES,
  EARLY_EXIT_REASONS,
  EXPECTED_DISTRACTIONS,
  PRIORITY_LEVELS,
  PROJECT_TYPES,
  SOUNDSCAPES,
} from "@/types";
import { legacyProjectId, openLoopsFromText } from "@/lib/projects";
import { createId } from "@/lib/id";

export const STORAGE_VERSION = 4;

export const STORAGE_KEYS = {
  sessions: "stillpoint.sessions",
  continuity: "stillpoint.continuity",
  active: "stillpoint.active",
  soundtrack: "stillpoint.soundtrack",
  voice: "stillpoint.voice",
  setupDraft: "stillpoint.setupDraft",
  closureDraft: "stillpoint.closureDraft",
} as const;

interface Envelope<T> {
  version: number;
  data: T;
}

export type StorageReadStatus =
  | "absent"
  | "malformed"
  | "valid"
  | "unsupported-future"
  | "unavailable";

export interface StorageWriteFailure {
  ok: false;
  reason:
    | "unavailable"
    | "quota"
    | "unsupported-future"
    | "malformed"
    | "deleted";
}

export type StorageWriteResult = { ok: true } | StorageWriteFailure;

interface EnvelopeRead {
  status: StorageReadStatus;
  data?: unknown;
  raw?: string;
}

export interface StorageRead<T> {
  status: StorageReadStatus;
  value: T;
}

export interface StorageSnapshot {
  sessions: StorageRead<DeepWorkSession[]>;
  continuity: StorageRead<StoredProjectContinuity | null>;
  active: StorageRead<ActiveSessionState | null>;
  setupDraft: StorageRead<SetupDraft | null>;
  closureDraft: StorageRead<ClosureDraft | null>;
}

export const SESSION_RECORD_PREFIX = "stillpoint.session.";
export const SESSION_TOMBSTONE_PREFIX = "stillpoint.sessionDeleted.";
export const SESSION_TOMBSTONE_BATCH_PREFIX = "stillpoint.sessionDeletedBatch.";
const RECOVERY_PREFIX = "stillpoint.recovery.";

function browserStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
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

/**
 * v2 → v3: no reshaping needed. v3 only *widens* the format — ratings may now
 * be null ("Not measured"), the active session gained optional
 * recoveryExtensions, and ceremony drafts got their own keys — so every v2
 * value is already valid v3 data.
 */
function migrateV2(key: string, data: unknown): unknown {
  void key;
  return data;
}

function migrateSetupV3(setup: unknown): unknown {
  if (typeof setup !== "object" || setup === null) return setup;
  const s = setup as Record<string, unknown>;
  if (typeof s.projectId === "string" && s.projectId.trim() !== "") return s;
  return {
    ...s,
    projectId: legacyProjectId(
      typeof s.projectName === "string" ? s.projectName : "",
    ),
  };
}

/**
 * v3 → v4: attach stable project identities and normalize encounter memory.
 * Exact legacy names retain the old product's grouping semantics; future
 * projects receive random ids when their setup ceremony begins.
 */
function migrateV3(key: string, data: unknown): unknown {
  if (key === STORAGE_KEYS.sessions && Array.isArray(data)) {
    return data.map((session) => {
      if (typeof session !== "object" || session === null) return session;
      const s = session as Record<string, unknown>;
      const id = typeof s.id === "string" ? s.id : "legacy-session";
      const remains = typeof s.whatRemainsOpen === "string" ? s.whatRemainsOpen : "";
      return {
        ...s,
        setup: migrateSetupV3(s.setup),
        decisionsMade:
          typeof s.decisionsMade === "string" ? s.decisionsMade : "",
        openLoops: Array.isArray(s.openLoops)
          ? s.openLoops
          : openLoopsFromText(remains, (index) => `${id}:open:${index}`),
      };
    });
  }
  if (key === STORAGE_KEYS.active && typeof data === "object" && data !== null) {
    const a = data as Record<string, unknown>;
    return { ...a, setup: migrateSetupV3(a.setup) };
  }
  if (
    key === STORAGE_KEYS.continuity &&
    typeof data === "object" &&
    data !== null
  ) {
    const c = data as Record<string, unknown>;
    return {
      ...c,
      projectId:
        typeof c.projectId === "string" && c.projectId.trim() !== ""
          ? c.projectId
          : legacyProjectId(typeof c.projectName === "string" ? c.projectName : ""),
    };
  }
  if (
    key === STORAGE_KEYS.setupDraft &&
    typeof data === "object" &&
    data !== null
  ) {
    const draft = data as Record<string, unknown>;
    return {
      ...draft,
      projectId:
        typeof draft.projectId === "string" && draft.projectId.trim() !== ""
          ? draft.projectId
          : legacyProjectId(
              typeof draft.projectName === "string" ? draft.projectName : "",
            ),
    };
  }
  if (
    key === STORAGE_KEYS.closureDraft &&
    typeof data === "object" &&
    data !== null
  ) {
    const draft = data as Record<string, unknown>;
    return {
      ...draft,
      decisionsMade:
        typeof draft.decisionsMade === "string" ? draft.decisionsMade : "",
    };
  }
  return data;
}

function inspectEnvelope(key: string): EnvelopeRead {
  const storage = browserStorage();
  if (!storage) return { status: "unavailable" };
  try {
    const raw = storage.getItem(key);
    if (raw === null) return { status: "absent" };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return { status: "malformed", raw };
    }
    const envelope = parsed as Envelope<unknown>;
    if (envelope.version === STORAGE_VERSION) {
      return { status: "valid", data: envelope.data, raw };
    }
    // Older versions migrate forward step by step.
    if (envelope.version === 1) {
      return {
        status: "valid",
        data: migrateV3(key, migrateV2(key, migrateV1(key, envelope.data))),
        raw,
      };
    }
    if (envelope.version === 2) {
      return {
        status: "valid",
        data: migrateV3(key, migrateV2(key, envelope.data)),
        raw,
      };
    }
    if (envelope.version === 3) {
      return { status: "valid", data: migrateV3(key, envelope.data), raw };
    }
    if (
      typeof envelope.version === "number" &&
      Number.isFinite(envelope.version) &&
      envelope.version > STORAGE_VERSION
    ) {
      return { status: "unsupported-future", raw };
    }
    return { status: "malformed", raw };
  } catch {
    try {
      const raw = storage.getItem(key);
      return raw === null
        ? { status: "absent" }
        : { status: "malformed", raw };
    } catch {
      return { status: "unavailable" };
    }
  }
}

function recoveryKey(key: string, raw: string): string {
  let hash = 2166136261;
  for (let index = 0; index < raw.length; index += 1) {
    hash ^= raw.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${RECOVERY_PREFIX}${encodeURIComponent(key)}.${(hash >>> 0).toString(16)}`;
}

function failedWrite(error: unknown): StorageWriteFailure {
  if (
    error instanceof DOMException &&
    (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")
  ) {
    return { ok: false, reason: "quota" };
  }
  return { ok: false, reason: "unavailable" };
}

/** Preserve malformed bytes before an explicit mutation replaces them. */
function prepareMutation(key: string): StorageWriteResult {
  const storage = browserStorage();
  if (!storage) return { ok: false, reason: "unavailable" };
  const current = inspectEnvelope(key);
  if (current.status === "unsupported-future") {
    return { ok: false, reason: "unsupported-future" };
  }
  if (current.status === "unavailable") {
    return { ok: false, reason: "unavailable" };
  }
  const needsQuarantine =
    current.status === "malformed" ||
    (current.status === "valid" && !isStoredValueValid(key, current.data));
  if (!needsQuarantine || current.raw === undefined) {
    return { ok: true };
  }
  try {
    const keyForRecovery = recoveryKey(key, current.raw);
    storage.setItem(keyForRecovery, current.raw);
    if (storage.getItem(keyForRecovery) !== current.raw) {
      return { ok: false, reason: "malformed" };
    }
    return { ok: true };
  } catch (error) {
    return failedWrite(error);
  }
}

function writeEnvelope(key: string, data: unknown): StorageWriteResult {
  const storage = browserStorage();
  if (!storage) return { ok: false, reason: "unavailable" };
  const prepared = prepareMutation(key);
  if (!prepared.ok) return prepared;
  try {
    const raw = JSON.stringify({ version: STORAGE_VERSION, data } satisfies Envelope<unknown>);
    storage.setItem(key, raw);
    return storage.getItem(key) === raw
      ? { ok: true }
      : { ok: false, reason: "unavailable" };
  } catch (error) {
    return failedWrite(error);
  }
}

function removeKey(key: string): StorageWriteResult {
  const storage = browserStorage();
  if (!storage) return { ok: false, reason: "unavailable" };
  const prepared = prepareMutation(key);
  if (!prepared.ok) return prepared;
  try {
    storage.removeItem(key);
    return storage.getItem(key) === null
      ? { ok: true }
      : { ok: false, reason: "unavailable" };
  } catch (error) {
    return failedWrite(error);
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

/** A recorded rating: an integer 1–5, or null for an explicit "Not measured". */
function isRating(v: unknown): v is number | null {
  return v === null || (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5);
}

/** A rating mid-ceremony: recorded, "not-measured", or still unanswered. */
function isDraftRating(v: unknown): v is DraftRating {
  return v === null || v === "not-measured" || isRating(v);
}

/** A ceremony step index: whole and non-negative, or the screen would crash. */
function isStepIndex(v: unknown): v is number {
  return Number.isInteger(v) && (v as number) >= 0;
}

function isSetup(v: unknown): v is SessionSetup {
  return (
    isRecord(v) &&
    isString(v.projectId) &&
    v.projectId.trim() !== "" &&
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
    isRating(v.energyBefore) &&
    isRating(v.clarityBefore) &&
    (v.halfBell === undefined || typeof v.halfBell === "boolean")
  );
}

function isProjectOpenLoop(v: unknown): boolean {
  return (
    isRecord(v) &&
    isString(v.id) &&
    v.id.trim() !== "" &&
    isString(v.text) &&
    v.text.trim() !== "" &&
    (v.resolvedAt === undefined || isFiniteNumber(v.resolvedAt))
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
    isString(v.decisionsMade) &&
    isString(v.whatRemainsOpen) &&
    Array.isArray(v.openLoops) &&
    v.openLoops.every(isProjectOpenLoop) &&
    isString(v.nextPhysicalAction) &&
    isString(v.storedWhere) &&
    isRating(v.attentionQuality) &&
    isRating(v.energyAfter) &&
    isRating(v.clarityAfter) &&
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
    isString(v.projectId) &&
    v.projectId.trim() !== "" &&
    isString(v.projectName) &&
    isOneOf(v.projectType, PROJECT_TYPES) &&
    isOneOf(v.priority, PRIORITY_LEVELS) &&
    isString(v.nextPhysicalAction) &&
    isFiniteNumber(v.updatedAt) &&
    (v.returnAt === undefined || isFiniteNumber(v.returnAt))
  );
}

function isSessionTombstoneBatch(v: unknown): v is { ids: string[] } {
  return (
    isRecord(v) &&
    Array.isArray(v.ids) &&
    v.ids.length > 0 &&
    v.ids.every(isString)
  );
}

function isActiveSession(v: unknown): v is ActiveSessionState {
  return (
    isRecord(v) &&
    (v.sessionId === undefined ||
      (isString(v.sessionId) && v.sessionId.trim() !== "")) &&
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
    (v.swiftReturn === undefined || typeof v.swiftReturn === "boolean") &&
    (v.recoveryExtensions === undefined ||
      (Array.isArray(v.recoveryExtensions) &&
        v.recoveryExtensions.every(isString))) &&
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

function sessionRecordKey(id: string): string {
  return `${SESSION_RECORD_PREFIX}${encodeURIComponent(id)}`;
}

function sessionTombstoneKey(id: string): string {
  return `${SESSION_TOMBSTONE_PREFIX}${encodeURIComponent(id)}`;
}

function sessionTombstoneBatchKey(): string {
  return `${SESSION_TOMBSTONE_BATCH_PREFIX}${encodeURIComponent(createId())}`;
}

function storageKeys(): string[] | null {
  const storage = browserStorage();
  if (!storage) return null;
  try {
    return Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter(
      (key): key is string => key !== null,
    );
  } catch {
    return null;
  }
}

function idFromStorageKey(key: string, prefix: string): string | null {
  try {
    return decodeURIComponent(key.slice(prefix.length));
  } catch {
    return null;
  }
}

function readSessions(): StorageRead<DeepWorkSession[]> {
  const base = inspectEnvelope(STORAGE_KEYS.sessions);
  if (base.status === "unsupported-future" || base.status === "unavailable") {
    return { status: base.status, value: [] };
  }

  let malformed = base.status === "malformed";
  let unsupportedFuture = false;
  const byId = new Map<string, DeepWorkSession>();
  if (base.status === "valid") {
    if (!Array.isArray(base.data)) {
      malformed = true;
    } else {
      for (const session of base.data.filter(isSession)) byId.set(session.id, session);
    }
  }

  const keys = storageKeys();
  if (keys === null) return { status: "unavailable", value: [] };

  const tombstoned = new Set<string>();
  for (const key of keys) {
    if (!key.startsWith(SESSION_TOMBSTONE_PREFIX)) continue;
    const tombstone = inspectEnvelope(key);
    if (tombstone.status === "unavailable") {
      return { status: "unavailable", value: [] };
    }
    if (tombstone.status === "unsupported-future") unsupportedFuture = true;
    if (
      tombstone.status === "malformed" ||
      (tombstone.status === "valid" &&
        (!isRecord(tombstone.data) || tombstone.data.deleted !== true))
    ) {
      malformed = true;
    }
    const id = idFromStorageKey(key, SESSION_TOMBSTONE_PREFIX);
    if (id !== null) tombstoned.add(id);
  }

  for (const key of keys) {
    if (!key.startsWith(SESSION_TOMBSTONE_BATCH_PREFIX)) continue;
    const tombstone = inspectEnvelope(key);
    if (tombstone.status === "unavailable") {
      return { status: "unavailable", value: [] };
    }
    if (tombstone.status === "unsupported-future") {
      unsupportedFuture = true;
      continue;
    }
    if (
      tombstone.status === "malformed" ||
      (tombstone.status === "valid" && !isSessionTombstoneBatch(tombstone.data))
    ) {
      malformed = true;
      continue;
    }
    if (tombstone.status === "valid" && isSessionTombstoneBatch(tombstone.data)) {
      for (const id of tombstone.data.ids) tombstoned.add(id);
    }
  }

  let foundRecord = false;
  for (const key of keys) {
    if (!key.startsWith(SESSION_RECORD_PREFIX)) continue;
    const record = inspectEnvelope(key);
    if (record.status === "unavailable") {
      return { status: "unavailable", value: [] };
    }
    if (record.status === "unsupported-future") {
      unsupportedFuture = true;
      continue;
    }
    if (record.status === "malformed") {
      malformed = true;
      continue;
    }
    if (record.status !== "valid") continue;
    if (!isSession(record.data)) {
      malformed = true;
      continue;
    }
    foundRecord = true;
    byId.set(record.data.id, record.data);
  }
  for (const id of tombstoned) byId.delete(id);

  const status: StorageReadStatus = unsupportedFuture
    ? "unsupported-future"
    : malformed
      ? "malformed"
      : base.status === "valid" || foundRecord || tombstoned.size > 0
        ? "valid"
        : "absent";
  return { status, value: Array.from(byId.values()) };
}

export function loadSessions(): DeepWorkSession[] {
  return readSessions().value;
}

function readSessionTombstone(id: string): StorageRead<boolean> {
  const storage = browserStorage();
  if (!storage) return { status: "unavailable", value: false };
  try {
    // A per-ID marker is delete-wins even if its payload later proves corrupt.
    if (storage.getItem(sessionTombstoneKey(id)) !== null) {
      return { status: "valid", value: true };
    }
  } catch {
    return { status: "unavailable", value: false };
  }

  const keys = storageKeys();
  if (keys === null) return { status: "unavailable", value: false };
  for (const key of keys) {
    if (!key.startsWith(SESSION_TOMBSTONE_BATCH_PREFIX)) continue;
    const tombstone = inspectEnvelope(key);
    if (tombstone.status !== "valid") {
      if (tombstone.status === "absent") continue;
      return { status: tombstone.status, value: false };
    }
    if (!isSessionTombstoneBatch(tombstone.data)) {
      return { status: "malformed", value: false };
    }
    if (tombstone.data.ids.includes(id)) {
      return { status: "valid", value: true };
    }
  }
  return { status: "valid", value: false };
}

function upsertSession(
  session: DeepWorkSession,
  deletedIsError: boolean,
): StorageWriteResult {
  const base = inspectEnvelope(STORAGE_KEYS.sessions);
  if (base.status === "unsupported-future") {
    return { ok: false, reason: "unsupported-future" };
  }
  if (base.status === "unavailable") {
    return { ok: false, reason: "unavailable" };
  }

  const tombstone = readSessionTombstone(session.id);
  if (tombstone.status === "unsupported-future") {
    return { ok: false, reason: "unsupported-future" };
  }
  if (tombstone.status === "unavailable") {
    return { ok: false, reason: "unavailable" };
  }
  if (tombstone.status === "malformed") {
    return { ok: false, reason: "malformed" };
  }
  if (tombstone.value) {
    return deletedIsError ? { ok: false, reason: "deleted" } : { ok: true };
  }
  return writeEnvelope(sessionRecordKey(session.id), session);
}

/** Upsert only. Absence from this array is never interpreted as deletion. */
export function saveSessions(sessions: DeepWorkSession[]): StorageWriteResult {
  const base = inspectEnvelope(STORAGE_KEYS.sessions);
  if (base.status === "unsupported-future") {
    return { ok: false, reason: "unsupported-future" };
  }
  if (base.status === "unavailable") {
    return { ok: false, reason: "unavailable" };
  }
  for (const session of sessions) {
    const result = upsertSession(session, false);
    if (!result.ok) return result;
  }
  return { ok: true };
}

/** Delete-wins markers prevent stale tabs from resurrecting session IDs. */
export function deleteSessions(ids: string[]): StorageWriteResult {
  const base = inspectEnvelope(STORAGE_KEYS.sessions);
  if (base.status === "unsupported-future") {
    return { ok: false, reason: "unsupported-future" };
  }
  if (base.status === "unavailable") {
    return { ok: false, reason: "unavailable" };
  }
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) return { ok: true };
  if (uniqueIds.length === 1) {
    return writeEnvelope(sessionTombstoneKey(uniqueIds[0]), { deleted: true });
  }
  // One envelope makes project/history deletion all-or-nothing under quota.
  return writeEnvelope(sessionTombstoneBatchKey(), { ids: uniqueIds });
}

export function loadContinuity(): StoredProjectContinuity | null {
  const result = inspectEnvelope(STORAGE_KEYS.continuity);
  return result.status === "valid" && isContinuity(result.data)
    ? result.data
    : null;
}

export function saveContinuity(
  continuity: StoredProjectContinuity,
): StorageWriteResult {
  return writeEnvelope(STORAGE_KEYS.continuity, continuity);
}

export function clearContinuity(): StorageWriteResult {
  return removeKey(STORAGE_KEYS.continuity);
}

export function loadActiveSession(): ActiveSessionState | null {
  const result = inspectEnvelope(STORAGE_KEYS.active);
  return result.status === "valid" && isActiveSession(result.data)
    ? result.data
    : null;
}

export function saveActiveSession(active: ActiveSessionState): StorageWriteResult {
  return writeEnvelope(STORAGE_KEYS.active, active);
}

export function clearActiveSession(): StorageWriteResult {
  return removeKey(STORAGE_KEYS.active);
}

/* ------------------------------------------------------------------ */
/* Ceremony drafts                                                     */
/* ------------------------------------------------------------------ */

function isSetupDraft(v: unknown): v is SetupDraft {
  return (
    isRecord(v) &&
    isString(v.projectId) &&
    v.projectId.trim() !== "" &&
    (v.swift === undefined || typeof v.swift === "boolean") &&
    isStepIndex(v.step) &&
    isString(v.projectName) &&
    (v.projectType === null || isOneOf(v.projectType, PROJECT_TYPES)) &&
    (v.priority === null || isOneOf(v.priority, PRIORITY_LEVELS)) &&
    (v.durationChoice === null || isString(v.durationChoice)) &&
    isString(v.customMinutes) &&
    isString(v.doneLooksLike) &&
    isString(v.nextPhysicalAction) &&
    Array.isArray(v.expectedDistractions) &&
    v.expectedDistractions.every((d) => isOneOf(d, EXPECTED_DISTRACTIONS)) &&
    typeof v.halfBell === "boolean" &&
    isString(v.countermeasure) &&
    isDraftRating(v.energyBefore) &&
    isDraftRating(v.clarityBefore)
  );
}

function isClosureDraft(v: unknown): v is ClosureDraft {
  return (
    isRecord(v) &&
    isFiniteNumber(v.sessionKey) &&
    isStepIndex(v.step) &&
    isString(v.outputProduced) &&
    isString(v.decisionsMade) &&
    (v.completionStatus === null ||
      isOneOf(v.completionStatus, COMPLETION_STATUSES)) &&
    isString(v.actualMinutes) &&
    isDraftRating(v.attentionQuality) &&
    isDraftRating(v.energyAfter) &&
    isDraftRating(v.clarityAfter) &&
    isString(v.whatRemainsOpen) &&
    isString(v.nextPhysicalAction) &&
    isString(v.storedWhere) &&
    Array.isArray(v.carried) &&
    v.carried.every(isString)
  );
}

/** Semantic validation used before replacing a supported but corrupt value. */
function isStoredValueValid(key: string, data: unknown): boolean {
  if (key === STORAGE_KEYS.sessions) return Array.isArray(data);
  if (key.startsWith(SESSION_RECORD_PREFIX)) return isSession(data);
  if (key.startsWith(SESSION_TOMBSTONE_BATCH_PREFIX)) {
    return isSessionTombstoneBatch(data);
  }
  if (key.startsWith(SESSION_TOMBSTONE_PREFIX)) {
    return isRecord(data) && data.deleted === true;
  }
  if (key === STORAGE_KEYS.continuity) return isContinuity(data);
  if (key === STORAGE_KEYS.active) return isActiveSession(data);
  if (key === STORAGE_KEYS.setupDraft) return isSetupDraft(data);
  if (key === STORAGE_KEYS.closureDraft) return isClosureDraft(data);
  if (key === STORAGE_KEYS.soundtrack) {
    return (
      typeof data === "boolean" ||
      (isRecord(data) &&
        typeof data.enabled === "boolean" &&
        isOneOf(data.scape, SOUNDSCAPES) &&
        isFiniteNumber(data.volume))
    );
  }
  if (key === STORAGE_KEYS.voice) {
    return isRecord(data) && typeof data.enabled === "boolean";
  }
  return true;
}

/** A mid-ceremony Session Setup, or null when absent or malformed. */
export function loadSetupDraft(): SetupDraft | null {
  const result = inspectEnvelope(STORAGE_KEYS.setupDraft);
  return result.status === "valid" && isSetupDraft(result.data)
    ? result.data
    : null;
}

export function saveSetupDraft(draft: SetupDraft): StorageWriteResult {
  return writeEnvelope(STORAGE_KEYS.setupDraft, draft);
}

export function clearSetupDraft(): StorageWriteResult {
  return removeKey(STORAGE_KEYS.setupDraft);
}

/** A mid-ceremony Closure, or null when absent or malformed. */
export function loadClosureDraft(): ClosureDraft | null {
  const result = inspectEnvelope(STORAGE_KEYS.closureDraft);
  return result.status === "valid" && isClosureDraft(result.data)
    ? result.data
    : null;
}

export function saveClosureDraft(draft: ClosureDraft): StorageWriteResult {
  return writeEnvelope(STORAGE_KEYS.closureDraft, draft);
}

export function clearClosureDraft(): StorageWriteResult {
  return removeKey(STORAGE_KEYS.closureDraft);
}

function readValidated<T>(
  key: string,
  validate: (value: unknown) => value is T,
  fallback: T,
): StorageRead<T> {
  const result = inspectEnvelope(key);
  if (result.status !== "valid") return { status: result.status, value: fallback };
  return validate(result.data)
    ? { status: "valid", value: result.data }
    : { status: "malformed", value: fallback };
}

/** One read surface for BOOT; it performs no migration write-back. */
export function loadStorageSnapshot(): StorageSnapshot {
  return {
    sessions: readSessions(),
    continuity: readValidated(
      STORAGE_KEYS.continuity,
      isContinuity,
      null as StoredProjectContinuity | null,
    ),
    active: readValidated(
      STORAGE_KEYS.active,
      isActiveSession,
      null as ActiveSessionState | null,
    ),
    setupDraft: readValidated(
      STORAGE_KEYS.setupDraft,
      isSetupDraft,
      null as SetupDraft | null,
    ),
    closureDraft: readValidated(
      STORAGE_KEYS.closureDraft,
      isClosureDraft,
      null as ClosureDraft | null,
    ),
  };
}

export type ClosureCommitResult =
  | { ok: true; sessions: DeepWorkSession[] }
  | StorageWriteFailure;

/**
 * Durable closure protocol. Partial writes are safe: the stable session ID is
 * upserted on retry, while active state and the draft are not removed until
 * both the completed record and continuity have been written and verified.
 */
export function commitClosure({
  session,
  continuity,
}: {
  session: DeepWorkSession;
  continuity: StoredProjectContinuity;
}): ClosureCommitResult {
  const sessionsBefore = readSessions();
  if (sessionsBefore.status === "unsupported-future") {
    return { ok: false, reason: "unsupported-future" };
  }
  if (sessionsBefore.status === "unavailable") {
    return { ok: false, reason: "unavailable" };
  }

  const continuityBefore = inspectEnvelope(STORAGE_KEYS.continuity);
  if (continuityBefore.status === "unsupported-future") {
    return { ok: false, reason: "unsupported-future" };
  }
  if (continuityBefore.status === "unavailable") {
    return { ok: false, reason: "unavailable" };
  }

  const existingRecord = inspectEnvelope(sessionRecordKey(session.id));
  if (existingRecord.status === "unsupported-future") {
    return { ok: false, reason: "unsupported-future" };
  }
  if (existingRecord.status === "unavailable") {
    return { ok: false, reason: "unavailable" };
  }
  const tombstone = readSessionTombstone(session.id);
  if (tombstone.status === "unsupported-future") {
    return { ok: false, reason: "unsupported-future" };
  }
  if (tombstone.status === "unavailable") {
    return { ok: false, reason: "unavailable" };
  }
  if (tombstone.status === "malformed") {
    return { ok: false, reason: "malformed" };
  }
  if (tombstone.value) return { ok: false, reason: "deleted" };

  // Continuity is written first so a quota failure can never expose a
  // completed session record before every part of its durable closure exists.
  const continuityWrite = saveContinuity(continuity);
  if (!continuityWrite.ok) return continuityWrite;

  const sessionWrite = upsertSession(session, true);
  if (!sessionWrite.ok) return sessionWrite;

  const durableSessions = readSessions();
  if (durableSessions.status === "unsupported-future") {
    return { ok: false, reason: "unsupported-future" };
  }
  if (
    durableSessions.status === "unavailable" ||
    !durableSessions.value.some((item) => item.id === session.id)
  ) {
    return { ok: false, reason: "unavailable" };
  }

  // Cleanup is deliberately last. A cleanup failure keeps the Closure screen
  // open; retrying only upserts the same stable session ID.
  const activeClear = clearActiveSession();
  if (!activeClear.ok) return activeClear;
  const draftClear = clearClosureDraft();
  if (!draftClear.ok) return draftClear;

  return { ok: true, sessions: durableSessions.value };
}

export const DEFAULT_SOUNDTRACK_PREFS: SoundtrackPrefs = {
  enabled: true,
  scape: "brook",
  volume: 1,
};

/** The ambient-sound preferences. Defaults on, brook, full volume. */
export function loadSoundtrackPrefs(): SoundtrackPrefs {
  const result = inspectEnvelope(STORAGE_KEYS.soundtrack);
  const data = result.status === "valid" ? result.data : undefined;
  // Legacy shape: a plain boolean (on/off) from before scapes and volume.
  if (typeof data === "boolean") {
    return { ...DEFAULT_SOUNDTRACK_PREFS, enabled: data };
  }
  if (
    isRecord(data) &&
    typeof data.enabled === "boolean" &&
    isOneOf(data.scape, SOUNDSCAPES) &&
    isFiniteNumber(data.volume)
  ) {
    return {
      enabled: data.enabled,
      scape: data.scape,
      volume: Math.min(1, Math.max(0, data.volume)),
    };
  }
  return DEFAULT_SOUNDTRACK_PREFS;
}

export function saveSoundtrackPrefs(prefs: SoundtrackPrefs): StorageWriteResult {
  return writeEnvelope(STORAGE_KEYS.soundtrack, prefs);
}

/** The spoken-guide preference. Defaults off; the Voice toggle opts in. */
export interface VoicePrefs {
  enabled: boolean;
}

export function loadVoicePrefs(): VoicePrefs {
  const result = inspectEnvelope(STORAGE_KEYS.voice);
  const data = result.status === "valid" ? result.data : undefined;
  if (isRecord(data) && typeof data.enabled === "boolean") {
    return { enabled: data.enabled };
  }
  return { enabled: false };
}

export function saveVoicePrefs(prefs: VoicePrefs): StorageWriteResult {
  return writeEnvelope(STORAGE_KEYS.voice, prefs);
}
