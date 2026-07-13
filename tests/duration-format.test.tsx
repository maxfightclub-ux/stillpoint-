/**
 * Feature 6 — singular/plural duration wording: "1 minute", never "1 minutes".
 */

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PreparationRitual from "@/components/ritual/PreparationRitual";
import { makeSetup } from "./fixtures";

function renderRestateStep(plannedMinutes: number) {
  render(
    <PreparationRitual
      setup={makeSetup({ plannedMinutes })}
      step={6} // "Restate the task"
      sweep={[]}
      onSweepChange={vi.fn()}
      onStepChange={vi.fn()}
      onBackToReview={vi.fn()}
      onEnterChamber={vi.fn()}
    />,
  );
}

describe("restating the task", () => {
  it('says "1 minute" for a one-minute block', () => {
    renderRestateStep(1);
    const line = screen.getByText(/For the next/).textContent ?? "";
    expect(line).toContain("1 minute,");
    expect(line).not.toContain("1 minutes");
  });

  it('says "45 minutes" for a 45-minute block', () => {
    renderRestateStep(45);
    const line = screen.getByText(/For the next/).textContent ?? "";
    expect(line).toContain("45 minutes");
  });
});
