import { describe, it, expect } from 'vitest';
import { RaceTracker, crossedFinishLine } from '../src/game/race';

describe('RaceTracker', () => {
  it('starts with lap 1 and no checkpoints cleared', () => {
    const r = new RaceTracker(3, [0.2, 0.4, 0.6, 0.8]);
    expect(r.lap).toBe(1);
    expect(r.checkpointIndex).toBe(0);
    expect(r.phase).toBe('running');
  });

  it('credits checkpoints in order', () => {
    const r = new RaceTracker(3, [0.2, 0.4, 0.6, 0.8]);
    const e1 = r.passCheckpoint(0.2);
    expect(e1.type).toBe('checkpoint');
    const e2 = r.passCheckpoint(0.4);
    expect(e2.type).toBe('checkpoint');
    expect(r.checkpointIndex).toBe(2);
  });

  it('rejects out-of-order checkpoints and does not advance', () => {
    const r = new RaceTracker(3, [0.2, 0.4, 0.6, 0.8]);
    const e = r.passCheckpoint(0.6); // out of order
    expect(e.type).toBe('invalid');
    expect(r.checkpointIndex).toBe(0);
  });

  it('requires all checkpoints before a finish line can complete a lap', () => {
    const r = new RaceTracker(3, [0.2, 0.4, 0.6, 0.8]);
    r.passCheckpoint(0.2);
    r.passCheckpoint(0.4);
    const e = r.crossFinishLine(true);
    expect(e.type).toBe('invalid');
    expect(r.lap).toBe(1);
  });

  it('completes a lap after checkpoints and finish crossing', () => {
    const r = new RaceTracker(3, [0.2, 0.4, 0.6, 0.8]);
    r.passCheckpoint(0.2);
    r.passCheckpoint(0.4);
    r.passCheckpoint(0.6);
    r.passCheckpoint(0.8);
    const e = r.crossFinishLine(true);
    expect(e.type).toBe('lap');
    expect(r.lap).toBe(2);
    expect(r.checkpointIndex).toBe(0);
  });

  it('completes the race on lap 3 and ignores further crossings', () => {
    const r = new RaceTracker(3, [0.2, 0.4, 0.6, 0.8]);
    for (let lap = 0; lap < 3; lap++) {
      for (const u of [0.2, 0.4, 0.6, 0.8]) r.passCheckpoint(u);
      const e = r.crossFinishLine(true);
      if (lap < 2) expect(e.type).toBe('lap');
      else expect(e.type).toBe('complete');
    }
    expect(r.phase).toBe('complete');
    const extra = r.crossFinishLine(true);
    expect(extra.type).toBe('invalid');
    expect(r.lap).toBe(3);
  });

  it('rejects finish crossings without forward motion', () => {
    const r = new RaceTracker(3, [0.2, 0.4, 0.6, 0.8]);
    for (const u of [0.2, 0.4, 0.6, 0.8]) r.passCheckpoint(u);
    const e = r.crossFinishLine(false);
    expect(e.type).toBe('invalid');
    expect(r.lap).toBe(1);
  });

  it('resets consistently', () => {
    const r = new RaceTracker(3, [0.2, 0.4, 0.6, 0.8]);
    r.passCheckpoint(0.2);
    r.reset();
    expect(r.lap).toBe(1);
    expect(r.checkpointIndex).toBe(0);
    expect(r.phase).toBe('running');
  });
});

describe('crossedFinishLine', () => {
  it('detects forward crossing', () => {
    expect(crossedFinishLine(0.98, 0.02, true)).toBe(true);
  });
  it('does not detect wrong direction', () => {
    expect(crossedFinishLine(0.02, 0.98, false)).toBe(true); // rearward crossing
    expect(crossedFinishLine(0.98, 0.02, false)).toBe(false);
  });
  it('does not detect ordinary motion', () => {
    expect(crossedFinishLine(0.5, 0.6, true)).toBe(false);
  });
});
