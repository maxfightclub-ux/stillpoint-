import type { DeepWorkSession, ProjectOpenLoop } from "@/types";

/**
 * Stable identity for records created before projects had ids. The encoded,
 * exact trimmed name preserves the product's former grouping semantics without
 * case-folding or fuzzy merges.
 */
export function legacyProjectId(projectName: string): string {
  return `legacy:${encodeURIComponent(projectName.trim())}`;
}

/** Convert a closure note into individually resolvable, non-empty loops. */
export function openLoopsFromText(
  text: string,
  idForIndex: (index: number) => string,
): ProjectOpenLoop[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => ({ id: idForIndex(index), text: line }));
}

export function unresolvedLoops(session: DeepWorkSession): ProjectOpenLoop[] {
  return session.openLoops.filter((loop) => loop.resolvedAt === undefined);
}
