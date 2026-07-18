/**
 * A single sumi-e brush stroke — a quiet horizontal divider. Drawn inline
 * (no assets): one loaded ink bar with a tapered belly, and a dry-brush
 * hair trailing above it.
 */

interface InkStrokeProps {
  className?: string;
}

export default function InkStroke({ className = "" }: InkStrokeProps) {
  return (
    <svg
      viewBox="0 0 400 14"
      preserveAspectRatio="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M4 8 C 60 4, 130 3.2, 200 5 C 275 6.8, 340 6.2, 396 4.4 C 340 9, 260 10.4, 190 9.4 C 120 8.4, 50 9.6, 4 8 Z"
        fill="currentColor"
        opacity="0.55"
      />
      <path
        d="M14 5.6 C 90 3, 180 2.8, 250 4.2 C 310 5.4, 355 4.8, 388 3.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.28"
      />
    </svg>
  );
}
