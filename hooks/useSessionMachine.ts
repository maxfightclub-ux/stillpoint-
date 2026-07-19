"use client";

/**
 * The StillPoint session machine.
 *
 * One reducer owns the whole work cycle. Every phase change passes through
 * canTransition(); an illegal transition leaves state untouched. The in-flight
 * session (`active`) is persisted on every change, so an accidental refresh
 * restores the user to the same phase with an accurate timer (the timer is
 * derived from timestamps, never from a ticking counter).
 */

import { useCallback, useEffect, useReducer, useRef } from "react";
import type {
  ActiveSessionState,
  BlockingEvent,
  ClosureDraft,
  CompletionStatus,
  DeepWorkSession,
  DistractionLog,
  EarlyExitReason,
  PriorityLevel,
  ProjectType,
  SessionPhase,
  SessionSetup,
  SetupDraft,
  StoredProjectContinuity,
} from "@/types";
import { canTransition } from "@/lib/phases";
import { createId } from "@/lib/id";
import { openLoopsFromText } from "@/lib/projects";
import {
  SESSION_RECORD_PREFIX,
  SESSION_TOMBSTONE_BATCH_PREFIX,
  SESSION_TOMBSTONE_PREFIX,
  STORAGE_KEYS,
  clearActiveSession,
  clearContinuity,
  commitClosure,
  deleteSessions,
  loadStorageSnapshot,
  saveActiveSession,
  saveContinuity,
  saveSessions,
} from "@/lib/storage";
import type {
  StorageReadStatus,
  StorageSnapshot,
  StorageWriteResult,
} from "@/lib/storage";

/** Project-level edits applied across every session of a project. */
export interface ProjectEdits {
  projectName: string;
  projectType: ProjectType;
  priority: PriorityLevel;
}

export interface ClosureInput {
  outputProduced: string;
  decisionsMade: string;
  completionStatus: CompletionStatus;
  actualMinutes: number;
  /** 1–5, or null for an explicit "Not measured". */
  attentionQuality: number | null;
  energyAfter: number | null;
  clarityAfter: number | null;
  whatRemainsOpen: string;
  nextPhysicalAction: string;
  storedWhere: string;
}

export interface PendingClosure {
  session: DeepWorkSession;
  continuity: StoredProjectContinuity;
}

export interface StorageStatusMap {
  sessions: StorageReadStatus;
  continuity: StorageReadStatus;
  active: StorageReadStatus;
  setupDraft: StorageReadStatus;
  closureDraft: StorageReadStatus;
}

export interface AppState {
  booted: boolean;
  phase: SessionPhase;
  active: ActiveSessionState | null;
  sessions: DeepWorkSession[];
  continuity: StoredProjectContinuity | null;
  /** Prefill applied the next time Session Setup opens. */
  setupPrefill: Partial<SessionSetup> | null;
  /** The session shown on Block Complete. */
  lastCompletedId: string | null;
  /**
   * A mid-ceremony Session Setup recovered at boot. Read once by the setup
   * form to restore its step and values; nulled the moment a fresh ceremony
   * begins so a stale draft can never leak into a new block. The live copy
   * is written to storage by the form itself as the user answers.
   */
  setupDraft: SetupDraft | null;
  /** A mid-ceremony Closure recovered at boot; matched to its session by key. */
  closureDraft: ClosureDraft | null;
  /**
   * True when the next Session Setup should open on the Return Path — the
   * short ceremony for work whose answers are already preserved. A hint only:
   * the form itself decides (and records in its draft) whether the path is
   * actually available.
   */
  setupSwift: boolean;
  /** BOOT's explicit view of each persisted value; reads never imply writes. */
  storageStatus: StorageStatusMap;
  /** Prepared but not yet durably committed closure record. */
  pendingClosure: PendingClosure | null;
  /** Quiet, actionable feedback after a closure commit could not finish. */
  closurePersistenceError: string | null;
  /** Quiet, actionable feedback when a requested deletion was not persisted. */
  deletionPersistenceError: string | null;
}

type Action =
  | {
      type: "BOOT";
      sessions: DeepWorkSession[];
      continuity: StoredProjectContinuity | null;
      active: ActiveSessionState | null;
      setupDraft: SetupDraft | null;
      closureDraft: ClosureDraft | null;
      now: number;
      storageStatus?: StorageStatusMap;
    }
  | { type: "SYNC_STORAGE"; snapshot: StorageSnapshot }
  | { type: "GO"; to: SessionPhase }
  | {
      type: "START_SETUP";
      prefill: Partial<SessionSetup> | null;
      /** Open on the Return Path (short ceremony for preserved work). */
      swift?: boolean;
    }
  | { type: "SUBMIT_SETUP"; setup: SessionSetup; swift: boolean }
  | { type: "EDIT_SETUP" }
  | { type: "BEGIN_RITUAL" }
  | { type: "SET_RITUAL_STEP"; step: number }
  | { type: "SET_SWEEP"; items: string[] }
  | { type: "RITUAL_BACK" }
  | { type: "ENTER_CHAMBER"; now: number }
  | { type: "CAPTURE_DISTRACTION"; log: DistractionLog }
  | { type: "RECORD_BLOCKING"; event: BlockingEvent }
  | { type: "END_CHAMBER"; now: number; reason: EarlyExitReason | null; expired: boolean }
  | {
      type: "CONTINUE_THREE_MINUTES";
      /**
       * Identity of this recovery decision, minted when the choice was
       * offered. Re-dispatching the same decision is a no-op, so rapid
       * clicks or re-renders cannot stack extensions.
       */
      decisionId: string;
      smallestAction: string | null;
      now: number;
    }
  | { type: "SUBMIT_CLOSURE"; closure: ClosureInput; now: number }
  | {
      type: "CLOSURE_COMMIT_SUCCEEDED";
      sessionId: string;
      sessions: DeepWorkSession[];
    }
  | { type: "CLOSURE_COMMIT_FAILED"; sessionId: string; message: string }
  | { type: "APPEND_CARRIED_THOUGHT"; sessionId: string; text: string }
  | { type: "APPOINT_RETURN"; at: number | null }
  | { type: "DELETE_SESSION"; id: string }
  | { type: "DELETE_PROJECT"; projectId: string }
  | { type: "DELETE_PERSISTENCE_FAILED"; message: string }
  | { type: "EDIT_PROJECT"; projectId: string; edits: ProjectEdits }
  | {
      type: "SET_OPEN_LOOP_RESOLVED";
      sessionId: string;
      loopId: string;
      resolved: boolean;
      now: number;
    }
  | { type: "PROMOTE_OPEN_LOOP"; sessionId: string; loopId: string; now: number }
  | { type: "CLEAR_SESSIONS" }
  | { type: "GO_HOME" };

/**
 * Keep the parked-project continuity consistent with the sessions that back
 * it. If its project no longer has any session (deleted or cleared), drop it —
 * otherwise Home would offer to resume a project that no longer exists.
 */
function reconcileContinuity(
  continuity: StoredProjectContinuity | null,
  sessions: DeepWorkSession[],
): StoredProjectContinuity | null {
  if (!continuity) return null;
  const stillExists = sessions.some(
    (s) => s.setup.projectId === continuity.projectId,
  );
  return stillExists ? continuity : null;
}

const initialState: AppState = {
  booted: false,
  phase: "home",
  active: null,
  sessions: [],
  continuity: null,
  setupPrefill: null,
  lastCompletedId: null,
  setupDraft: null,
  closureDraft: null,
  setupSwift: false,
  storageStatus: {
    sessions: "absent",
    continuity: "absent",
    active: "absent",
    setupDraft: "absent",
    closureDraft: "absent",
  },
  pendingClosure: null,
  closurePersistenceError: null,
  deletionPersistenceError: null,
};

/** Apply a phase change only if the transition map allows it. */
function transition(state: AppState, to: SessionPhase): AppState {
  if (!canTransition(state.phase, to)) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`StillPoint: blocked invalid transition ${state.phase} → ${to}`);
    }
    return state;
  }
  return { ...state, phase: to };
}

function elapsedSeconds(active: ActiveSessionState, now: number): number {
  if (active.chamberEnteredAt === null) return 0;
  return Math.max(0, Math.round((now - active.chamberEnteredAt) / 1000));
}

function statusesFromSnapshot(snapshot: StorageSnapshot): StorageStatusMap {
  return {
    sessions: snapshot.sessions.status,
    continuity: snapshot.continuity.status,
    active: snapshot.active.status,
    setupDraft: snapshot.setupDraft.status,
    closureDraft: snapshot.closureDraft.status,
  };
}

function stableClosureId(active: ActiveSessionState): string {
  if (active.sessionId) return active.sessionId;
  const anchor = active.chamberEnteredAt ?? active.endedAt ?? 0;
  return `legacy-block:${encodeURIComponent(active.setup.projectId)}:${anchor}`;
}

function prepareClosure(
  active: ActiveSessionState,
  closure: ClosureInput,
  now: number,
): PendingClosure {
  const sessionId = stableClosureId(active);
  const session: DeepWorkSession = {
    id: sessionId,
    setup: active.setup,
    startedAt: active.chamberEnteredAt ?? now,
    endedAt: active.endedAt ?? now,
    actualMinutes: closure.actualMinutes,
    completionStatus: closure.completionStatus,
    outputProduced: closure.outputProduced,
    decisionsMade: closure.decisionsMade,
    whatRemainsOpen: closure.whatRemainsOpen,
    openLoops: openLoopsFromText(
      closure.whatRemainsOpen,
      (index) => `${sessionId}:open:${index}`,
    ),
    nextPhysicalAction: closure.nextPhysicalAction,
    storedWhere: closure.storedWhere,
    attentionQuality: closure.attentionQuality,
    energyAfter: closure.energyAfter,
    clarityAfter: closure.clarityAfter,
    distractions: active.distractions,
    blockingEvents: active.blockingEvents,
    ...(active.earlyExitReason
      ? { earlyExitReason: active.earlyExitReason }
      : {}),
  };
  return {
    session,
    continuity: {
      projectId: active.setup.projectId,
      projectName: active.setup.projectName,
      projectType: active.setup.projectType,
      priority: active.setup.priority,
      nextPhysicalAction: closure.nextPhysicalAction,
      updatedAt: now,
    },
  };
}

function closurePersistenceMessage(
  result: Exclude<StorageWriteResult, { ok: true }>,
): string {
  if (result.reason === "unsupported-future") {
    return "This block is still open because these records were written by a newer StillPoint. Reopen that version before sealing; the stored data was left untouched.";
  }
  if (result.reason === "deleted") {
    return "This block’s record was removed in another tab. Keep this tab open, reload the other tab, then try sealing again.";
  }
  return "This block is still open because the browser could not store it. Keep this tab open, make storage available or free a little space, then try again.";
}

function deletionPersistenceMessage(
  result: Exclude<StorageWriteResult, { ok: true }>,
): string {
  if (result.reason === "unsupported-future") {
    return "Nothing was deleted because these records were written by a newer StillPoint. Reopen that version to change them; the stored data was left untouched.";
  }
  return "Nothing was deleted because the browser could not store the change. Make storage available or free a little space, then try again.";
}

export type SessionAction = Action;

/** Exported for regression tests — the reducer is the domain of record. */
export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "BOOT": {
      const base: AppState = {
        ...state,
        booted: true,
        sessions: action.sessions,
        // Drop a parked project loaded from storage if no session backs it —
        // e.g. it was orphaned by an older build before continuity reconciled
        // on delete. Keeps Home from offering to resume a deleted project.
        continuity: reconcileContinuity(action.continuity, action.sessions),
        setupDraft: action.setupDraft,
        closureDraft: action.closureDraft,
        // A restored ceremony reopens on the path it was walking.
        setupSwift: action.setupDraft?.swift ?? false,
        storageStatus: action.storageStatus ?? state.storageStatus,
        pendingClosure: null,
        closurePersistenceError: null,
        deletionPersistenceError: null,
      };
      const active = action.active;
      if (!active) {
        // A refresh mid-Setup happens before any active session exists; the
        // draft alone says the user was in the ceremony. Return them to it.
        if (action.setupDraft) return { ...base, phase: "setup" };
        return base;
      }
      // Restore the in-flight session to the phase it was in. A chamber whose
      // timer expired while the tab was closed lands directly in Closure with
      // the full planned time recorded.
      if (active.phase === "chamber") {
        const total = active.plannedSeconds + active.extendedSeconds;
        if (elapsedSeconds(active, action.now) >= total) {
          return {
            ...base,
            phase: "closure",
            active: {
              ...active,
              phase: "closure",
              endedAt:
                (active.chamberEnteredAt ?? action.now) + total * 1000,
              actualSeconds: total,
              earlyExitReason: null,
            },
          };
        }
      }
      const phaseMap: Record<ActiveSessionState["phase"], SessionPhase> = {
        setup: "setup",
        review: "review",
        ritual: "ritual",
        chamber: "chamber",
        closure: "closure",
      };
      return {
        ...base,
        phase: phaseMap[active.phase],
        active,
        setupPrefill: active.phase === "setup" ? active.setup : null,
      };
    }

    case "SYNC_STORAGE": {
      const statuses = statusesFromSnapshot(action.snapshot);
      return {
        ...state,
        // A future writer owns that key. Keep the already rendered in-memory
        // view, mark it incompatible, and never translate it back to v4.
        sessions:
          action.snapshot.sessions.status === "unsupported-future"
            ? state.sessions
            : action.snapshot.sessions.value,
        continuity:
          action.snapshot.continuity.status === "unsupported-future"
            ? state.continuity
            : reconcileContinuity(
                action.snapshot.continuity.value,
                action.snapshot.sessions.status === "unsupported-future"
                  ? state.sessions
                  : action.snapshot.sessions.value,
              ),
        storageStatus: statuses,
      };
    }

    case "GO": {
      const next = transition(state, action.to);
      if (next === state) return state;
      // Leaving setup for home abandons the draft session entirely.
      if (state.phase === "setup" && action.to === "home") {
        return { ...next, active: null, setupPrefill: null, setupDraft: null };
      }
      return next;
    }

    case "START_SETUP": {
      const next = transition(state, "setup");
      if (next === state) return state;
      // A fresh ceremony never reads a recovered draft — only prefill.
      return {
        ...next,
        setupPrefill: action.prefill,
        active: null,
        setupDraft: null,
        setupSwift: action.swift ?? false,
      };
    }

    case "SUBMIT_SETUP": {
      const next = transition(state, "review");
      if (next === state) return state;
      const prior = state.active;
      const active: ActiveSessionState = {
        sessionId: prior?.sessionId ?? createId(),
        setup: action.setup,
        phase: "review",
        ritualStep: 0,
        chamberEnteredAt: null,
        plannedSeconds: Math.round(action.setup.plannedMinutes * 60),
        extendedSeconds: 0,
        endedAt: null,
        actualSeconds: null,
        earlyExitReason: null,
        microCommitment: null,
        // Preserve anything already set down — editing the setup must not
        // silently empty the vessel.
        sweep: prior?.sweep ?? [],
        // Once a block began as a return, its ritual stays short even if the
        // setup is edited along the way — the block's nature doesn't change.
        ...(action.swift || prior?.swiftReturn ? { swiftReturn: true } : {}),
        distractions: prior?.distractions ?? [],
        blockingEvents: prior?.blockingEvents ?? [],
      };
      return { ...next, active, setupPrefill: null, setupDraft: null };
    }

    case "EDIT_SETUP": {
      const next = transition(state, "setup");
      if (next === state || !state.active) return state;
      return {
        ...next,
        active: { ...state.active, phase: "setup" },
        setupPrefill: state.active.setup,
        // Editing is the full-control surface: every question is on the table.
        setupSwift: false,
      };
    }

    case "BEGIN_RITUAL": {
      const next = transition(state, "ritual");
      if (next === state || !state.active) return state;
      return {
        ...next,
        active: { ...state.active, phase: "ritual", ritualStep: 0 },
      };
    }

    case "SET_RITUAL_STEP": {
      if (!state.active || state.phase !== "ritual") return state;
      return {
        ...state,
        active: { ...state.active, ritualStep: action.step },
      };
    }

    case "SET_SWEEP": {
      if (!state.active || state.phase !== "ritual") return state;
      return {
        ...state,
        active: { ...state.active, sweep: action.items },
      };
    }

    case "RITUAL_BACK": {
      const next = transition(state, "review");
      if (next === state || !state.active) return state;
      return { ...next, active: { ...state.active, phase: "review" } };
    }

    case "ENTER_CHAMBER": {
      const next = transition(state, "chamber");
      if (next === state || !state.active) return state;
      return {
        ...next,
        active: {
          ...state.active,
          phase: "chamber",
          chamberEnteredAt: action.now,
        },
      };
    }

    case "CAPTURE_DISTRACTION": {
      if (!state.active || state.phase !== "chamber") return state;
      return {
        ...state,
        active: {
          ...state.active,
          distractions: [...state.active.distractions, action.log],
        },
      };
    }

    case "RECORD_BLOCKING": {
      if (!state.active || state.phase !== "chamber") return state;
      const setup =
        action.event.resolution === "redefined-action" &&
        action.event.newNextAction
          ? {
              ...state.active.setup,
              nextPhysicalAction: action.event.newNextAction,
            }
          : state.active.setup;
      return {
        ...state,
        active: {
          ...state.active,
          setup,
          blockingEvents: [...state.active.blockingEvents, action.event],
        },
      };
    }

    case "END_CHAMBER": {
      const next = transition(state, "closure");
      if (next === state || !state.active) return state;
      if (state.active.phase !== "chamber") return state;
      const total =
        state.active.plannedSeconds + state.active.extendedSeconds;
      const actual = action.expired
        ? total
        : Math.min(elapsedSeconds(state.active, action.now), total);
      return {
        ...next,
        active: {
          ...state.active,
          phase: "closure",
          endedAt: action.now,
          actualSeconds: actual,
          earlyExitReason: action.expired ? null : action.reason,
        },
      };
    }

    case "CONTINUE_THREE_MINUTES": {
      // The truthful recovery: three more minutes means exactly 180 more
      // seconds on the clock. Elapsed time is untouched (the countdown
      // derives from chamberEnteredAt), and the decision id makes the
      // operation idempotent — re-dispatching the same decision changes
      // nothing, while a later, distinct decision may extend again.
      if (!state.active || state.phase !== "chamber") return state;
      // A block that has already run out cannot be extended — the completion
      // sequence is underway, and extending now would record unworked time.
      const total = state.active.plannedSeconds + state.active.extendedSeconds;
      if (elapsedSeconds(state.active, action.now) >= total) return state;
      const applied = state.active.recoveryExtensions ?? [];
      if (applied.includes(action.decisionId)) return state;
      return {
        ...state,
        active: {
          ...state.active,
          extendedSeconds: state.active.extendedSeconds + 180,
          recoveryExtensions: [...applied, action.decisionId],
          microCommitment:
            action.smallestAction !== null && action.smallestAction !== ""
              ? action.smallestAction
              : state.active.microCommitment,
        },
      };
    }

    case "SUBMIT_CLOSURE": {
      if (state.phase !== "closure" || !state.active || state.pendingClosure) {
        return state;
      }
      const pendingClosure = prepareClosure(
        state.active,
        action.closure,
        action.now,
      );
      return {
        ...state,
        active: { ...state.active, sessionId: pendingClosure.session.id },
        pendingClosure,
        closurePersistenceError: null,
      };
    }

    case "CLOSURE_COMMIT_SUCCEEDED": {
      if (
        state.phase !== "closure" ||
        state.pendingClosure?.session.id !== action.sessionId
      ) {
        return state;
      }
      const next = transition(state, "complete");
      if (next === state) return state;
      return {
        ...next,
        active: null,
        sessions: action.sessions,
        continuity: state.pendingClosure.continuity,
        lastCompletedId: action.sessionId,
        closureDraft: null,
        pendingClosure: null,
        closurePersistenceError: null,
      };
    }

    case "CLOSURE_COMMIT_FAILED": {
      if (state.pendingClosure?.session.id !== action.sessionId) return state;
      return {
        ...state,
        pendingClosure: null,
        closurePersistenceError: action.message,
      };
    }

    case "APPEND_CARRIED_THOUGHT": {
      const text = action.text.trim();
      if (text === "") return state;
      // A carried thought is an unresolved project matter. It joins both the
      // prose record (whatRemainsOpen) and the resolvable open loops, so the
      // Project Scroll shows and counts it like any other open matter.
      const entry = `Carried thought: ${text}`;
      return {
        ...state,
        sessions: state.sessions.map((s) =>
          s.id === action.sessionId
            ? {
                ...s,
                whatRemainsOpen: s.whatRemainsOpen
                  ? `${s.whatRemainsOpen}\n${entry}`
                  : entry,
                openLoops: [...s.openLoops, { id: createId(), text: entry }],
              }
            : s,
        ),
      };
    }

    case "APPOINT_RETURN": {
      // Set (or clear) the appointed hour of return on the parked project.
      // It lives inside continuity, so it reconciles and clears with it.
      if (!state.continuity) return state;
      if (action.at === null) {
        if (state.continuity.returnAt === undefined) return state;
        const rest = { ...state.continuity };
        delete rest.returnAt;
        return { ...state, continuity: rest };
      }
      return {
        ...state,
        continuity: { ...state.continuity, returnAt: action.at },
      };
    }

    case "DELETE_SESSION": {
      const sessions = state.sessions.filter((s) => s.id !== action.id);
      return {
        ...state,
        sessions,
        continuity: reconcileContinuity(state.continuity, sessions),
        deletionPersistenceError: null,
        lastCompletedId:
          state.lastCompletedId === action.id ? null : state.lastCompletedId,
      };
    }

    case "DELETE_PROJECT": {
      const removed = new Set(
        state.sessions
          .filter((s) => s.setup.projectId === action.projectId)
          .map((s) => s.id),
      );
      const sessions = state.sessions.filter((s) => !removed.has(s.id));
      return {
        ...state,
        sessions,
        continuity: reconcileContinuity(state.continuity, sessions),
        deletionPersistenceError: null,
        lastCompletedId:
          state.lastCompletedId && removed.has(state.lastCompletedId)
            ? null
            : state.lastCompletedId,
      };
    }

    case "DELETE_PERSISTENCE_FAILED":
      return { ...state, deletionPersistenceError: action.message };

    case "EDIT_PROJECT": {
      const { projectType, priority } = action.edits;
      const newName = action.edits.projectName.trim();
      const sessions = state.sessions.map((s) =>
        s.setup.projectId === action.projectId
          ? {
              ...s,
              setup: {
                ...s.setup,
                projectName: newName,
                projectType,
                priority,
              },
            }
          : s,
      );
      const continuity =
        state.continuity && state.continuity.projectId === action.projectId
          ? {
              ...state.continuity,
              projectName: newName,
              projectType,
              priority,
            }
          : state.continuity;
      return { ...state, sessions, continuity };
    }

    case "SET_OPEN_LOOP_RESOLVED": {
      let changed = false;
      const sessions = state.sessions.map((session) => {
        if (session.id !== action.sessionId) return session;
        const openLoops = session.openLoops.map((loop) => {
          if (loop.id !== action.loopId) return loop;
          const isResolved = loop.resolvedAt !== undefined;
          if (isResolved === action.resolved) return loop;
          changed = true;
          if (action.resolved) return { ...loop, resolvedAt: action.now };
          const reopened = { ...loop };
          delete reopened.resolvedAt;
          return reopened;
        });
        return changed ? { ...session, openLoops } : session;
      });
      return changed ? { ...state, sessions } : state;
    }

    case "PROMOTE_OPEN_LOOP": {
      const session = state.sessions.find((s) => s.id === action.sessionId);
      const loop = session?.openLoops.find((item) => item.id === action.loopId);
      if (!session || !loop || loop.resolvedAt !== undefined) return state;
      const sameProject = state.continuity?.projectId === session.setup.projectId;
      return {
        ...state,
        continuity: {
          projectId: session.setup.projectId,
          projectName: session.setup.projectName,
          projectType: session.setup.projectType,
          priority: session.setup.priority,
          nextPhysicalAction: loop.text,
          updatedAt: action.now,
          ...(sameProject && state.continuity?.returnAt !== undefined
            ? { returnAt: state.continuity.returnAt }
            : {}),
        },
      };
    }

    case "CLEAR_SESSIONS": {
      return {
        ...state,
        sessions: [],
        continuity: null,
        lastCompletedId: null,
        deletionPersistenceError: null,
      };
    }

    case "GO_HOME": {
      // A deliberate escape hatch available from every screen. It bypasses the
      // transition map (like BOOT/restore) and discards any in-flight session —
      // the caller is responsible for confirming when work would be lost.
      // Discarding the session discards its ceremony drafts with it.
      return {
        ...state,
        phase: "home",
        active: null,
        setupPrefill: null,
        setupDraft: null,
        closureDraft: null,
        pendingClosure: null,
        closurePersistenceError: null,
      };
    }

    default:
      return state;
  }
}

export function useSessionMachine() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Boot: read persisted state once, after mount, so server and first client
  // render match (no hydration mismatch).
  useEffect(() => {
    const snapshot = loadStorageSnapshot();
    dispatch({
      type: "BOOT",
      sessions: snapshot.sessions.value,
      continuity: snapshot.continuity.value,
      active: snapshot.active.value,
      setupDraft: snapshot.setupDraft.value,
      closureDraft: snapshot.closureDraft.value,
      storageStatus: statusesFromSnapshot(snapshot),
      now: Date.now(),
    });
  }, []);

  // One baseline controls every ordinary persistence effect. BOOT only seeds
  // this baseline; it never translates filtered/default state back to disk.
  const persistedRef = useRef<{
    active: ActiveSessionState | null;
    sessions: DeepWorkSession[];
    continuity: StoredProjectContinuity | null;
  } | null>(null);
  useEffect(() => {
    if (!state.booted) return;
    const current = {
      active: state.active,
      sessions: state.sessions,
      continuity: state.continuity,
    };
    const previous = persistedRef.current;
    if (previous === null) {
      persistedRef.current = current;
      return;
    }

    if (previous.active !== current.active) {
      if (current.active) saveActiveSession(current.active);
      else clearActiveSession();
    }

    if (previous.sessions !== current.sessions) {
      // Deletions are persisted synchronously by the public delete helpers
      // before their reducer action can remove anything from the screen. This
      // ordinary effect only publishes upserts; array absence is never delete.
      saveSessions(current.sessions);
    }

    if (previous.continuity !== current.continuity) {
      // Must clear storage when continuity becomes null (e.g. its project was
      // deleted) — otherwise the stale parked project resurrects on reload.
      if (current.continuity) saveContinuity(current.continuity);
      else clearContinuity();
    }

    persistedRef.current = current;
  }, [state.booted, state.active, state.sessions, state.continuity]);

  // Other tabs publish only a signal; this tab rereads and validates the
  // durable records itself. A same-tab mutation already flows through state.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (
        event.key !== null &&
        event.key !== STORAGE_KEYS.sessions &&
        event.key !== STORAGE_KEYS.continuity &&
        !event.key.startsWith(SESSION_RECORD_PREFIX) &&
        !event.key.startsWith(SESSION_TOMBSTONE_BATCH_PREFIX) &&
        !event.key.startsWith(SESSION_TOMBSTONE_PREFIX)
      ) {
        return;
      }
      const action: Action = {
        type: "SYNC_STORAGE",
        snapshot: loadStorageSnapshot(),
      };
      const synced = reducer(stateRef.current, action);
      // Synchronization is a read, not a local mutation. Seed the ordinary
      // persistence baseline with the incoming references before rendering so
      // tabs cannot echo storage events back and forth indefinitely.
      persistedRef.current = {
        active: synced.active,
        sessions: synced.sessions,
        continuity: synced.continuity,
      };
      dispatch(action);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const submitClosure = useCallback((closure: ClosureInput, now: number) => {
    const current = stateRef.current;
    const submitAction: Action = { type: "SUBMIT_CLOSURE", closure, now };
    const prepared = reducer(current, submitAction);
    const pending = prepared.pendingClosure;
    if (prepared === current || pending === null) return;

    dispatch(submitAction);
    const result = commitClosure(pending);
    if (result.ok) {
      dispatch({
        type: "CLOSURE_COMMIT_SUCCEEDED",
        sessionId: pending.session.id,
        sessions: result.sessions,
      });
    } else {
      dispatch({
        type: "CLOSURE_COMMIT_FAILED",
        sessionId: pending.session.id,
        message: closurePersistenceMessage(result),
      });
    }
  }, []);

  const persistDeletion = useCallback((ids: string[]): boolean => {
    if (ids.length === 0) return true;
    const result = deleteSessions(ids);
    if (result.ok) return true;
    dispatch({
      type: "DELETE_PERSISTENCE_FAILED",
      message: deletionPersistenceMessage(result),
    });
    return false;
  }, []);

  const deleteSession = useCallback(
    (id: string): boolean => {
      if (!persistDeletion([id])) return false;
      dispatch({ type: "DELETE_SESSION", id });
      return true;
    },
    [persistDeletion],
  );

  const deleteProject = useCallback(
    (projectId: string): boolean => {
      const ids = stateRef.current.sessions
        .filter((session) => session.setup.projectId === projectId)
        .map((session) => session.id);
      if (!persistDeletion(ids)) return false;
      dispatch({ type: "DELETE_PROJECT", projectId });
      return true;
    },
    [persistDeletion],
  );

  const clearSessions = useCallback((): boolean => {
    const ids = stateRef.current.sessions.map((session) => session.id);
    if (!persistDeletion(ids)) return false;
    dispatch({ type: "CLEAR_SESSIONS" });
    return true;
  }, [persistDeletion]);

  return {
    state,
    dispatch,
    submitClosure,
    deleteSession,
    deleteProject,
    clearSessions,
  };
}

export type Dispatch = React.Dispatch<Action>;
