import { describe, it, expect } from 'vitest';
import { createTrackCurve } from '../game/trackLayout';
import { RaceController } from '../game/race';

/**
 * Regression test: the game feeds the race controller a *quantized* progress
 * (the arc-length of the nearest centerline sample). The start/finish line is
 * at sample 0, whose arc-length is exactly 0. Verify that a full lap driven
 * with this quantized progress still increments the lap counter (the crossing
 * of the start/finish must be detected even though `cur` snaps to exactly 0).
 */
describe('race with quantized track progress', () => {
  it('increments the lap after a full lap driven on sample arc-lengths', () => {
    const curve = createTrackCurve();
    const race = new RaceController(curve.length, 3);
    race.beginRacing();

    const n = curve.sampleCount;
    // Start just behind the line (like the game does) and drive one full lap.
    let idx = n - 3;
    let prev = curve.cumLength[idx];
    let lapEvents = 0;
    let checkpointEvents = 0;

    // Drive 1.2 laps to be safe, stepping one sample at a time.
    for (let step = 0; step < Math.ceil(n * 1.2); step++) {
      idx = (idx + 1) % n;
      const cur = curve.cumLength[idx];
      const ev = race.update(prev, cur, 1 / 60);
      if (ev.checkpoint >= 0) {
        if (ev.lap > 0) lapEvents++;
        else checkpointEvents++;
      }
      prev = cur;
    }

    // Should have passed the 3 intermediate checkpoints and crossed the line.
    expect(checkpointEvents).toBeGreaterThanOrEqual(3);
    expect(lapEvents).toBeGreaterThanOrEqual(1);
    expect(race.lap).toBeGreaterThanOrEqual(2);
  });

  it('detects the start/finish crossing when cur snaps to exactly 0', () => {
    const L = 1000;
    const race = new RaceController(L, 3, [0, 0.25, 0.5, 0.75]);
    race.beginRacing();
    // Force the "next" checkpoint to be the start/finish (index 0) by passing
    // the intermediate ones first.
    race.update(0, 251, 1 / 60); // pass 0.25
    race.update(251, 501, 1 / 60); // pass 0.5
    race.update(501, 751, 1 / 60); // pass 0.75
    // Now cross the start/finish: prev just before, cur exactly 0.
    const ev = race.update(999, 0, 1 / 60);
    // The crossing may be detected on this frame or the next (cur=0 boundary);
    // ensure it is detected by the next sample.
    const ev2 = race.update(0, 1, 1 / 60);
    expect(ev.lap > 0 || ev2.lap > 0).toBe(true);
    expect(race.lap).toBe(2);
  });
});
