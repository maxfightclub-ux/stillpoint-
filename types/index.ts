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
  projectName: string;
  projectType: ProjectType;
  priority: PriorityLevel;
  plannedMinutes: number;
  doneLooksLike: string;
  nextPhysicalAction: string;
  /** One or more distractions the user expects to knock during the block. */
  expectedDistractions: ExpectedDistraction[];
  countermeasure: string;
  energyBefore: number;
  clarityBefore: number;
  /**
   * Sound one soft, distant bell at the block's midpoint — an attention
   * anchor for minds that drift. Opt-in per block; only for blocks of
   * thirty minutes or more. Optional so pre-existing records stay valid.
   */
  halfBell?: boolean;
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
  whatRemainsOpen: string;
  /** The preserved next physical action for this project. */
  nextPhysicalAction: string;
  storedWhere: string;
  attentionQuality: number;
  energyAfter: number;
  clarityAfter: number;
  distractions: DistractionLog[];
  blockingEvents: BlockingEvent[];
  /** Present only when the chamber was left before the timer expired. */
  earlyExitReason?: EarlyExitReason;
}

/** Continuity preserved between blocks so a project can be resumed cleanly. */
export interface StoredProjectContinuity {
  projectName: string;
  projectType: ProjectType;
  priority: PriorityLevel;
  nextPhysicalAction: string;
  updatedAt: number;
}

/** Phases during which an in-flight session can be recovered after a refresh. */
export type ActivePhase = "setup" | "review" | "ritual" | "chamber" | "closure";

/**
 * The in-flight session. Persisted on every change so an accidental refresh
 * returns the user to where they were — including an accurate timer, which is
 * derived from `chamberEnteredAt` rather than a ticking counter.
 */
export interface ActiveSessionState {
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
   * The vessel: thoughts set down during the Preparation Ritual so the mind
   * can release them for the block. Reviewed at Closure. Optional so
   * pre-existing in-flight sessions stay valid.
   */
  sweep?: string[];
  distractions: DistractionLog[];
  blockingEvents: BlockingEvent[];
}
