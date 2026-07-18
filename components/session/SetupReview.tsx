"use client";

import type { SessionSetup } from "@/types";
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";
import { formatMinutes } from "@/lib/time";
import { useSpokenQuestion } from "@/hooks/useVoiceGuide";

interface SetupReviewProps {
  setup: SessionSetup;
  onEdit: () => void;
  onPrepare: () => void;
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-line py-4 last:border-b-0 sm:flex-row sm:gap-6">
      <dt className="w-44 shrink-0 font-sans text-sm text-stone">{term}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

export default function SetupReview({
  setup,
  onEdit,
  onPrepare,
}: SetupReviewProps) {
  useSpokenQuestion("This is the block you are committing to.");

  return (
    <Screen>
      <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
        Setup Review
      </p>
      <h1 className="mt-3 font-serif text-3xl text-ink">
        This is the block you are committing to.
      </h1>

      <dl className="relative mt-8 overflow-hidden rounded-md border border-line bg-paper px-6 py-2 before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-bronze/70 before:to-transparent">
        <Row term="Project">{setup.projectName}</Row>
        <Row term="Project type">{setup.projectType}</Row>
        <Row term="Priority">{setup.priority}</Row>
        <Row term="Planned time">
          {formatMinutes(setup.plannedMinutes)}
          {setup.halfBell && (
            <span className="text-ink-soft"> · one soft bell at the midpoint</span>
          )}
        </Row>
        <Row term="Done looks like">{setup.doneLooksLike}</Row>
        <Row term="Next physical action">{setup.nextPhysicalAction}</Row>
        <Row term="Expected distractions">
          {setup.expectedDistractions.join(", ")}
        </Row>
        <Row term="Countermeasure">
          {setup.countermeasure || <span className="text-stone">—</span>}
        </Row>
      </dl>

      <div className="mt-8 flex items-center justify-between">
        <Button variant="quiet" onClick={onEdit}>
          Back and edit
        </Button>
        <Button onClick={onPrepare} className="px-7">
          Prepare the Chamber
        </Button>
      </div>
    </Screen>
  );
}
