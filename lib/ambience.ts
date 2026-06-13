/**
 * The ambient soundtrack — a gentle rolling brook and a quiet forest,
 * synthesized entirely with the Web Audio API. No audio files, no network.
 *
 * The water is NOT filtered noise (that always reads as a shower / white
 * noise). It is built the way running water actually sounds: a dense stream of
 * tiny "bubble" events, each a short sine whose pitch rises as it decays —
 * p(t) ≈ A·sin(2π·f(t)·t)·e^(−βt), with f sweeping upward. Many overlapping
 * bubbles of randomized pitch and timing make a trickling, babbling brook. The
 * forest adds a very soft low air bed and sparse, randomized birdsong.
 *
 * Everything is wrapped so that blocked or unavailable audio can never break
 * the app.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let waterBus: GainNode | null = null;
let graphBuilt = false;
let running = false;
let birdTimer: number | null = null;
let bubbleTimer: number | null = null;
let suspendTimer: number | null = null;
// The user's intended state. Because startAmbience awaits context.resume(), a
// stop can land mid-start; this flag lets the start's continuation bail so the
// most recent intent always wins (otherwise muting can be undone by an
// in-flight start — the "mute does nothing" bug).
let intendedOn = false;

const TARGET_VOLUME = 0.42;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    return ctx;
  } catch {
    return null;
  }
}

function noiseBuffer(context: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function buildGraph(context: AudioContext): void {
  master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);

  // The water bus — every bubble plays through here, softened by a gentle
  // lowpass so the brook is round, not splashy.
  const waterLP = context.createBiquadFilter();
  waterLP.type = "lowpass";
  waterLP.frequency.value = 4200;
  waterLP.connect(master);
  waterBus = context.createGain();
  waterBus.gain.value = 0.5;
  waterBus.connect(waterLP);

  // The forest air — a very soft, deep, breathing bed. Lowpassed hard so it is
  // air, not hiss.
  const wind = context.createBufferSource();
  wind.buffer = noiseBuffer(context, 5);
  wind.loop = true;
  const windLP = context.createBiquadFilter();
  windLP.type = "lowpass";
  windLP.frequency.value = 340;
  const windGain = context.createGain();
  windGain.gain.value = 0.02;
  wind.connect(windLP);
  windLP.connect(windGain);
  windGain.connect(master);
  const breath = context.createOscillator();
  breath.frequency.value = 0.05;
  const breathDepth = context.createGain();
  breathDepth.gain.value = 0.012;
  breath.connect(breathDepth);
  breathDepth.connect(windGain.gain);
  breath.start();
  wind.start();
}

/** A single water bubble — a short sine that rises in pitch as it decays. */
function bubble(context: AudioContext, bus: AudioNode): void {
  const t = context.currentTime;
  // Smaller bubbles ring higher; skew toward the brighter "trickle" range.
  const f0 = 550 + Math.pow(Math.random(), 0.7) * 2100;
  const rise = 1.25 + Math.random() * 0.85; // collapses upward in pitch
  const dur = 0.014 + Math.random() * 0.055;

  const osc = context.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(f0 * rise, t + dur);

  const gain = context.createGain();
  const amp = 0.05 + Math.random() * 0.1;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(amp, t + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.012);

  let out: AudioNode = bus;
  if (typeof context.createStereoPanner === "function") {
    const pan = context.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    pan.connect(bus);
    out = pan;
  }
  osc.connect(gain);
  gain.connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function scheduleBubbles(): void {
  if (!running || !ctx || !waterBus) return;
  try {
    bubble(ctx, waterBus);
    // A second bubble part of the time, for fuller patches of flow.
    if (Math.random() < 0.5) bubble(ctx, waterBus);
  } catch {
    // ignore a single failed bubble
  }
  // ~12–25 bubbles a second — a gentle, continuous trickle.
  const next = 20 + Math.random() * 55;
  bubbleTimer = window.setTimeout(scheduleBubbles, next);
}

/** A single short bird call — a few swept notes, softly panned. */
function chirp(context: AudioContext, out: AudioNode): void {
  const now = context.currentTime;
  let dest: AudioNode = out;
  if (typeof context.createStereoPanner === "function") {
    const pan = context.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(out);
    dest = pan;
  }
  const notes = 2 + Math.floor(Math.random() * 3); // 2–4
  const base = 1900 + Math.random() * 1900;
  for (let i = 0; i < notes; i++) {
    const t = now + i * (0.07 + Math.random() * 0.07);
    const osc = context.createOscillator();
    osc.type = Math.random() < 0.5 ? "sine" : "triangle";
    const f = base * (0.92 + Math.random() * 0.16);
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(
      f * (1.12 + Math.random() * 0.4),
      t + 0.05,
    );
    osc.frequency.exponentialRampToValueAtTime(f * 0.88, t + 0.12);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.11, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + 0.18);
  }
}

function scheduleBirds(): void {
  if (!running || !ctx || !master) return;
  try {
    chirp(ctx, master);
  } catch {
    // ignore a single failed call
  }
  // Sparse but present: the next bird in 2–6.5 seconds.
  const next = 2000 + Math.random() * 4500;
  birdTimer = window.setTimeout(scheduleBirds, next);
}

/**
 * Begin (or resume) the soundtrack. Safe to call repeatedly. Resolves to true
 * only when the context is actually running (audible) — browsers keep it
 * suspended until a user gesture, so callers use this to know whether to keep
 * waiting for a gesture.
 */
export async function startAmbience(): Promise<boolean> {
  try {
    intendedOn = true;
    const context = getContext();
    if (!context) return false;
    if (suspendTimer !== null) {
      window.clearTimeout(suspendTimer);
      suspendTimer = null;
    }
    if (!graphBuilt) {
      buildGraph(context);
      graphBuilt = true;
    }
    if (context.state === "suspended") {
      await context.resume().catch(() => {});
    }
    // A stop landed while we were resuming — honour the newer intent.
    if (!intendedOn) return false;
    running = true;
    if (master) {
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
      master.gain.linearRampToValueAtTime(TARGET_VOLUME, now + 2);
    }
    if (bubbleTimer === null) {
      bubbleTimer = window.setTimeout(scheduleBubbles, 60);
    }
    if (birdTimer === null) {
      birdTimer = window.setTimeout(scheduleBirds, 1500 + Math.random() * 2500);
    }
    return context.state === "running";
  } catch {
    // Audio blocked or unsupported — silently do nothing.
    return false;
  }
}

/** Fade the soundtrack out and quiet the context to save CPU. */
export function stopAmbience(): void {
  try {
    intendedOn = false;
    running = false;
    if (birdTimer !== null) {
      window.clearTimeout(birdTimer);
      birdTimer = null;
    }
    if (bubbleTimer !== null) {
      window.clearTimeout(bubbleTimer);
      bubbleTimer = null;
    }
    const context = ctx;
    if (!context || !master) return;
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0.0001, now + 0.9);
    // Suspend after the fade so nothing keeps the CPU busy.
    suspendTimer = window.setTimeout(() => {
      try {
        if (!intendedOn && context.state === "running") {
          void context.suspend().catch(() => {});
        }
      } catch {
        // ignore
      }
    }, 1100);
  } catch {
    // ignore
  }
}
