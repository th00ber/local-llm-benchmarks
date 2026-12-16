import { describe, it, expect } from 'vitest';
import { minNonAdjacentDistance, v2len } from '../game/trackMath';
import { TRACK_CONTROL_POINTS, TRACK_SAMPLE_COUNT, createTrackCurve } from '../game/trackLayout';

const curve = createTrackCurve();

describe('TrackCurve', () => {
  it('samples the requested number of points', () => {
    expect(curve.sampleCount).toBe(TRACK_SAMPLE_COUNT);
    expect(curve.samples.length).toBe(TRACK_SAMPLE_COUNT);
  });

  it('is a closed loop (last sample adjacent to first)', () => {
    const d = Math.hypot(
      curve.samples[curve.sampleCount - 1].x - curve.samples[0].x,
      curve.samples[curve.sampleCount - 1].z - curve.samples[0].z,
    );
    expect(d).toBeLessThan(5);
  });

  it('has a plausible total length', () => {
    expect(curve.length).toBeGreaterThan(900);
    expect(curve.length).toBeLessThan(2600);
  });

  it('cumLength is monotonic and ends near the total length', () => {
    for (let i = 1; i < curve.sampleCount; i++) {
      expect(curve.cumLength[i]).toBeGreaterThan(curve.cumLength[i - 1]);
    }
    expect(curve.cumLength[curve.sampleCount - 1]).toBeLessThan(curve.length);
    expect(curve.length - curve.cumLength[curve.sampleCount - 1]).toBeLessThan(5);
  });

  it('passes through the control points', () => {
    for (const cp of TRACK_CONTROL_POINTS) {
      let minD = Infinity;
      for (const s of curve.samples) {
        const d = Math.hypot(s.x - cp.x, s.z - cp.z);
        if (d < minD) minD = d;
      }
      expect(minD).toBeLessThan(2);
    }
  });

  it('tangents are unit vectors and perpendicular-ish to normals', () => {
    for (let i = 0; i < curve.sampleCount; i += 37) {
      expect(v2len(curve.tangents[i])).toBeCloseTo(1, 5);
      expect(v2len(curve.normals[i])).toBeCloseTo(1, 5);
      const dot = curve.tangents[i].x * curve.normals[i].x + curve.tangents[i].z * curve.normals[i].z;
      expect(Math.abs(dot)).toBeLessThan(1e-6);
    }
  });

  it('pointAt wraps and matches samples', () => {
    const p0 = curve.pointAt(0);
    expect(Math.hypot(p0.x - curve.samples[0].x, p0.z - curve.samples[0].z)).toBeLessThan(1);
    const pWrap = curve.pointAt(curve.length);
    expect(Math.hypot(pWrap.x - curve.samples[0].x, pWrap.z - curve.samples[0].z)).toBeLessThan(1);
    const pNeg = curve.pointAt(-1);
    const last = curve.samples[curve.sampleCount - 1];
    expect(Math.hypot(pNeg.x - last.x, pNeg.z - last.z)).toBeLessThan(2);
  });

  it('indexAt is consistent with arc length', () => {
    expect(curve.indexAt(0)).toBe(0);
    const half = curve.indexAt(curve.length / 2);
    expect(half).toBeGreaterThan(curve.sampleCount * 0.4);
    expect(half).toBeLessThan(curve.sampleCount * 0.6);
  });

  it('nearestIndex finds the exact sample for on-track points', () => {
    for (const i of [0, 100, 400, 777, 1199]) {
      const p = curve.samples[i];
      expect(curve.nearestIndex(p.x, p.z, i)).toBe(i);
    }
  });

  it('nearestIndex windowed search stays near the hint', () => {
    const p = curve.samples[500];
    const idx = curve.nearestIndex(p.x, p.z, 500, 90);
    expect(Math.abs(idx - 500)).toBeLessThan(5);
  });

  it('lateralOffset is positive to the left of travel', () => {
    const i = 100;
    const p = curve.samples[i];
    const n = curve.normals[i];
    const left = { x: p.x + n.x * 3, z: p.z + n.z * 3 };
    const right = { x: p.x - n.x * 3, z: p.z - n.z * 3 };
    expect(curve.lateralOffset(left.x, left.z, i)).toBeCloseTo(3, 5);
    expect(curve.lateralOffset(right.x, right.z, i)).toBeCloseTo(-3, 5);
  });

  it('does not come too close to itself (no near self-intersection)', () => {
    const min = minNonAdjacentDistance(curve, 60);
    expect(min).toBeGreaterThan(24);
  });
});

describe('TrackCurve.nearestPoint (continuous projection)', () => {
  it('recovers sub-sample arc-length and lateral offset', () => {
    // Place test points at continuous positions between samples, with a
    // known lateral offset, and check the projection recovers both.
    for (const [sFrac, off] of [
      [0.137, 2.5],
      [0.412, -6.0],
      [0.789, 0.3],
      [0.999, 5.0],
    ] as const) {
      const s = sFrac * curve.length;
      const onLine = curve.nearestPoint(curve.pointAt(s).x, curve.pointAt(s).z);
      expect(Math.abs(onLine.offset)).toBeLessThan(0.1); // sanity: point is on the line
      const px = onLine.point.x + onLine.normal.x * off;
      const pz = onLine.point.z + onLine.normal.z * off;
      const np = curve.nearestPoint(px, pz);
      let ds = Math.abs(np.s - s);
      if (ds > curve.length / 2) ds = curve.length - ds;
      expect(ds).toBeLessThan(0.3); // sub-sample accuracy
      expect(Math.abs(np.offset - off)).toBeLessThan(0.15);
    }
  });

  it('returns a unit tangent aligned with travel direction', () => {
    const s = 0.3 * curve.length;
    const np = curve.nearestPoint(curve.pointAt(s).x, curve.pointAt(s).z);
    expect(Math.hypot(np.tangent.x, np.tangent.z)).toBeCloseTo(1, 5);
    // Compare against the finite-difference direction of the centerline.
    const a = curve.pointAt(s - 2);
    const b = curve.pointAt(s + 2);
    const dx = (b.x - a.x) / Math.hypot(b.x - a.x, b.z - a.z);
    const dz = (b.z - a.z) / Math.hypot(b.x - a.x, b.z - a.z);
    expect(np.tangent.x * dx + np.tangent.z * dz).toBeGreaterThan(0.99);
  });

  it('is more accurate than the discrete sample lookup between samples', () => {
    // A point halfway along a segment: the discrete offset is quantized to
    // the nearest sample, the continuous projection should be near-exact.
    const i = 300;
    const p = curve.pointAt((curve.cumLength[i] + curve.cumLength[(i + 1) % curve.sampleCount]) / 2);
    const np = curve.nearestPoint(p.x, p.z);
    // (The chord between samples cuts inside the spline by at most a small
    // sagitta on gentle curves.)
    expect(Math.abs(np.offset)).toBeLessThan(0.1);
    // And the refined arc-length sits between the two bracketing samples.
    const lo = Math.min(curve.cumLength[i], curve.cumLength[(i + 1) % curve.sampleCount]);
    const hi = Math.max(curve.cumLength[i], curve.cumLength[(i + 1) % curve.sampleCount]);
    expect(np.s).toBeGreaterThanOrEqual(lo - 0.2);
    expect(np.s).toBeLessThanOrEqual(hi + 0.2);
  });
});
