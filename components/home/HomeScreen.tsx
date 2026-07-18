"use client";

import Image from "next/image";
import type { StoredProjectContinuity } from "@/types";
import type { WaitingWork } from "@/lib/heuristics";
import { formatAppointedTime } from "@/lib/time";
import { useNow } from "@/hooks/useNow";
import { useSpokenQuestion } from "@/hooks/useVoiceGuide";
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";
import Mantra from "@/components/zen/Mantra";

// A radial feather so the artwork's paper melts into the dark page rather than
// sitting in a hard rectangle.
const FEATHER =
  "radial-gradient(ellipse 64% 68% at 50% 46%, #000 42%, transparent 78%)";

interface HomeScreenProps {
  continuity: StoredProjectContinuity | null;
  /**
   * Derived, never persisted: with a parked project, work strictly more
   * sacred than it (or null); with nothing parked, the most sacred work
   * whose preserved next action waits in the record.
   */
  invitation: WaitingWork | null;
  onBegin: () => void;
  onResumeParked: () => void;
  /** Take up the invitation's work on the Return Path. */
  onAcceptInvitation: () => void;
  /** Open the parked project's scroll — its chronological memory. */
  onViewScroll: () => void;
  onReviewHistory: () => void;
  onReviewProjects: () => void;
  onCloseDay: () => void;
}

export default function HomeScreen({
  continuity,
  invitation,
  onBegin,
  onResumeParked,
  onAcceptInvitation,
  onViewScroll,
  onReviewHistory,
  onReviewProjects,
  onCloseDay,
}: HomeScreenProps) {
  const now = useNow();

  // The guide opens with the day's one question.
  useSpokenQuestion("What deserves your full attention now?");

  return (
    <Screen width="max-w-xl">
      <div className="flex min-h-[80dvh] flex-col items-center justify-center text-center">
        <p className="font-sans text-xs uppercase tracking-[0.4em] text-stone">
          StillPoint
        </p>

        <Image
          src="/samurai-meditation.png"
          alt="A samurai seated in meditation, hands resting in his lap, his sword laid on the ground before him."
          width={470}
          height={600}
          priority
          unoptimized
          // With preserved work waiting, the artwork yields the fold to
          // continuity; without any it holds its full contemplative size.
          className={`mt-6 h-auto w-full select-none ${
            continuity || invitation ? "max-w-[150px]" : "max-w-[280px]"
          }`}
          style={{ WebkitMaskImage: FEATHER, maskImage: FEATHER }}
        />

        <p className="-mt-2 font-serif text-2xl italic text-ink-soft">
          Begin Again
        </p>

        <h1
          className={`max-w-md font-serif text-4xl leading-snug text-ink sm:text-5xl ${
            continuity || invitation ? "mt-6" : "mt-8"
          }`}
        >
          What deserves your full attention now?
        </h1>

        <p className="mt-6 max-w-sm text-base leading-relaxed text-ink-soft">
          Define the work. Prepare the mind. Protect attention. Close the loop.
        </p>

        {continuity ? (
          // Continuity comes first: the parked project is the primary
          // invitation, and a fresh chamber steps back to second place.
          <>
            <div className="mt-6 w-full max-w-md rounded-md border border-line bg-paper/80 px-5 py-4 text-left">
              <p className="font-sans text-xs uppercase tracking-widest text-stone">
                Where you left off
              </p>
              <p className="mt-2 text-sm text-ink">
                <span className="text-ink-soft">{continuity.projectName} — </span>
                {continuity.nextPhysicalAction}
              </p>
              {continuity.returnAt !== undefined && (
                <p className="mt-3 border-t border-line pt-3 font-sans text-xs tracking-wide text-stone">
                  {continuity.returnAt <= now ? (
                    <span className="text-jade">
                      The appointed hour has arrived.
                    </span>
                  ) : (
                    <>
                      Appointed return ·{" "}
                      {formatAppointedTime(continuity.returnAt, now)}
                    </>
                  )}
                </p>
              )}
            </div>

            {invitation && (
              // A quiet fact, not a nag: strictly more sacred work also
              // waits. The parked project keeps the primary place.
              <p className="mt-4 max-w-md font-sans text-sm text-ink-soft">
                {invitation.priority} also waits —{" "}
                <span className="text-ink">{invitation.projectName}</span>.{" "}
                <button
                  type="button"
                  onClick={onAcceptInvitation}
                  className="text-jade underline-offset-4 hover:underline"
                >
                  Turn to it instead
                </button>
              </p>
            )}

            <div className="mt-6 flex flex-col items-center gap-3">
              <Button onClick={onResumeParked} className="px-8 py-3">
                Resume Parked Project
              </Button>
              <Button variant="secondary" onClick={onBegin}>
                Enter a Work Chamber
              </Button>
              <Button variant="quiet" onClick={onViewScroll}>
                View Project Scroll
              </Button>
            </div>
          </>
        ) : invitation ? (
          // Nothing is parked, but the record holds preserved work. Answer
          // the day's question with the most sacred of it — a doorway back
          // in, instead of a blank beginning.
          <>
            <div className="mt-6 w-full max-w-md rounded-md border border-line bg-paper/80 px-5 py-4 text-left">
              <p className="font-sans text-xs uppercase tracking-widest text-stone">
                Work that waits · {invitation.priority}
              </p>
              <p className="mt-2 text-sm text-ink">
                <span className="text-ink-soft">
                  {invitation.projectName} —{" "}
                </span>
                {invitation.nextPhysicalAction}
              </p>
            </div>

            <div className="mt-6 flex flex-col items-center gap-3">
              <Button onClick={onAcceptInvitation} className="px-8 py-3">
                Return to the Work
              </Button>
              <Button variant="secondary" onClick={onBegin}>
                Enter a Work Chamber
              </Button>
            </div>
          </>
        ) : (
          <div className="mt-10">
            <Button onClick={onBegin} className="px-8 py-3">
              Enter a Work Chamber
            </Button>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <Button variant="quiet" onClick={onReviewHistory}>
            Review Past Sessions
          </Button>
          <Button variant="quiet" onClick={onReviewProjects}>
            Project Scrolls
          </Button>
          <Button variant="quiet" onClick={onCloseDay}>
            Close the Day
          </Button>
        </div>

        <Mantra rotate className="mt-12 max-w-sm text-sm" />
      </div>
    </Screen>
  );
}
