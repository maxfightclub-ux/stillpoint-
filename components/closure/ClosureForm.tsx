"use client";

/**
 * Closure as a ceremony — one question at a time. The loop is closed with
 * the same care it was opened.
 */

import { useState } from "react";
import type { ActiveSessionState, CompletionStatus } from "@/types";
import { COMPLETION_STATUSES } from "@/types";
import type { ClosureInput } from "@/hooks/useSessionMachine";
import {
  validateNextPhysicalAction,
  validateRequiredText,
} from "@/lib/validation";
import StepFlow, { type FlowStep } from "@/components/ui/StepFlow";
import { TextAreaField, TextField } from "@/components/ui/Field";
import { RadioCardGroup, ScaleInput } from "@/components/ui/RadioGroup";
import Mantra from "@/components/zen/Mantra";

interface ClosureFormProps {
  active: ActiveSessionState;
  onSubmit: (closure: ClosureInput) => void;
}

interface FieldError {
  message: string;
  hint?: string;
}

export default function ClosureForm({ active, onSubmit }: ClosureFormProps) {
  const measuredMinutes = Math.max(
    1,
    Math.round((active.actualSeconds ?? 0) / 60),
  );

  const [step, setStep] = useState(0);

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
  const sweep = active.sweep ?? [];
  const [carried, setCarried] = useState<string[]>([]);

  const [outputError, setOutputError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [minutesError, setMinutesError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<FieldError | null>(null);

  const endNote = active.earlyExitReason
    ? `The block ended early — ${active.earlyExitReason.toLowerCase()}. Record it honestly; honest records protect the next block.`
    : "The timer ran its full course. Record the evidence.";

  const steps: FlowStep[] = [
    {
      key: "output",
      title: "What did you produce?",
      description: endNote,
      body: (
        <TextAreaField
          id="output-produced"
          label="Output produced"
          required
          value={outputProduced}
          onChange={(v) => {
            setOutputProduced(v);
            setOutputError(null);
          }}
          placeholder="412 rough words of the opening scene, saved in the manuscript."
          error={outputError ?? undefined}
        />
      ),
      validate: () => {
        const check = validateRequiredText(
          outputProduced,
          "Record what exists now that did not exist before — even if it is small.",
        );
        if (!check.ok) {
          setOutputError(check.message!);
          return false;
        }
        return true;
      },
    },
    {
      key: "status",
      title: "How did the block end, honestly?",
      body: (
        <RadioCardGroup
          legend="Completion status"
          name="completion-status"
          options={COMPLETION_STATUSES.map((s) => ({ value: s, label: s }))}
          value={completionStatus}
          onChange={(v) => {
            setCompletionStatus(v);
            setStatusError(null);
          }}
          error={statusError ?? undefined}
        />
      ),
      validate: () => {
        if (!completionStatus) {
          setStatusError("Choose the honest status.");
          return false;
        }
        return true;
      },
    },
    {
      key: "minutes",
      title: "How long did you truly sit?",
      description: `Measured: ${measuredMinutes} min. Correct it if needed.`,
      body: (
        <div className="mx-auto max-w-[12rem]">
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
              setMinutesError(null);
            }}
            aria-invalid={minutesError ? true : undefined}
            className="mt-1.5 w-full rounded-md border border-line bg-paper px-3 py-2 text-base text-ink"
          />
          {minutesError && (
            <p className="mt-1 font-sans text-sm text-clay">{minutesError}</p>
          )}
        </div>
      ),
      validate: () => {
        const minutes = Number(actualMinutes);
        if (
          actualMinutes.trim() === "" ||
          !Number.isFinite(minutes) ||
          !Number.isInteger(minutes) ||
          minutes < 1
        ) {
          setMinutesError("Whole minutes, at least 1.");
          return false;
        }
        return true;
      },
    },
    {
      key: "attention",
      title: "How was your attention?",
      body: (
        <div className="flex justify-center">
          <ScaleInput
            legend="Attention quality"
            name="attention-quality"
            value={attentionQuality}
            onChange={setAttentionQuality}
            lowLabel="Scattered"
            highLabel="Absorbed"
          />
        </div>
      ),
    },
    {
      key: "energy",
      title: "How is your energy now?",
      body: (
        <div className="flex justify-center">
          <ScaleInput
            legend="Energy after"
            name="energy-after"
            value={energyAfter}
            onChange={setEnergyAfter}
            lowLabel="Low"
            highLabel="High"
          />
        </div>
      ),
    },
    {
      key: "clarity",
      title: "How clear is the mind now?",
      body: (
        <div className="flex justify-center">
          <ScaleInput
            legend="Clarity after"
            name="clarity-after"
            value={clarityAfter}
            onChange={setClarityAfter}
            lowLabel="Foggy"
            highLabel="Clear"
          />
        </div>
      ),
    },
    // Only when the vessel holds something: return what was set down.
    ...(sweep.length > 0
      ? [
          {
            key: "vessel",
            title: "What you set down",
            description:
              "Before the block, you set these aside. Mark anything that still needs you — it will be carried into what remains open. The rest can dissolve.",
            body: (
              <ul className="flex flex-col gap-2">
                {sweep.map((item) => {
                  const checked = carried.includes(item);
                  return (
                    <li key={item}>
                      <label
                        className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-4 py-3 transition-colors duration-150 ${
                          checked
                            ? "border-jade/70 bg-jade/[0.08]"
                            : "border-line bg-paper hover:border-stone"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCarried(
                              checked
                                ? carried.filter((c) => c !== item)
                                : [...carried, item],
                            )
                          }
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={`mt-[0.4rem] size-2 shrink-0 rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-bronze ${
                            checked
                              ? "border-jade bg-jade"
                              : "border-stone bg-transparent"
                          }`}
                        />
                        <span className="font-sans text-sm text-ink">
                          {item}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            ),
          } satisfies FlowStep,
        ]
      : []),
    {
      key: "open",
      title: "What remains open?",
      description: "Set it down here so the mind can let it go.",
      body: (
        <TextAreaField
          id="what-remains-open"
          label="What remains open"
          rows={2}
          value={whatRemainsOpen}
          onChange={setWhatRemainsOpen}
          placeholder="The middle section still needs a counter-argument."
        />
      ),
    },
    {
      key: "next",
      title: "What is the next physical action?",
      description: "This is what future-you will pick up. Make it physical.",
      body: (
        <TextAreaField
          id="closure-next-action"
          label="Next physical action"
          required
          rows={2}
          value={nextPhysicalAction}
          onChange={(v) => {
            setNextPhysicalAction(v);
            setActionError(null);
          }}
          placeholder="Reread the last paragraph and mark the weakest sentence."
          error={actionError?.message}
          errorHint={actionError?.hint}
        />
      ),
      validate: () => {
        const check = validateNextPhysicalAction(nextPhysicalAction);
        if (!check.ok) {
          setActionError({ message: check.message!, hint: check.hint });
          return false;
        }
        return true;
      },
    },
    {
      key: "stored",
      title: "Where does the work rest?",
      description: "Optional — where the output is saved or stored.",
      body: (
        <TextField
          id="stored-where"
          label="Stored at"
          value={storedWhere}
          onChange={setStoredWhere}
          placeholder="Google Doc · local folder · notebook · legal folder · GitHub branch"
        />
      ),
    },
  ];

  return (
    <StepFlow
      kicker={`Closure — ${active.setup.projectName}`}
      steps={steps}
      step={step}
      onStepChange={setStep}
      completeLabel="Close This Block"
      onComplete={() =>
        onSubmit({
          outputProduced: outputProduced.trim(),
          completionStatus: completionStatus!,
          actualMinutes: Number(actualMinutes),
          attentionQuality,
          energyAfter,
          clarityAfter,
          whatRemainsOpen: [
            whatRemainsOpen.trim(),
            ...carried.map((item) => `Set down: ${item}`),
          ]
            .filter((line) => line !== "")
            .join("\n"),
          nextPhysicalAction: nextPhysicalAction.trim(),
          storedWhere: storedWhere.trim(),
        })
      }
      footer={<Mantra rotate className="mx-auto max-w-sm text-sm" />}
    />
  );
}
