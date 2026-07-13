"use client";

import { useState } from "react";
import type { DeepWorkSession } from "@/types";
import { summarizeDay } from "@/lib/heuristics";
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";

interface DailyClosureProps {
  sessions: DeepWorkSession[];
  onHome: () => void;
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-line py-4 last:border-b-0 sm:flex-row sm:gap-6">
      <dt className="w-52 shrink-0 font-sans text-sm text-stone">{term}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

export default function DailyClosure({ sessions, onHome }: DailyClosureProps) {
  // The moment the screen opened defines "today".
  const [openedAt] = useState(() => Date.now());
  const summary = summarizeDay(sessions, openedAt);

  return (
    <Screen>
      <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
        Daily Closure
      </p>
      <h1 className="mt-3 font-serif text-2xl text-ink">
        Today&apos;s Work Is Closed.
      </h1>

      {summary.blocksCompleted === 0 ? (
        <div className="mt-10 rounded-md border border-line bg-paper px-6 py-12 text-center">
          <p className="font-serif text-lg text-ink">
            No blocks were closed today.
          </p>
          <p className="mt-2 text-ink-soft">
            That is a fact, not a verdict. The chamber is ready whenever the
            work is.
          </p>
        </div>
      ) : (
        <>
          <dl className="mt-8 rounded-md border border-line bg-paper px-6 py-2">
            <Row term="Protected minutes">
              {summary.totalProtectedMinutes} min
            </Row>
            <Row term="Blocks closed">{summary.blocksCompleted}</Row>
            <Row term="Sacred Priority">
              {summary.hadSacredPriority
                ? summary.sacredPriorityCompleted
                  ? "Completed"
                  : "Worked, not completed"
                : "None planned today"}
            </Row>
            <Row term="Evidence produced">
              {summary.evidenceProduced.length === 0 ? (
                <span className="text-stone">None recorded</span>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {summary.evidenceProduced.map((e, i) => (
                    <li key={i}>
                      <span className="text-ink-soft">{e.project}: </span>
                      {e.output}
                    </li>
                  ))}
                </ul>
              )}
            </Row>
            <Row term="Most common distraction">
              {summary.mostCommonDistraction ?? (
                <span className="text-stone">
                  Too few captures to call a pattern
                </span>
              )}
            </Row>
            <Row term="Best block">
              {summary.bestBlock ? (
                <span>
                  {summary.bestBlock.setup.projectName} — attention{" "}
                  {summary.bestBlock.attentionQuality === null
                    ? "not measured"
                    : `${summary.bestBlock.attentionQuality}/5`}
                  , {summary.bestBlock.actualMinutes} min
                </span>
              ) : (
                <span className="text-stone">—</span>
              )}
            </Row>
            <Row term="Open loops parked">
              {summary.openLoops.length === 0 ? (
                <span className="text-stone">None recorded</span>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {summary.openLoops.map((loop, i) => (
                    <li key={i} className="whitespace-pre-line">
                      <span className="text-ink-soft">{loop.project}: </span>
                      {loop.note}
                    </li>
                  ))}
                </ul>
              )}
            </Row>
            <Row term="Next first action">
              {summary.nextFirstAction ? (
                <span>
                  <span className="text-ink-soft">
                    {summary.nextFirstAction.project}:{" "}
                  </span>
                  {summary.nextFirstAction.action}
                </span>
              ) : (
                <span className="text-stone">—</span>
              )}
            </Row>
          </dl>
          <p className="mt-3 font-sans text-xs text-stone">
            Best block: highest attention quality; ties go to fewer obeyed
            distractions, then more minutes worked.
          </p>
        </>
      )}

      <p className="mt-12 text-center font-serif italic text-ink-soft">
        Leave the work clean. Return tomorrow.
      </p>

      <div className="mt-8 text-center">
        <Button onClick={onHome} className="px-8">
          Return to StillPoint
        </Button>
      </div>
    </Screen>
  );
}
