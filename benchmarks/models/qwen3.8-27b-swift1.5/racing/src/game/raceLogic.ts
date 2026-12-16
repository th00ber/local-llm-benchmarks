export type RaceEvent =
  | { type: 'gate'; gate: number }
  | { type: 'lap'; lap: number; last: boolean };

/**
 * Lap / checkpoint state machine.
 *
 * Gates are numbered in track order: gates 0..gatesCount-2 are the mid-track
 * checkpoints and gate `gatesCount - 1` is the start/finish line. A lap only
 * counts when every gate has been crossed (forward) in order, ending with
 * the finish line. Crossing a non-expected gate — or crossing gates in the
 * wrong order, e.g. driving back and forth over the finish line — never
 * advances the race.
 */
export class RaceTracker {
  lap = 1;
  nextGate = 0;
  finished = false;

  readonly totalLaps: number;
  readonly gatesCount: number;

  constructor(totalLaps = 3, gatesCount = 4) {
    this.totalLaps = totalLaps;
    this.gatesCount = gatesCount;
  }

  reset(): void {
    this.lap = 1;
    this.nextGate = 0;
    this.finished = false;
  }

  /**
   * Feed the indices of gates crossed forward during this frame, in track
   * order. Returns any events that occurred (checkpoint passed / lap done).
   */
  update(crossedForward: number[]): RaceEvent[] {
    const events: RaceEvent[] = [];
    if (this.finished) return events;

    for (const g of crossedForward) {
      if (g !== this.nextGate) continue; // out-of-order / wrong gate: ignored
      this.nextGate++;
      if (this.nextGate >= this.gatesCount) {
        // The finish line was crossed with all checkpoints done.
        const completedLap = this.lap;
        if (completedLap >= this.totalLaps) {
          this.finished = true;
          events.push({ type: 'lap', lap: completedLap, last: true });
        } else {
          this.lap++;
          this.nextGate = 0;
          events.push({ type: 'lap', lap: completedLap, last: false });
        }
      } else {
        events.push({ type: 'gate', gate: g });
      }
    }
    return events;
  }
}
