/**
 * The chamber bell — a synthesized temple-bowl strike for entry and
 * completion.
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
    return audioContext;
  } catch {
    return null;
  }
}

interface Partial {
  ratio: number;
  gain: number;
}

/** A bowl strike: a fundamental with quieter inharmonic partials, slow decay. */
function strike(ctx: AudioContext, fundamental: number, when: number): void {
  const partials: Partial[] = [
    { ratio: 1, gain: 0.5 },
    { ratio: 2.0, gain: 0.18 },
    { ratio: 2.92, gain: 0.09 },
    { ratio: 4.07, gain: 0.04 },
  ];
  for (const p of partials) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = fundamental * p.ratio;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(p.gain, when + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 4.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + 4.8);
  }
}

export function playBell(kind: "entry" | "completion"): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const ring = () => {
      try {
        const now = ctx.currentTime;
        if (kind === "entry") {
          // One low strike: the chamber opens.
          strike(ctx, 293.66, now);
        } else {
          // Two strikes, the second a fifth above: the work is complete.
          strike(ctx, 293.66, now);
          strike(ctx, 440, now + 1.4);
        }
      } catch {
        // ignore
      }
    };
    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(ring)
        .catch(() => {});
    } else {
      ring();
    }
  } catch {
    // Audio blocked or unsupported — silently do nothing.
  }
}
