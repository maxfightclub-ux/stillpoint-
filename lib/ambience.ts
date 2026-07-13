/**
 * The ambient soundscapes — four quiet natural environments synthesized
 * entirely with the Web Audio API. No audio files, no network.
 *
 * Each soundscape is a builder that assembles its node graph behind a private
 * gain bus and returns a teardown handle. Switching soundscapes crossfades
 * the buses and fully releases the old graph (sources stopped, timers
 * cleared, nodes disconnected), so scapes never stack or leak.
 *
 * - brook — running water built the way it actually sounds: a dense stream
 *   of tiny "bubble" events, each a short sine whose pitch rises as it
 *   decays — p(t) ≈ A·sin(2π·f(t)·t)·e^(−βt). Many overlapping bubbles of
 *   randomized pitch and timing make a trickling, babbling brook, with a
 *   soft forest-air bed and sparse birdsong. (The water is NOT filtered
 *   noise — that always reads as a shower.)
 * - rain — a soft patter: a low breathing wash, a faint high sheen, and a
 *   constant scatter of individual droplet taps, each a tiny bandpassed
 *   noise burst; once in a while a drop lands on water and rings as a small
 *   descending plink.
 * - night — a still summer night: a deep air bed, three cricket voices
 *   (each a train of rapid pulses at its own pitch, pace, and stereo
 *   position), and, rarely, a distant two-note owl.
 * - pines — wind through pines: bandpassed noise layers whose center
 *   frequencies wander and whose loudness breathes on slow independent
 *   cycles, with a long gust swelling through every ten to twenty seconds.
 *
 * Everything is wrapped so that blocked or unavailable audio can never break
 * the app.
 */

import type { Soundscape } from "@/types";

interface ScapeHandle {
  stop(): void;
}

type ScapeBuilder = (context: AudioContext, out: GainNode) => ScapeHandle;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let masterBuilt = false;
let suspendTimer: number | null = null;
// The user's intended state. Because startAmbience awaits context.resume(), a
// stop can land mid-start; this flag lets the start's continuation bail so the
// most recent intent always wins (otherwise muting can be undone by an
// in-flight start — the "mute does nothing" bug).
let intendedOn = false;
let desiredScape: Soundscape = "brook";
let userVolume = 1;
let active: { name: Soundscape; bus: GainNode; handle: ScapeHandle } | null =
  null;

/** The loudness ceiling; the user's volume choice scales beneath it. */
const CEILING = 0.42;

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

/** A slow sine wired into an AudioParam; returned so it can be stopped. */
function lfo(
  context: AudioContext,
  rate: number,
  depth: number,
  param: AudioParam,
): OscillatorNode {
  const osc = context.createOscillator();
  osc.frequency.value = rate;
  const gain = context.createGain();
  gain.gain.value = depth;
  osc.connect(gain);
  gain.connect(param);
  osc.start();
  return osc;
}

/**
 * Route a short-lived event through a stereo position when panning is
 * supported. The event's nodes are garbage-collected once it ends.
 */
function panned(context: AudioContext, out: AudioNode, position?: number): AudioNode {
  if (typeof context.createStereoPanner !== "function") return out;
  const pan = context.createStereoPanner();
  pan.pan.value = position ?? Math.random() * 1.4 - 0.7;
  pan.connect(out);
  return pan;
}

/* ------------------------------------------------------------------ */
/* Brook                                                               */
/* ------------------------------------------------------------------ */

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

  osc.connect(gain);
  gain.connect(panned(context, bus));
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** A single short bird call — a few swept notes, softly panned. */
function chirp(context: AudioContext, out: AudioNode): void {
  const now = context.currentTime;
  const dest = panned(context, out, Math.random() * 1.6 - 0.8);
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

function buildBrook(context: AudioContext, out: GainNode): ScapeHandle {
  let alive = true;
  let bubbleTimer: number | null = null;
  let birdTimer: number | null = null;

  // The water bus — every bubble plays through here, softened by a gentle
  // lowpass so the brook is round, not splashy.
  const waterLP = context.createBiquadFilter();
  waterLP.type = "lowpass";
  waterLP.frequency.value = 4200;
  waterLP.connect(out);
  const waterBus = context.createGain();
  waterBus.gain.value = 0.5;
  waterBus.connect(waterLP);

  // The forest air — a very soft, deep, breathing bed. Lowpassed hard so it
  // is air, not hiss.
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
  windGain.connect(out);
  const breath = lfo(context, 0.05, 0.012, windGain.gain);
  wind.start();

  const scheduleBubbles = () => {
    if (!alive) return;
    try {
      bubble(context, waterBus);
      // A second bubble part of the time, for fuller patches of flow.
      if (Math.random() < 0.5) bubble(context, waterBus);
    } catch {
      // ignore a single failed bubble
    }
    // ~12–25 bubbles a second — a gentle, continuous trickle.
    bubbleTimer = window.setTimeout(scheduleBubbles, 20 + Math.random() * 55);
  };

  const scheduleBirds = () => {
    if (!alive) return;
    try {
      chirp(context, out);
    } catch {
      // ignore a single failed call
    }
    // Sparse but present: the next bird in 2–6.5 seconds.
    birdTimer = window.setTimeout(scheduleBirds, 2000 + Math.random() * 4500);
  };

  bubbleTimer = window.setTimeout(scheduleBubbles, 60);
  birdTimer = window.setTimeout(scheduleBirds, 1500 + Math.random() * 2500);

  return {
    stop() {
      alive = false;
      if (bubbleTimer !== null) window.clearTimeout(bubbleTimer);
      if (birdTimer !== null) window.clearTimeout(birdTimer);
      try {
        wind.stop();
        breath.stop();
      } catch {
        // already stopped
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Rain                                                                */
/* ------------------------------------------------------------------ */

function buildRain(context: AudioContext, out: GainNode): ScapeHandle {
  let alive = true;
  let dropTimer: number | null = null;

  // The wash — the distant body of the rain, low and slightly breathing.
  const wash = context.createBufferSource();
  wash.buffer = noiseBuffer(context, 4);
  wash.loop = true;
  const washLP = context.createBiquadFilter();
  washLP.type = "lowpass";
  washLP.frequency.value = 1300;
  const washGain = context.createGain();
  washGain.gain.value = 0.05;
  wash.connect(washLP);
  washLP.connect(washGain);
  washGain.connect(out);
  const swell = lfo(context, 0.06, 0.014, washGain.gain);
  wash.start();

  // The sheen — the faint high hiss of rain meeting leaves.
  const sheen = context.createBufferSource();
  sheen.buffer = noiseBuffer(context, 4);
  sheen.loop = true;
  const sheenBP = context.createBiquadFilter();
  sheenBP.type = "bandpass";
  sheenBP.frequency.value = 5200;
  sheenBP.Q.value = 0.5;
  const sheenGain = context.createGain();
  sheenGain.gain.value = 0.012;
  sheen.connect(sheenBP);
  sheenBP.connect(sheenGain);
  sheenGain.connect(out);
  sheen.start();

  // Shared droplet material — each tap plays a random slice of one buffer,
  // so the patter never allocates fresh noise.
  const dropletNoise = noiseBuffer(context, 2);

  const droplet = () => {
    const t = context.currentTime;
    const dur = 0.015 + Math.random() * 0.04;
    const src = context.createBufferSource();
    src.buffer = dropletNoise;
    const bp = context.createBiquadFilter();
    bp.type = "bandpass";
    // Squared random skews most taps low and soft; a few land bright.
    bp.frequency.value = 900 + Math.pow(Math.random(), 2) * 3200;
    bp.Q.value = 2.4;
    const g = context.createGain();
    const amp = 0.03 + Math.random() * 0.07;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.01);
    src.connect(bp);
    bp.connect(g);
    g.connect(panned(context, out));
    src.start(t, Math.random() * 1.8, dur + 0.05);
  };

  // A drop landing on water rings as a small descending plink.
  const plink = () => {
    const t = context.currentTime;
    const osc = context.createOscillator();
    osc.type = "sine";
    const f = 1300 + Math.random() * 1900;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * 0.82, t + 0.09);
    const g = context.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.02 + Math.random() * 0.02, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    osc.connect(g);
    g.connect(panned(context, out));
    osc.start(t);
    osc.stop(t + 0.14);
  };

  const scheduleDrops = () => {
    if (!alive) return;
    try {
      droplet();
      if (Math.random() < 0.5) droplet();
      if (Math.random() < 0.06) plink();
    } catch {
      // ignore a single failed drop
    }
    // A constant scatter — steady, never rhythmic.
    dropTimer = window.setTimeout(scheduleDrops, 22 + Math.random() * 48);
  };
  dropTimer = window.setTimeout(scheduleDrops, 50);

  return {
    stop() {
      alive = false;
      if (dropTimer !== null) window.clearTimeout(dropTimer);
      try {
        wash.stop();
        sheen.stop();
        swell.stop();
      } catch {
        // already stopped
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Night                                                               */
/* ------------------------------------------------------------------ */

function buildNight(context: AudioContext, out: GainNode): ScapeHandle {
  let alive = true;
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (alive) fn();
    }, ms);
    timers.add(id);
  };

  // The night air — deeper and stiller than the brook's forest bed.
  const air = context.createBufferSource();
  air.buffer = noiseBuffer(context, 5);
  air.loop = true;
  const airLP = context.createBiquadFilter();
  airLP.type = "lowpass";
  airLP.frequency.value = 240;
  const airGain = context.createGain();
  airGain.gain.value = 0.02;
  air.connect(airLP);
  airLP.connect(airGain);
  airGain.connect(out);
  const airBreath = lfo(context, 0.04, 0.009, airGain.gain);
  air.start();

  // A cricket voice: trains of rapid pulses at a fixed pitch and stereo
  // position, on its own unhurried cadence. Three voices make a field.
  const cricketVoice = (
    baseFreq: number,
    position: number,
    restMs: [number, number],
  ) => {
    const chirpOnce = () => {
      try {
        const t0 = context.currentTime;
        const dest = panned(context, out, position);
        const pulses = 3 + Math.floor(Math.random() * 3); // 3–5
        for (let i = 0; i < pulses; i++) {
          const t = t0 + i * 0.032;
          const osc = context.createOscillator();
          osc.type = "triangle";
          osc.frequency.value = baseFreq * (0.99 + Math.random() * 0.02);
          const g = context.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.03, t + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
          osc.connect(g);
          g.connect(dest);
          osc.start(t);
          osc.stop(t + 0.03);
        }
      } catch {
        // ignore a single failed chirp
      }
      later(chirpOnce, restMs[0] + Math.random() * (restMs[1] - restMs[0]));
    };
    later(chirpOnce, Math.random() * 1200);
  };
  cricketVoice(4300, -0.6, [850, 1500]);
  cricketVoice(4750, 0.55, [1050, 1900]);
  cricketVoice(3950, 0.1, [1400, 2600]);

  // A distant owl, rarely — two low notes with a slow attack.
  const hoot = () => {
    try {
      const t0 = context.currentTime;
      const dest = panned(context, out, Math.random() * 1.2 - 0.6);
      const notes: [number, number][] = [
        [330, 0],
        [296, 0.42],
      ];
      for (const [freq, offset] of notes) {
        const t = t0 + offset;
        const osc = context.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.linearRampToValueAtTime(freq * 0.96, t + 0.35);
        const g = context.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.035, t + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        osc.connect(g);
        g.connect(dest);
        osc.start(t);
        osc.stop(t + 0.55);
      }
    } catch {
      // ignore a single failed call
    }
    later(hoot, 16000 + Math.random() * 22000);
  };
  later(hoot, 9000 + Math.random() * 12000);

  return {
    stop() {
      alive = false;
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      try {
        air.stop();
        airBreath.stop();
      } catch {
        // already stopped
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Pines                                                               */
/* ------------------------------------------------------------------ */

function buildPines(context: AudioContext, out: GainNode): ScapeHandle {
  let gustTimer: number | null = null;
  const sources: AudioBufferSourceNode[] = [];
  const oscillators: OscillatorNode[] = [];

  // A wind layer: bandpassed noise whose center wanders and whose loudness
  // breathes, each on its own slow cycle so the two never sync.
  const layer = (
    center: number,
    q: number,
    level: number,
    wanderRate: number,
    wanderDepth: number,
    breathRate: number,
    breathDepth: number,
  ) => {
    const src = context.createBufferSource();
    src.buffer = noiseBuffer(context, 4);
    src.loop = true;
    const bp = context.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = center;
    bp.Q.value = q;
    const g = context.createGain();
    g.gain.value = level;
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    oscillators.push(lfo(context, wanderRate, wanderDepth, bp.frequency));
    oscillators.push(lfo(context, breathRate, breathDepth, g.gain));
    src.start();
    sources.push(src);
  };
  layer(480, 0.9, 0.055, 0.031, 170, 0.053, 0.02); // the body of the wind
  layer(1850, 0.8, 0.018, 0.043, 420, 0.071, 0.008); // its high whisper

  const gustNoise = noiseBuffer(context, 3);

  // A gust: a long swell that sweeps upward through the needles and falls
  // away again.
  const gust = () => {
    try {
      const t = context.currentTime;
      const rise = 1.4 + Math.random() * 1.0;
      const fall = 2.0 + Math.random() * 1.5;
      const src = context.createBufferSource();
      src.buffer = gustNoise;
      src.loop = true;
      const bp = context.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(800, t);
      bp.frequency.linearRampToValueAtTime(2100, t + rise);
      bp.frequency.linearRampToValueAtTime(900, t + rise + fall);
      const g = context.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + rise);
      g.gain.linearRampToValueAtTime(0.0001, t + rise + fall);
      src.connect(bp);
      bp.connect(g);
      g.connect(panned(context, out, Math.random() * 1.2 - 0.6));
      src.start(t);
      src.stop(t + rise + fall + 0.2);
    } catch {
      // ignore a single failed gust
    }
    gustTimer = window.setTimeout(gust, 9000 + Math.random() * 13000);
  };
  gustTimer = window.setTimeout(gust, 3500 + Math.random() * 4000);

  return {
    stop() {
      if (gustTimer !== null) window.clearTimeout(gustTimer);
      try {
        sources.forEach((s) => s.stop());
        oscillators.forEach((o) => o.stop());
      } catch {
        // already stopped
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

const BUILDERS: Record<Soundscape, ScapeBuilder> = {
  brook: buildBrook,
  rain: buildRain,
  night: buildNight,
  pines: buildPines,
};

function ensureMaster(context: AudioContext): void {
  if (masterBuilt) return;
  master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  masterBuilt = true;
}

function masterTarget(): number {
  return CEILING * userVolume;
}

function buildScape(context: AudioContext, name: Soundscape): void {
  if (!master) return;
  const bus = context.createGain();
  bus.gain.value = 0;
  bus.connect(master);
  const handle = BUILDERS[name](context, bus);
  const now = context.currentTime;
  bus.gain.setValueAtTime(0, now);
  bus.gain.linearRampToValueAtTime(1, now + 1.4);
  active = { name, bus, handle };
}

function teardownScape(fadeSeconds: number): void {
  if (!active || !ctx) return;
  const { bus, handle } = active;
  active = null;
  const now = ctx.currentTime;
  bus.gain.cancelScheduledValues(now);
  bus.gain.setValueAtTime(bus.gain.value, now);
  bus.gain.linearRampToValueAtTime(0, now + fadeSeconds);
  // Release the graph only after the fade has finished.
  window.setTimeout(
    () => {
      try {
        handle.stop();
        bus.disconnect();
      } catch {
        // ignore
      }
    },
    (fadeSeconds + 0.2) * 1000,
  );
}

/**
 * Begin (or resume) the soundscape. Safe to call repeatedly. Resolves to true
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
    ensureMaster(context);
    if (context.state === "suspended") {
      await context.resume().catch(() => {});
    }
    // A stop landed while we were resuming — honour the newer intent.
    if (!intendedOn) return false;
    if (active && active.name !== desiredScape) teardownScape(0.7);
    if (!active) buildScape(context, desiredScape);
    if (master) {
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
      master.gain.linearRampToValueAtTime(masterTarget(), now + 2);
    }
    return context.state === "running";
  } catch {
    // Audio blocked or unsupported — silently do nothing.
    return false;
  }
}

/** Fade the soundscape out and quiet the context to save CPU. */
export function stopAmbience(): void {
  try {
    intendedOn = false;
    // Tear the scape down entirely — a suspended context must not keep timers
    // scheduling events into it. Restarting rebuilds the graph in no time.
    teardownScape(0.9);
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
    }, 1200);
  } catch {
    // ignore
  }
}

/** Choose the soundscape. If one is playing, crossfade to the new one. */
export function setAmbienceScape(scape: Soundscape): void {
  try {
    desiredScape = scape;
    if (!intendedOn || !ctx || !master) return;
    if (active?.name === scape) return;
    teardownScape(0.7);
    buildScape(ctx, scape);
  } catch {
    // ignore
  }
}

/** Set the user's volume (0–1); ramps smoothly under the fixed ceiling. */
export function setAmbienceVolume(volume: number): void {
  try {
    userVolume = Math.min(1, Math.max(0, volume));
    if (!intendedOn || !ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(masterTarget(), now + 0.25);
  } catch {
    // ignore
  }
}
