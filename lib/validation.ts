/**
 * Deterministic, local validation for Session Setup.
 *
 * The two mandatory definition fields — "Done looks like" and "Next physical
 * action" — must describe evidence and movement, not intention. Vagueness is
 * detected with plain pattern matching; no AI is involved.
 */

export interface FieldValidation {
  ok: boolean;
  /** Shown as the error line. */
  message?: string;
  /** Shown as the follow-up question beneath the error. */
  hint?: string;
}

const OK: FieldValidation = { ok: true };

function normalize(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"()]/g, "")
    .replace(/\s+/g, " ");
}

function wordCount(normalized: string): number {
  return normalized === "" ? 0 : normalized.split(" ").length;
}

/**
 * Phrases that describe activity or intention rather than a visible result.
 * Matched against the start of the normalized input.
 */
const VAGUE_RESULT_PREFIXES: RegExp[] = [
  /^(work|working) on\b/,
  /^(make|making) progress\b/,
  /^(make|making) headway\b/,
  /^(think|thinking) about\b/,
  /^(get|getting) (started|going)\b/,
  /^(figure|figuring) (out|it out|things out)\b/,
  /^(try|trying) to\b/,
  /^(keep|keeping) (going|working|at it)\b/,
  /^(do|doing) (some|more) (work|reading|writing|research)\b/,
  /^(be|being) productive\b/,
  /^(look|looking) (into|at|over)\b/,
  /^(deal|dealing) with\b/,
  /^(sort|sorting) out\b/,
  /^(catch|catching) up\b/,
  /^(focus|focusing|concentrate|concentrating) on\b/,
  /^(spend|spending) time\b/,
  /^(move|moving) forward\b/,
  /^(chip|chipping) away\b/,
];

/**
 * Inputs that, taken whole, are bare activities — no object, no evidence.
 */
const VAGUE_RESULT_EXACT = new Set([
  "work",
  "work on it",
  "working",
  "study",
  "studying",
  "research",
  "researching",
  "read",
  "reading",
  "write",
  "writing",
  "code",
  "coding",
  "plan",
  "planning",
  "think",
  "thinking",
  "focus",
  "learn",
  "learning",
  "practice",
  "practicing",
  "review",
  "reviewing",
  "prepare",
  "preparing",
  "organize",
  "organizing",
  "progress",
  "get stuff done",
  "get things done",
  "be productive",
  "do my best",
  "finish",
  "finish it",
  "do it",
  "everything",
]);

/** True when the text reads as activity/intention rather than visible output. */
export function isVagueResult(input: string): boolean {
  const n = normalize(input);
  if (n === "") return false; // emptiness is handled as "required", not "vague"
  if (VAGUE_RESULT_EXACT.has(n)) return true;
  if (VAGUE_RESULT_PREFIXES.some((p) => p.test(n))) return true;
  // Very short statements with no number are almost never a visible result
  // ("study spanish", "write more") — three words with a concrete object
  // ("draft opening scene") pass.
  if (wordCount(n) < 3 && !/\d/.test(n)) return true;
  return false;
}

export function validateDoneLooksLike(input: string): FieldValidation {
  if (input.trim() === "") {
    return {
      ok: false,
      message: "This block needs a defined result.",
      hint: "What visible output will prove this block was successful?",
    };
  }
  if (isVagueResult(input)) {
    return {
      ok: false,
      message: "That describes activity, not evidence.",
      hint: "What visible output will prove this block was successful?",
    };
  }
  return OK;
}

/**
 * Phrases that fail to name a first observable movement, click, file, page,
 * or sentence.
 */
const VAGUE_ACTION_PREFIXES: RegExp[] = [
  /^(get|getting) (started|going|into it)\b/,
  /^(figure|figuring) (out|it out|things out)\b/,
  /^(think|thinking) about\b/,
  /^(try|trying) to\b/,
  /^(work|working) on\b/,
  /^(prepare|preparing) to\b/,
  /^(start|starting) (working|to work|on)\b/,
  /^(just|simply) (start|begin|focus)\b/,
  /^(look|looking) into\b/,
  /^(make|making) progress\b/,
];

const VAGUE_ACTION_EXACT = new Set([
  "focus",
  "start",
  "begin",
  "get started",
  "get going",
  "figure it out",
  "research",
  "study",
  "think",
  "plan",
  "prepare",
  "work",
  "concentrate",
  "dive in",
  "jump in",
  "do it",
  "go",
]);

/** True when the text does not name a first physical movement or click. */
export function isVagueAction(input: string): boolean {
  const n = normalize(input);
  if (n === "") return false;
  if (VAGUE_ACTION_EXACT.has(n)) return true;
  if (VAGUE_ACTION_PREFIXES.some((p) => p.test(n))) return true;
  // A single word is not an observable first movement ("read", "write").
  if (wordCount(n) < 2) return true;
  return false;
}

export function validateNextPhysicalAction(input: string): FieldValidation {
  if (input.trim() === "") {
    return {
      ok: false,
      message: "The first action must be defined before the block begins.",
      hint: "What is the first physical movement or click?",
    };
  }
  if (isVagueAction(input)) {
    return {
      ok: false,
      message: "That is an intention, not a movement.",
      hint: "What is the first physical movement or click?",
    };
  }
  return OK;
}

export function validateProjectName(input: string): FieldValidation {
  if (input.trim() === "") {
    return { ok: false, message: "Name the project this block serves." };
  }
  return OK;
}

/** Custom durations: any practical positive number of whole minutes. */
export function validateCustomMinutes(input: string): FieldValidation {
  const n = Number(input);
  if (input.trim() === "" || !Number.isFinite(n)) {
    return { ok: false, message: "Enter a number of minutes." };
  }
  if (!Number.isInteger(n) || n < 1) {
    return { ok: false, message: "Use a whole number of minutes, at least 1." };
  }
  if (n > 720) {
    return {
      ok: false,
      message: "Blocks longer than 12 hours are not practical. Choose less.",
    };
  }
  return OK;
}

export function validateRequiredText(
  input: string,
  message: string,
): FieldValidation {
  if (input.trim() === "") return { ok: false, message };
  return OK;
}

/** The midpoint bell is only offered for blocks of thirty minutes or more. */
export const HALF_BELL_MIN_MINUTES = 30;

export function halfBellEligible(plannedMinutes: number): boolean {
  return (
    Number.isFinite(plannedMinutes) && plannedMinutes >= HALF_BELL_MIN_MINUTES
  );
}

/**
 * A distraction captured as "Other" names nothing by itself, so it must
 * carry real words. Named types may still be captured without detail.
 */
export function validateDistractionDetail(
  type: string,
  description: string,
): FieldValidation {
  if (type === "Other" && description.trim() === "") {
    return {
      ok: false,
      message: "“Other” needs a few words — name what pulled at you.",
    };
  }
  return OK;
}
