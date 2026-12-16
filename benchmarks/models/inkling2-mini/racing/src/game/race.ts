/** Pure race progression logic: checkpoints, laps, race state. Unit-testable. */

export type RacePhase = 'running' | 'complete';

export interface RaceEvent {
  type: 'checkpoint' | 'lap' | 'complete' | 'invalid';
  message: string;
}

export class RaceTracker {
  readonly totalLaps: number;
  /** checkpoint indices, in required passing order (0-based) */
  readonly checkpoints: number[]; // track u-values in [0,1)
  lap = 1;
  checkpointIndex = 0; // position in checkpoints array
  phase: RacePhase = 'running';
  finishLineCrossings = 0;

  constructor(totalLaps: number, checkpoints: number[]) {
    if (totalLaps < 1) throw new Error('totalLaps must be >= 1');
    if (checkpoints.length < 1) throw new Error('need at least one checkpoint');
    this.totalLaps = totalLaps;
    // sort checkpoints so they are passed in order after the line
    this.checkpoints = [...checkpoints].sort((a, b) => a - b);
  }

  /**
   * Called when the car passes a checkpoint gate at u (track parameter 0..1).
   * Returns an event describing what happened (may be undefined-ish 'invalid').
   */
  passCheckpoint(u: number): RaceEvent {
    if (this.phase === 'complete') return { type: 'invalid', message: 'Race already complete' };
    const expected = this.checkpoints[this.checkpointIndex];
    const expectedU = expected;
    // match gates with tolerance (u within 0.05 of gate u)
    const du = Math.min(Math.abs(u - expectedU), 1 - Math.abs(u - expectedU));
    if (du < 0.06) {
      this.checkpointIndex++;
      if (this.checkpointIndex >= this.checkpoints.length) {
        // all checkpoints passed -> crossing finish line should complete the lap
        return { type: 'checkpoint', message: `All checkpoints cleared (lap ${this.lap})` };
      }
      return { type: 'checkpoint', message: `Checkpoint ${this.checkpointIndex}/${this.checkpoints.length}` };
    }
    return { type: 'invalid', message: 'Checkpoint out of order' };
  }

  /** All checkpoints cleared and ready to finish a lap. */
  get canFinishLap(): boolean {
    return this.checkpointIndex >= this.checkpoints.length;
  }

  /**
   * Called when the car crosses the finish line (u near 0) moving forward.
   * Returns lap/complete event, or invalid if not allowed.
   */
  crossFinishLine(forward: boolean): RaceEvent {
    if (this.phase === 'complete') return { type: 'invalid', message: 'Race already complete' };
    if (!forward) return { type: 'invalid', message: 'Wrong direction' };
    if (!this.canFinishLap) return { type: 'invalid', message: 'Checkpoints not cleared' };

    this.finishLineCrossings++;
    this.checkpointIndex = 0;

    if (this.lap >= this.totalLaps) {
      this.phase = 'complete';
      return { type: 'complete', message: 'Race Complete!' };
    }
    this.lap++;
    return { type: 'lap', message: `Lap ${this.lap} / ${this.totalLaps}` };
  }

  reset(): void {
    this.lap = 1;
    this.checkpointIndex = 0;
    this.phase = 'running';
    this.finishLineCrossings = 0;
  }
}

/** Detect finish-line crossing from previous u to current u (wrapping through 0). */
export function crossedFinishLine(uPrev: number, uCurr: number, forward: boolean): boolean {
  if (forward) {
    // crossed 0 going forward: from near 1 to near 0
    return uPrev > 0.85 && uCurr < 0.15;
  }
  return uPrev < 0.15 && uCurr > 0.85;
}
