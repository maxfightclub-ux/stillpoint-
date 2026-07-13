"use client";

/**
 * The Work Chamber — the quietest screen in the app.
 *
 * Shows only: project name, countdown, the defined result, the next physical
 * action, and three quiet controls. No navigation, no statistics, no
 * exhortation. The countdown derives from timestamps, so backgrounding the
 * tab or refreshing never corrupts it.
 */

import { useEffect, useRef, useState } from "react";
import type {
  ActiveSessionState,
  DistractionType,
  EarlyExitReason,
} from "@/types";
import { useChamberTimer } from "@/hooks/useChamberTimer";
import { formatClock } from "@/lib/time";
import { HALF_BELL_MIN_MINUTES } from "@/lib/validation";
import { playBell, playHalfBell } from "@/lib/bell";
import { randomMantra } from "@/lib/mantras";
import Button from "@/components/ui/Button";
import DistractionCaptureModal from "@/components/chamber/DistractionCaptureModal";
import BlockedModal from "@/components/chamber/BlockedModal";
import EarlyExitModal from "@/components/chamber/EarlyExitModal";
import Enso from "@/components/zen/Enso";
import Mantra from "@/components/zen/Mantra";

type OpenModal = "distraction" | "blocked" | "exit" | null;

interface WorkChamberProps {
  active: ActiveSessionState;
  onCaptureDistraction: (
    type: DistractionType,
    description: string,
    obeyed: boolean,
    elapsedSeconds: number,
  ) => void;
  onRecordBlocking: (
    description: string,
    resolution: "redefined-action" | "returned-to-work" | "moved-to-closure",
    elapsedSeconds: number,
    newNextAction?: string,
  ) => void;
  /** Apply one three-minute recovery extension (idempotent per decision). */
  onContinueThreeMinutes: (decisionId: string, smallestAction: string) => void;
  onEnd: (reason: EarlyExitReason | null, expired: boolean) => void;
}

export default function WorkChamber({
  active,
  onCaptureDistraction,
  onRecordBlocking,
  onContinueThreeMinutes,
  onEnd,
}: WorkChamberProps) {
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const [parkedNotice, setParkedNotice] = useState(false);
  const [completionQuote, setCompletionQuote] = useState<string | null>(null);
  const noticeTimeout = useRef<number | null>(null);
  const completeTimeouts = useRef<number[]>([]);

  const totalSeconds = active.plannedSeconds + active.extendedSeconds;

  const clock = useChamberTimer(active.chamberEnteredAt, totalSeconds, () => {
    // Completion: close any modal, show the quote, ring the bell, advance.
    setOpenModal(null);
    setCompletionQuote(randomMantra());
    completeTimeouts.current.push(
      window.setTimeout(() => playBell("completion"), 900),
      window.setTimeout(() => onEnd(null, true), 6200),
    );
  });

  useEffect(() => {
    const pending = completeTimeouts.current;
    return () => {
      if (noticeTimeout.current) window.clearTimeout(noticeTimeout.current);
      pending.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // The half-bell: one soft strike as the block crosses its midpoint.
  // Opt-in per block, only for blocks of thirty minutes or more, never within
  // the final minute. Seeded on mount so a refresh past the midpoint never
  // fires a stale catch-up strike.
  const halfPoint = Math.floor(totalSeconds / 2);
  // Eligibility follows the *planned* block: an extension never arms a bell
  // the user was never offered.
  const halfBellArmed =
    active.setup.halfBell === true &&
    active.plannedSeconds >= HALF_BELL_MIN_MINUTES * 60;
  const halfRung = useRef(false);
  useEffect(() => {
    // One strike per block: mark the bell spent when past the midpoint, and
    // never un-mark it — a recovery extension moves the midpoint later, but
    // must not re-arm a bell that has already sounded.
    if (
      active.chamberEnteredAt !== null &&
      Math.floor((Date.now() - active.chamberEnteredAt) / 1000) >= halfPoint
    ) {
      halfRung.current = true;
    }
  }, [active.chamberEnteredAt, halfPoint]);
  useEffect(() => {
    if (!halfBellArmed || halfRung.current) return;
    if (
      clock.elapsedSeconds >= halfPoint &&
      clock.remainingSeconds > 60 &&
      !clock.expired
    ) {
      halfRung.current = true;
      playHalfBell();
    }
  }, [
    halfBellArmed,
    halfPoint,
    clock.elapsedSeconds,
    clock.remainingSeconds,
    clock.expired,
  ]);

  // Sparse, screen-reader-friendly time announcements: every ten minutes,
  // at five minutes, and at one minute remaining.
  const remainingMinutes = Math.ceil(clock.remainingSeconds / 60);
  const announceAt =
    remainingMinutes > 0 &&
    (remainingMinutes % 10 === 0 ||
      remainingMinutes === 5 ||
      remainingMinutes === 1)
      ? remainingMinutes
      : null;
  const lastAnnounced = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    if (announceAt !== null && lastAnnounced.current !== announceAt) {
      lastAnnounced.current = announceAt;
      setAnnouncement(
        `${announceAt} minute${announceAt === 1 ? "" : "s"} remaining.`,
      );
    }
  }, [announceAt]);

  const showParked = () => {
    setParkedNotice(true);
    if (noticeTimeout.current) window.clearTimeout(noticeTimeout.current);
    noticeTimeout.current = window.setTimeout(
      () => setParkedNotice(false),
      2400,
    );
  };

  if (completionQuote) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <div className="animate-fade-up flex max-w-lg flex-col items-center">
          <Enso className="h-28 w-28 text-jade/80" />
          <p className="mt-8 font-serif text-2xl italic leading-relaxed text-ink">
            {completionQuote}
          </p>
          <p className="mt-8 font-serif text-xl text-jade" role="status">
            The block is complete.
          </p>
          <p className="mt-2 text-sm text-ink-soft">
            The bell sounds. Time to record the evidence.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-between px-6 py-8">
      <div className="flex w-full max-w-2xl items-center justify-center">
        <p className="font-sans text-sm text-stone">
          {active.setup.projectName}
        </p>
      </div>

      <div className="flex flex-col items-center text-center">
        <div className="relative flex items-center justify-center">
          <Enso
            still
            className="pointer-events-none absolute h-64 w-64 text-jade opacity-[0.07] sm:h-80 sm:w-80"
          />
          <p
            className="relative font-serif text-7xl tabular-nums tracking-tight text-ink sm:text-8xl"
            aria-hidden="true"
          >
            {formatClock(clock.remainingSeconds)}
          </p>
        </div>
        <div className="sr-only" role="timer" aria-live="off">
          {formatClock(clock.remainingSeconds)} remaining
        </div>
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {announcement}
        </p>

        <div className="mt-12 max-w-md">
          <p className="font-sans text-xs uppercase tracking-widest text-stone">
            Done looks like
          </p>
          <p className="mt-1.5 text-ink">{active.setup.doneLooksLike}</p>

          <p className="mt-6 font-sans text-xs uppercase tracking-widest text-stone">
            Next physical action
          </p>
          <p className="mt-1.5 text-ink">{active.setup.nextPhysicalAction}</p>

          {active.microCommitment && (
            <>
              <p className="mt-6 font-sans text-xs uppercase tracking-widest text-bronze">
                Three-minute commitment
              </p>
              <p className="mt-1.5 text-ink">{active.microCommitment}</p>
            </>
          )}
        </div>

        <p
          className={`mt-8 h-6 font-sans text-sm text-jade transition-opacity duration-500 ${
            parkedNotice ? "opacity-100" : "opacity-0"
          }`}
          aria-live="polite"
        >
          {parkedNotice ? "Parked." : ""}
        </p>
      </div>

      <div className="flex flex-col items-center gap-5">
        <Mantra
          rotate={false}
          seed={Math.floor((active.chamberEnteredAt ?? 0) / 60000)}
          className="max-w-md text-xs text-stone/80"
        />
        <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2">
        <Button variant="quiet" onClick={() => setOpenModal("distraction")}>
          Capture Distraction
        </Button>
        <Button variant="quiet" onClick={() => setOpenModal("blocked")}>
          Mark Blocked
        </Button>
        <Button variant="quiet" onClick={() => setOpenModal("exit")}>
          End Session
        </Button>
        </div>
      </div>

      {openModal === "distraction" && (
        <DistractionCaptureModal
          onClose={() => setOpenModal(null)}
          onSave={(type, description, obeyed) => {
            onCaptureDistraction(type, description, obeyed, clock.elapsedSeconds);
            setOpenModal(null);
            showParked();
          }}
        />
      )}

      {openModal === "blocked" && (
        <BlockedModal
          currentNextAction={active.setup.nextPhysicalAction}
          onClose={() => setOpenModal(null)}
          onResolve={(description, resolution, newNextAction) => {
            onRecordBlocking(
              description,
              resolution,
              clock.elapsedSeconds,
              newNextAction,
            );
            setOpenModal(null);
            if (resolution === "moved-to-closure") {
              onEnd("Blocked", false);
            }
          }}
        />
      )}

      {openModal === "exit" && (
        <EarlyExitModal
          onClose={() => setOpenModal(null)}
          onEnd={(reason) => {
            setOpenModal(null);
            onEnd(reason, false);
          }}
          onContinueThreeMinutes={(decisionId, smallestAction) => {
            onContinueThreeMinutes(decisionId, smallestAction);
            setOpenModal(null);
          }}
        />
      )}
    </main>
  );
}
