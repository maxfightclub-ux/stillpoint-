/**
 * The ambient soundtrack — a gentle stream and a quiet forest, synthesized
 * entirely with the Web Audio API. No audio files, no network: the water is
 * filtered brown noise with a slowly babbling cutoff, the forest is a soft wind
 * bed with sparse, randomized birdsong. Everything is wrapped so that blocked
 * or unavailable audio can never break the app.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let graphBuilt = false;
let running = false;
let birdTimer: number | null = null;
let suspendTimer: number | null = null;

const TARGET_VOLUME = 0.4;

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

function noiseBuffer(
  context: AudioContext,
  seconds: number,
  type: "white" | "brown",
): AudioBuffer {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  if (type === "white") {
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  } else {
    // Brown noise — integrated white noise. Soft and low, like moving water.
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
  }
  return buffer;
}

function loopNoise(
  context: AudioContext,
  seconds: number,
  type: "white" | "brown",
): AudioBufferSourceNode {
  const src = context.createBufferSource();
  src.buffer = noiseBuffer(context, seconds, type);
  src.loop = true;
  return src;
}

function buildGraph(context: AudioContext): void {
  master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);

  // One white-noise source feeds every water layer. No brown noise — its deep
  // rumble is what made the old version sound like the ocean.
  const noise = loopNoise(context, 6, "white");

  /* Water bed — a soft band of mid water, lows and harsh highs filtered out so
     it never reads as a low ocean wash or a high hiss. Kept quiet. */
  const bedHP = context.createBiquadFilter();
  bedHP.type = "highpass";
  bedHP.frequency.value = 380;
  const bedLP = context.createBiquadFilter();
  bedLP.type = "lowpass";
  bedLP.frequency.value = 2200;
  const bedGain = context.createGain();
  bedGain.gain.value = 0.06;
  noise.connect(bedHP);
  bedHP.connect(bedLP);
  bedLP.connect(bedGain);
  bedGain.connect(master);

  /* The babble — a resonant band whose centre wanders quickly, which is what
     gives moving water its burbling, rolling-brook character. Two LFOs at
     different rates sum into the cutoff so the motion never feels periodic. */
  const burbleBP = context.createBiquadFilter();
  burbleBP.type = "bandpass";
  burbleBP.frequency.value = 760;
  burbleBP.Q.value = 2.4;
  const burbleGain = context.createGain();
  burbleGain.gain.value = 0.12;
  noise.connect(burbleBP);
  burbleBP.connect(burbleGain);
  burbleGain.connect(master);

  const burble1 = context.createOscillator();
  burble1.type = "sine";
  burble1.frequency.value = 0.7;
  const burble1Depth = context.createGain();
  burble1Depth.gain.value = 300;
  burble1.connect(burble1Depth);
  burble1Depth.connect(burbleBP.frequency);
  burble1.start();

  const burble2 = context.createOscillator();
  burble2.type = "sine";
  burble2.frequency.value = 1.9;
  const burble2Depth = context.createGain();
  burble2Depth.gain.value = 170;
  burble2.connect(burble2Depth);
  burble2Depth.connect(burbleBP.frequency);
  burble2.start();

  // A slow swell so the brook gently rises and falls, like water over stones.
  const roll = context.createOscillator();
  roll.type = "sine";
  roll.frequency.value = 0.33;
  const rollDepth = context.createGain();
  rollDepth.gain.value = 0.05;
  roll.connect(rollDepth);
  rollDepth.connect(burbleGain.gain);
  roll.start();

  /* Trickle — a faint high sparkle of droplets, very quiet so it adds light
     without hiss. */
  const sparkBP = context.createBiquadFilter();
  sparkBP.type = "bandpass";
  sparkBP.frequency.value = 2600;
  sparkBP.Q.value = 2.2;
  const sparkGain = context.createGain();
  sparkGain.gain.value = 0.016;
  noise.connect(sparkBP);
  sparkBP.connect(sparkGain);
  sparkGain.connect(master);
  const shimmer = context.createOscillator();
  shimmer.frequency.value = 0.6;
  const shimmerDepth = context.createGain();
  shimmerDepth.gain.value = 0.012;
  shimmer.connect(shimmerDepth);
  shimmerDepth.connect(sparkGain.gain);
  shimmer.start();

  /* The forest air — a low, breathing wind bed, kept gentle. */
  const windLP = context.createBiquadFilter();
  windLP.type = "lowpass";
  windLP.frequency.value = 420;
  const windGain = context.createGain();
  windGain.gain.value = 0.03;
  noise.connect(windLP);
  windLP.connect(windGain);
  windGain.connect(master);
  const breath = context.createOscillator();
  breath.frequency.value = 0.05;
  const breathDepth = context.createGain();
  breathDepth.gain.value = 0.02;
  breath.connect(breathDepth);
  breathDepth.connect(windGain.gain);
  breath.start();

  noise.start();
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

/** Begin (or resume) the soundtrack. Safe to call repeatedly. */
export async function startAmbience(): Promise<void> {
  try {
    const context = getContext();
    if (!context) return;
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
    running = true;
    if (master) {
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
      master.gain.linearRampToValueAtTime(TARGET_VOLUME, now + 2);
    }
    if (birdTimer === null) {
      birdTimer = window.setTimeout(scheduleBirds, 1500 + Math.random() * 2500);
    }
  } catch {
    // Audio blocked or unsupported — silently do nothing.
  }
}

/** Fade the soundtrack out and quiet the context to save CPU. */
export function stopAmbience(): void {
  try {
    running = false;
    if (birdTimer !== null) {
      window.clearTimeout(birdTimer);
      birdTimer = null;
    }
    const context = ctx;
    if (!context || !master) return;
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0.0001, now + 0.9);
    // Suspend after the fade so the looping sources stop consuming CPU.
    suspendTimer = window.setTimeout(() => {
      try {
        if (!running && context.state === "running") {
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
