"use client";

/**
 * The short reset between blocks on the same project. Continuity is kept;
 * the user is never dropped straight into another timer.
 */

import type { DeepWorkSession } from "@/types";
import Button from "@/components/ui/Button";
import Screen from "@/components/ui/Screen";
import Mantra from "@/components/zen/Mantra";

interface ContinueResetProps {
  session: DeepWorkSession;
  onDefineNextBlock: () => void;
}

export default function ContinueReset({
  session,
  onDefineNextBlock,
}: ContinueResetProps) {
  return (
    <Screen width="max-w-xl">
      <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center">
        <p className="font-sans text-xs uppercase tracking-[0.35em] text-stone">
          Between blocks
        </p>
        <h1 className="mt-8 font-serif text-3xl text-ink">
          Stand up. Loosen the shoulders. Look away from the screen.
        </h1>
        <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-soft">
          A short reset keeps the next block clean. The project waits;
          continuity is preserved.
        </p>

        <div className="mt-10 w-full max-w-md rounded-md border border-line bg-paper px-5 py-4 text-left">
          <p className="font-sans text-xs uppercase tracking-widest text-stone">
            {session.setup.projectName} — preserved next action
          </p>
          <p className="mt-2 text-ink">{session.nextPhysicalAction}</p>
        </div>

        <div className="mt-12">
          <Button onClick={onDefineNextBlock} className="px-8">
            Define the next visible result
          </Button>
        </div>

        <Mantra rotate className="mt-12 max-w-sm text-sm" />
      </div>
    </Screen>
  );
}
