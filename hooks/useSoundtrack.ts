"use client";

/**
 * Drives the ambient soundtrack and remembers the user's choice.
 *
 * The preference lives in a tiny external store read through
 * useSyncExternalStore, which keeps server and client render in sync without a
 * setState-in-effect. Browsers block audio until a user gesture, so when the
 * preference is "on" we attempt to start on mount and also arm a one-time
 * gesture listener; the toggle itself is a gesture, so turning it on always
 * works.
 */

import { useEffect, useSyncExternalStore } from "react";
import { loadSoundtrack, saveSoundtrack } from "@/lib/storage";
import { startAmbience, stopAmbience } from "@/lib/ambience";

let cache: boolean | null = null;
const listeners = new Set<() => void>();

function snapshot(): boolean {
  if (cache === null) cache = loadSoundtrack();
  return cache;
}

// The stored default is on; matching it here avoids a hydration flip in the
// common case.
function serverSnapshot(): boolean {
  return true;
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function setStore(value: boolean): void {
  cache = value;
  saveSoundtrack(value);
  listeners.forEach((l) => l());
}

export function useSoundtrack() {
  const enabled = useSyncExternalStore(subscribe, snapshot, serverSnapshot);

  // When the soundtrack is on, start it. Browsers keep audio suspended until a
  // user gesture, so also listen for the first gesture — but keep listening
  // until the audio is *confirmed* running, and let the effect's own
  // add/cleanup lifecycle re-arm (StrictMode-safe; no persistent latch).
  useEffect(() => {
    if (!enabled) return;

    const onGesture = () => {
      if (!snapshot()) {
        stopListening();
        return;
      }
      void startAmbience().then((started) => {
        if (started) stopListening();
      });
    };
    const stopListening = () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };

    // Eager attempt; if the browser holds it suspended, the listeners remain.
    void startAmbience().then((started) => {
      if (started) stopListening();
    });
    window.addEventListener("pointerdown", onGesture);
    window.addEventListener("keydown", onGesture);
    return stopListening;
  }, [enabled]);

  const toggle = () => {
    const next = !snapshot();
    setStore(next);
    if (next) void startAmbience();
    else stopAmbience();
  };

  return { enabled, toggle };
}
