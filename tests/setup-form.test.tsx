/**
 * Features 5 & 6 — Session Setup must not record values the user never
 * consciously chose, and the midpoint-bell control must only be offered for
 * blocks of thirty minutes or more.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SessionSetupForm from "@/components/session/SessionSetupForm";

function renderForm() {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(
    <SessionSetupForm
      prefill={null}
      draft={null}
      onSubmit={onSubmit}
      onCancel={onCancel}
    />,
  );
  return { onSubmit, onCancel };
}

const next = () => fireEvent.click(screen.getByRole("button", { name: "Continue" }));

function advanceToPriority() {
  fireEvent.change(screen.getByLabelText(/Project name/), {
    target: { value: "The Thesis" },
  });
  next();
  fireEvent.click(screen.getByRole("radio", { name: "Writing" }));
  next();
}

function advanceToDuration() {
  advanceToPriority();
  fireEvent.click(screen.getByRole("radio", { name: /^Important/ }));
  next();
}

function advanceToEnergy() {
  advanceToDuration();
  fireEvent.click(screen.getByRole("radio", { name: /45 min/ }));
  next();
  fireEvent.change(screen.getByLabelText(/Done looks like/), {
    target: { value: "Draft 400 rough words of the opening scene" },
  });
  next();
  fireEvent.change(screen.getByLabelText(/Next physical action/), {
    target: { value: "Open the manuscript file" },
  });
  next();
  fireEvent.click(screen.getByRole("checkbox", { name: "Phone" }));
  next();
  next(); // countermeasure is optional
}

describe("explicit selection — priority", () => {
  it("starts with no priority preselected", () => {
    renderForm();
    advanceToPriority();
    expect(screen.getByText("How sacred is this work?")).toBeTruthy();
    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios.some((r) => r.checked)).toBe(false);
  });

  it("refuses to advance until a priority is chosen", () => {
    renderForm();
    advanceToPriority();
    next();
    expect(screen.getByText("How sacred is this work?")).toBeTruthy();
    expect(screen.queryByText("How long will you sit?")).toBeNull();
  });
});

describe("explicit selection — duration", () => {
  it("starts with no duration preselected", () => {
    renderForm();
    advanceToDuration();
    expect(screen.getByText("How long will you sit?")).toBeTruthy();
    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios.some((r) => r.checked)).toBe(false);
  });

  it("refuses to advance until a duration is chosen", () => {
    renderForm();
    advanceToDuration();
    next();
    expect(screen.getByText("How long will you sit?")).toBeTruthy();
    expect(screen.queryByText("What will exist when you rise?")).toBeNull();
  });
});

describe("explicit selection — readiness ratings", () => {
  it("starts the energy scale unset and refuses to advance unanswered", () => {
    renderForm();
    advanceToEnergy();
    expect(screen.getByText("How is your energy?")).toBeTruthy();
    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios.some((r) => r.checked)).toBe(false);
    next();
    expect(screen.getByText("How is your energy?")).toBeTruthy();
  });

  it('offers "Not measured" as an explicit distinct choice', () => {
    renderForm();
    advanceToEnergy();
    fireEvent.click(screen.getByRole("radio", { name: /Not measured/ }));
    next();
    expect(screen.getByText("How clear is the mind?")).toBeTruthy();
  });
});

describe("midpoint bell eligibility", () => {
  it("offers the bell for a 45-minute block", () => {
    renderForm();
    advanceToDuration();
    fireEvent.click(screen.getByRole("radio", { name: /45 min/ }));
    expect(
      screen.getByRole("checkbox", { name: /Sound one soft bell/ }),
    ).toBeTruthy();
  });

  it("hides the bell for a 25-minute block", () => {
    renderForm();
    advanceToDuration();
    fireEvent.click(screen.getByRole("radio", { name: /25 min/ }));
    expect(
      screen.queryByRole("checkbox", { name: /Sound one soft bell/ }),
    ).toBeNull();
  });

  it("hides the bell before any duration is chosen", () => {
    renderForm();
    advanceToDuration();
    expect(
      screen.queryByRole("checkbox", { name: /Sound one soft bell/ }),
    ).toBeNull();
  });

  it("drops a bell choice invalidated by shortening the duration", () => {
    const { onSubmit } = renderForm();
    advanceToDuration();
    fireEvent.click(screen.getByRole("radio", { name: /45 min/ }));
    fireEvent.click(
      screen.getByRole("checkbox", { name: /Sound one soft bell/ }),
    );
    fireEvent.click(screen.getByRole("radio", { name: /25 min/ }));
    next();
    fireEvent.change(screen.getByLabelText(/Done looks like/), {
      target: { value: "Draft 400 rough words of the opening scene" },
    });
    next();
    fireEvent.change(screen.getByLabelText(/Next physical action/), {
      target: { value: "Open the manuscript file" },
    });
    next();
    fireEvent.click(screen.getByRole("checkbox", { name: "Phone" }));
    next();
    next(); // countermeasure
    fireEvent.click(screen.getByRole("radio", { name: /3 of 5/ }));
    next();
    fireEvent.click(screen.getByRole("radio", { name: /4 of 5/ }));
    fireEvent.click(screen.getByRole("button", { name: "Review the Block" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const setup = onSubmit.mock.calls[0][0];
    expect(setup.plannedMinutes).toBe(25);
    expect(setup.halfBell).toBe(false);
  });
});
