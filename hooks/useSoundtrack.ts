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

import { useEffect, useRef, useSyncExternalStore } from "react";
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
  const armed = useRef(false);

  // When the soundtrack is on, start it (browsers may hold it until the first
  // gesture, so arm a one-shot starter too). Runs once.
  useEffect(() => {
    if (!enabled || armed.current) return;
    armed.current = true;
    void startAmbience();
    const onGesture = () => {
      if (snapshot()) void startAmbience();
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
    window.addEventListener("pointerdown", onGesture);
    window.addEventListener("keydown", onGesture);
    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, [enabled]);

  const toggle = () => {
    const next = !snapshot();
    setStore(next);
    if (next) void startAmbience();
    else stopAmbience();
  };

  return { enabled, toggle };
}
