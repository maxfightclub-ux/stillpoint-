/**
 * Feature 6 — a distraction captured as "Other" must carry meaningful text;
 * whitespace does not count. Named types may still be captured without detail.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DistractionCaptureModal from "@/components/chamber/DistractionCaptureModal";

function renderModal() {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(<DistractionCaptureModal onSave={onSave} onClose={onClose} />);
  return { onSave, onClose };
}

const save = () =>
  fireEvent.click(
    screen.getByRole("button", { name: "No — captured and returned" }),
  );

describe('capturing an "Other" distraction', () => {
  it("rejects an empty description", () => {
    const { onSave } = renderModal();
    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    save();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("rejects a whitespace-only description", () => {
    const { onSave } = renderModal();
    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(screen.getByLabelText(/What was it\?/), {
      target: { value: "   " },
    });
    save();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("accepts a real description, trimmed", () => {
    const { onSave } = renderModal();
    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(screen.getByLabelText(/What was it\?/), {
      target: { value: "  The dog started barking  " },
    });
    save();
    expect(onSave).toHaveBeenCalledWith(
      "Other",
      "The dog started barking",
      false,
    );
  });

  it("still allows a named type without detail", () => {
    const { onSave } = renderModal();
    fireEvent.click(screen.getByRole("radio", { name: "Phone" }));
    save();
    expect(onSave).toHaveBeenCalledWith("Phone", "", false);
  });
});
