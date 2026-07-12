"use client";

/**
 * A quiet ink-wash horizon with drifting mist, fixed at the foot of every
 * screen — and it keeps the real hour. Before dawn the ridges pale and the
 * mist thickens; by day the greens settle; dusk warms the far ridge with
 * bronze; at night a low moon and a few faint stars appear. The scene is
 * frozen while the user is inside the chamber so nothing shifts mid-block.
 * Pure inline SVG — no assets, no network. Decorative only.
 */

import { useEffect, useRef, useState } from "react";

type Band = "night" | "dawn" | "day" | "dusk";

function bandFor(hour: number): Band {
  if (hour >= 21 || hour < 5) return "night";
  if (hour < 8) return "dawn";
  if (hour < 17) return "day";
  return "dusk";
}

interface SceneVariant {
  farFill: string;
  farOpacity: number;
  midOpacity: number;
  mistOpacity: number;
  nearOpacity: number;
  moon: boolean;
  stars: boolean;
}

const VARIANTS: Record<Band, SceneVariant> = {
  night: {
    farFill: "#8fc2a3",
    farOpacity: 0.03,
    midOpacity: 0.1,
    mistOpacity: 0.02,
    nearOpacity: 0.9,
    moon: true,
    stars: true,
  },
  dawn: {
    farFill: "#8fc2a3",
    farOpacity: 0.07,
    midOpacity: 0.1,
    mistOpacity: 0.05,
    nearOpacity: 0.82,
    moon: false,
    stars: false,
  },
  day: {
    farFill: "#8fc2a3",
    farOpacity: 0.05,
    midOpacity: 0.13,
    mistOpacity: 0.03,
    nearOpacity: 0.85,
    moon: false,
    stars: false,
  },
  dusk: {
    farFill: "#b09660",
    farOpacity: 0.06,
    midOpacity: 0.14,
    mistOpacity: 0.035,
    nearOpacity: 0.85,
    moon: false,
    stars: false,
  },
};

const STARS: ReadonlyArray<[number, number, number]> = [
  [180, 60, 1.2],
  [420, 34, 0.9],
  [702, 82, 1.1],
  [968, 40, 0.8],
  [1246, 66, 1.2],
  [1372, 118, 0.9],
];

interface ZenSceneProps {
  /** Hold the current hour's scene still (used inside the Work Chamber). */
  frozen?: boolean;
}

export default function ZenScene({ frozen = false }: ZenSceneProps) {
  const [band, setBand] = useState<Band>(() => bandFor(new Date().getHours()));
  const frozenRef = useRef(frozen);

  useEffect(() => {
    frozenRef.current = frozen;
  }, [frozen]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (!frozenRef.current) {
        setBand(bandFor(new Date().getHours()));
      }
    }, 5 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, []);

  const v = VARIANTS[band];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 select-none overflow-hidden"
    >
      <svg
        key={band}
        viewBox="0 0 1440 320"
        preserveAspectRatio="xMidYMax slice"
        className="block h-[30vh] w-full animate-fade-in"
      >
        {/* night sky: a low moon and a few faint stars */}
        {v.moon && (
          <g>
            <circle cx="1150" cy="72" r="34" fill="#e9e5d6" opacity="0.05" />
            <circle cx="1150" cy="72" r="22" fill="#e9e5d6" opacity="0.1" />
          </g>
        )}
        {v.stars &&
          STARS.map(([x, y, r]) => (
            <circle
              key={`${x}-${y}`}
              cx={x}
              cy={y}
              r={r}
              fill="#e9e5d6"
              opacity="0.16"
              className="animate-bloom"
            />
          ))}

        {/* far ridge — soft rolling curves */}
        <path
          d="M0 220 C 140 150, 260 200, 400 175 S 660 110, 820 170 S 1100 200, 1240 150 S 1390 185, 1440 170 L1440 320 L0 320 Z"
          fill={v.farFill}
          opacity={v.farOpacity}
        />

        {/* drifting mist band */}
        <g className="animate-mist">
          <rect
            x="-140"
            y="208"
            width="1720"
            height="30"
            rx="15"
            fill="#e9e5d6"
            opacity={v.mistOpacity}
          />
          <rect
            x="40"
            y="244"
            width="1520"
            height="22"
            rx="11"
            fill="#e9e5d6"
            opacity={v.mistOpacity * 0.8}
          />
        </g>

        {/* mid ridge */}
        <path
          d="M0 280 C 180 215, 340 265, 520 240 S 800 185, 980 245 S 1240 270, 1360 230 L1440 250 L1440 320 L0 320 Z"
          fill="#3f6b52"
          opacity={v.midOpacity}
        />

        {/* near bank, darkest — grounds the page */}
        <path
          d="M0 320 C 220 290, 420 312, 640 300 S 1040 282, 1260 306 L1440 295 L1440 320 Z"
          fill="#0a120d"
          opacity={v.nearOpacity}
        />
      </svg>
    </div>
  );
}
