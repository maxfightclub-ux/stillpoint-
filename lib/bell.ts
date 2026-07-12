/**
 * The chamber bell — a synthesized bonshō (temple bell) strike.
 *
 * What makes it sound like a bell rather than a piano note:
 *  - inharmonic partials (singing-bowl ratios ~1 : 2.76 : 5.18 : 8.16),
 *    not the harmonic series of a struck string;
 *  - each partial is a detuned pair, producing the slow beating shimmer
 *    of bronze;
 *  - a brief band-passed noise burst for the mallet contact;
 *  - a deep fundamental and a very long decay.
 *
 * Uses the Web Audio API directly (no assets, no network). Every call is
 * wrapped so blocked or unavailable audio can never break the app.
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

/**
 * Create and resume the AudioContext during a user gesture so that a bell
 * scheduled moments later (after the quote is shown) is allowed to sound.
 */
export function ensureBellReady(): void {
  try {
    const ctx = getContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  } catch {
    // ignore
  }
}

interface BellPartial {
  ratio: number;
  gain: number;
  decay: number;
}

/** Singing-bowl / bonshō partials: inharmonic, long-ringing low modes. */
const PARTIALS: BellPartial[] = [
  { ratio: 1.0, gain: 0.5, decay: 11 },
  { ratio: 2.76, gain: 0.22, decay: 8 },
  { ratio: 5.18, gain: 0.09, decay: 5.5 },
  { ratio: 8.16, gain: 0.035, decay: 3.5 },
];

/** Hz offset between the detuned pair of each partial — the bronze shimmer. */
const BEAT_HZ = 0.9;

function strike(ctx: AudioContext, fundamental: number, when: number): void {
  const master = ctx.createGain();
  master.gain.value = 0.85;
  master.connect(ctx.destination);

  // Mallet contact: a short band-passed noise thump.
  const noiseSeconds = 0.09;
  const buffer = ctx.createBuffer(
    1,
    Math.ceil(ctx.sampleRate * noiseSeconds),
    ctx.sampleRate,
  );
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = "bandpass";
  bandpass.frequency.value = fundamental * 3;
  bandpass.Q.value = 0.8;
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.18, when);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, when + noiseSeconds);
  noise.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(master);
  noise.start(when);

  // The ringing body: detuned pairs of inharmonic partials.
  for (const partial of PARTIALS) {
    for (const offset of [-BEAT_HZ / 2, BEAT_HZ / 2]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = fundamental * partial.ratio + offset;
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(partial.gain / 2, when + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + partial.decay);
      osc.connect(gain);
      gain.connect(master);
      osc.start(when);
      osc.stop(when + partial.decay + 0.3);
    }
  }
}

/** Deep bell: G3 fundamental — low enough to feel, high enough for laptops. */
const FUNDAMENTAL = 196;

/**
 * The half-bell — one distant, higher, quieter strike at the block's
 * midpoint. Deliberately a different voice from the bonshō thresholds
 * (single strike, D5 region, short decay, low gain) so it can never be
 * misread as "the block is over".
 */
export function playHalfBell(): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const ring = () => {
      try {
        const now = ctx.currentTime;
        const master = ctx.createGain();
        master.gain.value = 0.3;
        master.connect(ctx.destination);
        for (const p of [
          { ratio: 1, gain: 0.4, decay: 2.6 },
          { ratio: 2.76, gain: 0.1, decay: 1.6 },
        ]) {
          for (const offset of [-0.6, 0.6]) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.value = 587.33 * p.ratio + offset;
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(p.gain / 2, now + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
            osc.connect(gain);
            gain.connect(master);
            osc.start(now);
            osc.stop(now + p.decay + 0.3);
          }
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

export function playBell(kind: "entry" | "completion"): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const ring = () => {
      try {
        const now = ctx.currentTime;
        // Temple bells re-strike the same deep note; completion strikes twice.
        strike(ctx, FUNDAMENTAL, now);
        if (kind === "completion") {
          strike(ctx, FUNDAMENTAL, now + 2.4);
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
