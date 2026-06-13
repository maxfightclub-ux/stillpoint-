/**
 * Mantras shown quietly through the app — zen stillness and samurai
 * discipline, in the spirit of ichigo ichie: one moment, one meeting.
 *
 * Sources: Musashi's Dokkōdō and The Book of Five Rings; Dōgen; Shunryu
 * Suzuki's Zen Mind, Beginner's Mind; traditional Zen and Japanese proverbs.
 */

export const MANTRAS: readonly string[] = [
  "Ichigo ichie — one moment, one meeting. This block will not come again.",
  "Accept everything just the way it is. — Musashi, Dokkōdō",
  "Do nothing that is of no use. — Musashi, Dokkōdō",
  "Think lightly of yourself and deeply of the world. — Musashi, Dokkōdō",
  "Do not seek pleasure for its own sake. — Musashi, Dokkōdō",
  "Today is victory over yourself of yesterday. — Musashi",
  "From one thing, know ten thousand things. — Musashi",
  "Perceive that which cannot be seen with the eye. — Musashi",
  "In the beginner's mind there are many possibilities, but in the expert's mind there are few. — Shunryu Suzuki",
  "Zen is not some kind of excitement, but concentration on your usual everyday routine. — Shunryu Suzuki",
  "Discipline is creating the situation. — Shunryu Suzuki",
  "The whole moon and the entire sky are reflected in one dewdrop on the grass. — Dōgen",
  "Expect nothing, seek nothing, grasp nothing. — Dōgen",
  "Your mind is your instrument. Learn to be its master and not its slave. — attr. Bashō",
  "Sit quietly, doing nothing; spring comes, and the grass grows by itself. — Zen proverb",
  "Before enlightenment: chop wood, carry water. After enlightenment: chop wood, carry water. — Zen proverb",
  "When walking, walk. When eating, eat. — Zen proverb",
  "The obstacle is the path. — Zen proverb",
  "Fall seven times, rise eight. — Japanese proverb",
  "The mind is like water. When it is still, it reflects clearly.",
  "The samurai sharpens the sword long before the battle.",
  "Guard the gate of attention as a sentry guards the castle.",
  "A strong spirit in a calm body.",
  "Slow is smooth. Smooth is fast.",
] as const;

/** Deterministic pick, e.g. seeded by a timestamp. */
export function mantraAt(seed: number): string {
  const i = Math.abs(Math.floor(seed)) % MANTRAS.length;
  return MANTRAS[i];
}

/** A fresh pick for ceremonial moments (call from event handlers). */
export function randomMantra(): string {
  return MANTRAS[Math.floor(Math.random() * MANTRAS.length)];
}
