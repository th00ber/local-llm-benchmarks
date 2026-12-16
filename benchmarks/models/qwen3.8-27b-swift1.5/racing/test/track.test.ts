import { describe, it, expect } from 'vitest';
import { Track, type Vec2 } from '../src/game/track';

const CONTROL_POINTS: Vec2[] = [
  { x: 0, z: -132 },
  { x: 98, z: -126 },
  { x: 164, z: -72 },
  { x: 178, z: 18 },
  { x: 128, z: 88 },
  { x: 52, z: 98 },
  { x: -12, z: 58 },
  { x: -78, z: 102 },
  { x: -146, z: 78 },
  { x: -170, z: -8 },
  { x: -128, z: -98 },
];

const track = new Track(CONTROL_POINTS, 64);

describe('Track', () => {
  it('samples controlPoints * samplesPerSegment points', () => {
    expect(track.count).toBe(CONTROL_POINTS.length * 64);
  });

  it('is a closed loop (last sample near the first)', () => {
    const a = track.points[0];
    const b = track.points[track.count - 1];
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(4);
  });

  it('has unit-length tangents', () => {
    for (let i = 0; i < track.count; i += 9) {
      const t = track.tangents[i];
      expect(Math.hypot(t.x, t.z)).toBeCloseTo(1, 5);
    }
  });

  it('keeps a healthy loop size (not a tiny arena)', () => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of track.points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    expect(maxX - minX).toBeGreaterThan(250);
    expect(maxZ - minZ).toBeGreaterThan(180);
  });

  it('full-scan nearestIndex finds the exact sample for a known point', () => {
    const k = 437;
    const p = track.points[k];
    expect(track.nearestIndex(p.x, p.z)).toBe(k);
  });

  it('local search with a hint matches the full scan nearby', () => {
    const k = 100;
    const p = track.points[k];
    // offset by half a sample spacing toward the next point
    const q = track.points[k + 1];
    const x = (p.x + q.x) / 2;
    const z = (p.z + q.z) / 2;
    expect(track.nearestIndex(x, z)).toBe(k);
    expect(track.nearestIndex(x, z, k + 3, 10)).toBe(k);
  });

  it('local search wraps around the loop end', () => {
    const p = track.points[5]; // near the wrap boundary (index ~704)
    expect(track.nearestIndex(p.x, p.z, track.count - 3, 12)).toBe(5);
  });

  it('lateralSigned is positive on the left side of travel', () => {
    const i = 64; // a sample just after control point 0 (heading ~+X)
    const p = track.points[i];
    const t = track.tangents[i];
    // left-of-travel vector is (t.z, -t.x)
    const lx = t.z;
    const lz = -t.x;
    expect(track.lateralSigned(p.x + lx * 3, p.z + lz * 3, i)).toBeGreaterThan(2.9);
    expect(track.lateralSigned(p.x - lx * 3, p.z - lz * 3, i)).toBeLessThan(-2.9);
  });

  it('indexAtFrac maps fractions onto the sample ring', () => {
    expect(track.indexAtFrac(0)).toBe(0);
    expect(track.indexAtFrac(0.5)).toBe(Math.floor(track.count / 2));
    expect(track.indexAtFrac(1)).toBe(0);
    expect(track.indexAtFrac(-0.25)).toBe(track.indexAtFrac(0.75));
  });

  it('pointAt/tangentAt wrap negative indices', () => {
    expect(track.pointAt(-1)).toEqual(track.points[track.count - 1]);
    expect(track.tangentAt(-1)).toEqual(track.tangents[track.count - 1]);
  });
});
