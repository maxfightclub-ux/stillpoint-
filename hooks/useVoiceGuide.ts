"use client";

/**
 * React bindings for the voice guide: a shared on/off state for the toggle,
 * and a one-line way for a screen to have its question asked aloud.
 */

import { useEffect, useSyncExternalStore } from "react";
import {
  getVoiceEnabled,
  setVoiceEnabled,
  speakQuestion,
  subscribeVoice,
} from "@/lib/voice";

export function useVoiceGuide() {
  const enabled = useSyncExternalStore(
    subscribeVoice,
    getVoiceEnabled,
    // Server snapshot matches the default so hydration never mismatches.
    () => false,
  );
  return {
    enabled,
    toggle: () => setVoiceEnabled(!getVoiceEnabled()),
  };
}

/**
 * Speak the given question when it first appears and whenever it changes.
 * Silent when the guide is off; never used inside the chamber.
 */
export function useSpokenQuestion(text: string): void {
  useEffect(() => {
    speakQuestion(text);
  }, [text]);
}
