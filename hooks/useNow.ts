"use client";

/**
 * The current time, read through a tiny external store that ticks twice a
 * minute while any screen is watching it. Render stays pure — components read
 * a cached snapshot instead of calling Date.now() — and a screen left open
 * (e.g. Home holding an appointed return hour) keeps honest time without
 * re-rendering every second.
 */

import { useSyncExternalStore } from "react";

const TICK_MS = 30_000;

let cache: number | null = null;
let timer: number | null = null;
const listeners = new Set<() => void>();

function snapshot(): number {
  if (cache === null) cache = Date.now();
  return cache;
}

// Screens render only after boot, client-side; the server value is never
// shown against real data.
function serverSnapshot(): number {
  return 0;
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  if (timer === null && typeof window !== "undefined") {
    timer = window.setInterval(() => {
      cache = Date.now();
      listeners.forEach((l) => l());
    }, TICK_MS);
  }
  return () => {
    listeners.delete(callback);
    if (listeners.size === 0 && timer !== null) {
      window.clearInterval(timer);
      timer = null;
      cache = null; // re-read the clock the next time someone watches
    }
  };
}

export function useNow(): number {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
