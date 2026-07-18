/**
 * The Return Path and the invitation — the app must shorten the road back
 * into preserved work without ever recording a value the user didn't give,
 * and must answer "what deserves attention now?" from the user's own
 * declared priorities, quietly, with no scores.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionSetup } from "@/types";
import { nextInvitation } from "@/lib/heuristics";
import { reducer } from "@/hooks/useSessionMachine";
import {
  STORAGE_KEYS,
  STORAGE_VERSION,
  loadActiveSession,
  loadSetupDraft,
  saveActiveSession,
} from "@/lib/storage";
import SessionSetupForm from "@/components/session/SessionSetupForm";
import PreparationRitual from "@/components/ritual/PreparationRitual";
import {
  makeAppState,
  makeChamberActive,
  makeSession,
  makeSetup,
} from "./fixtures";

beforeEach(() => {
  window.localStorage.clear();
});

/* ------------------------------------------------------------------ */
/* The invitation                                                      */
/* ------------------------------------------------------------------ */

const sacredSession = makeSession({
  id: "s-sacred",
  endedAt: 3_000_000,
  nextPhysicalAction: "Reopen the appellate outline",
  setup: makeSetup({
    projectId: "proj-appeal",
    projectName: "The Appeal",
    priority: "Sacred Priority",
  }),
});
const importantSession = makeSession({
  id: "s-important",
  endedAt: 2_000_000,
  setup: makeSetup({ projectId: "proj-thesis", priority: "Important" }),
});
const maintenanceSession = makeSession({
  id: "s-maint",
  endedAt: 4_000_000,
  setup: makeSetup({
    projectId: "proj-inbox",
    projectName: "The Inbox",
    priority: "Maintenance",
  }),
});

describe("nextInvitation", () => {
  it("offers nothing when there are no sessions", () => {
    expect(nextInvitation([], null)).toBeNull();
  });

  it("with nothing parked, offers the most sacred waiting work", () => {
    const invitation = nextInvitation(
      [maintenanceSession, importantSession, sacredSession],
      null,
    );
    expect(invitation?.projectId).toBe("proj-appeal");
    expect(invitation?.nextPhysicalAction).toBe("Reopen the appellate outline");
  });

  it("breaks priority ties toward the most recently touched project", () => {
    const olderSacred = makeSession({
      id: "s-old-sacred",
      endedAt: 1_000_000,
      setup: makeSetup({
        projectId: "proj-old",
        projectName: "The Older Vow",
        priority: "Sacred Priority",
      }),
    });
    const invitation = nextInvitation([olderSacred, sacredSession], null);
    expect(invitation?.projectId).toBe("proj-appeal");
  });

  it("with a parked project, only strictly more sacred work is named", () => {
    const parkedImportant = {
      projectId: "proj-thesis",
      priority: "Important" as const,
    };
    const invitation = nextInvitation(
      [maintenanceSession, importantSession, sacredSession],
      parkedImportant,
    );
    expect(invitation?.projectId).toBe("proj-appeal");
    // Equal or lesser work stays quiet.
    expect(
      nextInvitation([maintenanceSession, importantSession], parkedImportant),
    ).toBeNull();
  });

  it("never offers the parked project back to itself", () => {
    expect(
      nextInvitation([sacredSession], {
        projectId: "proj-appeal",
        priority: "Sacred Priority",
      }),
    ).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* The Return Path form                                                */
/* ------------------------------------------------------------------ */

const returnPrefill: Partial<SessionSetup> = {
  projectId: "proj-thesis",
  projectName: "The Thesis",
  projectType: "Writing",
  priority: "Important",
  nextPhysicalAction: "Open the manuscript file",
  expectedDistractions: ["Phone", "Fatigue"],
  countermeasure: "Phone in another room",
  halfBell: false,
};

function renderReturnForm(prefill: Partial<SessionSetup> = returnPrefill) {
  const onSubmit = vi.fn();
  render(
    <SessionSetupForm
      prefill={prefill}
      draft={null}
      swift
      onSubmit={onSubmit}
      onCancel={vi.fn()}
    />,
  );
  return { onSubmit };
}

const next = () =>
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

describe("the Return Path", () => {
  it("asks only what must be fresh: evidence, duration, readiness", () => {
    renderReturnForm();
    expect(screen.getByText("The Return")).toBeTruthy();
    expect(screen.getByText("1 of 4")).toBeTruthy();
    expect(screen.getByText("What will exist when you rise?")).toBeTruthy();
    // The preserved work stands in view.
    expect(screen.getByText(/First movement preserved/)).toBeTruthy();
    expect(screen.getByText("Open the manuscript file")).toBeTruthy();
  });

  it("carries the preserved answers into the submitted block, marked swift", () => {
    const { onSubmit } = renderReturnForm();
    fireEvent.change(screen.getByLabelText(/Done looks like/), {
      target: { value: "Draft 400 rough words of the opening scene" },
    });
    next();
    fireEvent.click(screen.getByRole("radio", { name: /45 min/ }));
    next();
    fireEvent.click(screen.getByRole("radio", { name: /Not measured/ }));
    next();
    fireEvent.click(screen.getByRole("radio", { name: /3 of 5/ }));
    fireEvent.click(screen.getByRole("button", { name: "Review the Block" }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const [setup, swift] = onSubmit.mock.calls[0];
    expect(swift).toBe(true);
    expect(setup.projectId).toBe("proj-thesis");
    expect(setup.priority).toBe("Important");
    expect(setup.nextPhysicalAction).toBe("Open the manuscript file");
    expect(setup.expectedDistractions).toEqual(["Phone", "Fatigue"]);
    expect(setup.countermeasure).toBe("Phone in another room");
    expect(setup.energyBefore).toBeNull();
    expect(setup.clarityBefore).toBe(3);
  });

  it("still requires an explicit readiness answer on the short path", () => {
    renderReturnForm();
    fireEvent.change(screen.getByLabelText(/Done looks like/), {
      target: { value: "Draft 400 rough words of the opening scene" },
    });
    next();
    fireEvent.click(screen.getByRole("radio", { name: /45 min/ }));
    next();
    next(); // unanswered energy must hold the step
    expect(screen.getByText("How is your energy?")).toBeTruthy();
    expect(
      screen.getByText("Choose a number — or mark it not measured."),
    ).toBeTruthy();
  });

  it("keeps the full ceremony one quiet step away", () => {
    renderReturnForm();
    fireEvent.click(
      screen.getByRole("button", { name: "Hold the full ceremony instead" }),
    );
    expect(screen.getByText("Session Setup")).toBeTruthy();
    expect(screen.getByText("1 of 10")).toBeTruthy();
    expect(screen.getByText("What is the work called?")).toBeTruthy();
    // The carried values are still present for editing.
    expect(
      (screen.getByLabelText(/Project name/) as HTMLInputElement).value,
    ).toBe("The Thesis");
  });

  it("falls back to the full ceremony when the prefill is incomplete", () => {
    renderReturnForm({ ...returnPrefill, expectedDistractions: [] });
    expect(screen.getByText("Session Setup")).toBeTruthy();
    expect(screen.getByText("What is the work called?")).toBeTruthy();
  });

  it("restores the Return Path from its draft after a refresh", () => {
    render(
      <SessionSetupForm
        prefill={null}
        draft={{
          projectId: "proj-thesis",
          swift: true,
          step: 1,
          projectName: "The Thesis",
          projectType: "Writing",
          priority: "Important",
          durationChoice: null,
          customMinutes: "",
          doneLooksLike: "Draft 400 rough words",
          nextPhysicalAction: "Open the manuscript file",
          expectedDistractions: ["Phone"],
          halfBell: false,
          countermeasure: "",
          energyBefore: null,
          clarityBefore: null,
        }}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByText("The Return")).toBeTruthy();
    expect(screen.getByText("2 of 4")).toBeTruthy();
    expect(screen.getByText("How long will you sit?")).toBeTruthy();
  });
});

/* ------------------------------------------------------------------ */
/* The abbreviated ritual                                              */
/* ------------------------------------------------------------------ */

describe("the abbreviated ritual", () => {
  const ritualProps = {
    setup: makeSetup(),
    step: 0,
    sweep: [],
    onSweepChange: vi.fn(),
    onStepChange: vi.fn(),
    onBackToReview: vi.fn(),
    onEnterChamber: vi.fn(),
  };

  it("holds only silence, the vessel, the breath, and the first action", () => {
    render(<PreparationRitual {...ritualProps} swift />);
    expect(screen.getByText("Silence the world")).toBeTruthy();
    expect(screen.getByText("1 of 4")).toBeTruthy();
  });

  it("keeps the full nine steps for a full-ceremony block", () => {
    render(<PreparationRitual {...ritualProps} />);
    expect(screen.getByText("Clear the surface")).toBeTruthy();
    expect(screen.getByText("1 of 9")).toBeTruthy();
  });
});

/* ------------------------------------------------------------------ */
/* Machine and persistence                                             */
/* ------------------------------------------------------------------ */

describe("the machine carries the Return Path", () => {
  it("marks a swift submission on the in-flight block", () => {
    const state = reducer(makeAppState({ phase: "setup" }), {
      type: "SUBMIT_SETUP",
      setup: makeSetup(),
      swift: true,
    });
    expect(state.active?.swiftReturn).toBe(true);
  });

  it("keeps the ritual short even after an edit round trip", () => {
    const submitted = reducer(makeAppState({ phase: "setup" }), {
      type: "SUBMIT_SETUP",
      setup: makeSetup(),
      swift: true,
    });
    const editing = reducer(submitted, { type: "EDIT_SETUP" });
    expect(editing.setupSwift).toBe(false); // editing opens every question
    const resubmitted = reducer(editing, {
      type: "SUBMIT_SETUP",
      setup: makeSetup(),
      swift: false,
    });
    expect(resubmitted.active?.swiftReturn).toBe(true);
  });

  it("leaves a full-ceremony block unmarked", () => {
    const state = reducer(makeAppState({ phase: "setup" }), {
      type: "SUBMIT_SETUP",
      setup: makeSetup(),
      swift: false,
    });
    expect(state.active?.swiftReturn).toBeUndefined();
  });

  it("reopens a restored ceremony on the path it was walking", () => {
    const state = reducer(makeAppState({ booted: false }), {
      type: "BOOT",
      sessions: [],
      continuity: null,
      active: null,
      setupDraft: {
        projectId: "proj-thesis",
        swift: true,
        step: 2,
        projectName: "The Thesis",
        projectType: "Writing",
        priority: "Important",
        durationChoice: "45",
        customMinutes: "",
        doneLooksLike: "Draft 400 rough words",
        nextPhysicalAction: "Open the manuscript file",
        expectedDistractions: ["Phone"],
        halfBell: false,
        countermeasure: "",
        energyBefore: null,
        clarityBefore: null,
      },
      closureDraft: null,
      now: 2_000_000,
    });
    expect(state.phase).toBe("setup");
    expect(state.setupSwift).toBe(true);
  });
});

describe("persistence of the Return Path", () => {
  it("round-trips an in-flight swift block", () => {
    const active = makeChamberActive({ swiftReturn: true });
    saveActiveSession(active);
    expect(loadActiveSession()).toEqual(active);
  });

  it("still accepts records written before the Return Path existed", () => {
    const active = makeChamberActive();
    delete (active as Partial<typeof active>).swiftReturn;
    window.localStorage.setItem(
      STORAGE_KEYS.active,
      JSON.stringify({ version: STORAGE_VERSION, data: active }),
    );
    expect(loadActiveSession()).toEqual(active);
  });

  it("rejects a draft whose swift flag is not a boolean", () => {
    window.localStorage.setItem(
      STORAGE_KEYS.setupDraft,
      JSON.stringify({
        version: STORAGE_VERSION,
        data: {
          projectId: "proj-thesis",
          swift: "yes",
          step: 0,
          projectName: "The Thesis",
          projectType: null,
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
        },
      }),
    );
    expect(loadSetupDraft()).toBeNull();
  });
});
