import { forwardDelta } from './track';

export type RaceEventType = 'checkpoint' | 'lap' | 'finish';

export interface RaceEvent {
  type: RaceEventType;
  /** For 'checkpoint': number of checkpoints passed so far. */
  checkpointIndex?: number;
  /** For 'lap': the new lap number (1-based). */
  lap?: number;
}

/**
 * Lap / checkpoint state machine for the race.
 *
 * Progress is tracked as an integer sample index on a ring of size `sampleCount`.
 * A checkpoint (or the finish line at index 0) is only registered when the
 * player crosses it moving FORWARD past the previously seen index, and only
 * for the next checkpoint in the required order. Crossing the finish line
 * back and forth never awards extra laps.
 */
export class RaceManager {
  readonly totalLaps: number;
  readonly checkpointIndices: number[];
  readonly sampleCount: number;

  lap = 1;
  finished = false;

  private nextCheckpoint = 0;

  constructor(checkpointIndices: number[], sampleCount: number, totalLaps = 3) {
    this.checkpointIndices = [...checkpointIndices];
    this.sampleCount = sampleCount;
    this.totalLaps = totalLaps;
  }

  /** Number of checkpoints passed in the current lap. */
  get checkpointsPassed(): number {
    return this.nextCheckpoint;
  }

  reset(): void {
    this.lap = 1;
    this.finished = false;
    this.nextCheckpoint = 0;
  }

  /**
   * Feed the player's forward progress. `prev` and `cur` are sample indices.
   * Returns any race events triggered by this transition.
   */
  update(prev: number, cur: number): RaceEvent[] {
    const events: RaceEvent[] = [];
    if (this.finished) return events;

    const n = this.sampleCount;
    const delta = forwardDelta(prev, cur, n);
    // No movement, or an impossible jump (teleport guard / wrong direction).
    if (delta === 0 || delta > n / 3) return events;

    // Check the next expected checkpoint in order. The checkpoint counts as
    // passed when it lies in the interval (prev, cur].
    const cp = this.checkpointIndices[this.nextCheckpoint];
    if (cp !== undefined) {
      const cpDelta = forwardDelta(prev, cp, n);
      if (cpDelta > 0 && cpDelta <= delta && cpDelta <= n / 3) {
        this.nextCheckpoint++;
        events.push({ type: 'checkpoint', checkpointIndex: this.nextCheckpoint });
      }
    }

    // Finish line is index 0 — only counts with all checkpoints passed.
    if (this.nextCheckpoint >= this.checkpointIndices.length) {
      const finishDelta = forwardDelta(prev, 0, n);
      if (finishDelta > 0 && finishDelta <= delta && finishDelta <= n / 3) {
        if (this.lap >= this.totalLaps) {
          this.finished = true;
          events.push({ type: 'finish', lap: this.lap });
        } else {
          this.lap++;
          this.nextCheckpoint = 0;
          events.push({ type: 'lap', lap: this.lap });
        }
      }
    }

    return events;
  }
}