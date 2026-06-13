/** Unique id generation with a fallback for older browsers. */
export function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `sp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
