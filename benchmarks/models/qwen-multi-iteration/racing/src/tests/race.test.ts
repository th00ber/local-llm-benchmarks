import { describe, it, expect } from 'vitest';
import { RaceController, crossedForward } from '../game/race';

const L = 1000;

function makeRace(): RaceController {
  const r = new RaceController(L, 3, [0, 0.25, 0.5, 0.75]);
  r.start();
  r.beginRacing();
  return r;
}

/** Drive the race forward from `from` to `cur` in small steps, collecting events. */
function drive(r: RaceController, from: number, to: number, step = 5): Array<{ checkpoint: number; lap: number; complete: boolean }> {
  const events = [];
  let p = from;
  while (p < to) {
    const next = Math.min(p + step, to);
    const e = r.update(p, next, 0.016);
    if (e.checkpoint >= 0 || e.lap > 0 || e.complete) events.push(e);
    p = next;
  }
  return events;
}

describe('crossedForward', () => {
  it('detects a forward crossing', () => {
    expect(crossedForward(249, 251, 250, L)).toBe(true);
  });

  it('does not detect a backward crossing', () => {
    expect(crossedForward(251, 249, 250, L)).toBe(false);
  });

  it('does not fire for motion away from the checkpoint', () => {
    expect(crossedForward(100, 110, 250, L)).toBe(false);
  });

  it('handles wraparound at the finish line', () => {
    expect(crossedForward(999, 1, 0, L)).toBe(true);
    expect(crossedForward(1, 999, 0, L)).toBe(false);
  });
});

describe('RaceController', () => {
  it('starts in countdown and does not count time before racing', () => {
    const r = new RaceController(L, 3);
    expect(r.phase).toBe('countdown');
    r.update(0, 10, 1);
    expect(r.elapsed).toBe(0);
    r.beginRacing();
    r.update(10, 20, 1);
    expect(r.elapsed).toBeCloseTo(1);
  });

  it('requires checkpoints in order for a lap', () => {
    const r = makeRace();
    // Drive a full lap in the correct order (slightly past the line).
    const events = drive(r, 0, L + 10);
    expect(events.map((e) => e.checkpoint)).toEqual([1, 2, 3, 0]);
    expect(r.lap).toBe(2);
    expect(r.nextCheckpoint).toBe(1);
  });

  it('reports lap=0 for intermediate checkpoints and the new lap for the finish line', () => {
    const r = makeRace();
    const events = drive(r, 0, L + 10);
    // Intermediate checkpoints (1,2,3) must report lap=0; the finish line (0)
    // reports the new lap number (2).
    expect(events.map((e) => e.lap)).toEqual([0, 0, 0, 2]);
  });

  it('does not award a lap for back-and-forth finish crossings', () => {
    const r = makeRace();
    // Oscillate across the finish line without visiting checkpoints.
    let p = 995;
    for (let i = 0; i < 20; i++) {
      const target = i % 2 === 0 ? 5 : 995;
      const step = target > p ? 2 : -2;
      const next = p + step;
      const e = r.update(p, next, 0.016);
      expect(e.lap).toBe(0);
      expect(e.complete).toBe(false);
      p = next;
    }
    expect(r.lap).toBe(1);
  });

  it('does not count checkpoints passed in reverse', () => {
    const r = makeRace();
    // Drive backwards from the start toward checkpoint 3 (750).
    let p = 0;
    let sawEvent = false;
    while (p > -800) {
      const next = p - 5;
      const e = r.update(p, next, 0.016);
      if (e.checkpoint >= 0) sawEvent = true;
      p = next;
    }
    expect(sawEvent).toBe(false);
    expect(r.lap).toBe(1);
  });

  it('completes after three full laps and freezes progression', () => {
    const r = makeRace();
    let completeEvent: { complete: boolean } | null = null;
    let p = 0;
    for (let lap = 0; lap < 3; lap++) {
      const events = drive(r, p, p + L + 10);
      if (lap === 2) {
        const last = events[events.length - 1];
        expect(last.complete).toBe(true);
        completeEvent = last;
      }
      p = p + L + 10;
    }
    expect(completeEvent).not.toBeNull();
    expect(r.phase).toBe('complete');
    expect(r.lapTimes.length).toBe(3);
    // No further events after completion.
    const e = r.update(0, 50, 1);
    expect(e.complete).toBe(false);
    expect(e.lap).toBe(0);
    const t = r.finalTime;
    r.update(50, 100, 10);
    expect(r.finalTime).toBe(t);
  });

  it('reset restores a fresh race', () => {
    const r = makeRace();
    drive(r, 0, L * 2 + 20);
    expect(r.lap).toBe(3);
    r.reset();
    expect(r.phase).toBe('countdown');
    expect(r.lap).toBe(1);
    expect(r.elapsed).toBe(0);
    expect(r.lapTimes).toEqual([]);
    r.beginRacing();
    const events = drive(r, 0, L + 10);
    expect(events.length).toBe(4);
    expect(r.lap).toBe(2);
  });

  it('records lap times that sum to the final time', () => {
    const r = makeRace();
    // Use a fixed dt so the math is exact.
    let p = 0;
    const dt = 0.1;
    for (let i = 0; i < 3 * Math.ceil(L / 5) + 1; i++) {
      const next = p + 5;
      r.update(p, next, dt);
      p = next;
    }
    expect(r.isComplete).toBe(true);
    const sum = r.lapTimes.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(r.finalTime, 5);
  });
});
