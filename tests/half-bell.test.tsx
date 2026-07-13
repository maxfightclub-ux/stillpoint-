/**
 * The half-bell — one soft strike as the block crosses its midpoint.
 * It must ring exactly once, never as a stale catch-up after a refresh
 * already past the midpoint, and never re-arm when a recovery extension
 * moves the midpoint later.
 */

import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WorkChamber from "@/components/chamber/WorkChamber";
import { playHalfBell } from "@/lib/bell";
import { makeChamberActive, makeSetup } from "./fixtures";

vi.mock("@/lib/bell", () => ({
  playBell: vi.fn(),
  playHalfBell: vi.fn(),
}));

const START = 1_700_000_000_000;

function renderChamber(activeOverrides = {}) {
  return render(
    <WorkChamber
      active={makeChamberActive({
        setup: makeSetup({ plannedMinutes: 30, halfBell: true }),
        chamberEnteredAt: START,
        plannedSeconds: 30 * 60,
        ...activeOverrides,
      })}
      onCaptureDistraction={vi.fn()}
      onRecordBlocking={vi.fn()}
      onContinueThreeMinutes={vi.fn()}
      onEnd={vi.fn()}
    />,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("half-bell", () => {
  it("rings exactly once as the block crosses its midpoint", () => {
    renderChamber();
    // Just before the midpoint: silence.
    act(() => vi.advanceTimersByTime(14 * 60 * 1000));
    expect(playHalfBell).not.toHaveBeenCalled();
    // Crossing the midpoint: one strike.
    act(() => vi.advanceTimersByTime(61 * 1000));
    expect(playHalfBell).toHaveBeenCalledTimes(1);
    // The rest of the block stays silent.
    act(() => vi.advanceTimersByTime(5 * 60 * 1000));
    expect(playHalfBell).toHaveBeenCalledTimes(1);
  });

  it("never fires a stale catch-up strike after a refresh past the midpoint", () => {
    // Simulate reopening the chamber 16 minutes into a 30-minute block: the
    // midpoint already passed while the tab was gone.
    vi.setSystemTime(START + 16 * 60 * 1000);
    renderChamber();
    act(() => vi.advanceTimersByTime(2 * 60 * 1000));
    expect(playHalfBell).not.toHaveBeenCalled();
  });

  it("is not re-armed when an extension moves the midpoint later", () => {
    const { rerender } = renderChamber();
    act(() => vi.advanceTimersByTime(15 * 60 * 1000 + 1000));
    expect(playHalfBell).toHaveBeenCalledTimes(1);
    // A recovery extension lengthens the block, shifting the midpoint past
    // the already-rung moment. The spent bell must stay spent.
    rerender(
      <WorkChamber
        active={makeChamberActive({
          setup: makeSetup({ plannedMinutes: 30, halfBell: true }),
          chamberEnteredAt: START,
          plannedSeconds: 30 * 60,
          extendedSeconds: 10 * 60,
        })}
        onCaptureDistraction={vi.fn()}
        onRecordBlocking={vi.fn()}
        onContinueThreeMinutes={vi.fn()}
        onEnd={vi.fn()}
      />,
    );
    act(() => vi.advanceTimersByTime(6 * 60 * 1000));
    expect(playHalfBell).toHaveBeenCalledTimes(1);
  });

  it("stays silent for a block below the thirty-minute threshold", () => {
    renderChamber({
      setup: makeSetup({ plannedMinutes: 20, halfBell: true }),
      plannedSeconds: 20 * 60,
    });
    act(() => vi.advanceTimersByTime(11 * 60 * 1000));
    expect(playHalfBell).not.toHaveBeenCalled();
  });
});
