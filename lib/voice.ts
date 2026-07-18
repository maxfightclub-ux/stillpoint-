/**
 * The voice guide — a calm, slow, male baritone that asks each ceremony
 * question aloud, using the browser's built-in speech synthesis (Web Speech
 * API). No assets, no network calls: the voice comes from the user's own
 * system, chosen by a heuristic that prefers deep, natural-sounding male
 * English voices.
 *
 * Every call is wrapped so a browser without speech (or with it blocked)
 * can never break the app. The chamber itself is never spoken into — it
 * remains the quietest screen.
 *
 * Recommended install: the calm, soft-spoken British male this guide is tuned
 * for is "Oliver (Enhanced)" (macOS · System Settings → Accessibility → Read &
 * Speak → System voice ⓘ → Manage Voices). The default compact voices sound
 * robotic when slowed to this cadence; the Enhanced variant is the natural one.
 * The heuristic below prefers it automatically once installed — local and
 * higher-quality voices win.
 */

import { loadVoicePrefs, saveVoicePrefs } from "@/lib/storage";

/** The minimal shape of a system voice, structural so tests can fake it. */
export interface SpokenVoiceCandidate {
  name: string;
  lang: string;
  localService?: boolean;
}

/**
 * The guide's chosen voice, matched as a loose substring so it wins whatever
 * accent/quality suffix a given browser attaches. This matters: Safari often
 * lists a downloaded Enhanced voice under its plain base name ("Oliver"), while
 * still labelling others "(Enhanced)". If preference were only a small nudge,
 * that suffix asymmetry would let another voice (e.g. "Daniel (Enhanced)")
 * outscore a bare "Oliver". So the chosen voice must win OUTRIGHT — see
 * pickBestVoice. Install its Enhanced variant via System Settings → Read & Speak.
 */
const CHOSEN_VOICE = "oliver";

/**
 * Fallback male voices if the chosen one isn't installed, best first.
 * (Safari/macOS: Daniel, Alex, Fred · Chrome: Google UK English Male ·
 * Edge/Windows: Guy, Ryan, David.)
 */
const PREFERRED_NAMES = [
  "daniel",
  "alex",
  "google uk english male",
  "microsoft guy",
  "microsoft ryan",
  "microsoft david",
  "arthur",
  "aaron",
  "fred",
];

/** Marks of a higher-quality, more natural system voice. */
const QUALITY_WORDS = ["natural", "premium", "enhanced", "neural"];

/**
 * Choose the most baritone-plausible, natural-sounding English voice
 * available. Returns null when nothing English exists.
 */
export function pickBestVoice<T extends SpokenVoiceCandidate>(
  voices: T[],
): T | null {
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    const lang = voice.lang.toLowerCase();
    if (!lang.startsWith("en")) continue;
    const name = voice.name.toLowerCase();
    let score = 0;
    if (name.includes(CHOSEN_VOICE)) {
      // The chosen voice beats every other name outright, in any browser.
      // Quality/local below only rank its own variants against each other.
      score += 1000;
    } else {
      const preferredIndex = PREFERRED_NAMES.findIndex((p) => name.includes(p));
      if (preferredIndex >= 0) score += 100 - preferredIndex * 5;
    }
    // "female" contains "male" — check the longer word first.
    if (name.includes("female")) score -= 50;
    else if (/\bmale\b/.test(name)) score += 25;
    // A natural/enhanced/premium variant (e.g. "Daniel (Enhanced)") is worth
    // far more than its robotic compact sibling of the same name — installing
    // one is the whole point, so it must decisively outrank the default.
    if (QUALITY_WORDS.some((w) => name.includes(w))) score += 40;
    // StillPoint makes no network calls at runtime, so a locally-installed
    // voice is strongly preferred over a cloud one (e.g. Chrome's "Google …"
    // voices, which stream from a server). Keeps the guide fully offline.
    if (voice.localService) score += 30;
    if (lang.startsWith("en-gb")) score += 3;
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Enabled state — a tiny store the toggle and the speakers share      */
/* ------------------------------------------------------------------ */

/**
 * Master switch for the spoken guide. Disabled at the user's request: every
 * browser/OS Web Speech voice sounds too synthetic for this app's calm intent,
 * and the no-network rule rules out a human-quality cloud voice. While this is
 * false the guide never speaks and its top-right toggle is hidden. Nothing else
 * was removed — flip this to `true` to bring the whole feature back.
 */
export const VOICE_GUIDE_ENABLED = false;

let enabled: boolean | null = null;
const listeners = new Set<() => void>();

export function getVoiceEnabled(): boolean {
  if (!VOICE_GUIDE_ENABLED) return false;
  if (enabled === null) {
    enabled = typeof window === "undefined" ? false : loadVoicePrefs().enabled;
  }
  return enabled;
}

export function setVoiceEnabled(next: boolean): void {
  enabled = next;
  saveVoicePrefs({ enabled: next });
  if (!next) stopVoice();
  listeners.forEach((l) => l());
}

export function subscribeVoice(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/* ------------------------------------------------------------------ */
/* Speaking                                                            */
/* ------------------------------------------------------------------ */

let cachedVoice: SpeechSynthesisVoice | null = null;

/**
 * Resolve the guide's voice and hand it to `ready`. Browsers (notably Chrome)
 * return an empty list from getVoices() until the voices load asynchronously
 * and fire "voiceschanged". If the guide spoke during that window, the
 * utterance would fall back to the browser's *default* voice — which on a
 * typical Mac is a female system voice such as Samantha — so we must WAIT for
 * the list before the first word. Once it loads, pickBestVoice returns the
 * deep male voice; until then we hold, and if no voice can ever be resolved we
 * stay silent rather than speak in the wrong one.
 */
function withChosenVoice(
  ready: (voice: SpeechSynthesisVoice | null) => void,
): void {
  try {
    const synth = window.speechSynthesis;
    // Calling getVoices() also kicks off the asynchronous load in Chrome.
    const loaded = pickBestVoice(synth.getVoices());
    if (loaded) {
      cachedVoice = loaded;
      ready(loaded);
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      cachedVoice = pickBestVoice(synth.getVoices());
      ready(cachedVoice);
    };
    synth.addEventListener?.("voiceschanged", finish, { once: true });
    // Safety net if the event never arrives — re-pick after a short beat.
    window.setTimeout(finish, 1000);
  } catch {
    ready(null);
  }
}

/* The zen cadence: arrive, breathe, speak a phrase, let it settle. */
const OPENING_STILLNESS_MS = 500;
const BETWEEN_PHRASES_MS = 850;
const RATE = 0.66; // well below conversation speed — each word given room
// Only a gentle settle. These are already deep male voices; shoving the pitch
// far down (it was 0.72) adds synthetic artifacts that make a natural/Enhanced
// voice sound robotic — the opposite of a calm guide. Keep it close to natural.
const PITCH = 0.92;
const VOLUME = 0.85; // present, never pressing

/**
 * Split a passage into the phrases a slow teacher would let land one at a
 * time — sentence by sentence, with commas kept inside their sentence.
 */
export function zenPhrases(text: string): string[] {
  return text
    .split(/(?<=[.?!…])\s+/)
    .map((phrase) => phrase.trim())
    .filter((phrase) => phrase !== "");
}

/** Invalidates any in-flight speech schedule when it advances. */
let generation = 0;
let scheduled: number | null = null;

function clearSchedule(): void {
  if (scheduled !== null) {
    window.clearTimeout(scheduled);
    scheduled = null;
  }
}

/**
 * Ask a question aloud the way a zen master would — a beat of stillness
 * first, then one phrase at a time with real silence between them.
 * Replaces anything still being spoken; does nothing when the guide is
 * off or speech is unavailable.
 */
export function speakQuestion(text: string): void {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (!getVoiceEnabled()) return;
    const phrases = zenPhrases(text);
    if (phrases.length === 0) return;

    const synth = window.speechSynthesis;
    const mine = ++generation;
    clearSchedule();
    synth.cancel();

    const speakFrom = (index: number) => {
      if (mine !== generation || index >= phrases.length) return;
      if (!getVoiceEnabled()) return;
      withChosenVoice((voice) => {
        // Re-check after the (possibly async) voice resolution: the ceremony
        // may have advanced or the guide been switched off while we waited.
        if (mine !== generation || !getVoiceEnabled()) return;
        // No resolved voice means the list never loaded — stay silent rather
        // than let the browser blurt the phrase in its default (female) voice.
        if (!voice) return;
        try {
          const utterance = new SpeechSynthesisUtterance(phrases[index]);
          utterance.voice = voice;
          utterance.rate = RATE;
          utterance.pitch = PITCH;
          utterance.volume = VOLUME;
          utterance.onend = () => {
            if (mine !== generation) return;
            scheduled = window.setTimeout(
              () => speakFrom(index + 1),
              BETWEEN_PHRASES_MS,
            );
          };
          synth.speak(utterance);
        } catch {
          // Speech is a grace note — never an error.
        }
      });
    };

    // A breath of stillness before the first word.
    scheduled = window.setTimeout(() => speakFrom(0), OPENING_STILLNESS_MS);
  } catch {
    // Speech is a grace note — never an error.
  }
}

/** Fall silent immediately (leaving a ceremony, muting the guide). */
export function stopVoice(): void {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    generation++;
    clearSchedule();
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
