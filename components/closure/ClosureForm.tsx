"use client";

import { useState } from "react";
import type { ActiveSessionState, CompletionStatus } from "@/types";
import { COMPLETION_STATUSES } from "@/types";
import type { ClosureInput } from "@/hooks/useSessionMachine";
import {
  validateNextPhysicalAction,
  validateRequiredText,
} from "@/lib/validation";
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";
import { TextAreaField, TextField } from "@/components/ui/Field";
import { RadioCardGroup, ScaleInput } from "@/components/ui/RadioGroup";

interface ClosureFormProps {
  active: ActiveSessionState;
  onSubmit: (closure: ClosureInput) => void;
}

export default function ClosureForm({ active, onSubmit }: ClosureFormProps) {
  const measuredMinutes = Math.max(
    1,
    Math.round((active.actualSeconds ?? 0) / 60),
  );

  const [outputProduced, setOutputProduced] = useState("");
  const [completionStatus, setCompletionStatus] =
    useState<CompletionStatus | null>(null);
  const [actualMinutes, setActualMinutes] = useState(String(measuredMinutes));
  const [attentionQuality, setAttentionQuality] = useState(3);
  const [energyAfter, setEnergyAfter] = useState(3);
  const [clarityAfter, setClarityAfter] = useState(3);
  const [whatRemainsOpen, setWhatRemainsOpen] = useState("");
  const [nextPhysicalAction, setNextPhysicalAction] = useState("");
  const [storedWhere, setStoredWhere] = useState("");

  const [errors, setErrors] = useState<{
    outputProduced?: string;
    completionStatus?: string;
    actualMinutes?: string;
    nextPhysicalAction?: { message: string; hint?: string };
  }>({});

  const handleSubmit = () => {
    const next: typeof errors = {};
    const outputCheck = validateRequiredText(
      outputProduced,
      "Record what exists now that did not exist before — even if it is small.",
    );
    if (!outputCheck.ok) next.outputProduced = outputCheck.message;
    if (!completionStatus)
      next.completionStatus = "How did the block end, honestly?";
    const minutes = Number(actualMinutes);
    if (
      actualMinutes.trim() === "" ||
      !Number.isFinite(minutes) ||
      !Number.isInteger(minutes) ||
      minutes < 1
    ) {
      next.actualMinutes = "Whole minutes, at least 1.";
    }
    const actionCheck = validateNextPhysicalAction(nextPhysicalAction);
    if (!actionCheck.ok)
      next.nextPhysicalAction = {
        message: actionCheck.message!,
        hint: actionCheck.hint,
      };

    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    onSubmit({
      outputProduced: outputProduced.trim(),
      completionStatus: completionStatus!,
      actualMinutes: minutes,
      attentionQuality,
      energyAfter,
      clarityAfter,
      whatRemainsOpen: whatRemainsOpen.trim(),
      nextPhysicalAction: nextPhysicalAction.trim(),
      storedWhere: storedWhere.trim(),
    });
  };

  return (
    <Screen>
      <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
        Closure
      </p>
      <h1 className="mt-3 font-serif text-2xl text-ink">
        Close the loop on {active.setup.projectName}.
      </h1>
      <p className="mt-2 text-ink-soft" role="status">
        {active.earlyExitReason
          ? `The block ended early — ${active.earlyExitReason.toLowerCase()}. Record it honestly; honest records protect the next block.`
          : "The timer ran its full course. Record the evidence."}
      </p>

      <form
        className="mt-10 flex flex-col gap-8"
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        noValidate
      >
        <TextAreaField
          id="output-produced"
          label="What did you produce?"
          required
          value={outputProduced}
          onChange={(v) => {
            setOutputProduced(v);
            if (errors.outputProduced)
              setErrors((e) => ({ ...e, outputProduced: undefined }));
          }}
          placeholder="412 rough words of the opening scene, saved in the manuscript."
          error={errors.outputProduced}
        />

        <RadioCardGroup
          legend="Completion status"
          name="completion-status"
          options={COMPLETION_STATUSES.map((s) => ({ value: s, label: s }))}
          value={completionStatus}
          onChange={(v) => {
            setCompletionStatus(v);
            setErrors((e) => ({ ...e, completionStatus: undefined }));
          }}
          error={errors.completionStatus}
        />

        <div className="max-w-[12rem]">
          <label
            htmlFor="actual-minutes"
            className="font-sans text-sm font-medium text-ink"
          >
            Actual minutes worked
          </label>
          <input
            id="actual-minutes"
            type="number"
            min={1}
            value={actualMinutes}
            onChange={(e) => {
              setActualMinutes(e.target.value);
              setErrors((err) => ({ ...err, actualMinutes: undefined }));
            }}
            aria-invalid={errors.actualMinutes ? true : undefined}
            aria-describedby="actual-minutes-note"
            className="mt-1.5 w-full rounded-md border border-line bg-paper px-3 py-2 text-base text-ink"
          />
          <p id="actual-minutes-note" className="mt-1 text-sm text-ink-soft">
            Measured: {measuredMinutes} min. Correct it if needed.
          </p>
          {errors.actualMinutes && (
            <p className="font-sans text-sm text-clay">{errors.actualMinutes}</p>
          )}
        </div>

        <div className="flex flex-col gap-6 sm:flex-row sm:flex-wrap sm:gap-x-12">
          <ScaleInput
            legend="Attention quality"
            name="attention-quality"
            value={attentionQuality}
            onChange={setAttentionQuality}
            lowLabel="Scattered"
            highLabel="Absorbed"
          />
          <ScaleInput
            legend="Energy after"
            name="energy-after"
            value={energyAfter}
            onChange={setEnergyAfter}
            lowLabel="Low"
            highLabel="High"
          />
          <ScaleInput
            legend="Clarity after"
            name="clarity-after"
            value={clarityAfter}
            onChange={setClarityAfter}
            lowLabel="Foggy"
            highLabel="Clear"
          />
        </div>

        <TextAreaField
          id="what-remains-open"
          label="What remains open?"
          rows={2}
          value={whatRemainsOpen}
          onChange={setWhatRemainsOpen}
          placeholder="The middle section still needs a counter-argument."
        />

        <TextAreaField
          id="closure-next-action"
          label="What is the next physical action for this project?"
          required
          rows={2}
          description="This is what future-you will pick up. Make it physical."
          value={nextPhysicalAction}
          onChange={(v) => {
            setNextPhysicalAction(v);
            if (errors.nextPhysicalAction)
              setErrors((e) => ({ ...e, nextPhysicalAction: undefined }));
          }}
          placeholder="Reread the last paragraph and mark the weakest sentence."
          error={errors.nextPhysicalAction?.message}
          errorHint={errors.nextPhysicalAction?.hint}
        />

        <TextField
          id="stored-where"
          label="Where is the work saved or stored?"
          value={storedWhere}
          onChange={setStoredWhere}
          placeholder="Google Doc · local folder · notebook · legal folder · GitHub branch"
        />

        <div className="mt-2 flex justify-end border-t border-line pt-6">
          <Button type="submit" className="px-7">
            Close This Block
          </Button>
        </div>
      </form>
    </Screen>
  );
}
