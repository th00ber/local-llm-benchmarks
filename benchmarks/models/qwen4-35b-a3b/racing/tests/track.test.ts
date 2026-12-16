import { describe, expect, it } from 'vitest';
import { TrackPath, forwardDelta } from '../src/game/track';

describe('TrackPath', () => {
  const path = new TrackPath(); // real circuit

  it('builds a long closed loop with many samples', () => {
    expect(path.count).toBe(2400);
    // A "meaningful" circuit: comfortably longer than a tiny arena.
    expect(path.length).toBeGreaterThan(800);
    // First and last sample are adjacent on the loop.
    const a = path.positionAt(path.count - 1);
    const b = path.positionAt(0);
    expect(a.distanceTo(b)).toBeLessThan(path.length / path.count + 1);
  });

  it('finds the nearest sample for points on the centerline', () => {
    for (const idx of [0, 100, 777, 1500, 2399]) {
      const p = path.positionAt(idx);
      const near = path.nearest(p, idx);
      expect(Math.abs(near.index - idx)).toBeLessThanOrEqual(2);
      expect(near.distance).toBeLessThan(1);
    }
  });

  it('finds the nearest sample without a hint (full scan)', () => {
    const p = path.positionAt(1234);
    const near = path.nearest(p);
    expect(Math.abs(near.index - 1234)).toBeLessThanOrEqual(2);
  });

  it('reports a stale hint correctly via fallback scan', () => {
    const p = path.positionAt(50);
    const near = path.nearest(p, 1500); // very stale hint
    expect(Math.abs(near.index - 50)).toBeLessThanOrEqual(2);
  });

  it('computes a signed lateral offset (positive = left of travel)', () => {
    const idx = 300;
    const p = path.positionAt(idx);
    const s = path.sideAt(idx);
    const left = { x: p.x + s.x * 4, z: p.z + s.z * 4 };
    const right = { x: p.x - s.x * 4, z: p.z - s.z * 4 };
    const nl = path.nearest(left, idx);
    const nr = path.nearest(right, idx);
    expect(nl.lateral).toBeCloseTo(4, 0);
    expect(nr.lateral).toBeCloseTo(-4, 0);
  });

  it('headingAt produces a forward direction matching the tangent', () => {
    for (const idx of [0, 500, 1000, 1900]) {
      const h = path.headingAt(idx);
      const fx = -Math.sin(h);
      const fz = -Math.cos(h);
      const t = path.tangentAt(idx);
      expect(fx).toBeCloseTo(t.x, 5);
      expect(fz).toBeCloseTo(t.z, 5);
    }
  });
});

describe('forwardDelta', () => {
  it('measures forward distance on a ring', () => {
    expect(forwardDelta(950, 50, 1000)).toBe(100);
    expect(forwardDelta(50, 950, 1000)).toBe(900);
    expect(forwardDelta(10, 10, 1000)).toBe(0);
  });
});