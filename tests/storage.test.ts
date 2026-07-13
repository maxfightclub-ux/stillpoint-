/**
 * Persistence hydration and migration. Every stored value is a versioned
 * envelope; older versions migrate forward, malformed data recovers to a
 * safe default, and nothing ever deletes wholesale.
 */

import { beforeEach, describe, expect, it } from "vitest";
import {
  STORAGE_KEYS,
  STORAGE_VERSION,
  loadActiveSession,
  loadClosureDraft,
  loadSessions,
  loadSetupDraft,
  loadSoundtrackPrefs,
  saveActiveSession,
  saveClosureDraft,
  saveSessions,
  saveSetupDraft,
  clearSetupDraft,
} from "@/lib/storage";
import type { ClosureDraft, SetupDraft } from "@/types";
import { makeChamberActive, makeSession, makeSetup } from "./fixtures";

const put = (key: string, version: number, data: unknown) =>
  window.localStorage.setItem(key, JSON.stringify({ version, data }));

beforeEach(() => {
  window.localStorage.clear();
});

describe("hydration round-trips", () => {
  it("restores an in-flight session exactly, including a recovery extension", () => {
    const active = makeChamberActive({
      extendedSeconds: 180,
      recoveryExtensions: ["decision-1"],
      microCommitment: "Write one ugly sentence",
    });
    saveActiveSession(active);
    expect(loadActiveSession()).toEqual(active);
  });

  it("restores sessions with null ('Not measured') ratings", () => {
    const session = makeSession({
      attentionQuality: null,
      energyAfter: null,
      setup: makeSetup({ energyBefore: null }),
    });
    saveSessions([session]);
    expect(loadSessions()).toEqual([session]);
  });

  it("still accepts an in-flight session written before recovery extensions existed", () => {
    const active = makeChamberActive();
    delete (active as Partial<typeof active>).recoveryExtensions;
    put(STORAGE_KEYS.active, STORAGE_VERSION, active);
    expect(loadActiveSession()).toEqual(active);
  });
});

describe("migration from older schemas", () => {
  it("migrates a v1 session's single expectedDistraction to the list form", () => {
    const v1Setup: Record<string, unknown> = {
      ...makeSetup(),
      energyBefore: 3,
      clarityBefore: 3,
    };
    delete v1Setup.expectedDistractions;
    v1Setup.expectedDistraction = "Phone";
    put(STORAGE_KEYS.sessions, 1, [{ ...makeSession(), setup: v1Setup }]);

    const sessions = loadSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].setup.expectedDistractions).toEqual(["Phone"]);
  });

  it("reads v2 data unchanged — v3 only widens the format", () => {
    put(STORAGE_KEYS.sessions, 2, [makeSession()]);
    expect(loadSessions()).toHaveLength(1);
  });

  it("keeps the legacy plain-boolean soundtrack preference readable", () => {
    put(STORAGE_KEYS.soundtrack, 2, false);
    expect(loadSoundtrackPrefs()).toEqual({
      enabled: false,
      scape: "brook",
      volume: 1,
    });
  });

  it("treats an unknown future version as absent, not a crash", () => {
    put(STORAGE_KEYS.sessions, 99, [makeSession()]);
    expect(loadSessions()).toEqual([]);
  });

  it("keeps well-formed records and drops only corrupted ones", () => {
    put(STORAGE_KEYS.sessions, STORAGE_VERSION, [
      makeSession(),
      { garbage: true },
    ]);
    expect(loadSessions()).toHaveLength(1);
  });
});

const setupDraft: SetupDraft = {
  projectId: "proj-thesis",
  step: 4,
  projectName: "The Thesis",
  projectType: "Writing",
  priority: "Important",
  durationChoice: "45",
  customMinutes: "",
  doneLooksLike: "Draft 400 rough words",
  nextPhysicalAction: "",
  expectedDistractions: ["Phone"],
  halfBell: false,
  countermeasure: "",
  energyBefore: null,
  clarityBefore: null,
};

const closureDraft: ClosureDraft = {
  sessionKey: 1_000_000,
  step: 3,
  outputProduced: "412 rough words",
  decisionsMade: "",
  completionStatus: "Complete",
  actualMinutes: "25",
  attentionQuality: 4,
  energyAfter: "not-measured",
  clarityAfter: null,
  whatRemainsOpen: "",
  nextPhysicalAction: "",
  storedWhere: "",
  carried: [],
};

describe("ceremony drafts", () => {
  it("round-trips a setup draft, including unanswered ratings", () => {
    saveSetupDraft(setupDraft);
    expect(loadSetupDraft()).toEqual(setupDraft);
  });

  it("round-trips a closure draft, including 'not-measured'", () => {
    saveClosureDraft(closureDraft);
    expect(loadClosureDraft()).toEqual(closureDraft);
  });

  it("clears a setup draft on demand", () => {
    saveSetupDraft(setupDraft);
    clearSetupDraft();
    expect(loadSetupDraft()).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEYS.setupDraft)).toBeNull();
  });

  it("recovers from a partially written draft by ignoring it", () => {
    const partial: Record<string, unknown> = { ...setupDraft };
    delete partial.clarityBefore;
    put(STORAGE_KEYS.setupDraft, STORAGE_VERSION, partial);
    expect(loadSetupDraft()).toBeNull();
  });

  it("recovers from malformed draft data by ignoring it", () => {
    put(STORAGE_KEYS.setupDraft, STORAGE_VERSION, { step: "four" });
    window.localStorage.setItem(STORAGE_KEYS.closureDraft, "{not json");
    expect(loadSetupDraft()).toBeNull();
    expect(loadClosureDraft()).toBeNull();
  });

  it("ignores a draft whose rating holds an invented value", () => {
    put(STORAGE_KEYS.closureDraft, STORAGE_VERSION, {
      ...closureDraft,
      attentionQuality: "excellent",
    });
    expect(loadClosureDraft()).toBeNull();
  });

  it("ignores a draft whose rating is outside the 1–5 scale", () => {
    put(STORAGE_KEYS.closureDraft, STORAGE_VERSION, {
      ...closureDraft,
      attentionQuality: 99,
    });
    expect(loadClosureDraft()).toBeNull();
    put(STORAGE_KEYS.setupDraft, STORAGE_VERSION, {
      ...setupDraft,
      energyBefore: 3.7,
    });
    expect(loadSetupDraft()).toBeNull();
  });

  it("ignores a draft whose step index is fractional or negative", () => {
    put(STORAGE_KEYS.setupDraft, STORAGE_VERSION, { ...setupDraft, step: 2.5 });
    expect(loadSetupDraft()).toBeNull();
    put(STORAGE_KEYS.closureDraft, STORAGE_VERSION, {
      ...closureDraft,
      step: -1,
    });
    expect(loadClosureDraft()).toBeNull();
  });
});
