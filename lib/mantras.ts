/**
 * Mantras shown quietly through the app — zen stillness and samurai
 * discipline, in the spirit of ichigo ichie: one moment, one meeting.
 */

export const MANTRAS: readonly string[] = [
  "Ichigo ichie — one moment, one meeting. This block will not come again.",
  "The mind is like water. When it is still, it reflects clearly.",
  "Do nothing that is of no use. — Musashi",
  "Today, victory over the self of yesterday. — Musashi",
  "Fall seven times. Rise eight.",
  "Chop wood. Carry water.",
  "The samurai sharpens the sword long before the battle.",
  "Guard the gate of attention as a sentry guards the castle.",
  "When you sit, sit. When you work, work. Do not wobble.",
  "A strong spirit in a calm body.",
  "The first stroke makes the painting. Begin.",
  "The obstacle is the path.",
  "Slow is smooth. Smooth is fast.",
  "Perceive that which cannot be seen with the eye. — Musashi",
  "Sit quietly, doing one thing; spring comes, and the grass grows by itself.",
] as const;

/** Deterministic pick, e.g. seeded by a timestamp. */
export function mantraAt(seed: number): string {
  const i = Math.abs(Math.floor(seed)) % MANTRAS.length;
  return MANTRAS[i];
}
