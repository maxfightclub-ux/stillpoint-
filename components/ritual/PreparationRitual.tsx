"use client";

/**
 * The Preparation Ritual: nine steps, one at a time, ending at the chamber
 * door. The current step lives in the session machine so a refresh returns
 * the user to the same step.
 */

import type { SessionSetup } from "@/types";
import { useEffect, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";
import BreathingGuide from "@/components/ritual/BreathingGuide";
import Enso from "@/components/zen/Enso";
import Mantra from "@/components/zen/Mantra";
import { ensureBellReady, playBell } from "@/lib/bell";
import { randomMantra } from "@/lib/mantras";
import { formatMinutesText } from "@/lib/time";

interface PreparationRitualProps {
  setup: SessionSetup;
  step: number;
  /** Thoughts set down in the vessel step, persisted with the session. */
  sweep: string[];
  onSweepChange: (items: string[]) => void;
  onStepChange: (step: number) => void;
  onBackToReview: () => void;
  onEnterChamber: () => void;
}

interface RitualStep {
  title: string;
  body: React.ReactNode;
  /** Marks the breathing step, which renders its own guidance. */
  breathing?: boolean;
  /** Marks the empty-the-vessel step, which renders its own textarea. */
  vessel?: boolean;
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
      title: "Empty the vessel",
      body: "What is circling the mind? Set each thing down, one per line. It will wait outside the chamber.",
      vessel: true,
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
          For the next {formatMinutesText(setup.plannedMinutes)}, I am only
          doing:{" "}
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
  sweep,
  onSweepChange,
  onStepChange,
  onBackToReview,
  onEnterChamber,
}: PreparationRitualProps) {
  const steps = buildSteps(setup);
  const clamped = Math.min(Math.max(step, 0), steps.length - 1);
  const current = steps[clamped];
  const isLast = clamped === steps.length - 1;

  // Local text for the vessel; the machine stores the parsed lines.
  const [vesselText, setVesselText] = useState(sweep.join("\n"));

  // The threshold: a quote appears, the bell sounds, the chamber opens.
  const [thresholdQuote, setThresholdQuote] = useState<string | null>(null);
  const timeouts = useRef<number[]>([]);
  const enteredRef = useRef(false);

  useEffect(() => {
    const pending = timeouts.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);

  const enterNow = () => {
    if (enteredRef.current) return;
    enteredRef.current = true;
    playBell("entry");
    // Let the strike bloom for a breath before the chamber appears.
    timeouts.current.push(window.setTimeout(() => onEnterChamber(), 900));
  };

  const beginThreshold = () => {
    ensureBellReady(); // unlock audio during the click
    setThresholdQuote(randomMantra());
    timeouts.current.push(window.setTimeout(enterNow, 5200));
  };

  if (thresholdQuote) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <div className="animate-fade-up flex max-w-lg flex-col items-center">
          <Enso className="h-24 w-24 text-jade/70" />
          <p className="mt-8 font-serif text-2xl italic leading-relaxed text-ink">
            {thresholdQuote}
          </p>
          <p className="mt-6 font-sans text-xs uppercase tracking-[0.3em] text-stone">
            The bell will sound. The chamber will open.
          </p>
          <Button variant="quiet" onClick={enterNow} className="mt-10">
            Enter now
          </Button>
        </div>
      </main>
    );
  }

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
          ) : current.vessel ? (
            <>
              <p className="mx-auto mt-5 max-w-md text-lg leading-relaxed text-ink-soft">
                {current.body}
              </p>
              <div className="mx-auto mt-6 w-full max-w-md text-left">
                <label htmlFor="vessel" className="sr-only">
                  Thoughts to set down, one per line
                </label>
                <textarea
                  id="vessel"
                  rows={4}
                  value={vesselText}
                  onChange={(e) => {
                    setVesselText(e.target.value);
                    onSweepChange(
                      e.target.value
                        .split("\n")
                        .map((line) => line.trim())
                        .filter((line) => line !== ""),
                    );
                  }}
                  placeholder={"Reply to the landlord\nBook the dentist\nThe argument from this morning"}
                  className="w-full resize-y rounded-md border border-line bg-paper px-3 py-2 text-base text-ink placeholder:text-stone"
                />
                <p className="mt-2 text-center font-sans text-xs text-stone">
                  You will meet these again at Closure. Nothing here needs you
                  during the block.
                </p>
              </div>
            </>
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
            <Button onClick={beginThreshold} className="px-8 py-3">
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
