/**
 * Features 2 & 3 — a refresh mid-ceremony restores the exact step and
 * values; completing or discarding a ceremony clears its draft so it can
 * never resurrect; a stale closure draft never attaches to a later session.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClosureDraft, SetupDraft } from "@/types";
import { STORAGE_KEYS, saveSetupDraft } from "@/lib/storage";
import { reducer } from "@/hooks/useSessionMachine";
import SessionSetupForm from "@/components/session/SessionSetupForm";
import ClosureForm from "@/components/closure/ClosureForm";
import { makeAppState, makeClosureActive } from "./fixtures";

beforeEach(() => {
  window.localStorage.clear();
});

const setupDraft: SetupDraft = {
  projectId: "proj-thesis",
  step: 4,
  projectName: "The Thesis",
  projectType: "Writing",
  priority: "Sacred Priority",
  durationChoice: "45",
  customMinutes: "",
  doneLooksLike: "Draft 400 rough words of the opening scene",
  nextPhysicalAction: "",
  expectedDistractions: ["Phone"],
  halfBell: true,
  countermeasure: "",
  energyBefore: null,
  clarityBefore: null,
};

const closureDraft: ClosureDraft = {
  sessionKey: 1_000_000,
  step: 4,
  outputProduced: "412 rough words of the opening scene",
  decisionsMade: "",
  completionStatus: "Partial",
  actualMinutes: "23",
  attentionQuality: null,
  energyAfter: null,
  clarityAfter: null,
  whatRemainsOpen: "",
  nextPhysicalAction: "",
  storedWhere: "",
  carried: [],
};

describe("boot routing", () => {
  const boot = (overrides: {
    setupDraft?: SetupDraft | null;
    closureDraft?: ClosureDraft | null;
  }) =>
    reducer(makeAppState({ booted: false }), {
      type: "BOOT",
      sessions: [],
      continuity: null,
      active: null,
      setupDraft: null,
      closureDraft: null,
      now: 2_000_000,
      ...overrides,
    });

  it("returns to Session Setup when only a setup draft exists", () => {
    const state = boot({ setupDraft });
    expect(state.phase).toBe("setup");
    expect(state.setupDraft).toEqual(setupDraft);
  });

  it("boots home when no draft and no active session exist", () => {
    expect(boot({}).phase).toBe("home");
  });

  it("nulls the recovered draft once the ceremony is left and restarted", () => {
    const booted = boot({ setupDraft });
    // Cancelling out of the restored ceremony abandons the draft…
    const home = reducer(booted, { type: "GO", to: "home" });
    expect(home.setupDraft).toBeNull();
    // …and a fresh ceremony starts clean.
    const fresh = reducer(home, { type: "START_SETUP", prefill: null });
    expect(fresh.setupDraft).toBeNull();
    expect(fresh.phase).toBe("setup");
  });

  it("drops both drafts when the user deliberately goes home", () => {
    const state = reducer(
      makeAppState({ phase: "setup", setupDraft, closureDraft }),
      { type: "GO_HOME" },
    );
    expect(state.setupDraft).toBeNull();
    expect(state.closureDraft).toBeNull();
  });
});

describe("setup draft restoration", () => {
  it("restores the exact step and entered values", () => {
    render(
      <SessionSetupForm
        prefill={null}
        draft={setupDraft}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    // Step 4 is "done looks like", holding the drafted words.
    expect(screen.getByText("What will exist when you rise?")).toBeTruthy();
    expect(
      (screen.getByLabelText(/Done looks like/) as HTMLTextAreaElement).value,
    ).toBe("Draft 400 rough words of the opening scene");
  });

  it("wins over a prefill when both are present", () => {
    render(
      <SessionSetupForm
        prefill={{ projectName: "Older prefill" }}
        draft={{ ...setupDraft, step: 0 }}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(
      (screen.getByLabelText(/Project name/) as HTMLInputElement).value,
    ).toBe("The Thesis");
  });

  it("saves the ceremony to storage as the user answers", () => {
    render(
      <SessionSetupForm
        prefill={null}
        draft={null}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Project name/), {
      target: { value: "The Bar Exam" },
    });
    const raw = window.localStorage.getItem(STORAGE_KEYS.setupDraft);
    expect(raw).toContain("The Bar Exam");
  });

  it("clears the draft on an explicit cancel", () => {
    const onCancel = vi.fn();
    render(
      <SessionSetupForm
        prefill={null}
        draft={null}
        onSubmit={vi.fn()}
        onCancel={onCancel}
      />,
    );
    expect(window.localStorage.getItem(STORAGE_KEYS.setupDraft)).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Return home" }));
    expect(onCancel).toHaveBeenCalled();
    expect(window.localStorage.getItem(STORAGE_KEYS.setupDraft)).toBeNull();
  });

  it("clears the draft on successful submission", () => {
    const onSubmit = vi.fn();
    render(
      <SessionSetupForm
        prefill={null}
        draft={{ ...setupDraft, step: 9, energyBefore: 3, clarityBefore: 4 }}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Review the Block" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(STORAGE_KEYS.setupDraft)).toBeNull();
  });
});

describe("closure draft restoration", () => {
  it("restores the exact step and values for its own session", () => {
    render(
      <ClosureForm
        active={makeClosureActive({ chamberEnteredAt: 1_000_000 })}
        draft={closureDraft}
        onSubmit={vi.fn()}
      />,
    );
    // Step 4 is the attention rating.
    expect(screen.getByText("How was your attention?")).toBeTruthy();
    // Its earlier answers survive: walk back to the corrected minutes.
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(
      (screen.getByLabelText(/Actual minutes worked/) as HTMLInputElement)
        .value,
    ).toBe("23");
  });

  it("ignores a stale draft from a different session", () => {
    render(
      <ClosureForm
        active={makeClosureActive({ chamberEnteredAt: 7_777_777 })}
        draft={closureDraft}
        onSubmit={vi.fn()}
      />,
    );
    // The ceremony starts at its first question with nothing carried over.
    expect(screen.getByText("What did you produce?")).toBeTruthy();
    expect(
      (screen.getByLabelText(/Output produced/) as HTMLTextAreaElement).value,
    ).toBe("");
  });

  it("keeps the draft until durable persistence confirms submission", () => {
    const onSubmit = vi.fn();
    render(
      <ClosureForm
        active={makeClosureActive({ chamberEnteredAt: 1_000_000 })}
        draft={{
          ...closureDraft,
          step: 9,
          attentionQuality: 4,
          energyAfter: 3,
          clarityAfter: "not-measured",
          nextPhysicalAction: "Reread the last paragraph and mark one sentence",
        }}
        onSubmit={onSubmit}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Close This Block" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(STORAGE_KEYS.closureDraft)).not.toBeNull();
  });
});

describe("closure submission waits for durable persistence", () => {
  it("keeps the recoverable closure active while a commit is pending", () => {
    const state = makeAppState({
      phase: "closure",
      active: makeClosureActive({ sessionId: "stable-block" }),
    });
    const closure = {
      outputProduced: "412 rough words",
      decisionsMade: "",
      completionStatus: "Complete" as const,
      actualMinutes: 25,
      attentionQuality: 4,
      energyAfter: null,
      clarityAfter: 3,
      whatRemainsOpen: "",
      nextPhysicalAction: "Reread the last paragraph",
      storedWhere: "",
    };
    const once = reducer(state, {
      type: "SUBMIT_CLOSURE",
      closure,
      now: 3_000_000,
    });
    expect(once.phase).toBe("closure");
    expect(once.active).toEqual(state.active);
    expect(once.sessions).toHaveLength(0);
    expect(once.closureDraft).toEqual(state.closureDraft);
    expect(once.pendingClosure?.session.id).toBeTruthy();

    // A rapid second submission reuses the same pending record.
    const twice = reducer(once, {
      type: "SUBMIT_CLOSURE",
      closure,
      now: 3_000_001,
    });
    expect(twice.pendingClosure).toEqual(once.pendingClosure);
  });
});

describe("a completed draft does not resurrect", () => {
  it("boots home after submission cleared the stored draft", () => {
    // Simulate the pre-submit world: draft exists in storage…
    saveSetupDraft(setupDraft);
    // …submission clears it (as the form does)…
    window.localStorage.removeItem(STORAGE_KEYS.setupDraft);
    // …so the next boot has nothing to restore.
    const state = reducer(makeAppState({ booted: false }), {
      type: "BOOT",
      sessions: [],
      continuity: null,
      active: null,
      setupDraft: null,
      closureDraft: null,
      now: 2_000_000,
    });
    expect(state.phase).toBe("home");
  });
});
