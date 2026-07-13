/**
 * Feature 1 — "Continue for 3 Minutes" must truthfully extend the block by
 * exactly 180 seconds, be idempotent per recovery decision, survive refresh,
 * and flow into completion/history consistently.
 */

import { describe, expect, it } from "vitest";
import { reducer } from "@/hooks/useSessionMachine";
import { makeAppState, makeChamberActive } from "./fixtures";

const chamberState = () =>
  makeAppState({ phase: "chamber", active: makeChamberActive() });

describe("CONTINUE_THREE_MINUTES", () => {
  it("adds exactly 180 seconds to the running block", () => {
    const next = reducer(chamberState(), {
      type: "CONTINUE_THREE_MINUTES",
      now: 1_000_000 + 60_000,
      decisionId: "decision-1",
      smallestAction: "Write one ugly sentence",
    });
    expect(next.active?.extendedSeconds).toBe(180);
    expect(next.active?.microCommitment).toBe("Write one ugly sentence");
    // Elapsed time and phase are untouched — only the total grows.
    expect(next.active?.chamberEnteredAt).toBe(1_000_000);
    expect(next.active?.plannedSeconds).toBe(25 * 60);
    expect(next.phase).toBe("chamber");
  });

  it("ignores a duplicate dispatch of the same recovery decision", () => {
    const once = reducer(chamberState(), {
      type: "CONTINUE_THREE_MINUTES",
      now: 1_000_000 + 60_000,
      decisionId: "decision-1",
      smallestAction: "Write one ugly sentence",
    });
    const twice = reducer(once, {
      type: "CONTINUE_THREE_MINUTES",
      now: 1_000_000 + 60_000,
      decisionId: "decision-1",
      smallestAction: "Write one ugly sentence",
    });
    expect(twice.active?.extendedSeconds).toBe(180);
  });

  it("still allows a later, distinct recovery decision", () => {
    const first = reducer(chamberState(), {
      type: "CONTINUE_THREE_MINUTES",
      now: 1_000_000 + 60_000,
      decisionId: "decision-1",
      smallestAction: null,
    });
    const second = reducer(first, {
      type: "CONTINUE_THREE_MINUTES",
      now: 1_000_000 + 60_000,
      decisionId: "decision-2",
      smallestAction: null,
    });
    expect(second.active?.extendedSeconds).toBe(360);
  });

  it("keeps the existing micro-commitment when none is provided", () => {
    const state = makeAppState({
      phase: "chamber",
      active: makeChamberActive({ microCommitment: "Read one paragraph" }),
    });
    const next = reducer(state, {
      type: "CONTINUE_THREE_MINUTES",
      now: 1_000_000 + 60_000,
      decisionId: "decision-1",
      smallestAction: null,
    });
    expect(next.active?.microCommitment).toBe("Read one paragraph");
  });

  it("does nothing outside the chamber", () => {
    const state = makeAppState({ phase: "home", active: null });
    const next = reducer(state, {
      type: "CONTINUE_THREE_MINUTES",
      now: 1_000_000 + 60_000,
      decisionId: "decision-1",
      smallestAction: null,
    });
    expect(next).toBe(state);
  });

  it("refuses an extension dispatched at or after the moment of expiry", () => {
    // The completion sequence is underway; extending now would record
    // three minutes that were never worked.
    const next = reducer(chamberState(), {
      type: "CONTINUE_THREE_MINUTES",
      now: 1_000_000 + 25 * 60 * 1000,
      decisionId: "decision-1",
      smallestAction: null,
    });
    expect(next.active?.extendedSeconds).toBe(0);
    expect(next.active?.recoveryExtensions).toBeUndefined();
  });

  it("counts the extension in the completed total when the timer expires", () => {
    const extended = reducer(chamberState(), {
      type: "CONTINUE_THREE_MINUTES",
      now: 1_000_000 + 60_000,
      decisionId: "decision-1",
      smallestAction: null,
    });
    const done = reducer(extended, {
      type: "END_CHAMBER",
      now: 1_000_000 + (25 * 60 + 180) * 1000,
      reason: null,
      expired: true,
    });
    expect(done.active?.actualSeconds).toBe(25 * 60 + 180);
  });
});

describe("extension survives a refresh (BOOT)", () => {
  const bootWith = (nowOffsetSeconds: number) =>
    reducer(makeAppState({ booted: false, phase: "home" }), {
      type: "BOOT",
      sessions: [],
      continuity: null,
      active: makeChamberActive({ extendedSeconds: 180 }),
      setupDraft: null,
      closureDraft: null,
      now: 1_000_000 + nowOffsetSeconds * 1000,
    });

  it("stays in the chamber while inside the extended window", () => {
    // 25:40 elapsed: past the planned 25 minutes, inside the +3 extension.
    const state = bootWith(25 * 60 + 40);
    expect(state.phase).toBe("chamber");
    expect(state.active?.extendedSeconds).toBe(180);
  });

  it("lands in closure with the full extended total once it has run out", () => {
    const state = bootWith(25 * 60 + 180 + 5);
    expect(state.phase).toBe("closure");
    expect(state.active?.actualSeconds).toBe(25 * 60 + 180);
  });
});
