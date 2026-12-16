import { describe, it, expect } from 'vitest';
import { RaceTracker } from '../src/game/raceLogic';

/** 3 laps, 4 gates: gates 0-2 are checkpoints, gate 3 is the finish line. */
function make(): RaceTracker {
  return new RaceTracker(3, 4);
}

describe('RaceTracker', () => {
  it('starts at lap 1 expecting the first checkpoint', () => {
    const t = make();
    expect(t.lap).toBe(1);
    expect(t.nextGate).toBe(0);
    expect(t.finished).toBe(false);
  });

  it('counts a lap only after all gates in order', () => {
    const t = make();
    expect(t.update([1])).toHaveLength(0); // out of order: ignored
    expect(t.update([2])).toHaveLength(0);
    expect(t.update([3])).toHaveLength(0); // finish line first: no lap!

    let events = t.update([0]);
    expect(events).toEqual([{ type: 'gate', gate: 0 }]);
    events = t.update([1]);
    expect(events).toEqual([{ type: 'gate', gate: 1 }]);
    events = t.update([2]);
    expect(events).toEqual([{ type: 'gate', gate: 2 }]);
    events = t.update([3]); // finish line, all checkpoints done
    expect(events).toEqual([{ type: 'lap', lap: 1, last: false }]);
    expect(t.lap).toBe(2);
    expect(t.nextGate).toBe(0);
  });

  it('does not award laps for driving back and forth over the finish line', () => {
    const t = make();
    // Only forward crossings are ever passed in; crossing gate 3 (finish)
    // without checkpoints must never progress the race.
    for (let i = 0; i < 10; i++) expect(t.update([3])).toHaveLength(0);
    expect(t.lap).toBe(1);
    expect(t.nextGate).toBe(0);
    expect(t.finished).toBe(false);
  });

  it('completes the race after the third valid lap and locks further progress', () => {
    const t = make();
    for (let lap = 1; lap <= 3; lap++) {
      t.update([0]);
      t.update([1]);
      t.update([2]);
      const events = t.update([3]);
      expect(events).toEqual([{ type: 'lap', lap, last: lap === 3 }]);
    }
    expect(t.finished).toBe(true);
    // After finishing, nothing can change the state.
    expect(t.update([0])).toHaveLength(0);
    expect(t.update([1, 2, 3])).toHaveLength(0);
    expect(t.lap).toBe(3);
  });

  it('handles multiple gate crossings in a single frame', () => {
    const t = make();
    const events = t.update([0, 1, 2]);
    expect(events).toEqual([{ type: 'gate', gate: 0 }, { type: 'gate', gate: 1 }, { type: 'gate', gate: 2 }]);
    expect(t.nextGate).toBe(3);
  });

  it('ignores invalid (negative / out of range) gate indices safely', () => {
    const t = make();
    expect(t.update([-1, 99])).toHaveLength(0);
    expect(t.lap).toBe(1);
    expect(t.nextGate).toBe(0);
  });

  it('reset() restores the initial state', () => {
    const t = make();
    t.update([0]);
    t.update([1, 2, 3]);
    expect(t.lap).toBe(2);
    t.reset();
    expect(t.lap).toBe(1);
    expect(t.nextGate).toBe(0);
    expect(t.finished).toBe(false);
  });

  it('supports custom lap/gate counts', () => {
    const t = new RaceTracker(2, 5);
    for (let lap = 1; lap <= 2; lap++) {
      for (const g of [0, 1, 2, 3]) expect(t.update([g])).toHaveLength(1); // checkpoint events
      const events = t.update([4]);
      expect(events).toEqual([{ type: 'lap', lap, last: lap === 2 }]);
    }
    expect(t.finished).toBe(true);
  });
});
