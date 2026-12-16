/**
 * Small pure formatting helpers (unit-testable, no DOM).
 */

/** Format seconds as m:ss.t (e.g. 75.42 -> "1:15.4"). */
export function formatRaceTime(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rem = s - m * 60;
  const whole = Math.floor(rem);
  const tenth = Math.floor((rem - whole) * 10);
  return `${m}:${String(whole).padStart(2, '0')}.${tenth}`;
}

/** Convert a speed in units/s to display km/h (1 unit = 1 m). */
export function toKmh(unitsPerSecond: number): number {
  return Math.round(Math.abs(unitsPerSecond) * 3.6);
}
