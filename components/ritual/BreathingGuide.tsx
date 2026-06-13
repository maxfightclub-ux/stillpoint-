"use client";

/**
 * Five guided breath cycles: inhale 4s, exhale 6s.
 *
 * Progress is computed from a start timestamp, so backgrounding the tab never
 * corrupts the count. With reduced motion preferred, the circle stays still
 * and the guidance is text-only.
 */

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import Button from "@/components/ui/Button";

const INHALE_MS = 4000;
const EXHALE_MS = 6000;
const CYCLE_MS = INHALE_MS + EXHALE_MS;
const CYCLES = 5;

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

interface BreathingGuideProps {
  onComplete: () => void;
}

export default function BreathingGuide({ onComplete }: BreathingGuideProps) {
  const reducedMotion = useReducedMotion();
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);
  const doneRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (reducedMotion) {
      const interval = window.setInterval(() => setNow(Date.now()), 250);
      return () => window.clearInterval(interval);
    }
    let frame = 0;
    const loop = () => {
      setNow(Date.now());
      frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(frame);
  }, [reducedMotion]);

  const elapsed = now - startedAt;
  const finished = elapsed >= CYCLES * CYCLE_MS;

  useEffect(() => {
    if (finished && !doneRef.current) {
      doneRef.current = true;
      onCompleteRef.current();
    }
  }, [finished]);

  const cycle = Math.min(CYCLES - 1, Math.floor(elapsed / CYCLE_MS));
  const inCycle = elapsed - cycle * CYCLE_MS;
  const inhaling = inCycle < INHALE_MS;
  const phaseProgress = inhaling
    ? inCycle / INHALE_MS
    : (inCycle - INHALE_MS) / EXHALE_MS;
  const secondsLeft = Math.max(
    1,
    Math.ceil(
      (inhaling ? INHALE_MS - inCycle : CYCLE_MS - inCycle) / 1000,
    ),
  );

  // Scale between 1 and 1.45, easing within the current phase.
  const eased = easeInOutSine(Math.min(1, Math.max(0, phaseProgress)));
  const scale = inhaling ? 1 + 0.45 * eased : 1.45 - 0.45 * eased;

  return (
    <div className="flex flex-col items-center">
      <div
        className="flex h-44 w-44 items-center justify-center"
        aria-hidden="true"
      >
        {reducedMotion ? (
          <div className="flex size-32 items-center justify-center rounded-full border border-jade/40 bg-jade/[0.06]">
            <span className="font-serif text-3xl text-jade">{secondsLeft}</span>
          </div>
        ) : (
          <div
            className="size-24 rounded-full bg-jade/15 shadow-[0_0_40px_rgba(143,194,163,0.25)] ring-1 ring-jade/50 will-change-transform"
            style={{ transform: `scale(${scale.toFixed(3)})` }}
          />
        )}
      </div>

      <p
        className="mt-6 font-serif text-xl text-ink"
        aria-live="polite"
        aria-atomic="true"
      >
        {inhaling ? "Inhale" : "Exhale"}
        {reducedMotion ? ` — ${secondsLeft}` : ""}
      </p>
      <p className="mt-2 font-sans text-sm text-stone">
        Cycle {cycle + 1} of {CYCLES}
      </p>
    </div>
  );
}

export { CYCLES as BREATH_CYCLES };

export function BreathingSkip({ onSkip }: { onSkip: () => void }) {
  return (
    <Button variant="quiet" onClick={onSkip}>
      Skip the breathing
    </Button>
  );
}
