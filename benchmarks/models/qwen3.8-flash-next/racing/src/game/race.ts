/**
 * Race rules: checkpoints, lap counting, timer. Pure logic, unit-tested.
 *
 * The car's normalized position along the loop is `s` in [0,1). We keep an
 * unwrapped cumulative progress (in laps) so forward/backward movement is
 * tracked robustly. A lap only counts when every checkpoint of the lap was
 * passed in order AND the finish line is crossed in the forward direction.
 */

import { cyclicDelta } from "./trackGeometry";

export interface RaceState {
  totalLaps: number;
  lapsDone: number;
  /** index of the next checkpoint to pass (0..numCP); numCP means "all passed" */
  nextCP: number;
  cpPassed: boolean[];
  cpFractions: number[];
  finished: boolean;
  finishedTime: number | null; // ms
  elapsed: number; // ms
  started: boolean;
  /** cumulative progress in lap units */
  progress: number;
  prevS: number;
}

export interface RaceEvents {
  checkpointHit?: number; // 1-based number of the checkpoint just passed
  lapCompleted?: number; // 1-based lap just completed
  raceFinished?: boolean;
}

export const CP_FRACTIONS = [0.2, 0.4, 0.6, 0.8];
/** Half-width of a checkpoint gate opening, in meters. */
export const GATE_HALF_WIDTH = 12;

export function createRace(totalLaps = 3, cpFractions: number[] = CP_FRACTIONS): RaceState {
  return {
    totalLaps,
    lapsDone: 0,
    nextCP: 0,
    cpPassed: cpFractions.map(() => false),
    cpFractions,
    finished: false,
    finishedTime: null,
    elapsed: 0,
    started: false,
    progress: 0,
    prevS: 0,
  };
}

export function resetRace(state: RaceState): void {
  Object.assign(state, createRace(state.totalLaps, state.cpFractions));
}

export function startRace(state: RaceState): void {
  if (!state.started && !state.finished) state.started = true;
}

/**
 * Update race state with the car's latest normalized position.
 * `onRoad` gates checkpoint/finish detection (car must pass through the gate
 * on the road, not off-track).
 */
export function updateRace(state: RaceState, s: number, lateral: number, dtSeconds: number): RaceEvents {
  const events: RaceEvents = {};

  if (state.started && !state.finished) {
    state.elapsed += dtSeconds * 1000;
  }

  const d = cyclicDelta(state.prevS, s);
  state.prevS = s;
  const prevProgress = state.progress;
  state.progress += d;

  if (!state.started || state.finished) return events;

  const inGate = Math.abs(lateral) < GATE_HALF_WIDTH; // must pass through the gate opening

  // Checkpoint crossings (forward only, in order)
  if (state.nextCP < state.cpFractions.length) {
    const cpFrac = state.cpFractions[state.nextCP];
    const lapBase = Math.floor(prevProgress);
    const cpAbs = lapBase + cpFrac;
    const crossed = prevProgress < cpAbs && state.progress >= cpAbs;
    if (crossed && inGate) {
      state.cpPassed[state.nextCP] = true;
      state.nextCP += 1;
      events.checkpointHit = state.nextCP;
    }
  }

  // Finish line: progress crosses an integer >= 1 going forward
  if (Math.floor(state.progress) > Math.floor(prevProgress) && state.progress >= 1 && inGate) {
    if (state.nextCP === state.cpFractions.length) {
      state.lapsDone += 1;
      events.lapCompleted = state.lapsDone;
      state.nextCP = 0;
      state.cpPassed.fill(false);
      if (state.lapsDone >= state.totalLaps) {
        state.finished = true;
        state.finishedTime = state.elapsed;
        events.raceFinished = true;
      }
    }
    // crossing finish without all checkpoints: no lap awarded
  }

  return events;
}

/** Format milliseconds as M:SS.mm */
export function formatTime(ms: number): string {
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const cs = Math.floor((total % 1000) / 10);
  return `${m}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}
