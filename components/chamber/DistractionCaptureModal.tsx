"use client";

import { useState } from "react";
import type { DistractionType } from "@/types";
import { DISTRACTION_TYPES } from "@/types";
import { validateDistractionDetail } from "@/lib/validation";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { RadioCardGroup } from "@/components/ui/RadioGroup";

interface DistractionCaptureModalProps {
  onSave: (type: DistractionType, description: string, obeyed: boolean) => void;
  onClose: () => void;
}

export default function DistractionCaptureModal({
  onSave,
  onClose,
}: DistractionCaptureModalProps) {
  const [type, setType] = useState<DistractionType | null>(null);
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);

  const save = (obeyed: boolean) => {
    if (!type) {
      setError("Name the kind of pull this was.");
      return;
    }
    const detail = validateDistractionDetail(type, description);
    if (!detail.ok) {
      setDescriptionError(detail.message!);
      return;
    }
    onSave(type, description.trim(), obeyed);
  };

  return (
    <Modal
      title="Capture the distraction"
      subtitle="Write it down so it can wait. It will still exist after the block."
      onClose={onClose}
    >
      <div className="flex flex-col gap-5">
        <RadioCardGroup
          legend="Type"
          name="distraction-type"
          options={DISTRACTION_TYPES.map((t) => ({ value: t, label: t }))}
          value={type}
          onChange={(v) => {
            setType(v);
            setError(null);
          }}
          error={error ?? undefined}
        />

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="distraction-description"
            className="font-sans text-sm font-medium text-ink"
          >
            What was it?
          </label>
          <textarea
            id="distraction-description"
            rows={2}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setDescriptionError(null);
            }}
            placeholder="Check whether the email arrived…"
            aria-invalid={descriptionError ? true : undefined}
            aria-describedby={
              descriptionError ? "distraction-description-error" : undefined
            }
            className="w-full resize-y rounded-md border border-line bg-paper px-3 py-2 text-base text-ink placeholder:text-stone"
          />
          {descriptionError && (
            <p
              id="distraction-description-error"
              className="font-sans text-sm text-clay"
              role="status"
            >
              {descriptionError}
            </p>
          )}
        </div>

        <div>
          <p className="font-sans text-sm font-medium text-ink">
            Did you obey it?
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Button onClick={() => save(false)} className="sm:flex-1">
              No — captured and returned
            </Button>
            <Button
              variant="secondary"
              onClick={() => save(true)}
              className="sm:flex-1"
            >
              Yes — followed it
            </Button>
          </div>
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
