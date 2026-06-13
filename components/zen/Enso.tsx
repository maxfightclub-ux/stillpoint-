/**
 * An enso — the hand-drawn zen circle, intentionally left open.
 * Draws itself on mount; under reduced motion it appears complete.
 */

interface EnsoProps {
  className?: string;
  /** Disable the drawing animation (e.g. for purely decorative backdrops). */
  still?: boolean;
}

export default function Enso({ className = "", still = false }: EnsoProps) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <path
        d="M 62 13 A 47 47 0 1 0 94 26"
        fill="none"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={100}
        className={still ? undefined : "animate-enso-draw"}
      />
      {/* a fainter inner pass, like a second brush hair */}
      <path
        d="M 60 19 A 41 41 0 1 0 88 30"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.35"
        pathLength={100}
        strokeDasharray={100}
        className={still ? undefined : "animate-enso-draw"}
      />
    </svg>
  );
}
