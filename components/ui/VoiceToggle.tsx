"use client";

/**
 * A quiet, always-present toggle for the voice guide — the calm baritone
 * that asks each ceremony question aloud. Sits beside the soundtrack
 * cluster in the top-right of every screen.
 */

import { useVoiceGuide } from "@/hooks/useVoiceGuide";
import { VOICE_GUIDE_ENABLED } from "@/lib/voice";

function VoiceIcon({ on }: { on: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* a speech bubble */}
      <path d="M4 6.5h16v10H11l-4.5 3v-3H4v-10Z" />
      {on ? (
        <>
          <path d="M8 10.5h8" />
          <path d="M8 13h5" opacity="0.7" />
        </>
      ) : (
        <path d="M9 9.5l6 5M15 9.5l-6 5" opacity="0.8" />
      )}
    </svg>
  );
}

export default function VoiceToggle() {
  const { enabled, toggle } = useVoiceGuide();
  // The spoken guide is disabled (see VOICE_GUIDE_ENABLED) — render nothing.
  if (!VOICE_GUIDE_ENABLED) return null;
  return (
    <div className="fixed right-[4.75rem] top-4 z-40 font-sans sm:right-[10.5rem]">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={enabled}
        aria-label={
          enabled ? "Turn the voice guide off" : "Turn the voice guide on"
        }
        className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs uppercase tracking-[0.2em] text-stone transition-colors duration-150 hover:text-ink"
      >
        <VoiceIcon on={enabled} />
        <span className="hidden sm:inline">{enabled ? "Voice" : "Silent"}</span>
      </button>
    </div>
  );
}
