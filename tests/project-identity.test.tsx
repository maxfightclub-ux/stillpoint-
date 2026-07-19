/**
 * Project Scroll — stable project identity. New projects mint unique ids,
 * resumed projects keep theirs, same-name projects stay separate, and the
 * v3 → v4 migration attaches conservative legacy ids without losing a
 * single old record.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  STORAGE_KEYS,
  loadContinuity,
  loadSessions,
  loadSetupDraft,
  saveContinuity,
} from "@/lib/storage";
import { legacyProjectId } from "@/lib/projects";
import { summarizeProjects } from "@/lib/heuristics";
import { reducer } from "@/hooks/useSessionMachine";
import SessionSetupForm from "@/components/session/SessionSetupForm";
import {
  makeAppState,
  makeClosureActive,
  makeSession,
  makeSetup,
} from "./fixtures";

const put = (key: string, version: number, data: unknown) =>
  window.localStorage.setItem(key, JSON.stringify({ version, data }));

beforeEach(() => {
  window.localStorage.clear();
});

/** A stored record as the v3 (pre-project-identity) schema wrote it. */
function v3Session(overrides: Record<string, unknown> = {}) {
  const session: Record<string, unknown> = {
    ...makeSession(),
    ...overrides,
  };
  const setup: Record<string, unknown> = {
    ...(session.setup as Record<string, unknown>),
  };
  delete setup.projectId;
  session.setup = setup;
  delete session.decisionsMade;
  delete session.openLoops;
  return session;
}

describe("v3 → v4 migration", () => {
  it("preserves every old session and derives its identity from the exact name", () => {
    put(STORAGE_KEYS.sessions, 3, [
      v3Session({ id: "a", whatRemainsOpen: "Check citations\nEmail advisor" }),
      v3Session({ id: "b", whatRemainsOpen: "" }),
    ]);

    const sessions = loadSessions();
    expect(sessions).toHaveLength(2);
    expect(sessions[0].setup.projectId).toBe(legacyProjectId("The Thesis"));
    // Missing closure fields fill with honest emptiness, never invented text.
    expect(sessions[0].decisionsMade).toBe("");
    expect(sessions[1].openLoops).toEqual([]);
    // Open loops derive line-by-line from the words the user actually wrote.
    expect(sessions[0].openLoops.map((l) => l.text)).toEqual([
      "Check citations",
      "Email advisor",
    ]);
    expect(sessions[0].openLoops.every((l) => l.resolvedAt === undefined)).toBe(
      true,
    );
  });

  it("groups legacy sessions by exact stored name only — no fuzzy merges", () => {
    expect(legacyProjectId("The Thesis")).toBe(legacyProjectId("The Thesis "));
    expect(legacyProjectId("The Thesis")).not.toBe(legacyProjectId("the thesis"));
    expect(legacyProjectId("A")).not.toBe(legacyProjectId("B"));
  });

  it("attaches the legacy id to parked continuity and keeps its return time", () => {
    const continuity: Record<string, unknown> = {
      projectName: "The Thesis",
      projectType: "Writing",
      priority: "Important",
      nextPhysicalAction: "Open the manuscript file",
      updatedAt: 1_000_000,
      returnAt: 2_000_000,
    };
    put(STORAGE_KEYS.continuity, 3, continuity);
    const loaded = loadContinuity();
    expect(loaded).not.toBeNull();
    expect(loaded!.projectId).toBe(legacyProjectId("The Thesis"));
    expect(loaded!.returnAt).toBe(2_000_000);
    expect(loaded!.nextPhysicalAction).toBe("Open the manuscript file");
  });

  it("attaches the legacy id to a mid-ceremony setup draft", () => {
    put(STORAGE_KEYS.setupDraft, 3, {
      step: 2,
      projectName: "The Thesis",
      projectType: "Writing",
      priority: null,
      durationChoice: null,
      customMinutes: "",
      doneLooksLike: "",
      nextPhysicalAction: "",
      expectedDistractions: [],
      halfBell: false,
      countermeasure: "",
      energyBefore: null,
      clarityBefore: null,
    });
    expect(loadSetupDraft()?.projectId).toBe(legacyProjectId("The Thesis"));
  });

  it("silently drops only a record whose open-loop data is malformed", () => {
    put(STORAGE_KEYS.sessions, 4, [
      makeSession({ id: "good" }),
      { ...makeSession({ id: "bad" }), openLoops: "not-a-list" },
    ]);
    const sessions = loadSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].id).toBe("good");
  });
});

describe("new project identity", () => {
  it("mints a distinct id for each new ceremony, even with the same name", () => {
    render(
      <SessionSetupForm
        prefill={null}
        draft={null}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Project name/), {
      target: { value: "The Thesis" },
    });
    const first = loadSetupDraft()?.projectId;
    cleanup();

    render(
      <SessionSetupForm
        prefill={null}
        draft={null}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Project name/), {
      target: { value: "The Thesis" },
    });
    const second = loadSetupDraft()?.projectId;

    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
  });

  it("keeps a resumed project's id instead of minting a new one", () => {
    render(
      <SessionSetupForm
        prefill={makeSetup({ projectId: "proj-kept" })}
        draft={null}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(loadSetupDraft()?.projectId).toBe("proj-kept");
  });
});

describe("identity through the machine", () => {
  it("closure carries the block's project id into parked continuity", () => {
    const state = makeAppState({
      phase: "closure",
      active: makeClosureActive({
        setup: makeSetup({ projectId: "proj-x", projectName: "Ronin" }),
      }),
    });
    const pending = reducer(state, {
      type: "SUBMIT_CLOSURE",
      closure: {
        outputProduced: "One scene",
        decisionsMade: "Keep the duel off-screen",
        completionStatus: "Complete",
        actualMinutes: 25,
        attentionQuality: 4,
        energyAfter: 3,
        clarityAfter: 3,
        whatRemainsOpen: "Name the second ronin",
        nextPhysicalAction: "Reread the final page",
        storedWhere: "",
      },
      now: 3_000_000,
    });
    const sealed = pending.pendingClosure!;
    const next = reducer(pending, {
      type: "CLOSURE_COMMIT_SUCCEEDED",
      sessionId: sealed.session.id,
      sessions: [sealed.session],
    });
    expect(next.sessions).toHaveLength(1);
    expect(next.sessions[0].setup.projectId).toBe("proj-x");
    expect(next.sessions[0].decisionsMade).toBe("Keep the duel off-screen");
    expect(next.sessions[0].openLoops.map((l) => l.text)).toEqual([
      "Name the second ronin",
    ]);
    expect(next.continuity?.projectId).toBe("proj-x");
    expect(next.continuity?.nextPhysicalAction).toBe("Reread the final page");
  });

  it("groups by project id, so same-name projects never merge", () => {
    const a1 = makeSession({
      id: "a1",
      endedAt: 1_000,
      setup: makeSetup({ projectId: "proj-a", projectName: "Twin" }),
    });
    const a2 = makeSession({
      id: "a2",
      endedAt: 3_000,
      setup: makeSetup({ projectId: "proj-a", projectName: "Twin" }),
    });
    const b1 = makeSession({
      id: "b1",
      endedAt: 2_000,
      setup: makeSetup({ projectId: "proj-b", projectName: "Twin" }),
    });
    const projects = summarizeProjects([a1, b1, a2]);
    expect(projects).toHaveLength(2);
    const projA = projects.find((p) => p.projectId === "proj-a")!;
    const projB = projects.find((p) => p.projectId === "proj-b")!;
    expect(projA.sessions.map((s) => s.id)).toEqual(["a2", "a1"]); // newest first
    expect(projB.sessions.map((s) => s.id)).toEqual(["b1"]);
  });

  it("renaming a project preserves its encounter thread", () => {
    const state = makeAppState({
      sessions: [
        makeSession({ id: "s1", setup: makeSetup({ projectId: "proj-a" }) }),
      ],
    });
    const next = reducer(state, {
      type: "EDIT_PROJECT",
      projectId: "proj-a",
      edits: {
        projectName: "The Thesis, Renamed",
        projectType: "Writing",
        priority: "Important",
      },
    });
    expect(next.sessions[0].setup.projectId).toBe("proj-a");
    expect(next.sessions[0].setup.projectName).toBe("The Thesis, Renamed");
    expect(summarizeProjects(next.sessions)).toHaveLength(1);
  });

  it("refresh retains the current next action through continuity storage", () => {
    saveContinuity({
      projectId: "proj-x",
      projectName: "Ronin",
      projectType: "Writing",
      priority: "Important",
      nextPhysicalAction: "Reread the final page",
      updatedAt: 3_000_000,
    });
    expect(loadContinuity()?.nextPhysicalAction).toBe("Reread the final page");
    expect(loadContinuity()?.projectId).toBe("proj-x");
  });
});
