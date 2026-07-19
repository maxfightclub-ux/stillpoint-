/**
 * Project Scroll — the scroll shows only its own project's encounters,
 * newest first, omits absent fields rather than fabricating them, surfaces
 * the preserved next action, and lets open loops resolve or become the next
 * physical action without losing their history.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StoredProjectContinuity } from "@/types";
import { reducer } from "@/hooks/useSessionMachine";
import ProjectHistory from "@/components/projects/ProjectHistory";
import { makeAppState, makeSession, makeSetup } from "./fixtures";

beforeEach(() => {
  window.localStorage.clear();
});

const older = makeSession({
  id: "older",
  endedAt: new Date("2026-07-01T10:00:00").getTime(),
  setup: makeSetup({ projectId: "proj-a", projectName: "The Thesis" }),
  outputProduced: "Outlined chapter two",
  nextPhysicalAction: "Open the chapter-two outline",
  decisionsMade: "",
  openLoops: [],
});

const newer = makeSession({
  id: "newer",
  endedAt: new Date("2026-07-10T10:00:00").getTime(),
  setup: makeSetup({ projectId: "proj-a", projectName: "The Thesis" }),
  outputProduced: "Drafted chapter two",
  decisionsMade: "Cut the flashback",
  whatRemainsOpen: "Verify the 1911 citation\nAsk advisor about scope",
  openLoops: [
    { id: "loop-1", text: "Verify the 1911 citation" },
    { id: "loop-2", text: "Ask advisor about scope", resolvedAt: 5_000 },
  ],
  nextPhysicalAction: "Print chapter two",
});

const stranger = makeSession({
  id: "stranger",
  endedAt: new Date("2026-07-05T10:00:00").getTime(),
  setup: makeSetup({ projectId: "proj-b", projectName: "The Thesis" }),
  outputProduced: "A different thesis entirely",
  decisionsMade: "",
  openLoops: [],
});

const parked: StoredProjectContinuity = {
  projectId: "proj-a",
  projectName: "The Thesis",
  projectType: "Writing",
  priority: "Important",
  nextPhysicalAction: "Print chapter two",
  updatedAt: 6_000,
};

function renderScroll({
  continuity = parked,
  sessions = [older, stranger, newer],
}: {
  continuity?: StoredProjectContinuity | null;
  sessions?: (typeof older)[];
} = {}) {
  const handlers = {
    onBack: vi.fn(),
    onViewSessions: vi.fn(),
    onResumeProject: vi.fn(),
    onEditProject: vi.fn(),
    onDeleteProject: vi.fn(),
    onSetLoopResolved: vi.fn(),
    onPromoteLoop: vi.fn(),
  };
  render(
    <ProjectHistory sessions={sessions} continuity={continuity} {...handlers} />,
  );
  return handlers;
}

/** Open the detail scroll for the project whose latest output matches. */
function openScroll(latestOutput: RegExp) {
  fireEvent.click(screen.getByText(latestOutput).closest("button")!);
}

describe("encounter selection", () => {
  it("shows only the selected project's encounters, newest first", () => {
    renderScroll();
    openScroll(/Print chapter two/);

    // Both proj-a encounters, in newest-first order; proj-b excluded.
    const encounters = screen.getAllByRole("listitem");
    expect(screen.getAllByText("Drafted chapter two").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Outlined chapter two/).length).toBeGreaterThan(0);
    expect(screen.queryByText("A different thesis entirely")).toBeNull();
    const text = encounters.map((li) => li.textContent ?? "").join("|");
    expect(text.indexOf("Drafted chapter two")).toBeLessThan(
      text.indexOf("Outlined chapter two"),
    );
    expect(screen.getByText("Newest first")).toBeTruthy();
  });

  it("keeps two same-name projects as separate scrolls", () => {
    renderScroll();
    const names = screen.getAllByText("The Thesis");
    expect(names.length).toBe(2);
  });

  it("omits absent optional fields instead of fabricating them", () => {
    renderScroll({ sessions: [older], continuity: null });
    openScroll(/Open the chapter-two outline/);
    // The old encounter has no decision and no open loops — no empty labels.
    expect(screen.queryByText("Decision preserved")).toBeNull();
    expect(screen.queryByText("Open loops")).toBeNull();
    // It still renders its preserved wording.
    expect(screen.getByText("Intended result")).toBeTruthy();
    expect(screen.getAllByText("Outlined chapter two").length).toBeGreaterThan(0);
  });
});

describe("scroll header", () => {
  it("surfaces the preserved next action, latest date, and unresolved count", () => {
    renderScroll();
    openScroll(/Print chapter two/);
    expect(screen.getByText("Preserved next action")).toBeTruthy();
    expect(screen.getAllByText(/Print chapter two/).length).toBeGreaterThan(0);
    // One of the newer encounter's two loops is already resolved.
    expect(screen.getByText("1 unresolved open loop")).toBeTruthy();
    expect(screen.getByText(/Last encounter/).textContent).toContain("July 10");
    expect(screen.getByRole("button", { name: "Resume Project" })).toBeTruthy();
  });

  it("resumes with the project's newest session", () => {
    const handlers = renderScroll();
    openScroll(/Print chapter two/);
    fireEvent.click(screen.getByRole("button", { name: "Resume Project" }));
    expect(handlers.onResumeProject).toHaveBeenCalledTimes(1);
    expect(handlers.onResumeProject.mock.calls[0][0].id).toBe("newer");
  });
});

describe("open loops in the scroll", () => {
  it("shows unresolved and resolved loops with their original text", () => {
    renderScroll();
    openScroll(/Print chapter two/);
    expect(screen.getByText("Verify the 1911 citation")).toBeTruthy();
    expect(screen.getByText("Ask advisor about scope")).toBeTruthy();
    // The resolved loop can be reopened; the unresolved one resolved.
    expect(screen.getByRole("button", { name: /^Reopen/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Resolve/ })).toBeTruthy();
  });

  it("wires resolve and promote to the machine with stable ids", () => {
    const handlers = renderScroll();
    openScroll(/Print chapter two/);
    fireEvent.click(screen.getByRole("button", { name: /^Resolve/ }));
    expect(handlers.onSetLoopResolved).toHaveBeenCalledWith(
      "newer",
      "loop-1",
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "Make next action" }));
    expect(handlers.onPromoteLoop).toHaveBeenCalledWith("newer", "loop-1");
  });
});

describe("open-loop actions in the reducer", () => {
  const base = makeAppState({ sessions: [newer, older], continuity: parked });

  it("resolving preserves the text and removes it from the unresolved set", () => {
    const next = reducer(base, {
      type: "SET_OPEN_LOOP_RESOLVED",
      sessionId: "newer",
      loopId: "loop-1",
      resolved: true,
      now: 9_000,
    });
    const loops = next.sessions.find((s) => s.id === "newer")!.openLoops;
    expect(loops.find((l) => l.id === "loop-1")).toEqual({
      id: "loop-1",
      text: "Verify the 1911 citation",
      resolvedAt: 9_000,
    });
    expect(loops.filter((l) => l.resolvedAt === undefined)).toHaveLength(0);
  });

  it("reopening clears resolvedAt without touching the text", () => {
    const next = reducer(base, {
      type: "SET_OPEN_LOOP_RESOLVED",
      sessionId: "newer",
      loopId: "loop-2",
      resolved: false,
      now: 9_000,
    });
    const loop = next.sessions
      .find((s) => s.id === "newer")!
      .openLoops.find((l) => l.id === "loop-2")!;
    expect(loop.resolvedAt).toBeUndefined();
    expect(loop.text).toBe("Ask advisor about scope");
  });

  it("promotion makes the loop the current next action without deleting it", () => {
    const next = reducer(base, {
      type: "PROMOTE_OPEN_LOOP",
      sessionId: "newer",
      loopId: "loop-1",
      now: 9_000,
    });
    expect(next.continuity?.nextPhysicalAction).toBe("Verify the 1911 citation");
    expect(next.continuity?.projectId).toBe("proj-a");
    // The originating loop still stands in its encounter, unresolved.
    const loop = next.sessions
      .find((s) => s.id === "newer")!
      .openLoops.find((l) => l.id === "loop-1")!;
    expect(loop.resolvedAt).toBeUndefined();
    // The older encounter's own next action is untouched history.
    expect(next.sessions.find((s) => s.id === "older")!.nextPhysicalAction).toBe(
      "Open the chapter-two outline",
    );
  });

  it("a carried thought joins the open loops as well as the prose record", () => {
    const next = reducer(base, {
      type: "APPEND_CARRIED_THOUGHT",
      sessionId: "older",
      text: "Ask about the appendix",
    });
    const session = next.sessions.find((s) => s.id === "older")!;
    expect(session.whatRemainsOpen).toContain(
      "Carried thought: Ask about the appendix",
    );
    const loop = session.openLoops.find(
      (l) => l.text === "Carried thought: Ask about the appendix",
    )!;
    expect(loop).toBeTruthy();
    expect(loop.id).toBeTruthy();
    expect(loop.resolvedAt).toBeUndefined();
  });

  it("promoting from a non-parked project deliberately repoints the single parked slot", () => {
    // The app holds exactly one parked project. Promoting a loop that belongs
    // to a different project re-parks that project — by design, not by
    // accident. The previous project's sessions are untouched; only the
    // single continuity slot moves.
    const otherProject = makeSession({
      id: "other",
      endedAt: 7_000,
      setup: makeSetup({ projectId: "proj-z", projectName: "Zephyr" }),
      openLoops: [{ id: "loop-z", text: "Chart the west wind" }],
    });
    const state = makeAppState({
      sessions: [newer, otherProject],
      continuity: { ...parked, returnAt: 8_000 }, // proj-a is parked
    });
    const next = reducer(state, {
      type: "PROMOTE_OPEN_LOOP",
      sessionId: "other",
      loopId: "loop-z",
      now: 9_000,
    });
    expect(next.continuity?.projectId).toBe("proj-z");
    expect(next.continuity?.nextPhysicalAction).toBe("Chart the west wind");
    // A returnAt appointed for the previously parked project does not leak
    // onto the newly parked one.
    expect(next.continuity?.returnAt).toBeUndefined();
    // The formerly parked project's history is untouched.
    expect(next.sessions.find((s) => s.id === "newer")!.nextPhysicalAction).toBe(
      "Print chapter two",
    );
  });

  it("a resolved loop cannot be promoted", () => {
    const next = reducer(base, {
      type: "PROMOTE_OPEN_LOOP",
      sessionId: "newer",
      loopId: "loop-2",
      now: 9_000,
    });
    expect(next).toBe(base);
  });
});

describe("resume from the scroll", () => {
  it("Resume Project can begin a setup ceremony from the projects screen", () => {
    const state = makeAppState({
      phase: "projects",
      sessions: [newer],
      continuity: parked,
    });
    const next = reducer(state, {
      type: "START_SETUP",
      prefill: {
        projectId: "proj-a",
        projectName: "The Thesis",
        projectType: "Writing",
        priority: "Important",
        nextPhysicalAction: parked.nextPhysicalAction,
      },
    });
    expect(next.phase).toBe("setup");
    expect(next.setupPrefill?.projectId).toBe("proj-a");
    expect(next.setupPrefill?.nextPhysicalAction).toBe("Print chapter two");
  });
});

describe("historical next actions stay immutable", () => {
  it("a second closure updates continuity but not the older encounter", () => {
    const state = makeAppState({
      phase: "closure",
      sessions: [older],
      continuity: parked,
      active: {
        setup: makeSetup({ projectId: "proj-a", projectName: "The Thesis" }),
        phase: "closure",
        ritualStep: 0,
        chamberEnteredAt: 8_000_000,
        plannedSeconds: 25 * 60,
        extendedSeconds: 0,
        endedAt: 8_000_000 + 25 * 60 * 1000,
        actualSeconds: 25 * 60,
        earlyExitReason: null,
        microCommitment: null,
        sweep: [],
        distractions: [],
        blockingEvents: [],
      },
    });
    const pending = reducer(state, {
      type: "SUBMIT_CLOSURE",
      closure: {
        outputProduced: "Edited chapter two",
        decisionsMade: "",
        completionStatus: "Complete",
        actualMinutes: 25,
        attentionQuality: null,
        energyAfter: null,
        clarityAfter: null,
        whatRemainsOpen: "",
        nextPhysicalAction: "Send chapter two to advisor",
        storedWhere: "",
      },
      now: 9_000_000,
    });
    const sealed = pending.pendingClosure!;
    const next = reducer(pending, {
      type: "CLOSURE_COMMIT_SUCCEEDED",
      sessionId: sealed.session.id,
      sessions: [...state.sessions, sealed.session],
    });
    expect(next.sessions).toHaveLength(2);
    expect(next.continuity?.nextPhysicalAction).toBe(
      "Send chapter two to advisor",
    );
    expect(next.continuity?.projectId).toBe("proj-a");
    expect(next.sessions.find((s) => s.id === "older")!.nextPhysicalAction).toBe(
      "Open the chapter-two outline",
    );
  });
});
