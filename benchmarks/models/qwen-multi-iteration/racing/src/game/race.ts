/**
 * Pure race state machine: checkpoint ordering, lap counting, elapsed time,
 * completion and reset. No Three.js / DOM dependencies.
 *
 * Progress is the car's arc-length position on the track centerline, in
 * [0, trackLength). A checkpoint is "crossed" when the car's progress passes
 * the checkpoint's arc position in the forward (increasing) direction.
 */

export interface RaceEvents {
  /** Index (0-based) of the checkpoint just passed, or -1. */
  checkpoint: number;
  /** New lap number after a finish-line crossing, or 0 if none. */
  lap: number;
  /** True on the frame the race is completed. */
  complete: boolean;
}

export const NO_EVENTS: RaceEvents = Object.freeze({ checkpoint: -1, lap: 0, complete: false });

export type RacePhase = 'countdown' | 'racing' | 'complete';

/**
 * True when the car moved from `prev` to `cur` (arc positions) across
 * checkpoint `cp` in the forward direction.
 */
export function crossedForward(prev: number, cur: number, cp: number, trackLength: number): boolean {
  const L = trackLength;
  const p = ((prev % L) + L) % L;
  const c = ((cur % L) + L) % L;
  // Forward distance from a position to the checkpoint.
  const dPrev = ((cp - p) % L + L) % L;
  const dCur = ((cp - c) % L + L) % L;
  // Forward crossing: the distance to the checkpoint "wrapped around",
  // i.e. it grew by more than half a lap (the car passed it).
  return dPrev < dCur && dCur - dPrev > L * 0.5;
}

export class RaceController {
  readonly trackLength: number;
  readonly totalLaps: number;
  readonly checkpoints: number[]; // arc positions, index 0 = start/finish

  phase: RacePhase = 'countdown';
  lap = 1; // 1-based current lap
  nextCheckpoint = 1; // index into `checkpoints` of the next expected one
  elapsed = 0;
  /** Lap times in seconds (completed laps only). */
  lapTimes: number[] = [];
  private lapStart = 0;

  constructor(trackLength: number, totalLaps = 3, checkpointFractions = [0, 0.25, 0.5, 0.75]) {
    if (trackLength <= 0) throw new Error('trackLength must be positive');
    if (totalLaps < 1) throw new Error('totalLaps must be >= 1');
    this.trackLength = trackLength;
    this.totalLaps = totalLaps;
    this.checkpoints = checkpointFractions.map((f) => f * trackLength);
  }

  /** Start (or restart) the race: countdown phase, zeroed state. */
  start(): void {
    this.phase = 'countdown';
    this.lap = 1;
    this.nextCheckpoint = 1;
    this.elapsed = 0;
    this.lapTimes = [];
    this.lapStart = 0;
  }

  /** Countdown finished; the race clock starts. */
  beginRacing(): void {
    if (this.phase === 'countdown') this.phase = 'racing';
  }

  get isComplete(): boolean {
    return this.phase === 'complete';
  }

  /**
   * Advance the race. Call once per frame with the car's previous and current
   * arc-length progress and the frame delta time. Returns events for this
   * frame (safe to ignore if all fields are default).
   */
  update(prevProgress: number, curProgress: number, dt: number): RaceEvents {
    if (this.phase !== 'racing') return NO_EVENTS;

    this.elapsed += Math.max(0, dt);

    const cp = this.checkpoints[this.nextCheckpoint];
    if (crossedForward(prevProgress, curProgress, cp, this.trackLength)) {
      if (this.nextCheckpoint === 0) {
        // Start/finish line.
        this.lapTimes.push(this.elapsed - this.lapStart);
        this.lapStart = this.elapsed;
        if (this.lap >= this.totalLaps) {
          this.phase = 'complete';
          return { checkpoint: 0, lap: this.lap, complete: true };
        }
        this.lap += 1;
        this.nextCheckpoint = 1;
        return { checkpoint: 0, lap: this.lap, complete: false };
      }
      const passed = this.nextCheckpoint;
      this.nextCheckpoint = (this.nextCheckpoint + 1) % this.checkpoints.length;
      // `lap` is 0 for intermediate checkpoints (only the finish line reports a
      // new lap number); consumers use this to distinguish the two.
      return { checkpoint: passed, lap: 0, complete: false };
    }

    return NO_EVENTS;
  }

  /** Full reset to a fresh countdown. */
  reset(): void {
    this.start();
  }

  get finalTime(): number {
    return this.elapsed;
  }
}
