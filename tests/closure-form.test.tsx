/**
 * Feature 5 — Closure ratings must begin unset, require an explicit answer,
 * and permit a distinct "Not measured" choice that is stored as null.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ClosureForm from "@/components/closure/ClosureForm";
import { makeClosureActive } from "./fixtures";

function renderForm() {
  const onSubmit = vi.fn();
  render(
    <ClosureForm active={makeClosureActive()} draft={null} onSubmit={onSubmit} />,
  );
  return { onSubmit };
}

const next = () => fireEvent.click(screen.getByRole("button", { name: "Continue" }));

function advanceToAttention() {
  fireEvent.change(screen.getByLabelText(/Output produced/), {
    target: { value: "412 rough words of the opening scene" },
  });
  next();
  fireEvent.click(screen.getByRole("radio", { name: "Complete" }));
  next();
  next(); // decision preserved — optional
  next(); // measured minutes are prefilled from the timer — confirmed as shown
}

describe("closure ratings", () => {
  it("starts the attention scale unset and refuses to advance unanswered", () => {
    renderForm();
    advanceToAttention();
    expect(screen.getByText("How was your attention?")).toBeTruthy();
    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios.some((r) => r.checked)).toBe(false);
    next();
    expect(screen.getByText("How was your attention?")).toBeTruthy();
  });

  it('stores "Not measured" as null, distinct from a neutral 3', () => {
    const { onSubmit } = renderForm();
    advanceToAttention();
    fireEvent.click(screen.getByRole("radio", { name: /4 of 5/ }));
    next();
    fireEvent.click(screen.getByRole("radio", { name: /Not measured/ }));
    next();
    fireEvent.click(screen.getByRole("radio", { name: /3 of 5/ }));
    next();
    next(); // what remains open — optional
    fireEvent.change(screen.getByLabelText(/Next physical action/), {
      target: { value: "Reread the last paragraph and mark one sentence" },
    });
    next();
    fireEvent.click(screen.getByRole("button", { name: "Close This Block" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const closure = onSubmit.mock.calls[0][0];
    expect(closure.attentionQuality).toBe(4);
    expect(closure.energyAfter).toBeNull();
    expect(closure.clarityAfter).toBe(3);
  });
});
