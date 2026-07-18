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

function readEnvelope(key: string): unknown {
  if (!isBrowser()) return undefined;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return undefined;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return undefined;
    const envelope = parsed as Envelope<unknown>;
    if (envelope.version === STORAGE_VERSION) return envelope.data;
    // Older versions migrate forward step by step.
    if (envelope.version === 1) {
      return migrateV3(key, migrateV2(key, migrateV1(key, envelope.data)));
    }
    if (envelope.version === 2) {
      return migrateV3(key, migrateV2(key, envelope.data));
    }
    if (envelope.version === 3) return migrateV3(key, envelope.data);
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

/** A mid-ceremony Session Setup, or null when absent or malformed. */
export function loadSetupDraft(): SetupDraft | null {
  const data = readEnvelope(STORAGE_KEYS.setupDraft);
  return isSetupDraft(data) ? data : null;
}

export function saveSetupDraft(draft: SetupDraft): void {
  writeEnvelope(STORAGE_KEYS.setupDraft, draft);
}

export function clearSetupDraft(): void {
  removeKey(STORAGE_KEYS.setupDraft);
}

/** A mid-ceremony Closure, or null when absent or malformed. */
export function loadClosureDraft(): ClosureDraft | null {
  const data = readEnvelope(STORAGE_KEYS.closureDraft);
  return isClosureDraft(data) ? data : null;
}

export function saveClosureDraft(draft: ClosureDraft): void {
  writeEnvelope(STORAGE_KEYS.closureDraft, draft);
}

export function clearClosureDraft(): void {
  removeKey(STORAGE_KEYS.closureDraft);
}

export const DEFAULT_SOUNDTRACK_PREFS: SoundtrackPrefs = {
  enabled: true,
  scape: "brook",
  volume: 1,
};

/** The ambient-sound preferences. Defaults on, brook, full volume. */
export function loadSoundtrackPrefs(): SoundtrackPrefs {
  const data = readEnvelope(STORAGE_KEYS.soundtrack);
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

export function saveSoundtrackPrefs(prefs: SoundtrackPrefs): void {
  writeEnvelope(STORAGE_KEYS.soundtrack, prefs);
}

/** The spoken-guide preference. Defaults off; the Voice toggle opts in. */
export interface VoicePrefs {
  enabled: boolean;
}

export function loadVoicePrefs(): VoicePrefs {
  const data = readEnvelope(STORAGE_KEYS.voice);
  if (isRecord(data) && typeof data.enabled === "boolean") {
    return { enabled: data.enabled };
  }
  return { enabled: false };
}

export function saveVoicePrefs(prefs: VoicePrefs): void {
  writeEnvelope(STORAGE_KEYS.voice, prefs);
}
