import { describe, it, expect } from 'vitest';
import { RaceManager, type Gate, type FinishLine } from '../src/game/race';

/**
 * A circular test course: radius 100, 360 samples (1° each).
 * Finish line at the bottom of the circle (sample 0, θ = 0), tangent +x.
 * The car travels with increasing θ.
 */
const R = 100;
const SAMPLES = 360;
const GATE_SAMPLES = [60, 120, 180, 240];

const finish: FinishLine = { x: 0, z: -R, tx: 1, tz: 0 };

const gates: Gate[] = GATE_SAMPLES.map((deg) => {
  const th = (deg * Math.PI) / 180;
  return {
    x: R * Math.sin(th),
    z: -R * Math.cos(th),
    tx: Math.cos(th),
    tz: Math.sin(th),
    radius: 10,
  };
});

function carAt(thetaDeg: number) {
  const th = (thetaDeg * Math.PI) / 180;
  return {
    pos: { x: R * Math.sin(th), z: -R * Math.cos(th) },
    vel: { x: R * Math.cos(th), z: R * Math.sin(th) },
  };
}

function indexOf(thetaDeg: number): number {
  return ((Math.round(thetaDeg) % SAMPLES) + SAMPLES) % SAMPLES;
}

const totalLaps = 3;

function makeRace(laps = totalLaps): RaceManager {
  return new RaceManager(laps, gates, finish, SAMPLES);
}

/** drive the car forward from `fromDeg` to `toDeg` (in degrees) */
function runTrack(race: RaceManager, fromDeg: number, toDeg: number) {
  const events: Array<{ type: string; gateIndex?: number; lap?: number }> = [];
  for (let d = fromDeg; d < toDeg; d += 0.5) {
    const { pos, vel } = carAt(d);
    const evs = race.update(0.016, pos, vel, indexOf(d), true);
    events.push(...evs);
  }
  return events;
}

describe('RaceManager — race start', () => {
  it('does NOT fire lap-completion at the race-start crossing', () => {
    const race = makeRace();
    // spawn 10° behind the finish line (sample 350)
    race.update(0.016, carAt(-10).pos, carAt(-10).vel, indexOf(-10), true);
    const events = runTrack(race, -9.5, 5);
    expect(events.some((e) => e.type === 'lap')).toBe(false);
    expect(events.some((e) => e.type === 'line-cross-ignored')).toBe(false);
    expect(race.state.lapsCompleted).toBe(0);
  });
});

describe('RaceManager — checkpoints', () => {
  it('passes checkpoints in order', () => {
    const race = makeRace();
    const events = runTrack(race, -10, 70);
    const checkpoints = events.filter((e) => e.type === 'checkpoint');
    expect(checkpoints).toHaveLength(1);
    expect(checkpoints[0].gateIndex).toBe(0);
    expect(race.state.gatesPassed).toBe(1);
  });

  it('rejects out-of-order checkpoint hits (wrong-checkpoint)', () => {
    const race = makeRace();
    race.update(0.016, carAt(-10).pos, carAt(-10).vel, indexOf(-10), true);
    // teleport to gate 2 (sample 180) without passing gates 0 and 1
    const evs = race.update(0.016, carAt(180).pos, carAt(180).vel, indexOf(180), true);
    expect(evs.some((e) => e.type === 'wrong-checkpoint' && e.gateIndex === 2)).toBe(true);
    expect(race.state.gatesPassed).toBe(0);
  });

  it('counts checkpoints in order across the lap', () => {
    const race = makeRace();
    const events = runTrack(race, -10, 250);
    const checkpoints = events.filter((e) => e.type === 'checkpoint').map((e) => e.gateIndex);
    expect(checkpoints).toEqual([0, 1, 2, 3]);
    expect(race.state.gatesPassed).toBe(4);
  });
});

describe('RaceManager — laps & finish', () => {
  it('completes 3 laps', () => {
    const race = makeRace(3);
    let lapEvents = 0;
    let finishEvents = 0;
    for (let d = -10; d < 1110; d += 0.5) {
      const { pos, vel } = carAt(d);
      for (const ev of race.update(0.016, pos, vel, indexOf(d), true)) {
        if (ev.type === 'lap') lapEvents++;
        if (ev.type === 'finish') finishEvents++;
      }
    }
    expect(lapEvents).toBe(3);
    expect(finishEvents).toBe(1);
    expect(race.state.lapsCompleted).toBe(3);
    expect(race.state.finished).toBe(true);
    expect(race.state.finalTime).not.toBeNull();
  });

  it('does not count a lap when checkpoints were missed', () => {
    const race = makeRace();
    // drive forward, passing the silent race start and gates 0 and 1 (up to θ=130)
    runTrack(race, -10, 130);
    expect(race.state.gatesPassed).toBeGreaterThan(0);
    expect(race.state.gatesPassed).toBeLessThan(4);
    // teleport to just before the line (skipping gates 2 and 3), then cross it
    const { pos, vel } = carAt(355);
    race.update(0.016, pos, vel, indexOf(355), true);
    const evs = race.update(0.016, carAt(360.5).pos, carAt(360.5).vel, indexOf(360.5), true);
    expect(evs.some((e) => e.type === 'lap')).toBe(false);
    expect(evs.some((e) => e.type === 'line-cross-ignored')).toBe(true);
    expect(race.state.lapsCompleted).toBe(0);
  });

  it('is ignored when the car crosses the line backward', () => {
    const race = makeRace();
    runTrack(race, -10, 90);
    expect(race.state.gatesPassed).toBe(1);
    // drive backward over the line (sample 350 → 360→0 going backward)
    let lap = false;
    for (let d = 90; d > -10; d -= 0.5) {
      const { pos, vel } = carAt(d);
      const rev = { x: -vel.x, z: -vel.z };
      for (const ev of race.update(0.016, pos, rev, indexOf(d), true)) {
        if (ev.type === 'lap') lap = true;
      }
    }
    expect(lap).toBe(false);
    expect(race.state.lapsCompleted).toBe(0);
  });

  it('stops advancing the clock after the race finishes', () => {
    const race = makeRace(1);
    for (let d = -10; d < 360.5; d += 0.5) {
      const { pos, vel } = carAt(d);
      race.update(0.016, pos, vel, indexOf(d), true);
    }
    expect(race.state.finished).toBe(true);
    const t = race.state.elapsed;
    for (let d = 360.5; d < 400; d += 1) {
      const { pos, vel } = carAt(d);
      race.update(0.016, pos, vel, indexOf(d), true);
    }
    expect(race.state.elapsed).toBe(t);
  });

  it('does not advance the clock before the race starts', () => {
    const race = makeRace();
    const { pos, vel } = carAt(-10);
    race.update(0.1, pos, vel, indexOf(-10), false);
    expect(race.state.elapsed).toBe(0);
  });

  it('resets to the initial state', () => {
    const race = makeRace();
    runTrack(race, -10, 361);
    expect(race.state.lapsCompleted).toBe(1);

    race.reset();
    expect(race.state.lapsCompleted).toBe(0);
    expect(race.state.lap).toBe(1);
    expect(race.state.gatesPassed).toBe(0);
    expect(race.state.finished).toBe(false);
    expect(race.state.finalTime).toBeNull();
    expect(race.state.elapsed).toBe(0);

    // after reset, another lap can be counted (fresh run)
    runTrack(race, -10, 361);
    expect(race.state.lapsCompleted).toBe(1);
  });
});
