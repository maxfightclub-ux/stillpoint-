/** Feature 6 — singular/plural duration formatting. */

import { describe, expect, it } from "vitest";
import { formatMinutesText } from "@/lib/time";
import {
  halfBellEligible,
  validateDistractionDetail,
} from "@/lib/validation";

describe("formatMinutesText", () => {
  it("uses the singular for one minute", () => {
    expect(formatMinutesText(1)).toBe("1 minute");
  });

  it("uses the plural otherwise", () => {
    expect(formatMinutesText(0)).toBe("0 minutes");
    expect(formatMinutesText(2)).toBe("2 minutes");
    expect(formatMinutesText(45)).toBe("45 minutes");
  });
});

describe("halfBellEligible", () => {
  it("requires at least thirty minutes", () => {
    expect(halfBellEligible(29)).toBe(false);
    expect(halfBellEligible(30)).toBe(true);
    expect(halfBellEligible(90)).toBe(true);
  });

  it("rejects a non-numeric duration", () => {
    expect(halfBellEligible(Number.NaN)).toBe(false);
  });
});

describe("validateDistractionDetail", () => {
  it('requires words for "Other"', () => {
    expect(validateDistractionDetail("Other", "").ok).toBe(false);
    expect(validateDistractionDetail("Other", "   ").ok).toBe(false);
    expect(validateDistractionDetail("Other", "dog barking").ok).toBe(true);
  });

  it("does not require words for a named type", () => {
    expect(validateDistractionDetail("Phone", "").ok).toBe(true);
  });
});
