import type { SessionPhase } from "@/types";

/**
 * The only legal phase transitions in the work cycle. The reducer refuses any
 * transition not listed here, which makes invalid states unrepresentable via
 * the UI (e.g. jumping from the chamber straight to Block Complete).
 *
 * Restoring a persisted in-flight session after a refresh is handled by a
 * dedicated RESTORE action at boot and intentionally bypasses this map.
 */
export const PHASE_TRANSITIONS: Record<SessionPhase, readonly SessionPhase[]> =
  {
    home: ["setup", "history", "projects", "daily-closure"],
    setup: ["review", "home"],
    review: ["setup", "ritual"],
    ritual: ["review", "chamber"],
    chamber: ["closure"],
    closure: ["complete"],
    complete: ["continue-reset", "transition", "history", "daily-closure"],
    "continue-reset": ["setup"],
    transition: ["setup", "home"],
    history: ["home", "setup", "projects"],
    projects: ["home", "history", "setup"],
    "daily-closure": ["home"],
  };

export function canTransition(from: SessionPhase, to: SessionPhase): boolean {
  return PHASE_TRANSITIONS[from].includes(to);
}
