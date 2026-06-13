"use client";

/**
 * A quiet, always-present control to turn the ambient soundtrack on or off.
 * Fixed to the top-right of every screen, mirroring the Home button.
 */

import { useSoundtrack } from "@/hooks/useSoundtrack";

function SoundIcon({ on }: { on: boolean }) {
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
      {/* speaker */}
      <path d="M4 9.5v5h3l4.5 3.5V6L7 9.5H4Z" />
      {on ? (
        <>
          <path d="M15.5 9a4 4 0 0 1 0 6" />
          <path d="M18 6.5a7.5 7.5 0 0 1 0 11" opacity="0.7" />
        </>
      ) : (
        <path d="M16 9.5l4 5M20 9.5l-4 5" opacity="0.8" />
      )}
    </svg>
  );
}

export default function SoundtrackToggle() {
  const { enabled, toggle } = useSoundtrack();

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      aria-label={
        enabled ? "Turn the soundtrack off" : "Turn the soundtrack on"
      }
      className="fixed right-4 top-4 z-40 flex items-center gap-1.5 rounded-md px-2 py-1 font-sans text-xs uppercase tracking-[0.2em] text-stone transition-colors duration-150 hover:text-ink"
    >
      <SoundIcon on={enabled} />
      <span className="hidden sm:inline">{enabled ? "Sound" : "Muted"}</span>
    </button>
  );
}
