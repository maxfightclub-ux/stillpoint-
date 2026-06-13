"use client";

/**
 * A quietly rotating mantra. Crossfades every ~14 seconds; with rotate=false
 * it shows a single deterministic line.
 */

import { useEffect, useState } from "react";
import { MANTRAS, mantraAt } from "@/lib/mantras";

interface MantraProps {
  className?: string;
  rotate?: boolean;
  /** Deterministic seed used when rotate is false. */
  seed?: number;
}

export default function Mantra({
  className = "",
  rotate = true,
  seed = 0,
}: MantraProps) {
  const [start] = useState(() =>
    rotate ? Math.floor(Math.random() * MANTRAS.length) : 0,
  );
  const [index, setIndex] = useState(start);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!rotate) return;
    let swap: number | undefined;
    const interval = window.setInterval(() => {
      setVisible(false);
      swap = window.setTimeout(() => {
        setIndex((i) => (i + 1) % MANTRAS.length);
        setVisible(true);
      }, 800);
    }, 14000);
    return () => {
      window.clearInterval(interval);
      if (swap) window.clearTimeout(swap);
    };
  }, [rotate]);

  const text = rotate ? MANTRAS[index] : mantraAt(seed);

  return (
    <p
      className={`font-serif italic leading-relaxed text-stone transition-opacity duration-700 ${
        visible ? "opacity-100" : "opacity-0"
      } ${className}`}
    >
      {text}
    </p>
  );
}
