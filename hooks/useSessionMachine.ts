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

import { useEffect, useReducer, useRef } from "react";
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
  clearActiveSession,
  clearContinuity,
  loadActiveSession,
  loadClosureDraft,
  loadContinuity,
  loadSessions,
  loadSetupDraft,
  saveActiveSession,
  saveContinuity,
  saveSessions,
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
    }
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
  | { type: "APPEND_CARRIED_THOUGHT"; sessionId: string; text: string }
  | { type: "APPOINT_RETURN"; at: number | null }
  | { type: "DELETE_SESSION"; id: string }
  | { type: "DELETE_PROJECT"; projectId: string }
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
      const next = transition(state, "complete");
      if (next === state || !state.active) return state;
      const a = state.active;
      const session: DeepWorkSession = {
        id: createId(),
        setup: a.setup,
        startedAt: a.chamberEnteredAt ?? action.now,
        endedAt: a.endedAt ?? action.now,
        actualMinutes: action.closure.actualMinutes,
        completionStatus: action.closure.completionStatus,
        outputProduced: action.closure.outputProduced,
        decisionsMade: action.closure.decisionsMade,
        whatRemainsOpen: action.closure.whatRemainsOpen,
        openLoops: openLoopsFromText(action.closure.whatRemainsOpen, () =>
          createId(),
        ),
        nextPhysicalAction: action.closure.nextPhysicalAction,
        storedWhere: action.closure.storedWhere,
        attentionQuality: action.closure.attentionQuality,
        energyAfter: action.closure.energyAfter,
        clarityAfter: action.closure.clarityAfter,
        distractions: a.distractions,
        blockingEvents: a.blockingEvents,
        ...(a.earlyExitReason ? { earlyExitReason: a.earlyExitReason } : {}),
      };
      const continuity: StoredProjectContinuity = {
        projectId: a.setup.projectId,
        projectName: a.setup.projectName,
        projectType: a.setup.projectType,
        priority: a.setup.priority,
        nextPhysicalAction: action.closure.nextPhysicalAction,
        updatedAt: action.now,
      };
      return {
        ...next,
        active: null,
        sessions: [...state.sessions, session],
        continuity,
        lastCompletedId: session.id,
        closureDraft: null,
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
        lastCompletedId:
          state.lastCompletedId && removed.has(state.lastCompletedId)
            ? null
            : state.lastCompletedId,
      };
    }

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
      };
    }

    default:
      return state;
  }
}

export function useSessionMachine() {
  const [state, dispatch] = useReducer(reducer, initialState);

  // Boot: read persisted state once, after mount, so server and first client
  // render match (no hydration mismatch).
  useEffect(() => {
    dispatch({
      type: "BOOT",
      sessions: loadSessions(),
      continuity: loadContinuity(),
      active: loadActiveSession(),
      setupDraft: loadSetupDraft(),
      closureDraft: loadClosureDraft(),
      now: Date.now(),
    });
  }, []);

  // Persist on change, but never before boot has loaded the stored values.
  const bootedRef = useRef(false);
  useEffect(() => {
    if (!state.booted) return;
    if (!bootedRef.current) {
      bootedRef.current = true;
      return; // skip the write caused by BOOT itself
    }
    if (state.active) {
      saveActiveSession(state.active);
    } else {
      clearActiveSession();
    }
  }, [state.booted, state.active]);

  useEffect(() => {
    if (!state.booted || !bootedRef.current) return;
    saveSessions(state.sessions);
  }, [state.booted, state.sessions]);

  useEffect(() => {
    if (!state.booted || !bootedRef.current) return;
    // Must clear storage when continuity becomes null (e.g. its project was
    // deleted) — otherwise the stale parked project resurrects on reload.
    if (state.continuity) saveContinuity(state.continuity);
    else clearContinuity();
  }, [state.booted, state.continuity]);

  return { state, dispatch };
}

export type Dispatch = React.Dispatch<Action>;
