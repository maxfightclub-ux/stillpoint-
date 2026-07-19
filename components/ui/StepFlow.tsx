"use client";

/**
 * One question at a time — ichigo ichie. A centered ceremonial flow that
 * presents a single step, validates it, and moves on with a quiet rise.
 */

import Button from "@/components/ui/Button";
import { useSpokenQuestion } from "@/hooks/useVoiceGuide";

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
  /** Prevent a final action from being submitted twice while it is settling. */
  completeDisabled?: boolean;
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
  completeDisabled = false,
  onBackFromFirst,
  backFromFirstLabel = "Back",
  footer,
}: StepFlowProps) {
  const clamped = Math.min(Math.max(step, 0), steps.length - 1);
  const current = steps[clamped];
  const isLast = clamped === steps.length - 1;

  // The guide asks each question aloud as it appears.
  useSpokenQuestion(current.title);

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

      <div className="mt-6 flex flex-col items-center gap-2">
        <div className="flex items-center gap-2" aria-hidden="true">
          {steps.map((s, i) => (
            <span
              key={s.key}
              className={`size-1.5 rounded-full transition-colors duration-300 ${
                i <= clamped ? "bg-jade/80" : "bg-line"
              }`}
            />
          ))}
        </div>
        <p className="font-sans text-[11px] tracking-widest text-stone">
          {clamped + 1} of {steps.length}
        </p>
      </div>

      {/* A form, so Enter carries the ceremony forward from any answer.
          Textareas keep Enter for line breaks, as they should. */}
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault();
          advance();
        }}
      >
        <div key={current.key} className="mt-10 w-full animate-fade-up">
          <h1 className="font-serif text-4xl leading-snug text-ink">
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
          <Button
            type="submit"
            className="px-10 py-3"
            disabled={isLast && completeDisabled}
          >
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
      </form>

      {footer && <div className="mt-12">{footer}</div>}
    </main>
  );
}
