"use client";

/**
 * The Seal — a brief, quiet celebration after a block closes. One bell,
 * one drawn enso, one slow breath, the evidence echoed back. Savoring a
 * finished block helps the mind mark deep work as worth returning to.
 * Nothing here scores, counts, or compares — the moment itself is the
 * reward, and the user leaves whenever they are ready.
 */

import { useEffect } from "react";
import type { DeepWorkSession } from "@/types";
import Button from "@/components/ui/Button";
import Enso from "@/components/zen/Enso";
import InkStroke from "@/components/zen/InkStroke";
import { playBell } from "@/lib/bell";
import { useSpokenQuestion } from "@/hooks/useVoiceGuide";

/** One strike per sealed block, even if the screen remounts. */
let lastSealedId: string | null = null;

interface BlockSealProps {
  session: DeepWorkSession;
  onContinue: () => void;
}

export default function BlockSeal({ session, onContinue }: BlockSealProps) {
  useEffect(() => {
    if (lastSealedId === session.id) return;
    lastSealedId = session.id;
    playBell("completion");
  }, [session.id]);

  useSpokenQuestion(
    "This block is sealed. Take one slow breath, and let it register.",
  );

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex max-w-lg animate-fade-up flex-col items-center">
        <Enso className="h-28 w-28 text-jade/80" />

        <p className="mt-10 font-sans text-xs uppercase tracking-[0.35em] text-bronze/90">
          The loop is closed
        </p>
        <h1 className="mt-4 font-serif text-4xl leading-tight text-ink sm:text-5xl">
          This block is sealed.
        </h1>

        {session.outputProduced.trim() !== "" && (
          <p className="mt-6 max-w-md font-serif text-lg italic leading-relaxed text-ink-soft">
            “{session.outputProduced}”
          </p>
        )}

        <InkStroke className="mt-8 h-2.5 w-44 text-stone/60" />

        <p className="mt-8 max-w-sm leading-relaxed text-ink-soft">
          Take one slow breath and let it register:{" "}
          <span className="text-ink">you sat down, and the work exists.</span>
        </p>
        <span
          aria-hidden="true"
          className="mt-6 size-2 animate-bloom rounded-full bg-jade/70"
        />

        <Button onClick={onContinue} className="mt-10 px-8 py-3">
          Receive the Record
        </Button>
      </div>
    </main>
  );
}
