"use client";

/**
 * The deliberate bridge between two different projects. Never a jump from one
 * demanding timer straight into another.
 */

import { useState } from "react";
import type { DeepWorkSession, TransitionRole } from "@/types";
import { TRANSITION_ROLES } from "@/types";
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";
import { RadioCardGroup } from "@/components/ui/RadioGroup";

interface ProjectTransitionProps {
  previousSession: DeepWorkSession;
  /** Preserve a lingering thought against the previous session's record. */
  onCarryThought: (text: string) => void;
  onBeginSetup: (role: TransitionRole) => void;
}

export default function ProjectTransition({
  previousSession,
  onCarryThought,
  onBeginSetup,
}: ProjectTransitionProps) {
  const [step, setStep] = useState(0);
  const [lingering, setLingering] = useState("");
  const [role, setRole] = useState<TransitionRole | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const steps: { title: string; content: React.ReactNode }[] = [
    {
      title: "Take three slow breaths.",
      content: (
        <p className="text-lg leading-relaxed text-ink-soft">
          This block is complete for now.
        </p>
      ),
    },
    {
      title: "Is your mind still holding anything from the previous task?",
      content: (
        <div className="w-full max-w-md text-left">
          <label
            htmlFor="lingering-thought"
            className="font-sans text-sm text-ink-soft"
          >
            If so, set it down here. It will be preserved with the block&apos;s
            record.
          </label>
          <textarea
            id="lingering-thought"
            rows={3}
            value={lingering}
            onChange={(e) => setLingering(e.target.value)}
            placeholder="Nothing — or whatever is still circling."
            className="mt-2 w-full resize-y rounded-md border border-line bg-paper px-3 py-2 text-base text-ink placeholder:text-stone"
          />
        </div>
      ),
    },
    {
      title: "The previous project is parked, not lost.",
      content: (
        <div className="w-full max-w-md rounded-md border border-line bg-paper px-5 py-4 text-left">
          <p className="font-sans text-xs uppercase tracking-widest text-stone">
            {previousSession.setup.projectName} — preserved next action
          </p>
          <p className="mt-2 text-ink">{previousSession.nextPhysicalAction}</p>
        </div>
      ),
    },
    {
      title: "Clear the materials of the previous task.",
      content: (
        <p className="max-w-md text-lg leading-relaxed text-ink-soft">
          Close its tabs, files, and notes. The next project deserves a clear
          surface too.
        </p>
      ),
    },
    {
      title: "Who is sitting down to work now?",
      content: (
        <div className="w-full max-w-md text-left">
          <RadioCardGroup
            legend="Next role"
            name="transition-role"
            options={TRANSITION_ROLES.map((r) => ({ value: r, label: r }))}
            value={role}
            onChange={(v) => {
              setRole(v);
              setRoleError(null);
            }}
            error={roleError ?? undefined}
          />
        </div>
      ),
    },
  ];

  const isLast = step === steps.length - 1;
  const current = steps[step];

  return (
    <Screen width="max-w-xl">
      <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center">
        <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
          Switching Projects
        </p>

        <div
          className="mt-6 flex items-center gap-2"
          role="img"
          aria-label={`Step ${step + 1} of ${steps.length}`}
        >
          {steps.map((s, i) => (
            <span
              key={s.title}
              className={`size-1.5 rounded-full transition-colors duration-300 ${
                i <= step ? "bg-jade/80" : "bg-line"
              }`}
            />
          ))}
        </div>

        <div key={step} className="flex w-full flex-col items-center animate-fade-up">
          <h1 className="mt-10 max-w-lg font-serif text-3xl leading-snug text-ink">
            {current.title}
          </h1>
          <div className="mt-6 flex w-full justify-center">
            {current.content}
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center gap-4">
          {isLast ? (
            <Button
              className="px-8"
              onClick={() => {
                if (!role) {
                  setRoleError("Name the role before beginning.");
                  return;
                }
                onBeginSetup(role);
              }}
            >
              Begin Session Setup
            </Button>
          ) : (
            <Button
              className="px-8"
              onClick={() => {
                if (step === 1 && lingering.trim() !== "") {
                  onCarryThought(lingering.trim());
                  setLingering("");
                }
                setStep(step + 1);
              }}
            >
              Continue
            </Button>
          )}
          {step > 0 && (
            <Button variant="quiet" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
        </div>
      </div>
    </Screen>
  );
}
