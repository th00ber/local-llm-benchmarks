import { describe, expect, test } from "vitest";
import {
  createCenterline,
  createControlPoints,
  cyclicDelta,
  nearestPoint,
  sampleClosedSpline,
} from "../src/game/trackGeometry";

describe("trackGeometry", () => {
  test("control points form a closed loop", () => {
    const ctrl = createControlPoints();
    expect(ctrl.length).toBeGreaterThanOrEqual(6);
  });

  test("sampled spline is closed and dense", () => {
    const ctrl = createControlPoints();
    const pts = sampleClosedSpline(ctrl, 20);
    expect(pts.length).toBe(ctrl.length * 20);
    // closed: first sample equals the first control point
    expect(pts[0].x).toBeCloseTo(ctrl[0].x, 3);
    expect(pts[0].y).toBeCloseTo(ctrl[0].y, 3);
    // last sample is adjacent to the start (loop closes)
    const last = pts[pts.length - 1];
    const d = Math.hypot(last.x - pts[0].x, last.y - pts[0].y);
    expect(d).toBeLessThan(20);
  });

  test("centerline has consistent arc-length data", () => {
    const cl = createCenterline(30);
    expect(cl.n).toBe(cl.pts.length);
    // tangents normalized
    for (const t of cl.tangents) {
      expect(Math.hypot(t.x, t.y)).toBeCloseTo(1, 6);
    }
    // normals are left-hand rotations of tangents
    for (let i = 0; i < cl.n; i++) {
      expect(cl.normals[i].x).toBeCloseTo(-cl.tangents[i].y, 6);
      expect(cl.normals[i].y).toBeCloseTo(cl.tangents[i].x, 6);
    }
    // cumulative arc length adds up
    const sumSpacing = cl.spacing.reduce((a, b) => a + b, 0);
    expect(cl.total).toBeCloseTo(sumSpacing, 6);
    expect(cl.total).toBeGreaterThan(1000); // a real track: > 1 km
    expect(cl.cumS[0]).toBe(0);
    for (let i = 1; i < cl.n; i++) {
      expect(cl.cumS[i]).toBeCloseTo(cl.cumS[i - 1] + cl.spacing[i - 1], 6);
    }
  });

  test("nearestPoint: points on the centerline have ~zero lateral offset", () => {
    const cl = createCenterline(30);
    for (let i = 0; i < cl.n; i += 7) {
      const p = cl.pts[i];
      const info = nearestPoint(cl, p.x, p.y);
      expect(Math.abs(info.lateral)).toBeLessThan(0.5);
      expect(info.dist).toBeLessThan(0.5);
    }
  });

  test("nearestPoint: lateral offset is signed by side of travel", () => {
    const cl = createCenterline(30);
    const i = 40;
    const p = cl.pts[i];
    const n = cl.normals[i];
    const left = nearestPoint(cl, p.x + n.x * 6, p.y + n.y * 6);
    const right = nearestPoint(cl, p.x - n.x * 6, p.y - n.y * 6);
    expect(left.lateral).toBeGreaterThan(4);
    expect(right.lateral).toBeLessThan(-4);
  });

  test("normalized s increases along the loop", () => {
    const cl = createCenterline(30);
    for (let i = 1; i < cl.n; i++) {
      const a = nearestPoint(cl, cl.pts[i - 1].x, cl.pts[i - 1].y);
      const b = nearestPoint(cl, cl.pts[i].x, cl.pts[i].y);
      expect(b.s).toBeGreaterThan(a.s);
    }
    const a = nearestPoint(cl, cl.pts[cl.n - 1].x, cl.pts[cl.n - 1].y);
    expect(a.s).toBeLessThan(1);
    expect(a.s).toBeGreaterThan(0.9);
  });

  test("cyclicDelta wraps across the finish line", () => {
    expect(cyclicDelta(0.98, 0.02)).toBeCloseTo(0.04, 6);
    expect(cyclicDelta(0.02, 0.98)).toBeCloseTo(-0.04, 6);
    expect(cyclicDelta(0.3, 0.31)).toBeCloseTo(0.01, 6);
    expect(cyclicDelta(0.3, 0.29)).toBeCloseTo(-0.01, 6);
    expect(cyclicDelta(0.5, 0.5)).toBe(0);
  });
});
