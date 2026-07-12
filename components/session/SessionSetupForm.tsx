"use client";

/**
 * Session Setup as a ceremony — one question at a time, in the spirit of
 * ichigo ichie. Each step validates before the next is offered.
 */

import { useState } from "react";
import type {
  ExpectedDistraction,
  PriorityLevel,
  ProjectType,
  SessionSetup,
} from "@/types";
import {
  DURATION_PRESETS,
  EXPECTED_DISTRACTIONS,
  PRIORITY_DESCRIPTIONS,
  PRIORITY_LEVELS,
  PROJECT_TYPES,
} from "@/types";
import {
  validateCustomMinutes,
  validateDoneLooksLike,
  validateNextPhysicalAction,
  validateProjectName,
} from "@/lib/validation";
import StepFlow, { type FlowStep } from "@/components/ui/StepFlow";
import { TextAreaField, TextField } from "@/components/ui/Field";
import {
  CheckboxCardGroup,
  RadioCardGroup,
  ScaleInput,
} from "@/components/ui/RadioGroup";
import Mantra from "@/components/zen/Mantra";

interface SessionSetupFormProps {
  prefill: Partial<SessionSetup> | null;
  onSubmit: (setup: SessionSetup) => void;
  onCancel: () => void;
}

interface FieldError {
  message: string;
  hint?: string;
}

export default function SessionSetupForm({
  prefill,
  onSubmit,
  onCancel,
}: SessionSetupFormProps) {
  const presetMinutes = DURATION_PRESETS.map((p) => p.minutes);
  const prefillMinutes = prefill?.plannedMinutes;

  const [step, setStep] = useState(0);

  const [projectName, setProjectName] = useState(prefill?.projectName ?? "");
  const [projectType, setProjectType] = useState<ProjectType | null>(
    prefill?.projectType ?? null,
  );
  const [priority, setPriority] = useState<PriorityLevel>(
    prefill?.priority ?? "Important",
  );
  const [durationChoice, setDurationChoice] = useState<string>(
    prefillMinutes === undefined
      ? "45"
      : presetMinutes.includes(prefillMinutes)
        ? String(prefillMinutes)
        : "custom",
  );
  const [customMinutes, setCustomMinutes] = useState(
    prefillMinutes !== undefined && !presetMinutes.includes(prefillMinutes)
      ? String(prefillMinutes)
      : "",
  );
  const [doneLooksLike, setDoneLooksLike] = useState(
    prefill?.doneLooksLike ?? "",
  );
  const [nextPhysicalAction, setNextPhysicalAction] = useState(
    prefill?.nextPhysicalAction ?? "",
  );
  const [expectedDistractions, setExpectedDistractions] = useState<
    ExpectedDistraction[]
  >(prefill?.expectedDistractions ?? []);
  const [halfBell, setHalfBell] = useState(prefill?.halfBell ?? false);
  const [countermeasure, setCountermeasure] = useState(
    prefill?.countermeasure ?? "",
  );
  const [energyBefore, setEnergyBefore] = useState(prefill?.energyBefore ?? 3);
  const [clarityBefore, setClarityBefore] = useState(
    prefill?.clarityBefore ?? 3,
  );

  const [nameError, setNameError] = useState<string | null>(null);
  const [typeError, setTypeError] = useState<string | null>(null);
  const [durationError, setDurationError] = useState<string | null>(null);
  const [doneError, setDoneError] = useState<FieldError | null>(null);
  const [actionError, setActionError] = useState<FieldError | null>(null);
  const [distractionError, setDistractionError] = useState<string | null>(null);

  const plannedMinutes = () =>
    durationChoice === "custom" ? Number(customMinutes) : Number(durationChoice);

  const steps: FlowStep[] = [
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
          onChange={setPriority}
        />
      ),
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
                onChange={() => setDurationChoice("custom")}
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
        </fieldset>
      ),
      validate: () => {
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
            onChange={setEnergyBefore}
            lowLabel="Low"
            highLabel="High"
          />
        </div>
      ),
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
            onChange={setClarityBefore}
            lowLabel="Foggy"
            highLabel="Clear"
          />
        </div>
      ),
    },
  ];

  return (
    <StepFlow
      kicker="Session Setup"
      steps={steps}
      step={step}
      onStepChange={setStep}
      completeLabel="Review the Block"
      onComplete={() =>
        onSubmit({
          projectName: projectName.trim(),
          projectType: projectType!,
          priority,
          plannedMinutes: plannedMinutes(),
          doneLooksLike: doneLooksLike.trim(),
          nextPhysicalAction: nextPhysicalAction.trim(),
          expectedDistractions,
          countermeasure: countermeasure.trim(),
          energyBefore,
          clarityBefore,
          halfBell,
        })
      }
      onBackFromFirst={onCancel}
      backFromFirstLabel="Return home"
      footer={<Mantra rotate className="mx-auto max-w-sm text-sm" />}
    />
  );
}
