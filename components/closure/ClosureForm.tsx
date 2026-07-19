"use client";

/**
 * Closure as a ceremony — one question at a time. The loop is closed with
 * the same care it was opened. Ratings begin unanswered: a record is an
 * answer, never an assumption, and "Not measured" is always an honest option.
 *
 * Every answer (and the current step) is persisted as a draft keyed to this
 * block's chamber-entry timestamp, so a refresh mid-closure returns the user
 * to the same question — and a stale draft can never attach itself to a
 * later session. The session machine clears it only after durable closure.
 */

import { useEffect, useState } from "react";
import type {
  ActiveSessionState,
  ClosureDraft,
  CompletionStatus,
  DraftRating,
} from "@/types";
import { COMPLETION_STATUSES } from "@/types";
import type { ClosureInput } from "@/hooks/useSessionMachine";
import { saveClosureDraft } from "@/lib/storage";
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
  /** A mid-ceremony draft recovered at boot; honored only for this block. */
  draft: ClosureDraft | null;
  onSubmit: (closure: ClosureInput) => void;
  persistenceError?: string | null;
  isSubmitting?: boolean;
}

interface FieldError {
  message: string;
  hint?: string;
}

export default function ClosureForm({
  active,
  draft,
  onSubmit,
  persistenceError = null,
  isSubmitting = false,
}: ClosureFormProps) {
  const measuredMinutes = Math.max(
    1,
    Math.round((active.actualSeconds ?? 0) / 60),
  );

  // The draft belongs to exactly one block — the one whose chamber began at
  // its sessionKey. Any other draft is stale and ignored (it will be
  // overwritten as this ceremony saves).
  const sessionKey = active.chamberEnteredAt ?? active.endedAt ?? 0;
  const restored = draft !== null && draft.sessionKey === sessionKey ? draft : null;

  const [step, setStep] = useState(restored?.step ?? 0);

  const [outputProduced, setOutputProduced] = useState(
    restored?.outputProduced ?? "",
  );
  const [decisionsMade, setDecisionsMade] = useState(
    restored?.decisionsMade ?? "",
  );
  const [completionStatus, setCompletionStatus] =
    useState<CompletionStatus | null>(restored?.completionStatus ?? null);
  const [actualMinutes, setActualMinutes] = useState(
    restored?.actualMinutes ?? String(measuredMinutes),
  );
  const [attentionQuality, setAttentionQuality] = useState<DraftRating>(
    restored?.attentionQuality ?? null,
  );
  const [energyAfter, setEnergyAfter] = useState<DraftRating>(
    restored?.energyAfter ?? null,
  );
  const [clarityAfter, setClarityAfter] = useState<DraftRating>(
    restored?.clarityAfter ?? null,
  );
  const [whatRemainsOpen, setWhatRemainsOpen] = useState(
    restored?.whatRemainsOpen ?? "",
  );
  const [nextPhysicalAction, setNextPhysicalAction] = useState(
    restored?.nextPhysicalAction ?? "",
  );
  const [storedWhere, setStoredWhere] = useState(restored?.storedWhere ?? "");
  const sweep = active.sweep ?? [];
  const [carried, setCarried] = useState<string[]>(restored?.carried ?? []);

  const [outputError, setOutputError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [minutesError, setMinutesError] = useState<string | null>(null);
  const [attentionError, setAttentionError] = useState<string | null>(null);
  const [energyError, setEnergyError] = useState<string | null>(null);
  const [clarityError, setClarityError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<FieldError | null>(null);

  // Persist the ceremony as it progresses, so a refresh loses nothing.
  useEffect(() => {
    saveClosureDraft({
      sessionKey,
      step,
      outputProduced,
      decisionsMade,
      completionStatus,
      actualMinutes,
      attentionQuality,
      energyAfter,
      clarityAfter,
      whatRemainsOpen,
      nextPhysicalAction,
      storedWhere,
      carried,
    });
  }, [
    sessionKey,
    step,
    outputProduced,
    decisionsMade,
    completionStatus,
    actualMinutes,
    attentionQuality,
    energyAfter,
    clarityAfter,
    whatRemainsOpen,
    nextPhysicalAction,
    storedWhere,
    carried,
  ]);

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
      key: "decisions",
      title: "What did you decide?",
      description:
        "Optional — preserve a choice the next encounter should not have to make again.",
      body: (
        <TextAreaField
          id="decisions-made"
          label="Decision preserved"
          rows={2}
          value={decisionsMade}
          onChange={setDecisionsMade}
          placeholder="Separate the remedies analysis from the liability section."
        />
      ),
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
            onChange={(v) => {
              setAttentionQuality(v);
              setAttentionError(null);
            }}
            lowLabel="Scattered"
            highLabel="Absorbed"
            allowNotMeasured
            error={attentionError ?? undefined}
          />
        </div>
      ),
      validate: () => {
        if (attentionQuality === null) {
          setAttentionError("Choose a number — or mark it not measured.");
          return false;
        }
        return true;
      },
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
            onChange={(v) => {
              setEnergyAfter(v);
              setEnergyError(null);
            }}
            lowLabel="Low"
            highLabel="High"
            allowNotMeasured
            error={energyError ?? undefined}
          />
        </div>
      ),
      validate: () => {
        if (energyAfter === null) {
          setEnergyError("Choose a number — or mark it not measured.");
          return false;
        }
        return true;
      },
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
            onChange={(v) => {
              setClarityAfter(v);
              setClarityError(null);
            }}
            lowLabel="Foggy"
            highLabel="Clear"
            allowNotMeasured
            error={clarityError ?? undefined}
          />
        </div>
      ),
      validate: () => {
        if (clarityAfter === null) {
          setClarityError("Choose a number — or mark it not measured.");
          return false;
        }
        return true;
      },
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
      completeLabel={isSubmitting ? "Sealing…" : "Close This Block"}
      completeDisabled={isSubmitting}
      onComplete={() => {
        onSubmit({
          outputProduced: outputProduced.trim(),
          decisionsMade: decisionsMade.trim(),
          completionStatus: completionStatus!,
          actualMinutes: Number(actualMinutes),
          attentionQuality:
            attentionQuality === "not-measured"
              ? null
              : (attentionQuality as number),
          energyAfter:
            energyAfter === "not-measured" ? null : (energyAfter as number),
          clarityAfter:
            clarityAfter === "not-measured" ? null : (clarityAfter as number),
          whatRemainsOpen: [
            whatRemainsOpen.trim(),
            ...carried.map((item) => `Set down: ${item}`),
          ]
            .filter((line) => line !== "")
            .join("\n"),
          nextPhysicalAction: nextPhysicalAction.trim(),
          storedWhere: storedWhere.trim(),
        });
      }}
      footer={
        <div className="flex flex-col items-center gap-6">
          {persistenceError && (
            <p
              className="max-w-md font-sans text-sm leading-relaxed text-clay"
              role="status"
              aria-live="polite"
            >
              {persistenceError}
            </p>
          )}
          <Mantra rotate className="mx-auto max-w-sm text-sm" />
        </div>
      }
    />
  );
}
