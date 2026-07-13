"use client";

import type { DeepWorkSession } from "@/types";
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";

interface BlockCompleteProps {
  session: DeepWorkSession;
  onContinueProject: () => void;
  onSwitchProject: () => void;
  onEndWorkCycle: () => void;
  onReviewHistory: () => void;
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-line py-3.5 last:border-b-0 sm:flex-row sm:gap-6">
      <dt className="w-52 shrink-0 font-sans text-sm text-stone">{term}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

/** An honest rating: the number the user chose, or "Not measured" — never a stand-in. */
function ratingText(value: number | null): string {
  return value === null ? "Not measured" : String(value);
}

export default function BlockComplete({
  session,
  onContinueProject,
  onSwitchProject,
  onEndWorkCycle,
  onReviewHistory,
}: BlockCompleteProps) {
  const captured = session.distractions.length;
  const obeyed = session.distractions.filter((d) => d.obeyed).length;

  return (
    <Screen>
      <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
        Block Complete
      </p>
      <h1 className="mt-3 font-serif text-2xl text-ink">Block Complete</h1>
      <p className="mt-2 text-ink-soft">
        You protected attention and produced evidence.
      </p>

      <dl className="mt-8 rounded-md border border-line bg-paper px-6 py-2">
        <Row term="Project">{session.setup.projectName}</Row>
        <Row term="Planned minutes">{session.setup.plannedMinutes}</Row>
        <Row term="Actual minutes">{session.actualMinutes}</Row>
        <Row term="Intended result">{session.setup.doneLooksLike}</Row>
        <Row term="Completion status">
          {session.completionStatus}
          {session.earlyExitReason && (
            <span className="text-ink-soft">
              {" "}
              · ended early — {session.earlyExitReason.toLowerCase()}
            </span>
          )}
        </Row>
        <Row term="Output produced">{session.outputProduced}</Row>
        <Row term="Distractions captured">{captured}</Row>
        <Row term="Distractions obeyed">{obeyed}</Row>
        <Row term="Attention quality">
          {session.attentionQuality === null
            ? "Not measured"
            : `${session.attentionQuality} / 5`}
        </Row>
        <Row term="Energy">
          {ratingText(session.setup.energyBefore)} →{" "}
          {ratingText(session.energyAfter)}
        </Row>
        <Row term="Clarity">
          {ratingText(session.setup.clarityBefore)} →{" "}
          {ratingText(session.clarityAfter)}
        </Row>
        <Row term="Next physical action">{session.nextPhysicalAction}</Row>
        {session.storedWhere && (
          <Row term="Stored at">{session.storedWhere}</Row>
        )}
      </dl>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button onClick={onContinueProject}>Continue This Project</Button>
        <Button variant="secondary" onClick={onSwitchProject}>
          Switch Project
        </Button>
        <Button variant="secondary" onClick={onEndWorkCycle}>
          End Work Cycle
        </Button>
        <Button variant="quiet" onClick={onReviewHistory}>
          Review Past Sessions
        </Button>
      </div>

      <p className="mt-12 text-center font-serif italic text-ink-soft">
        Evidence over intention.
      </p>
    </Screen>
  );
}
