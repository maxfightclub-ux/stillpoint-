"use client";

/**
 * A persistent escape hatch to Home, present on every screen except Home
 * itself. On the screens of a committed block — review, ritual, chamber,
 * closure — leaving would discard work, so it confirms first. Everywhere else
 * it returns home immediately.
 */

import { useState } from "react";
import type { SessionPhase } from "@/types";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";

/** Phases where going home abandons an in-flight (unrecorded) block. */
const GUARDED_PHASES: ReadonlySet<SessionPhase> = new Set<SessionPhase>([
  "review",
  "ritual",
  "chamber",
  "closure",
]);

interface HomeButtonProps {
  phase: SessionPhase;
  onHome: () => void;
}

export default function HomeButton({ phase, onHome }: HomeButtonProps) {
  const [confirming, setConfirming] = useState(false);

  if (phase === "home") return null;

  const guarded = GUARDED_PHASES.has(phase);

  return (
    <>
      <button
        type="button"
        onClick={() => (guarded ? setConfirming(true) : onHome())}
        className="fixed left-4 top-4 z-40 rounded-md px-2 py-1 font-sans text-xs uppercase tracking-[0.2em] text-stone transition-colors duration-150 hover:text-ink"
      >
        ⌂ Home
      </button>

      {confirming && (
        <Modal
          title="Leave this block?"
          subtitle={
            phase === "closure"
              ? "This block has not been recorded yet. Leaving now discards it."
              : "Leaving now ends this block without recording it."
          }
          onClose={() => setConfirming(false)}
        >
          <div className="flex flex-col gap-2">
            <Button
              variant="danger"
              className="border-clay/60"
              onClick={() => {
                setConfirming(false);
                onHome();
              }}
            >
              Leave for Home
            </Button>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Stay
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
