/** Shared test fixtures: a well-formed setup, in-flight session, and record. */

import type {
  ActiveSessionState,
  DeepWorkSession,
  SessionSetup,
} from "@/types";
import type { AppState } from "@/hooks/useSessionMachine";

export function makeSetup(overrides: Partial<SessionSetup> = {}): SessionSetup {
  return {
    projectId: "proj-thesis",
    projectName: "The Thesis",
    projectType: "Writing",
    priority: "Important",
    plannedMinutes: 25,
    doneLooksLike: "Draft 400 rough words of the opening scene",
    nextPhysicalAction: "Open the manuscript file",
    expectedDistractions: ["Phone"],
    countermeasure: "Phone in another room",
    energyBefore: 3,
    clarityBefore: 3,
    halfBell: false,
    ...overrides,
  };
}

export function makeChamberActive(
  overrides: Partial<ActiveSessionState> = {},
): ActiveSessionState {
  return {
    setup: makeSetup(),
    phase: "chamber",
    ritualStep: 0,
    chamberEnteredAt: 1_000_000,
    plannedSeconds: 25 * 60,
    extendedSeconds: 0,
    endedAt: null,
    actualSeconds: null,
    earlyExitReason: null,
    microCommitment: null,
    sweep: [],
    distractions: [],
    blockingEvents: [],
    ...overrides,
  };
}

export function makeClosureActive(
  overrides: Partial<ActiveSessionState> = {},
): ActiveSessionState {
  return makeChamberActive({
    phase: "closure",
    endedAt: 1_000_000 + 25 * 60 * 1000,
    actualSeconds: 25 * 60,
    ...overrides,
  });
}

export function makeSession(
  overrides: Partial<DeepWorkSession> = {},
): DeepWorkSession {
  return {
    id: "session-1",
    setup: makeSetup(),
    startedAt: 1_000_000,
    endedAt: 1_000_000 + 25 * 60 * 1000,
    actualMinutes: 25,
    completionStatus: "Complete",
    outputProduced: "412 rough words of the opening scene",
    decisionsMade: "",
    whatRemainsOpen: "",
    openLoops: [],
    nextPhysicalAction: "Reread the last paragraph",
    storedWhere: "",
    attentionQuality: 4,
    energyAfter: 3,
    clarityAfter: 4,
    distractions: [],
    blockingEvents: [],
    ...overrides,
  };
}

export function makeAppState(overrides: Partial<AppState> = {}): AppState {
  return {
    booted: true,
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
    ...overrides,
  };
}
