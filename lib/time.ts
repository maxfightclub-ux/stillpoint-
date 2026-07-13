/** Time formatting and calendar helpers. */

/** "47:12" under an hour, "1:02:30" above. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatMinutes(minutes: number): string {
  return `${minutes} min`;
}

/** "1 minute", "45 minutes" — for prose, where "min" would be curt. */
export function formatMinutesText(minutes: number): string {
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

/**
 * A calm duration for accumulated project time: "45 min" under an hour,
 * "2h" on the hour, "2h 15m" otherwise.
 */
export function formatDuration(totalMinutes: number): string {
  const m = Math.max(0, Math.round(totalMinutes));
  if (m < 60) return `${m} min`;
  const hours = Math.floor(m / 60);
  const minutes = m % 60;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "today at 3:00 PM", "tomorrow at 3:00 PM", or a full date further out. */
export function formatAppointedTime(
  timestamp: number,
  now: number = Date.now(),
): string {
  const time = new Date(timestamp).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  if (isSameLocalDay(timestamp, now)) return `today at ${time}`;
  if (isSameLocalDay(timestamp, now + 86_400_000)) return `tomorrow at ${time}`;
  return formatDateTime(timestamp);
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/** A stable key for the local calendar day a timestamp falls on. */
export function localDayKey(timestamp: number): string {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** True when both timestamps fall on the same local calendar day. */
export function isSameLocalDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}
