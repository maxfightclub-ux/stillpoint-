"use client";

/**
 * A quiet, always-present control cluster for the ambient sound: a one-click
 * mute toggle and a small disclosure holding the soundscape choice and
 * volume. Fixed to the top-right of every screen, mirroring the Home button.
 */

import { useEffect, useRef, useState } from "react";
import { SOUNDSCAPE_LABELS, SOUNDSCAPES } from "@/types";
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

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`size-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9.5 12 15l6-5.5" />
    </svg>
  );
}

export default function SoundtrackToggle() {
  const { enabled, scape, volume, toggle, setScape, setVolume } =
    useSoundtrack();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const optionsButtonRef = useRef<HTMLButtonElement | null>(null);

  // The options panel closes on Escape (returning focus to its button) and on
  // any press outside the cluster.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        rootRef.current &&
        e.target instanceof Node &&
        !rootRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        optionsButtonRef.current?.focus();
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="fixed right-4 top-4 z-40 font-sans">
      <div className="flex items-center">
        <button
          type="button"
          onClick={toggle}
          aria-pressed={enabled}
          aria-label={
            enabled ? "Turn the soundtrack off" : "Turn the soundtrack on"
          }
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs uppercase tracking-[0.2em] text-stone transition-colors duration-150 hover:text-ink"
        >
          <SoundIcon on={enabled} />
          <span className="hidden sm:inline">{enabled ? "Sound" : "Muted"}</span>
        </button>
        <button
          ref={optionsButtonRef}
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="soundscape-options"
          aria-label="Soundscape options"
          className="rounded-md p-1.5 text-stone transition-colors duration-150 hover:text-ink"
        >
          <ChevronIcon open={open} />
        </button>
      </div>

      {open && (
        <div
          id="soundscape-options"
          className="absolute right-0 top-full mt-2 w-56 rounded-md border border-line bg-paper p-4 text-left shadow-lg shadow-black/30"
        >
          <fieldset>
            <legend className="text-xs uppercase tracking-widest text-stone">
              Soundscape
            </legend>
            <div className="mt-2 flex flex-col gap-0.5">
              {SOUNDSCAPES.map((s) => (
                <label
                  key={s}
                  className={`flex cursor-pointer items-center gap-2.5 rounded px-1.5 py-1.5 text-sm transition-colors duration-150 ${
                    s === scape ? "text-ink" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  <input
                    type="radio"
                    name="soundscape"
                    value={s}
                    checked={s === scape}
                    onChange={() => setScape(s)}
                    className="accent-jade"
                  />
                  {SOUNDSCAPE_LABELS[s]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-4">
            <label
              htmlFor="soundscape-volume"
              className="text-xs uppercase tracking-widest text-stone"
            >
              Volume
            </label>
            <input
              id="soundscape-volume"
              type="range"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => setVolume(Number(e.target.value) / 100)}
              className="mt-2 w-full accent-jade"
            />
          </div>
          {!enabled && (
            <p className="mt-3 text-xs leading-relaxed text-stone">
              Sound is off — choosing a soundscape turns it on.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
