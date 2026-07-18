/**
 * The voice guide — the baritone-selection heuristic must pick a deep,
 * natural male English voice, and the on/off preference must persist and
 * recover from malformed storage.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { pickBestVoice, zenPhrases } from "@/lib/voice";
import { STORAGE_KEYS, loadVoicePrefs, saveVoicePrefs } from "@/lib/storage";

const v = (name: string, lang = "en-US", localService = true) => ({
  name,
  lang,
  localService,
});

beforeEach(() => {
  window.localStorage.clear();
});

describe("pickBestVoice", () => {
  it("prefers a known deep male voice over a generic one", () => {
    const voices = [v("Samantha"), v("Daniel", "en-GB"), v("Karen", "en-AU")];
    expect(pickBestVoice(voices)?.name).toBe("Daniel");
  });

  it("never mistakes a female voice for a male one", () => {
    const voices = [
      v("Google UK English Female", "en-GB", false),
      v("Google UK English Male", "en-GB", false),
    ];
    expect(pickBestVoice(voices)?.name).toBe("Google UK English Male");
  });

  it("only considers English voices", () => {
    const voices = [v("Thomas", "fr-FR"), v("Yuri", "ru-RU")];
    expect(pickBestVoice(voices)).toBeNull();
  });

  it("rewards natural-quality variants of the same voice", () => {
    const voices = [v("Aaron"), v("Aaron (Natural)")];
    expect(pickBestVoice(voices)?.name).toBe("Aaron (Natural)");
  });

  it("prefers an Enhanced variant over its robotic compact sibling", () => {
    const voices = [v("Oliver", "en-GB"), v("Oliver (Enhanced)", "en-GB")];
    expect(pickBestVoice(voices)?.name).toBe("Oliver (Enhanced)");
  });

  it("leads with Oliver — the chosen guide voice — over other good males", () => {
    const voices = [
      v("Samantha"),
      v("Tom (Enhanced)", "en-US"),
      v("Daniel (Enhanced)", "en-GB"),
      v("Oliver (Enhanced)", "en-GB"),
    ];
    expect(pickBestVoice(voices)?.name).toBe("Oliver (Enhanced)");
  });

  it("leads with Oliver even when a browser hides its Enhanced suffix", () => {
    // Safari may expose the downloaded Enhanced Oliver as plain "Oliver" while
    // still labelling "Daniel (Enhanced)". Oliver must win regardless, or the
    // guide falls back to the wrong British male voice.
    const voices = [v("Daniel (Enhanced)", "en-GB"), v("Oliver", "en-GB")];
    expect(pickBestVoice(voices)?.name).toBe("Oliver");
  });

  it("keeps the guide offline — a local voice outranks a cloud one", () => {
    const voices = [
      v("Google UK English Male", "en-GB", false),
      v("Daniel", "en-GB", true),
    ];
    expect(pickBestVoice(voices)?.name).toBe("Daniel");
  });

  it("falls back to any English voice when no preferred name exists", () => {
    const voices = [v("Zarvox"), v("Trinoids")];
    expect(pickBestVoice(voices)?.name).toBe("Zarvox");
  });
});

describe("zenPhrases", () => {
  it("lets each sentence land on its own", () => {
    expect(
      zenPhrases("This block is sealed. Take one slow breath, and let it register."),
    ).toEqual([
      "This block is sealed.",
      "Take one slow breath, and let it register.",
    ]);
  });

  it("keeps a single question whole", () => {
    expect(zenPhrases("What deserves your full attention now?")).toEqual([
      "What deserves your full attention now?",
    ]);
  });

  it("drops empty fragments and stray whitespace", () => {
    expect(zenPhrases("  Breathe.   ")).toEqual(["Breathe."]);
    expect(zenPhrases("")).toEqual([]);
  });
});

describe("voice preference", () => {
  it("defaults to off — the guide only speaks when invited", () => {
    expect(loadVoicePrefs()).toEqual({ enabled: false });
  });

  it("round-trips the opted-in state", () => {
    saveVoicePrefs({ enabled: true });
    expect(loadVoicePrefs()).toEqual({ enabled: true });
  });

  it("recovers to silence from malformed storage", () => {
    window.localStorage.setItem(
      STORAGE_KEYS.voice,
      JSON.stringify({ version: 4, data: { enabled: "loud" } }),
    );
    expect(loadVoicePrefs()).toEqual({ enabled: false });
  });
});
