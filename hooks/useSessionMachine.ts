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
  SessionPhase,
  SessionSetup,
  Settings,
  StoredProjectContinuity,
} from "@/types";
import { canTransition } from "@/lib/phases";
import { createId } from "@/lib/id";
import {
  clearActiveSession,
  loadActiveSession,
  loadContinuity,
  loadSessions,
  loadSettings,
  saveActiveSession,
  saveContinuity,
  saveSessions,
  saveSettings,
} from "@/lib/storage";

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
  settings: Settings;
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
      settings: Settings;
      now: number;
    }
  | { type: "GO"; to: SessionPhase }
  | { type: "START_SETUP"; prefill: Partial<SessionSetup> | null }
  | { type: "SUBMIT_SETUP"; setup: SessionSetup }
  | { type: "EDIT_SETUP" }
  | { type: "BEGIN_RITUAL" }
  | { type: "SET_RITUAL_STEP"; step: number }
  | { type: "RITUAL_BACK" }
  | { type: "ENTER_CHAMBER"; now: number }
  | { type: "CAPTURE_DISTRACTION"; log: DistractionLog }
  | { type: "RECORD_BLOCKING"; event: BlockingEvent }
  | { type: "COMMIT_MICRO_ACTION"; text: string }
  | { type: "END_CHAMBER"; now: number; reason: EarlyExitReason | null; expired: boolean }
  | { type: "SUBMIT_CLOSURE"; closure: ClosureInput; now: number }
  | { type: "APPEND_CARRIED_THOUGHT"; sessionId: string; text: string }
  | { type: "DELETE_SESSION"; id: string }
  | { type: "CLEAR_SESSIONS" }
  | { type: "SET_BELL"; enabled: boolean };

const initialState: AppState = {
  booted: false,
  phase: "home",
  active: null,
  sessions: [],
  continuity: null,
  settings: { bellEnabled: false },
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
        continuity: action.continuity,
        settings: action.settings,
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
      return {
        ...state,
        sessions: state.sessions.filter((s) => s.id !== action.id),
        lastCompletedId:
          state.lastCompletedId === action.id ? null : state.lastCompletedId,
      };
    }

    case "CLEAR_SESSIONS": {
      return { ...state, sessions: [], lastCompletedId: null };
    }

    case "SET_BELL": {
      return { ...state, settings: { bellEnabled: action.enabled } };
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
      settings: loadSettings(),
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
    if (state.continuity) saveContinuity(state.continuity);
  }, [state.booted, state.continuity]);

  useEffect(() => {
    if (!state.booted || !bootedRef.current) return;
    saveSettings(state.settings);
  }, [state.booted, state.settings]);

  return { state, dispatch };
}

export type Dispatch = React.Dispatch<Action>;
