"use client";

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
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";
import { TextAreaField, TextField } from "@/components/ui/Field";
import { RadioCardGroup, ScaleInput } from "@/components/ui/RadioGroup";

interface SessionSetupFormProps {
  prefill: Partial<SessionSetup> | null;
  onSubmit: (setup: SessionSetup) => void;
  onCancel: () => void;
}

interface Errors {
  projectName?: { message: string; hint?: string };
  projectType?: string;
  duration?: string;
  doneLooksLike?: { message: string; hint?: string };
  nextPhysicalAction?: { message: string; hint?: string };
  expectedDistraction?: string;
}

export default function SessionSetupForm({
  prefill,
  onSubmit,
  onCancel,
}: SessionSetupFormProps) {
  const presetMinutes = DURATION_PRESETS.map((p) => p.minutes);
  const prefillMinutes = prefill?.plannedMinutes;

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
  const [expectedDistraction, setExpectedDistraction] =
    useState<ExpectedDistraction | null>(prefill?.expectedDistraction ?? null);
  const [countermeasure, setCountermeasure] = useState(
    prefill?.countermeasure ?? "",
  );
  const [energyBefore, setEnergyBefore] = useState(prefill?.energyBefore ?? 3);
  const [clarityBefore, setClarityBefore] = useState(
    prefill?.clarityBefore ?? 3,
  );
  const [errors, setErrors] = useState<Errors>({});

  const checkDone = () => {
    const v = validateDoneLooksLike(doneLooksLike);
    setErrors((e) => ({
      ...e,
      doneLooksLike: v.ok ? undefined : { message: v.message!, hint: v.hint },
    }));
    return v.ok;
  };

  const checkNext = () => {
    const v = validateNextPhysicalAction(nextPhysicalAction);
    setErrors((e) => ({
      ...e,
      nextPhysicalAction: v.ok
        ? undefined
        : { message: v.message!, hint: v.hint },
    }));
    return v.ok;
  };

  const handleSubmit = () => {
    const next: Errors = {};
    const nameCheck = validateProjectName(projectName);
    if (!nameCheck.ok) next.projectName = { message: nameCheck.message! };
    if (!projectType) next.projectType = "Choose the kind of work this is.";
    let plannedMinutes = Number(durationChoice);
    if (durationChoice === "custom") {
      const customCheck = validateCustomMinutes(customMinutes);
      if (!customCheck.ok) next.duration = customCheck.message;
      else plannedMinutes = Number(customMinutes);
    }
    const doneCheck = validateDoneLooksLike(doneLooksLike);
    if (!doneCheck.ok)
      next.doneLooksLike = { message: doneCheck.message!, hint: doneCheck.hint };
    const nextCheck = validateNextPhysicalAction(nextPhysicalAction);
    if (!nextCheck.ok)
      next.nextPhysicalAction = {
        message: nextCheck.message!,
        hint: nextCheck.hint,
      };
    if (!expectedDistraction)
      next.expectedDistraction =
        "Name the distraction most likely to knock on the door.";

    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    onSubmit({
      projectName: projectName.trim(),
      projectType: projectType!,
      priority,
      plannedMinutes,
      doneLooksLike: doneLooksLike.trim(),
      nextPhysicalAction: nextPhysicalAction.trim(),
      expectedDistraction: expectedDistraction!,
      countermeasure: countermeasure.trim(),
      energyBefore,
      clarityBefore,
    });
  };

  return (
    <Screen>
      <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
        Session Setup
      </p>
      <h1 className="mt-3 font-serif text-2xl text-ink">Define the work.</h1>
      <p className="mt-2 text-ink-soft">
        A block begins with clarity. Vague intentions stay outside the chamber.
      </p>

      <form
        className="mt-10 flex flex-col gap-8"
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        noValidate
      >
        <TextField
          id="project-name"
          label="Project name"
          required
          value={projectName}
          onChange={(v) => {
            setProjectName(v);
            if (errors.projectName)
              setErrors((e) => ({ ...e, projectName: undefined }));
          }}
          placeholder="The novel · The bar exam · The quarterly filing"
          error={errors.projectName?.message}
        />

        <RadioCardGroup
          legend="Project type"
          name="project-type"
          options={PROJECT_TYPES.map((t) => ({ value: t, label: t }))}
          value={projectType}
          onChange={(v) => {
            setProjectType(v);
            setErrors((e) => ({ ...e, projectType: undefined }));
          }}
          error={errors.projectType}
        />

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
                    ? "border-pine bg-pine/[0.06]"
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
                    setErrors((e) => ({ ...e, duration: undefined }));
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
                  ? "border-pine bg-pine/[0.06]"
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
                  setErrors((err) => ({ ...err, duration: undefined }));
                }}
                aria-invalid={errors.duration ? true : undefined}
                aria-describedby={
                  errors.duration ? "custom-minutes-error" : undefined
                }
                className="mt-1 w-full rounded-md border border-line bg-paper px-3 py-2 text-base text-ink"
              />
            </div>
          )}
          {errors.duration && (
            <p
              id="custom-minutes-error"
              className="font-sans text-sm text-clay"
            >
              {errors.duration}
            </p>
          )}
        </fieldset>

        <TextAreaField
          id="done-looks-like"
          label="Done looks like"
          required
          description="A concrete, visible result. Evidence, not activity."
          value={doneLooksLike}
          onChange={(v) => {
            setDoneLooksLike(v);
            if (errors.doneLooksLike)
              setErrors((e) => ({ ...e, doneLooksLike: undefined }));
          }}
          onBlur={() => {
            if (doneLooksLike.trim() !== "") checkDone();
          }}
          placeholder="Draft 400 rough words of the opening scene. Read and annotate 8 pages."
          error={errors.doneLooksLike?.message}
          errorHint={errors.doneLooksLike?.hint}
        />

        <TextAreaField
          id="next-physical-action"
          label="Next physical action"
          required
          rows={2}
          description="The first observable movement, click, file, page, or sentence."
          value={nextPhysicalAction}
          onChange={(v) => {
            setNextPhysicalAction(v);
            if (errors.nextPhysicalAction)
              setErrors((e) => ({ ...e, nextPhysicalAction: undefined }));
          }}
          onBlur={() => {
            if (nextPhysicalAction.trim() !== "") checkNext();
          }}
          placeholder="Open the manuscript. Open VS Code. Pull up the case file."
          error={errors.nextPhysicalAction?.message}
          errorHint={errors.nextPhysicalAction?.hint}
        />

        <RadioCardGroup
          legend="Expected distraction"
          name="expected-distraction"
          options={EXPECTED_DISTRACTIONS.map((d) => ({ value: d, label: d }))}
          value={expectedDistraction}
          onChange={(v) => {
            setExpectedDistraction(v);
            setErrors((e) => ({ ...e, expectedDistraction: undefined }));
          }}
          error={errors.expectedDistraction}
        />

        <TextAreaField
          id="countermeasure"
          label="Countermeasure"
          rows={2}
          description="How you will keep it outside the chamber."
          value={countermeasure}
          onChange={setCountermeasure}
          placeholder="Phone in another room. Email closed. Only one browser tab open."
        />

        <div className="flex flex-col gap-6 sm:flex-row sm:gap-12">
          <ScaleInput
            legend="Energy before"
            name="energy-before"
            value={energyBefore}
            onChange={setEnergyBefore}
            lowLabel="Low"
            highLabel="High"
          />
          <ScaleInput
            legend="Clarity before"
            name="clarity-before"
            value={clarityBefore}
            onChange={setClarityBefore}
            lowLabel="Foggy"
            highLabel="Clear"
          />
        </div>

        <div className="mt-2 flex items-center justify-between border-t border-line pt-6">
          <Button variant="quiet" onClick={onCancel}>
            Back to start
          </Button>
          <Button type="submit">Review the Block</Button>
        </div>
      </form>
    </Screen>
  );
}
