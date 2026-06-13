"use client";

/**
 * Timestamp-derived countdown for the Work Chamber.
 *
 * Remaining time is always computed from the chamber-entry timestamp, so it
 * stays correct when the tab is backgrounded, throttled, or refreshed. The
 * interval only schedules re-renders; it never accumulates time itself.
 */

import { useEffect, useRef, useState } from "react";

export interface ChamberClock {
  remainingSeconds: number;
  elapsedSeconds: number;
  totalSeconds: number;
  expired: boolean;
}

export function useChamberTimer(
  enteredAt: number | null,
  totalSeconds: number,
  onExpire: () => void,
): ChamberClock {
  const [now, setNow] = useState(() => Date.now());
  const expiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    expiredRef.current = false;
    if (enteredAt === null) return;
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 500);
    // Catch up immediately when the tab becomes visible again.
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", tick);
    };
  }, [enteredAt, totalSeconds]);

  const elapsed =
    enteredAt === null ? 0 : Math.max(0, Math.floor((now - enteredAt) / 1000));
  const remaining = Math.max(0, totalSeconds - elapsed);
  const expired = enteredAt !== null && elapsed >= totalSeconds;

  useEffect(() => {
    if (expired && !expiredRef.current) {
      expiredRef.current = true;
      onExpireRef.current();
    }
  }, [expired]);

  return {
    remainingSeconds: remaining,
    elapsedSeconds: Math.min(elapsed, totalSeconds),
    totalSeconds,
    expired,
  };
}
