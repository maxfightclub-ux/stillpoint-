"use client";

/**
 * Session Setup as a ceremony — one question at a time, in the spirit of
 * ichigo ichie. Each step validates before the next is offered. Nothing is
 * assumed on the user's behalf: priority, duration, and the readiness
 * measurements all begin unanswered.
 *
 * Every answer (and the current step) is persisted as a draft, so a refresh
 * mid-ceremony returns the user to the same question with the same words.
 * The draft is cleared on submission or an explicit cancel.
 *
 * Returning to preserved work takes the Return Path: only the questions that
 * must be answered fresh each block (the intended evidence, the duration,
 * the readiness measurements). Identity, priority, the first movement, and
 * the distraction plan carry forward from the preserved work and stand in
 * full view on the Review screen — carried, never silent. The full ceremony
 * remains one quiet step away.
 */

import { useEffect, useState } from "react";
import type {
  DraftRating,
  ExpectedDistraction,
  PriorityLevel,
  ProjectType,
  SessionSetup,
  SetupDraft,
} from "@/types";
import {
  DURATION_PRESETS,
  EXPECTED_DISTRACTIONS,
  PRIORITY_DESCRIPTIONS,
  PRIORITY_LEVELS,
  PROJECT_TYPES,
} from "@/types";
import {
  halfBellEligible,
  validateCustomMinutes,
  validateDoneLooksLike,
  validateNextPhysicalAction,
  validateProjectName,
} from "@/lib/validation";
import { clearSetupDraft, saveSetupDraft } from "@/lib/storage";
import { createId } from "@/lib/id";
import StepFlow, { type FlowStep } from "@/components/ui/StepFlow";
import Button from "@/components/ui/Button";
import { TextAreaField, TextField } from "@/components/ui/Field";
import {
  CheckboxCardGroup,
  RadioCardGroup,
  ScaleInput,
} from "@/components/ui/RadioGroup";
import Mantra from "@/components/zen/Mantra";

interface SessionSetupFormProps {
  prefill: Partial<SessionSetup> | null;
  /** A mid-ceremony draft recovered at boot; wins over prefill when present. */
  draft: SetupDraft | null;
  /** Open on the Return Path when the prefill carries preserved work. */
  swift?: boolean;
  onSubmit: (setup: SessionSetup, swift: boolean) => void;
  onCancel: () => void;
}

interface FieldError {
  message: string;
  hint?: string;
}

/** A prefilled rating is an explicit prior answer; null meant "Not measured". */
function ratingFromPrefill(value: number | null | undefined): DraftRating {
  if (value === undefined) return null;
  return value === null ? "not-measured" : value;
}

export default function SessionSetupForm({
  prefill,
  draft,
  swift = false,
  onSubmit,
  onCancel,
}: SessionSetupFormProps) {
  const presetMinutes = DURATION_PRESETS.map((p) => p.minutes);
  const prefillMinutes = prefill?.plannedMinutes;

  const [step, setStep] = useState(draft?.step ?? 0);
  const [projectId] = useState(
    () => draft?.projectId ?? prefill?.projectId ?? createId(),
  );

  const [projectName, setProjectName] = useState(
    draft ? draft.projectName : (prefill?.projectName ?? ""),
  );
  const [projectType, setProjectType] = useState<ProjectType | null>(
    draft ? draft.projectType : (prefill?.projectType ?? null),
  );
  const [priority, setPriority] = useState<PriorityLevel | null>(
    draft ? draft.priority : (prefill?.priority ?? null),
  );
  const [durationChoice, setDurationChoice] = useState<string | null>(
    draft
      ? draft.durationChoice
      : prefillMinutes === undefined
        ? null
        : presetMinutes.includes(prefillMinutes)
          ? String(prefillMinutes)
          : "custom",
  );
  const [customMinutes, setCustomMinutes] = useState(
    draft
      ? draft.customMinutes
      : prefillMinutes !== undefined && !presetMinutes.includes(prefillMinutes)
        ? String(prefillMinutes)
        : "",
  );
  const [doneLooksLike, setDoneLooksLike] = useState(
    draft ? draft.doneLooksLike : (prefill?.doneLooksLike ?? ""),
  );
  const [nextPhysicalAction, setNextPhysicalAction] = useState(
    draft ? draft.nextPhysicalAction : (prefill?.nextPhysicalAction ?? ""),
  );
  const [expectedDistractions, setExpectedDistractions] = useState<
    ExpectedDistraction[]
  >(draft ? draft.expectedDistractions : (prefill?.expectedDistractions ?? []));
  const [halfBell, setHalfBell] = useState(
    draft ? draft.halfBell : (prefill?.halfBell ?? false),
  );
  const [countermeasure, setCountermeasure] = useState(
    draft ? draft.countermeasure : (prefill?.countermeasure ?? ""),
  );
  const [energyBefore, setEnergyBefore] = useState<DraftRating>(
    draft ? draft.energyBefore : ratingFromPrefill(prefill?.energyBefore),
  );
  const [clarityBefore, setClarityBefore] = useState<DraftRating>(
    draft ? draft.clarityBefore : ratingFromPrefill(prefill?.clarityBefore),
  );

  const [nameError, setNameError] = useState<string | null>(null);
  const [typeError, setTypeError] = useState<string | null>(null);
  const [priorityError, setPriorityError] = useState<string | null>(null);
  const [durationError, setDurationError] = useState<string | null>(null);
  const [doneError, setDoneError] = useState<FieldError | null>(null);
  const [actionError, setActionError] = useState<FieldError | null>(null);
  const [distractionError, setDistractionError] = useState<string | null>(null);
  const [energyError, setEnergyError] = useState<string | null>(null);
  const [clarityError, setClarityError] = useState<string | null>(null);

  // The Return Path is only walkable while every carried answer is present;
  // if anything essential is missing the full ceremony asks for it.
  const swiftAvailable =
    projectName.trim() !== "" &&
    projectType !== null &&
    priority !== null &&
    nextPhysicalAction.trim() !== "" &&
    expectedDistractions.length > 0;
  const [swiftMode, setSwiftMode] = useState(() =>
    draft ? draft.swift === true : swift,
  );
  const effectiveSwift = swiftMode && swiftAvailable;

  // Persist the ceremony as it progresses, so a refresh loses nothing.
  useEffect(() => {
    saveSetupDraft({
      projectId,
      swift: effectiveSwift,
      step,
      projectName,
      projectType,
      priority,
      durationChoice,
      customMinutes,
      doneLooksLike,
      nextPhysicalAction,
      expectedDistractions,
      halfBell,
      countermeasure,
      energyBefore,
      clarityBefore,
    });
  }, [
    projectId,
    effectiveSwift,
    step,
    projectName,
    projectType,
    priority,
    durationChoice,
    customMinutes,
    doneLooksLike,
    nextPhysicalAction,
    expectedDistractions,
    halfBell,
    countermeasure,
    energyBefore,
    clarityBefore,
  ]);

  const plannedMinutes = () =>
    durationChoice === "custom" ? Number(customMinutes) : Number(durationChoice);

  // The bell is only offered once a chosen duration makes it meaningful.
  const bellEligible =
    durationChoice !== null && halfBellEligible(plannedMinutes());

  const allSteps: FlowStep[] = [
    {
      key: "name",
      title: "What is the work called?",
      description: "Name the project this block serves.",
      body: (
        <TextField
          id="project-name"
          label="Project name"
          required
          value={projectName}
          onChange={(v) => {
            setProjectName(v);
            setNameError(null);
          }}
          placeholder="The novel · The bar exam · The quarterly filing"
          error={nameError ?? undefined}
        />
      ),
      validate: () => {
        const check = validateProjectName(projectName);
        if (!check.ok) {
          setNameError(check.message!);
          return false;
        }
        return true;
      },
    },
    {
      key: "type",
      title: "What kind of work is it?",
      body: (
        <RadioCardGroup
          legend="Project type"
          name="project-type"
          options={PROJECT_TYPES.map((t) => ({ value: t, label: t }))}
          value={projectType}
          onChange={(v) => {
            setProjectType(v);
            setTypeError(null);
          }}
          error={typeError ?? undefined}
        />
      ),
      validate: () => {
        if (!projectType) {
          setTypeError("Choose the kind of work this is.");
          return false;
        }
        return true;
      },
    },
    {
      key: "priority",
      title: "How sacred is this work?",
      body: (
        <RadioCardGroup
          legend="Priority level"
          name="priority"
          variant="cards"
          options={PRIORITY_LEVELS.map((p) => ({
            value: p,
            label: p,
            description: PRIORITY_DESCRIPTIONS[p],
          }))}
          value={priority}
          onChange={(v) => {
            setPriority(v);
            setPriorityError(null);
          }}
          error={priorityError ?? undefined}
        />
      ),
      validate: () => {
        if (!priority) {
          setPriorityError("Choose how sacred this work is.");
          return false;
        }
        return true;
      },
    },
    {
      key: "duration",
      title: "How long will you sit?",
      body: (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 font-sans text-sm font-medium text-ink">
            Planned duration
          </legend>
          <div className="flex flex-wrap gap-2">
            {DURATION_PRESETS.map((preset) => (
              <label
                key={preset.minutes}
                className={`cursor-pointer rounded-md border px-3.5 py-2 transition-colors duration-150 ${
                  durationChoice === String(preset.minutes)
                    ? "border-jade/70 bg-jade/[0.08]"
                    : "border-line bg-paper hover:border-stone"
                }`}
              >
                <input
                  type="radio"
                  name="duration"
                  value={preset.minutes}
                  checked={durationChoice === String(preset.minutes)}
                  onChange={() => {
                    setDurationChoice(String(preset.minutes));
                    setDurationError(null);
                  }}
                  className="peer sr-only"
                />
                <span className="font-sans text-sm text-ink peer-focus-visible:underline">
                  {preset.minutes} min
                  <span className="text-ink-soft"> · {preset.label}</span>
                </span>
              </label>
            ))}
            <label
              className={`cursor-pointer rounded-md border px-3.5 py-2 transition-colors duration-150 ${
                durationChoice === "custom"
                  ? "border-jade/70 bg-jade/[0.08]"
                  : "border-line bg-paper hover:border-stone"
              }`}
            >
              <input
                type="radio"
                name="duration"
                value="custom"
                checked={durationChoice === "custom"}
                onChange={() => {
                  setDurationChoice("custom");
                  setDurationError(null);
                }}
                className="peer sr-only"
              />
              <span className="font-sans text-sm text-ink peer-focus-visible:underline">
                Custom
              </span>
            </label>
          </div>
          {durationChoice === "custom" && (
            <div className="mt-2 max-w-[12rem]">
              <label
                htmlFor="custom-minutes"
                className="font-sans text-sm text-ink-soft"
              >
                Minutes
              </label>
              <input
                id="custom-minutes"
                type="number"
                min={1}
                max={720}
                value={customMinutes}
                onChange={(e) => {
                  setCustomMinutes(e.target.value);
                  setDurationError(null);
                }}
                aria-invalid={durationError ? true : undefined}
                aria-describedby={
                  durationError ? "custom-minutes-error" : undefined
                }
                className="mt-1 w-full rounded-md border border-line bg-paper px-3 py-2 text-base text-ink"
              />
            </div>
          )}
          {durationError && (
            <p id="custom-minutes-error" className="font-sans text-sm text-clay">
              {durationError}
            </p>
          )}

          {bellEligible && (
            <label
              className={`mt-4 flex cursor-pointer items-start gap-2.5 rounded-md border px-4 py-3 transition-colors duration-150 ${
                halfBell
                  ? "border-jade/70 bg-jade/[0.08]"
                  : "border-line bg-paper hover:border-stone"
              }`}
            >
              <input
                type="checkbox"
                checked={halfBell}
                onChange={() => setHalfBell(!halfBell)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={`mt-[0.4rem] size-2 shrink-0 rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-bronze ${
                  halfBell ? "border-jade bg-jade" : "border-stone bg-transparent"
                }`}
              />
              <span className="flex flex-col">
                <span className="font-sans text-sm text-ink">
                  Sound one soft bell at the midpoint
                </span>
                <span className="mt-0.5 text-sm text-ink-soft">
                  A single distant strike to call a drifting mind back. Blocks of
                  thirty minutes or more.
                </span>
              </span>
            </label>
          )}
        </fieldset>
      ),
      validate: () => {
        if (durationChoice === null) {
          setDurationError("Choose how long you will sit.");
          return false;
        }
        if (durationChoice !== "custom") return true;
        const check = validateCustomMinutes(customMinutes);
        if (!check.ok) {
          setDurationError(check.message!);
          return false;
        }
        return true;
      },
    },
    {
      key: "done",
      title: "What will exist when you rise?",
      description: "A concrete, visible result. Evidence, not activity.",
      body: (
        <TextAreaField
          id="done-looks-like"
          label="Done looks like"
          required
          value={doneLooksLike}
          onChange={(v) => {
            setDoneLooksLike(v);
            setDoneError(null);
          }}
          placeholder="Draft 400 rough words of the opening scene. Read and annotate 8 pages."
          error={doneError?.message}
          errorHint={doneError?.hint}
        />
      ),
      validate: () => {
        const check = validateDoneLooksLike(doneLooksLike);
        if (!check.ok) {
          setDoneError({ message: check.message!, hint: check.hint });
          return false;
        }
        return true;
      },
    },
    {
      key: "action",
      title: "What is the first movement?",
      description:
        "The first observable movement, click, file, page, or sentence.",
      body: (
        <TextAreaField
          id="next-physical-action"
          label="Next physical action"
          required
          rows={2}
          value={nextPhysicalAction}
          onChange={(v) => {
            setNextPhysicalAction(v);
            setActionError(null);
          }}
          placeholder="Open the manuscript. Open VS Code. Pull up the case file."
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
      key: "distractions",
      title: "What will knock at the door?",
      description: "Choose every distraction you expect. Naming them weakens them.",
      body: (
        <CheckboxCardGroup
          legend="Expected distractions"
          options={EXPECTED_DISTRACTIONS.map((d) => ({ value: d, label: d }))}
          values={expectedDistractions}
          onChange={(v) => {
            setExpectedDistractions(v);
            setDistractionError(null);
          }}
          error={distractionError ?? undefined}
        />
      ),
      validate: () => {
        if (expectedDistractions.length === 0) {
          setDistractionError(
            "Name at least one distraction likely to knock.",
          );
          return false;
        }
        return true;
      },
    },
    {
      key: "countermeasure",
      title: "How will you keep it outside?",
      description: "Your countermeasure — decided now, not in the moment.",
      body: (
        <TextAreaField
          id="countermeasure"
          label="Countermeasure"
          rows={2}
          value={countermeasure}
          onChange={setCountermeasure}
          placeholder="Phone in another room. Email closed. Only one browser tab open."
        />
      ),
    },
    {
      key: "energy",
      title: "How is your energy?",
      body: (
        <div className="flex justify-center">
          <ScaleInput
            legend="Energy before"
            name="energy-before"
            value={energyBefore}
            onChange={(v) => {
              setEnergyBefore(v);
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
        if (energyBefore === null) {
          setEnergyError("Choose a number — or mark it not measured.");
          return false;
        }
        return true;
      },
    },
    {
      key: "clarity",
      title: "How clear is the mind?",
      body: (
        <div className="flex justify-center">
          <ScaleInput
            legend="Clarity before"
            name="clarity-before"
            value={clarityBefore}
            onChange={(v) => {
              setClarityBefore(v);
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
        if (clarityBefore === null) {
          setClarityError("Choose a number — or mark it not measured.");
          return false;
        }
        return true;
      },
    },
  ];

  // The Return Path: the questions that must be fresh each block, with the
  // preserved work standing quietly at the head of the first one.
  const byKey = new Map(allSteps.map((s) => [s.key, s]));
  const doneStep = byKey.get("done")!;
  const steps: FlowStep[] = effectiveSwift
    ? [
        {
          ...doneStep,
          description: "Fresh for this block — evidence, not activity.",
          body: (
            <>
              <div className="mb-6 rounded-md border border-line bg-paper/80 px-4 py-3">
                <p className="font-sans text-xs uppercase tracking-widest text-stone">
                  The Return · {projectName}
                </p>
                <p className="mt-1.5 text-sm text-ink-soft">
                  First movement preserved:{" "}
                  <span className="text-ink">{nextPhysicalAction}</span>
                </p>
              </div>
              {doneStep.body}
              <div className="mt-6 text-center">
                <Button
                  variant="quiet"
                  onClick={() => {
                    setSwiftMode(false);
                    setStep(0);
                  }}
                >
                  Hold the full ceremony instead
                </Button>
              </div>
            </>
          ),
        },
        byKey.get("duration")!,
        byKey.get("energy")!,
        byKey.get("clarity")!,
      ]
    : allSteps;

  return (
    <StepFlow
      kicker={effectiveSwift ? "The Return" : "Session Setup"}
      steps={steps}
      step={step}
      onStepChange={setStep}
      completeLabel="Review the Block"
      onComplete={() => {
        // The ceremony is complete — the draft has served its purpose.
        clearSetupDraft();
        onSubmit({
          projectId,
          projectName: projectName.trim(),
          projectType: projectType!,
          priority: priority!,
          plannedMinutes: plannedMinutes(),
          doneLooksLike: doneLooksLike.trim(),
          nextPhysicalAction: nextPhysicalAction.trim(),
          expectedDistractions,
          countermeasure: countermeasure.trim(),
          energyBefore: energyBefore === "not-measured" ? null : (energyBefore as number),
          clarityBefore:
            clarityBefore === "not-measured" ? null : (clarityBefore as number),
          halfBell: bellEligible ? halfBell : false,
        }, effectiveSwift);
      }}
      onBackFromFirst={() => {
        // An explicit cancel discards the draft with the ceremony.
        clearSetupDraft();
        onCancel();
      }}
      backFromFirstLabel="Return home"
      footer={<Mantra rotate className="mx-auto max-w-sm text-sm" />}
    />
  );
}
