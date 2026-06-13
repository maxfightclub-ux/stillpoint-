"use client";

/**
 * The Preparation Ritual: eight steps, one at a time, ending at the chamber
 * door. The current step lives in the session machine so a refresh returns
 * the user to the same step.
 */

import type { SessionSetup } from "@/types";
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";
import BreathingGuide from "@/components/ritual/BreathingGuide";
import Mantra from "@/components/zen/Mantra";

interface PreparationRitualProps {
  setup: SessionSetup;
  step: number;
  onStepChange: (step: number) => void;
  onBackToReview: () => void;
  onEnterChamber: () => void;
}

interface RitualStep {
  title: string;
  body: React.ReactNode;
  /** Marks the breathing step, which renders its own guidance. */
  breathing?: boolean;
}

function buildSteps(setup: SessionSetup): RitualStep[] {
  return [
    {
      title: "Clear the surface",
      body: "Remove everything unrelated to this block.",
    },
    {
      title: "Silence the world",
      body: "Turn off notifications. Close email. Close unrelated tabs.",
    },
    {
      title: "Place the phone away",
      body: "Your phone does not belong in the chamber.",
    },
    {
      title: "Prepare the body",
      body: "Sit upright. Feet grounded. Jaw unclenched. Shoulders down.",
    },
    {
      title: "Breathe",
      body: "Five slow cycles. In for four, out for six.",
      breathing: true,
    },
    {
      title: "Restate the task",
      body: (
        <>
          For the next {setup.plannedMinutes} minutes, I am only doing:{" "}
          <em className="text-ink">{setup.doneLooksLike}</em>
        </>
      ),
    },
    {
      title: "Restate the refusal",
      body: (
        <>
          During this block, I will not obey:{" "}
          <em className="text-ink">{setup.expectedDistractions.join(", ")}</em>
        </>
      ),
    },
    {
      title: "Confirm the next physical action",
      body: (
        <>
          When the timer begins, I will immediately:{" "}
          <em className="text-ink">{setup.nextPhysicalAction}</em>
        </>
      ),
    },
  ];
}

export default function PreparationRitual({
  setup,
  step,
  onStepChange,
  onBackToReview,
  onEnterChamber,
}: PreparationRitualProps) {
  const steps = buildSteps(setup);
  const clamped = Math.min(Math.max(step, 0), steps.length - 1);
  const current = steps[clamped];
  const isLast = clamped === steps.length - 1;

  return (
    <Screen width="max-w-xl">
      <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center">
        <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
          Preparation Ritual
        </p>

        <div
          className="mt-6 flex items-center gap-2"
          role="img"
          aria-label={`Step ${clamped + 1} of ${steps.length}`}
        >
          {steps.map((s, i) => (
            <span
              key={s.title}
              className={`size-1.5 rounded-full transition-colors duration-300 ${
                i <= clamped ? "bg-jade/80" : "bg-line"
              }`}
            />
          ))}
        </div>

        <div key={clamped} className="animate-fade-up">
          <h1 className="mt-10 font-serif text-3xl text-ink">
            {current.title}
          </h1>

          {current.breathing ? (
            <div className="mt-10">
              <BreathingGuide onComplete={() => onStepChange(clamped + 1)} />
            </div>
          ) : (
            <p className="mx-auto mt-5 max-w-md text-lg leading-relaxed text-ink-soft">
              {current.body}
            </p>
          )}
        </div>

        <div className="mt-12 flex flex-col items-center gap-4">
          {current.breathing ? (
            <Button variant="quiet" onClick={() => onStepChange(clamped + 1)}>
              Skip the breathing
            </Button>
          ) : isLast ? (
            <Button onClick={onEnterChamber} className="px-8 py-3">
              Enter the Chamber
            </Button>
          ) : (
            <Button onClick={() => onStepChange(clamped + 1)} className="px-8">
              Continue
            </Button>
          )}

          <Button
            variant="quiet"
            onClick={() =>
              clamped === 0 ? onBackToReview() : onStepChange(clamped - 1)
            }
          >
            Back
          </Button>
        </div>

        <Mantra
          rotate={false}
          seed={clamped * 3 + 1}
          className="mt-12 max-w-sm text-sm"
        />
      </div>
    </Screen>
  );
}
