"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { validateNextPhysicalAction } from "@/lib/validation";

interface BlockedModalProps {
  currentNextAction: string;
  onResolve: (
    description: string,
    resolution: "redefined-action" | "returned-to-work" | "moved-to-closure",
    newNextAction?: string,
  ) => void;
  onClose: () => void;
}

export default function BlockedModal({
  currentNextAction,
  onResolve,
  onClose,
}: BlockedModalProps) {
  const [description, setDescription] = useState("");
  const [redefining, setRedefining] = useState(false);
  const [newAction, setNewAction] = useState(currentNextAction);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{
    message: string;
    hint?: string;
  } | null>(null);

  const requireDescription = (): boolean => {
    if (description.trim() === "") {
      setError("Describe the block, even roughly.");
      return false;
    }
    return true;
  };

  return (
    <Modal
      title="What is preventing the next action?"
      subtitle="A block named is a block half-cleared."
      onClose={onClose}
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="blocked-description"
            className="font-sans text-sm font-medium text-ink"
          >
            Describe the block
          </label>
          <textarea
            id="blocked-description"
            rows={3}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setError(null);
            }}
            aria-invalid={error ? true : undefined}
            placeholder="I don't know which source to cite for the second section…"
            className="w-full resize-y rounded-md border border-line bg-paper px-3 py-2 text-base text-ink placeholder:text-stone"
          />
          {error && <p className="font-sans text-sm text-clay">{error}</p>}
        </div>

        {redefining && (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="redefined-action"
              className="font-sans text-sm font-medium text-ink"
            >
              New next physical action
            </label>
            <textarea
              id="redefined-action"
              rows={2}
              value={newAction}
              onChange={(e) => {
                setNewAction(e.target.value);
                setActionError(null);
              }}
              aria-invalid={actionError ? true : undefined}
              className="w-full resize-y rounded-md border border-line bg-paper px-3 py-2 text-base text-ink"
            />
            {actionError && (
              <div>
                <p className="font-sans text-sm text-clay">
                  {actionError.message}
                </p>
                {actionError.hint && (
                  <p className="text-sm italic text-ink-soft">
                    {actionError.hint}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {redefining ? (
            <Button
              onClick={() => {
                if (!requireDescription()) return;
                const check = validateNextPhysicalAction(newAction);
                if (!check.ok) {
                  setActionError({ message: check.message!, hint: check.hint });
                  return;
                }
                onResolve(description.trim(), "redefined-action", newAction.trim());
              }}
            >
              Save the new action and return to work
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={() => {
                if (!requireDescription()) return;
                setRedefining(true);
              }}
            >
              Redefine the next physical action
            </Button>
          )}

          <Button
            variant="secondary"
            onClick={() => {
              if (!requireDescription()) return;
              onResolve(description.trim(), "returned-to-work");
            }}
          >
            Return to work
          </Button>

          <Button
            variant="danger"
            onClick={() => {
              if (!requireDescription()) return;
              onResolve(description.trim(), "moved-to-closure");
            }}
          >
            Genuinely blocked — move to Closure
          </Button>
        </div>

        <div className="text-center">
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
}
