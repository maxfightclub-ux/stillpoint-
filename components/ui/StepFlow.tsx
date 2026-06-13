"use client";

/**
 * One question at a time — ichigo ichie. A centered ceremonial flow that
 * presents a single step, validates it, and moves on with a quiet rise.
 */

import Button from "@/components/ui/Button";

export interface FlowStep {
  key: string;
  /** The large serif question. */
  title: string;
  /** Quiet guidance under the question. */
  description?: string;
  body: React.ReactNode;
  /** Return false to hold the step (set your own error state). */
  validate?: () => boolean;
}

interface StepFlowProps {
  kicker: string;
  steps: FlowStep[];
  step: number;
  onStepChange: (index: number) => void;
  onComplete: () => void;
  completeLabel: string;
  /** Where "Back" leads from the first step, if anywhere. */
  onBackFromFirst?: () => void;
  backFromFirstLabel?: string;
  /** Rendered quietly beneath the controls (e.g. a mantra). */
  footer?: React.ReactNode;
}

export default function StepFlow({
  kicker,
  steps,
  step,
  onStepChange,
  onComplete,
  completeLabel,
  onBackFromFirst,
  backFromFirstLabel = "Back",
  footer,
}: StepFlowProps) {
  const clamped = Math.min(Math.max(step, 0), steps.length - 1);
  const current = steps[clamped];
  const isLast = clamped === steps.length - 1;

  const advance = () => {
    if (current.validate && !current.validate()) return;
    if (isLast) onComplete();
    else onStepChange(clamped + 1);
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center px-6 py-12 text-center">
      <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
        {kicker}
      </p>

      <div
        className="mt-6 flex items-center gap-2"
        role="img"
        aria-label={`Step ${clamped + 1} of ${steps.length}`}
      >
        {steps.map((s, i) => (
          <span
            key={s.key}
            className={`size-1.5 rounded-full transition-colors duration-300 ${
              i <= clamped ? "bg-jade/80" : "bg-line"
            }`}
          />
        ))}
      </div>

      <div key={current.key} className="mt-10 w-full animate-fade-up">
        <h1 className="font-serif text-3xl leading-snug text-ink">
          {current.title}
        </h1>
        {current.description && (
          <p className="mx-auto mt-4 max-w-md text-ink-soft">
            {current.description}
          </p>
        )}
        <div className="mx-auto mt-8 w-full max-w-md text-left">
          {current.body}
        </div>
      </div>

      <div className="mt-10 flex flex-col items-center gap-4">
        <Button onClick={advance} className="px-10 py-3">
          {isLast ? completeLabel : "Continue"}
        </Button>
        {clamped > 0 ? (
          <Button variant="quiet" onClick={() => onStepChange(clamped - 1)}>
            Back
          </Button>
        ) : onBackFromFirst ? (
          <Button variant="quiet" onClick={onBackFromFirst}>
            {backFromFirstLabel}
          </Button>
        ) : null}
      </div>

      {footer && <div className="mt-12">{footer}</div>}
    </main>
  );
}
