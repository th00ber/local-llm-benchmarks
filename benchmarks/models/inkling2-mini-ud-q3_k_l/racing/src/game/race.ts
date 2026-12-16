/**
 * Race progression logic — pure, three.js-free, unit-testable.
 *
 * The track layout is abstracted: the caller (game loop) reports the car's
 * position, velocity, and the index of the nearest track sample, and the
 * manager derives the finish-line crossing from the index wrap. This is robust
 * for closed-loop tracks that bend back past any straight line through the
 * start point.
 */

export interface Gate {
  /** world position of the gate centre */
  x: number;
  z: number;
  /** direction of travel along the track at this gate (normalized) */
  tx: number;
  tz: number;
  /** pass radius */
  radius: number;
}

export interface FinishLine {
  /** world position of the line centre */
  x: number;
  z: number;
  /** direction of travel along the track (normalized) */
  tx: number;
  tz: number;
}

export type RaceEventType =
  | 'checkpoint'
  | 'lap'
  | 'finish'
  | 'wrong-checkpoint'
  | 'line-cross-ignored';

export interface RaceEvent {
  type: RaceEventType;
  gateIndex?: number;
  lap?: number;
}

export interface RaceState {
  elapsed: number;
  lap: number;
  lapsCompleted: number;
  totalLaps: number;
  finalTime: number | null;
  finished: boolean;
  gatesPassed: number;
  totalGates: number;
  nextGateIndex: number;
}

/**
 * Race progression:
 *  - elapsed time (via update(dt))
 *  - checkpoint progression in a fixed order (gates must be passed in order)
 *  - lap counting on the finish line (index wrap), valid ONLY when every gate
 *    on the current lap has been passed AND the car crossed the line going forward
 *  - race completion after the final lap
 */
export class RaceManager {
  private gates: Gate[];
  private finish: FinishLine;
  private totalLaps: number;
  private sampleCount: number;
  private elapsed = 0;
  private lap = 1;
  private lapsCompleted = 0;
  private finished = false;
  private finalTime: number | null = null;
  private gatesPassed = 0;
  private nextGateIndex = 0; // 0..n-1; -1 means "all gates done"
  private prevIndex: number | null = null;
  private wrongToasted = new Set<number>();

  constructor(totalLaps: number, gates: Gate[], finish: FinishLine, sampleCount: number) {
    if (totalLaps < 1) throw new Error('totalLaps must be >= 1');
    if (gates.length === 0) throw new Error('at least one gate is required');
    if (sampleCount < 8) throw new Error('sampleCount must be >= 8');
    this.totalLaps = totalLaps;
    this.gates = gates;
    this.finish = finish;
    this.sampleCount = sampleCount;
  }

  get state(): RaceState {
    return {
      elapsed: this.elapsed,
      lap: this.lap,
      lapsCompleted: this.lapsCompleted,
      totalLaps: this.totalLaps,
      finalTime: this.finalTime,
      finished: this.finished,
      gatesPassed: this.gatesPassed,
      totalGates: this.gates.length,
      nextGateIndex: this.nextGateIndex,
    };
  }

  /**
   * Advance the race.
   * @param dt seconds to advance the clock by
   * @param pos current car position
   * @param vel velocity vector (units/s), used for the forward-crossing check
   * @param trackIndex nearest sample index (0..sampleCount-1) — the car must be
   *   on the track when the caller reports it
   * @param started whether the race has begun (timer runs)
   */
  update(
    dt: number,
    pos: { x: number; z: number },
    vel: { x: number; z: number },
    trackIndex: number,
    started: boolean,
  ): RaceEvent[] {
    const events: RaceEvent[] = [];
    if (this.finished) return events;
    if (started) this.elapsed += Math.max(0, dt);

    // ---- gates (in fixed order) ----
    if (this.nextGateIndex >= 0 && this.nextGateIndex < this.gates.length) {
      const gate = this.gates[this.nextGateIndex];
      const dx = pos.x - gate.x;
      const dz = pos.z - gate.z;
      const dist2 = dx * dx + dz * dz;
      const gateDotVel = vel.x * gate.tx + vel.z * gate.tz;
      if (dist2 <= gate.radius * gate.radius && gateDotVel > -0.5) {
        events.push({ type: 'checkpoint', gateIndex: this.nextGateIndex });
        this.gatesPassed++;
        this.nextGateIndex++;
        if (this.nextGateIndex >= this.gates.length) {
          this.nextGateIndex = -1; // all gates done for this lap
        }
      } else {
        // wrong-checkpoint feedback (at most once per gate per lap)
        for (let i = this.nextGateIndex + 1; i < this.gates.length; i++) {
          const g = this.gates[i];
          const ddx = pos.x - g.x;
          const ddz = pos.z - g.z;
          if (ddx * ddx + ddz * ddz < g.radius * g.radius && !this.wrongToasted.has(i)) {
            this.wrongToasted.add(i);
            events.push({ type: 'wrong-checkpoint', gateIndex: i });
            break;
          }
        }
      }
    }

    // ---- finish line crossing (index wrap) ----
    const wrapStart = Math.floor(0.85 * this.sampleCount);
    const wrapEnd = Math.floor(0.15 * this.sampleCount);
    if (this.prevIndex !== null) {
      if (this.prevIndex >= wrapStart && trackIndex < wrapEnd) {
        // forward wrap across the finish line
        const forwardSpeed = vel.x * this.finish.tx + vel.z * this.finish.tz;
        if (forwardSpeed > 0) {
          if (this.nextGateIndex === -1) {
            events.push({ type: 'lap' });
            this.lapsCompleted++;
            this.gatesPassed = 0;
            this.nextGateIndex = 0;
            this.wrongToasted.clear();

            if (this.lapsCompleted >= this.totalLaps) {
              this.finished = true;
              this.finalTime = this.elapsed;
              events.push({ type: 'finish', lap: this.lapsCompleted });
            } else {
              this.lap = this.lapsCompleted + 1;
            }
          } else if (!(this.lapsCompleted === 0 && this.gatesPassed === 0)) {
            // crossing without all checkpoints: not counted.
            // Silent for the race-start crossing (lap 1, no checkpoints yet) —
            // that is simply the car driving off the grid, not a mistake.
            events.push({ type: 'line-cross-ignored' });
          }
        }
      }
    }
    this.prevIndex = trackIndex;

    return events;
  }

  reset(): void {
    this.elapsed = 0;
    this.lap = 1;
    this.lapsCompleted = 0;
    this.finished = false;
    this.finalTime = null;
    this.gatesPassed = 0;
    this.nextGateIndex = 0;
    this.prevIndex = null;
    this.wrongToasted.clear();
  }
}
