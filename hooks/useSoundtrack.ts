"use client";

/**
 * Drives the ambient soundscape and remembers the user's choices — on/off,
 * which soundscape, and volume.
 *
 * The preferences live in a tiny external store read through
 * useSyncExternalStore, which keeps server and client render in sync without a
 * setState-in-effect. Browsers block audio until a user gesture, so when the
 * preference is "on" we attempt to start on mount and also arm a one-time
 * gesture listener; the toggle itself is a gesture, so turning it on always
 * works.
 */

import { useEffect, useSyncExternalStore } from "react";
import type { Soundscape, SoundtrackPrefs } from "@/types";
import {
  DEFAULT_SOUNDTRACK_PREFS,
  loadSoundtrackPrefs,
  saveSoundtrackPrefs,
} from "@/lib/storage";
import {
  setAmbienceScape,
  setAmbienceVolume,
  startAmbience,
  stopAmbience,
} from "@/lib/ambience";

let cache: SoundtrackPrefs | null = null;
const listeners = new Set<() => void>();

function snapshot(): SoundtrackPrefs {
  if (cache === null) cache = loadSoundtrackPrefs();
  return cache;
}

// The stored default; matching it here avoids a hydration flip in the common
// case. Must be a stable reference for useSyncExternalStore.
function serverSnapshot(): SoundtrackPrefs {
  return DEFAULT_SOUNDTRACK_PREFS;
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function setStore(value: SoundtrackPrefs): void {
  cache = value;
  saveSoundtrackPrefs(value);
  listeners.forEach((l) => l());
}

export function useSoundtrack() {
  const prefs = useSyncExternalStore(subscribe, snapshot, serverSnapshot);

  // Keep the engine's scape and volume in step with the preference, whether
  // or not audio is currently allowed to play. Runs before the start effect
  // below, so the first start builds the right scape at the right level.
  useEffect(() => {
    setAmbienceScape(prefs.scape);
  }, [prefs.scape]);
  useEffect(() => {
    setAmbienceVolume(prefs.volume);
  }, [prefs.volume]);

  // When the soundtrack is on, start it. Browsers keep audio suspended until a
  // user gesture, so also listen for the first gesture — but keep listening
  // until the audio is *confirmed* running, and let the effect's own
  // add/cleanup lifecycle re-arm (StrictMode-safe; no persistent latch).
  useEffect(() => {
    if (!prefs.enabled) return;

    const onGesture = () => {
      if (!snapshot().enabled) {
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
  }, [prefs.enabled]);

  const toggle = () => {
    const next = { ...snapshot(), enabled: !snapshot().enabled };
    setStore(next);
    if (next.enabled) void startAmbience();
    else stopAmbience();
  };

  // Choosing a sound is choosing to hear it — selecting a scape while muted
  // also turns the soundtrack on. The selection itself is the user gesture,
  // so the context can start immediately.
  const setScape = (scape: Soundscape) => {
    setStore({ ...snapshot(), scape, enabled: true });
    setAmbienceScape(scape);
    void startAmbience();
  };

  const setVolume = (volume: number) => {
    setStore({ ...snapshot(), volume });
    setAmbienceVolume(volume);
  };

  return {
    enabled: prefs.enabled,
    scape: prefs.scape,
    volume: prefs.volume,
    toggle,
    setScape,
    setVolume,
  };
}
