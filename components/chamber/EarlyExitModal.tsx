"use client";

import { useState } from "react";
import type { EarlyExitReason } from "@/types";
import { EARLY_EXIT_REASONS } from "@/types";
import { createId } from "@/lib/id";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { RadioCardGroup } from "@/components/ui/RadioGroup";

interface EarlyExitModalProps {
  onEnd: (reason: EarlyExitReason) => void;
  /**
   * Return to the chamber with three truthful extra minutes and an optional
   * micro-commitment. decisionId identifies this one offer, so a repeated
   * click can never apply the same extension twice.
   */
  onContinueThreeMinutes: (decisionId: string, smallestAction: string) => void;
  onClose: () => void;
}

export default function EarlyExitModal({
  onEnd,
  onContinueThreeMinutes,
  onClose,
}: EarlyExitModalProps) {
  const [reason, setReason] = useState<EarlyExitReason | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Non-null while the avoidance step is shown; its value names the one
  // recovery decision this step may apply.
  const [avoidanceDecision, setAvoidanceDecision] = useState<string | null>(
    null,
  );
  const [smallestAction, setSmallestAction] = useState("");

  if (avoidanceDecision !== null) {
    return (
      <Modal
        title="One small thing first"
        subtitle="Resistance shrinks when the task does. No judgment either way."
        onClose={onClose}
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="smallest-action"
              className="font-sans text-sm font-medium text-ink"
            >
              What is the smallest useful action you can complete in three
              minutes?
            </label>
            <textarea
              id="smallest-action"
              rows={2}
              value={smallestAction}
              onChange={(e) => setSmallestAction(e.target.value)}
              placeholder="Write one ugly sentence. Open the file and read the last paragraph."
              className="w-full resize-y rounded-md border border-line bg-paper px-3 py-2 text-base text-ink placeholder:text-stone"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Button
              onClick={() =>
                onContinueThreeMinutes(avoidanceDecision, smallestAction.trim())
              }
            >
              Continue for 3 minutes
            </Button>
            <Button
              variant="secondary"
              onClick={() => onEnd("Avoidance / resistance")}
            >
              End and record honestly
            </Button>
          </div>
          <div className="text-center">
            <Button variant="quiet" onClick={onClose}>
              Stay in the chamber
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Why are you leaving the chamber?" onClose={onClose}>
      <div className="flex flex-col gap-5">
        <RadioCardGroup
          legend="Reason"
          name="early-exit-reason"
          variant="cards"
          options={EARLY_EXIT_REASONS.map((r) => ({ value: r, label: r }))}
          value={reason}
          onChange={(v) => {
            setReason(v);
            setError(null);
          }}
          error={error ?? undefined}
        />
        <div className="flex flex-col gap-2">
          <Button
            onClick={() => {
              if (!reason) {
                setError("Choose the honest reason.");
                return;
              }
              if (reason === "Avoidance / resistance") {
                setAvoidanceDecision(createId());
                return;
              }
              onEnd(reason);
            }}
          >
            End the block
          </Button>
        </div>
        <div className="text-center">
          <Button variant="quiet" onClick={onClose}>
            Stay in the chamber
          </Button>
        </div>
      </div>
    </Modal>
  );
}
