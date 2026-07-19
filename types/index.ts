/**
 * StillPoint data model.
 *
 * One complete cognitive work cycle moves through these phases. Transitions
 * between phases are validated in lib/phases.ts — components never set an
 * arbitrary phase directly.
 */

export type SessionPhase =
  | "home"
  | "setup"
  | "review"
  | "ritual"
  | "chamber"
  | "closure"
  | "complete"
  | "history"
  | "projects"
  | "daily-closure"
  | "continue-reset"
  | "transition";

export const PROJECT_TYPES = [
  "Writing",
  "Studying",
  "Coding / Building",
  "Research",
  "Legal / Admin",
  "Business",
  "Creative Planning",
  "Financial Work",
  "Communication",
  "Other",
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

export const PRIORITY_LEVELS = [
  "Sacred Priority",
  "Important",
  "Maintenance",
] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export const PRIORITY_DESCRIPTIONS: Record<PriorityLevel, string> = {
  "Sacred Priority":
    "Work that must be protected from lower-value interruption.",
  Important: "Meaningful work that moves a project forward.",
  Maintenance: "Necessary upkeep that keeps things running.",
};

export interface DurationPreset {
  minutes: number;
  label: string;
}

export const DURATION_PRESETS: DurationPreset[] = [
  { minutes: 25, label: "Initiation" },
  { minutes: 45, label: "Standard" },
  { minutes: 60, label: "Full Focus" },
  { minutes: 90, label: "Extended Immersion" },
];

export const EXPECTED_DISTRACTIONS = [
  "Phone",
  "Email",
  "Internet",
  "Messages",
  "Emotional concern",
  "Legal / admin anxiety",
  "Fatigue",
  "Perfectionism",
  "Unclear next step",
  "Other",
] as const;
export type ExpectedDistraction = (typeof EXPECTED_DISTRACTIONS)[number];

export const DISTRACTION_TYPES = [
  "Internal thought",
  "Phone",
  "Website",
  "Message",
  "Emotional concern",
  "Physical discomfort",
  "Unclear next step",
  "Other",
] as const;
export type DistractionType = (typeof DISTRACTION_TYPES)[number];

export const COMPLETION_STATUSES = [
  "Complete",
  "Partial",
  "Not complete",
] as const;
export type CompletionStatus = (typeof COMPLETION_STATUSES)[number];

export const EARLY_EXIT_REASONS = [
  "Completed early",
  "Valid external interruption",
  "Blocked",
  "Avoidance / resistance",
  "Physical or mental fatigue",
  "Emergency",
] as const;
export type EarlyExitReason = (typeof EARLY_EXIT_REASONS)[number];

export const TRANSITION_ROLES = [
  "Writer",
  "Student",
  "Builder",
  "Researcher",
  "Administrator",
  "Strategist",
  "Other",
] as const;
export type TransitionRole = (typeof TRANSITION_ROLES)[number];

/** A distraction captured inside the Work Chamber. */
export interface DistractionLog {
  id: string;
  /** Wall-clock time of capture (ms since epoch). */
  timestamp: number;
  /** Seconds elapsed in the work block when captured. */
  elapsedSeconds: number;
  type: DistractionType;
  description: string;
  /** True when the user followed the distraction instead of parking it. */
  obeyed: boolean;
}

/** A "Mark Blocked" event recorded inside the Work Chamber. */
export interface BlockingEvent {
  id: string;
  timestamp: number;
  elapsedSeconds: number;
  description: string;
  resolution: "redefined-action" | "returned-to-work" | "moved-to-closure";
  /** Present when the user redefined the next physical action. */
  newNextAction?: string;
}

/** Everything collected during Session Setup. */
export interface SessionSetup {
  /** Stable identity of the project this block belongs to. */
  projectId: string;
  projectName: string;
  projectType: ProjectType;
  priority: PriorityLevel;
  plannedMinutes: number;
  doneLooksLike: string;
  nextPhysicalAction: string;
  /** One or more distractions the user expects to knock during the block. */
  expectedDistractions: ExpectedDistraction[];
  countermeasure: string;
  /** 1–5, or null when the user explicitly chose "Not measured". */
  energyBefore: number | null;
  /** 1–5, or null when the user explicitly chose "Not measured". */
  clarityBefore: number | null;
  /**
   * Sound one soft, distant bell at the block's midpoint — an attention
   * anchor for minds that drift. Opt-in per block; only for blocks of
   * thirty minutes or more. Optional so pre-existing records stay valid.
   */
  halfBell?: boolean;
}

/** An unresolved matter preserved by an encounter rather than turned into a task. */
export interface ProjectOpenLoop {
  id: string;
  text: string;
  /** Wall-clock time when the loop was resolved; absent while still open. */
  resolvedAt?: number;
}

/** A completed, recorded deep-work block. */
export interface DeepWorkSession {
  id: string;
  setup: SessionSetup;
  /** Wall-clock time the chamber timer began. */
  startedAt: number;
  /** Wall-clock time the block ended. */
  endedAt: number;
  /** Actual minutes worked, as confirmed (and possibly corrected) at Closure. */
  actualMinutes: number;
  completionStatus: CompletionStatus;
  outputProduced: string;
  /** Decisions worth preserving for the next encounter. */
  decisionsMade: string;
  whatRemainsOpen: string;
  /** Individually resolvable open loops derived from closure. */
  openLoops: ProjectOpenLoop[];
  /** The preserved next physical action for this project. */
  nextPhysicalAction: string;
  storedWhere: string;
  /** 1–5, or null when the user explicitly chose "Not measured". */
  attentionQuality: number | null;
  /** 1–5, or null when the user explicitly chose "Not measured". */
  energyAfter: number | null;
  /** 1–5, or null when the user explicitly chose "Not measured". */
  clarityAfter: number | null;
  distractions: DistractionLog[];
  blockingEvents: BlockingEvent[];
  /** Present only when the chamber was left before the timer expired. */
  earlyExitReason?: EarlyExitReason;
}

/** Continuity preserved between blocks so a project can be resumed cleanly. */
export interface StoredProjectContinuity {
  projectId: string;
  projectName: string;
  projectType: ProjectType;
  priority: PriorityLevel;
  nextPhysicalAction: string;
  updatedAt: number;
  /**
   * An optional appointed hour of return (ms since epoch), chosen while
   * parking the project. Held on the parked-project card as an invitation,
   * never a deadline. Optional so pre-existing records stay valid.
   */
  returnAt?: number;
}

/* ------------------------------------------------------------------ */
/* Ambient soundscape                                                  */
/* ------------------------------------------------------------------ */

export const SOUNDSCAPES = ["brook", "rain", "night", "pines"] as const;
export type Soundscape = (typeof SOUNDSCAPES)[number];

export const SOUNDSCAPE_LABELS: Record<Soundscape, string> = {
  brook: "Brook",
  rain: "Rain",
  night: "Night",
  pines: "Pines",
};

/** The user's ambient-sound choices, persisted together under one key. */
export interface SoundtrackPrefs {
  enabled: boolean;
  scape: Soundscape;
  /** 0–1, scaled under the app's fixed loudness ceiling. */
  volume: number;
}

/** Phases during which an in-flight session can be recovered after a refresh. */
export type ActivePhase = "setup" | "review" | "ritual" | "chamber" | "closure";

/**
 * The in-flight session. Persisted on every change so an accidental refresh
 * returns the user to where they were — including an accurate timer, which is
 * derived from `chamberEnteredAt` rather than a ticking counter.
 */
export interface ActiveSessionState {
  /**
   * Stable identity minted when the block is defined. Closure reuses it for
   * every persistence attempt, so retrying can only upsert one record.
   * Optional so in-flight records written before this guarantee stay valid.
   */
  sessionId?: string;
  setup: SessionSetup;
  phase: ActivePhase;
  /** Current step in the Preparation Ritual (0-based). */
  ritualStep: number;
  /** Timestamp the chamber timer started; null until the chamber is entered. */
  chamberEnteredAt: number | null;
  plannedSeconds: number;
  /** Extra committed seconds (e.g. the three-minute avoidance commitment). */
  extendedSeconds: number;
  /** Set when the chamber has been exited and Closure begins. */
  endedAt: number | null;
  /** Actual worked seconds, fixed at the moment the chamber is exited. */
  actualSeconds: number | null;
  earlyExitReason: EarlyExitReason | null;
  /** Smallest useful action committed to during an avoidance check. */
  microCommitment: string | null;
  /**
   * Ids of recovery decisions already applied (e.g. "Continue for 3
   * minutes"). Each decision extends the block exactly once — a duplicate
   * dispatch of the same decision must not stack more time. Optional so
   * pre-existing in-flight sessions stay valid.
   */
  recoveryExtensions?: string[];
  /**
   * The vessel: thoughts set down during the Preparation Ritual so the mind
   * can release them for the block. Reviewed at Closure. Optional so
   * pre-existing in-flight sessions stay valid.
   */
  sweep?: string[];
  /**
   * True when this block began on the Return Path — resuming preserved work
   * through the short ceremony. The Preparation Ritual then holds only its
   * essential steps. Optional so pre-existing in-flight sessions stay valid.
   */
  swiftReturn?: boolean;
  distractions: DistractionLog[];
  blockingEvents: BlockingEvent[];
}

/* ------------------------------------------------------------------ */
/* Ceremony drafts                                                     */
/* ------------------------------------------------------------------ */

/**
 * A rating as it exists inside a form: a chosen 1–5, an explicit
 * "not-measured", or null while still unanswered. Only the first two can be
 * submitted; unanswered never leaves the form.
 */
export type DraftRating = number | "not-measured" | null;

/**
 * The Session Setup ceremony, mid-answer. Persisted on every change so a
 * refresh returns the user to the same step with the same entered values.
 * This mirrors the form's raw state (unvalidated strings and unanswered
 * nulls), so it lives apart from the validated SessionSetup.
 */
export interface SetupDraft {
  /** Stable across refresh so a resumed project cannot lose its identity. */
  projectId: string;
  /**
   * True while the ceremony is on the Return Path (the short form). Kept in
   * the draft so a refresh restores the same path. Optional so drafts written
   * before the Return Path existed stay valid.
   */
  swift?: boolean;
  step: number;
  projectName: string;
  projectType: ProjectType | null;
  priority: PriorityLevel | null;
  /** A preset's minutes as a string, "custom", or null while unchosen. */
  durationChoice: string | null;
  customMinutes: string;
  doneLooksLike: string;
  nextPhysicalAction: string;
  expectedDistractions: ExpectedDistraction[];
  halfBell: boolean;
  countermeasure: string;
  energyBefore: DraftRating;
  clarityBefore: DraftRating;
}

/**
 * The Closure ceremony, mid-answer. sessionKey ties the draft to one block
 * (its chamber-entry timestamp) so a stale draft can never attach itself to
 * a later session.
 */
export interface ClosureDraft {
  sessionKey: number;
  step: number;
  outputProduced: string;
  decisionsMade: string;
  completionStatus: CompletionStatus | null;
  /** Raw input string, as typed. */
  actualMinutes: string;
  attentionQuality: DraftRating;
  energyAfter: DraftRating;
  clarityAfter: DraftRating;
  whatRemainsOpen: string;
  nextPhysicalAction: string;
  storedWhere: string;
  /** Vessel items marked to carry into "what remains open". */
  carried: string[];
}
