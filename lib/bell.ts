/**
 * Optional quiet bell for chamber entry and completion.
 *
 * Uses the Web Audio API directly (no assets, no network). Every call is
 * wrapped so that blocked or unavailable audio can never break the app —
 * sound is a courtesy, never a requirement.
 */

let audioContext: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!audioContext) {
      audioContext = new AudioContext();
    }
    if (audioContext.state === "suspended") {
      void audioContext.resume().catch(() => {});
    }
    return audioContext;
  } catch {
    return null;
  }
}

/** A single soft strike with a slow decay, like a small standing bell. */
export function playBell(kind: "entry" | "completion"): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Entry is a single low tone; completion adds a gentle fifth above it.
    const frequencies = kind === "entry" ? [392] : [392, 587.33];
    for (const freq of frequencies) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 2.6);
    }
  } catch {
    // Audio blocked or unsupported — silently do nothing.
  }
}
