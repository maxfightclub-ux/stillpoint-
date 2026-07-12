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
  CompletionStatus,
  DeepWorkSession,
  DistractionLog,
  EarlyExitReason,
  PriorityLevel,
  ProjectType,
  SessionPhase,
  SessionSetup,
  StoredProjectContinuity,
} from "@/types";
import { canTransition } from "@/lib/phases";
import { createId } from "@/lib/id";
import {
  clearActiveSession,
  clearContinuity,
  loadActiveSession,
  loadContinuity,
  loadSessions,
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
  completionStatus: CompletionStatus;
  actualMinutes: number;
  attentionQuality: number;
  energyAfter: number;
  clarityAfter: number;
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
}

type Action =
  | {
      type: "BOOT";
      sessions: DeepWorkSession[];
      continuity: StoredProjectContinuity | null;
      active: ActiveSessionState | null;
      now: number;
    }
  | { type: "GO"; to: SessionPhase }
  | { type: "START_SETUP"; prefill: Partial<SessionSetup> | null }
  | { type: "SUBMIT_SETUP"; setup: SessionSetup }
  | { type: "EDIT_SETUP" }
  | { type: "BEGIN_RITUAL" }
  | { type: "SET_RITUAL_STEP"; step: number }
  | { type: "SET_SWEEP"; items: string[] }
  | { type: "RITUAL_BACK" }
  | { type: "ENTER_CHAMBER"; now: number }
  | { type: "CAPTURE_DISTRACTION"; log: DistractionLog }
  | { type: "RECORD_BLOCKING"; event: BlockingEvent }
  | { type: "COMMIT_MICRO_ACTION"; text: string }
  | { type: "END_CHAMBER"; now: number; reason: EarlyExitReason | null; expired: boolean }
  | { type: "SUBMIT_CLOSURE"; closure: ClosureInput; now: number }
  | { type: "APPEND_CARRIED_THOUGHT"; sessionId: string; text: string }
  | { type: "DELETE_SESSION"; id: string }
  | { type: "DELETE_PROJECT"; projectName: string }
  | { type: "EDIT_PROJECT"; originalName: string; edits: ProjectEdits }
  | { type: "CLEAR_SESSIONS" }
  | { type: "GO_HOME" };

/** A project's identity key — the trimmed name, matching summarizeProjects. */
function projectKey(name: string): string {
  return name.trim();
}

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
  const key = projectKey(continuity.projectName);
  const stillExists = sessions.some(
    (s) => projectKey(s.setup.projectName) === key,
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

function reducer(state: AppState, action: Action): AppState {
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
      };
      const active = action.active;
      if (!active) return base;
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
        return { ...next, active: null, setupPrefill: null };
      }
      return next;
    }

    case "START_SETUP": {
      const next = transition(state, "setup");
      if (next === state) return state;
      return { ...next, setupPrefill: action.prefill, active: null };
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
        distractions: prior?.distractions ?? [],
        blockingEvents: prior?.blockingEvents ?? [],
      };
      return { ...next, active, setupPrefill: null };
    }

    case "EDIT_SETUP": {
      const next = transition(state, "setup");
      if (next === state || !state.active) return state;
      return {
        ...next,
        active: { ...state.active, phase: "setup" },
        setupPrefill: state.active.setup,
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

    case "COMMIT_MICRO_ACTION": {
      if (!state.active || state.phase !== "chamber") return state;
      return {
        ...state,
        active: { ...state.active, microCommitment: action.text },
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
        whatRemainsOpen: action.closure.whatRemainsOpen,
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
      };
    }

    case "APPEND_CARRIED_THOUGHT": {
      const text = action.text.trim();
      if (text === "") return state;
      return {
        ...state,
        sessions: state.sessions.map((s) =>
          s.id === action.sessionId
            ? {
                ...s,
                whatRemainsOpen: s.whatRemainsOpen
                  ? `${s.whatRemainsOpen}\nCarried thought: ${text}`
                  : `Carried thought: ${text}`,
              }
            : s,
        ),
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
      const key = projectKey(action.projectName);
      const removed = new Set(
        state.sessions
          .filter((s) => projectKey(s.setup.projectName) === key)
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
      const key = projectKey(action.originalName);
      const { projectType, priority } = action.edits;
      const newName = action.edits.projectName.trim();
      const sessions = state.sessions.map((s) =>
        projectKey(s.setup.projectName) === key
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
        state.continuity && projectKey(state.continuity.projectName) === key
          ? {
              ...state.continuity,
              projectName: newName,
              projectType,
              priority,
            }
          : state.continuity;
      return { ...state, sessions, continuity };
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
      return { ...state, phase: "home", active: null, setupPrefill: null };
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
