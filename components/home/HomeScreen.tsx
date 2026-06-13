"use client";

import type { StoredProjectContinuity } from "@/types";
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";
import SamuraiMeditation from "@/components/zen/SamuraiMeditation";
import Mantra from "@/components/zen/Mantra";

interface HomeScreenProps {
  continuity: StoredProjectContinuity | null;
  onBegin: () => void;
  onResumeParked: () => void;
  onReviewHistory: () => void;
  onReviewProjects: () => void;
  onCloseDay: () => void;
}

export default function HomeScreen({
  continuity,
  onBegin,
  onResumeParked,
  onReviewHistory,
  onReviewProjects,
  onCloseDay,
}: HomeScreenProps) {
  return (
    <Screen width="max-w-xl">
      <div className="flex min-h-[80dvh] flex-col items-center justify-center text-center">
        <p className="font-sans text-xs uppercase tracking-[0.4em] text-stone">
          StillPoint
        </p>

        <SamuraiMeditation className="mt-5 w-full max-w-[300px]" />

        <p className="mt-2 font-serif text-2xl italic text-ink-soft">
          Begin Again
        </p>

        <h1 className="mt-8 max-w-md font-serif text-3xl leading-snug text-ink sm:text-4xl">
          What deserves your full attention now?
        </h1>

        <p className="mt-6 max-w-sm text-base leading-relaxed text-ink-soft">
          Define the work. Prepare the mind. Protect attention. Close the loop.
        </p>

        <div className="mt-10">
          <Button onClick={onBegin} className="px-8 py-3">
            Enter a Work Chamber
          </Button>
        </div>

        {continuity && (
          <div className="mt-10 w-full max-w-md rounded-md border border-line bg-paper/80 px-5 py-4 text-left">
            <p className="font-sans text-xs uppercase tracking-widest text-stone">
              Where you left off
            </p>
            <p className="mt-2 text-sm text-ink">
              <span className="text-ink-soft">{continuity.projectName} — </span>
              {continuity.nextPhysicalAction}
            </p>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          {continuity && (
            <Button variant="quiet" onClick={onResumeParked}>
              Resume Parked Project
            </Button>
          )}
          <Button variant="quiet" onClick={onReviewHistory}>
            Review Past Sessions
          </Button>
          <Button variant="quiet" onClick={onReviewProjects}>
            Review Projects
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
