/**
 * Pure geometry for the closed race track.
 * The centerline is a closed centripetal Catmull-Rom spline through control
 * points, densely sampled. Everything the game needs (road mesh, walls,
 * on-track detection, lap progress) is derived from this centerline.
 * Units: meters.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface Centerline {
  pts: Vec2[];
  tangents: Vec2[];
  normals: Vec2[]; // left-hand normals
  cumS: number[]; // cumulative arc length at each sample
  spacing: number[]; // distance from sample i to sample i+1
  total: number; // total loop length
  n: number;
}

/** Control points of the circuit (counter-clockwise loop, start at origin). */
export function createControlPoints(): Vec2[] {
  return [
    { x: 0, y: 0 },
    { x: 180, y: 0 },
    { x: 285, y: 30 },
    { x: 330, y: 110 },
    { x: 315, y: 190 },
    { x: 240, y: 240 },
    { x: 150, y: 235 },
    { x: 70, y: 260 },
    { x: -10, y: 250 },
    { x: -110, y: 210 },
    { x: -140, y: 120 },
    { x: -100, y: 40 },
    { x: -40, y: 5 },
  ];
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Centripetal Catmull-Rom interpolation for the segment p1..p2,
 * at parameter u in [0,1] (relative to that segment).
 * Canonical bilinear formulation (Uniqueness & Glass / Wikipedia).
 */
export function catmullRomSegment(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, u: number): Vec2 {
  const alpha = 0.5;
  const t0 = 0;
  const t1 = t0 + Math.pow(dist(p0, p1), alpha);
  const t2 = t1 + Math.pow(dist(p1, p2), alpha);
  const t3 = t2 + Math.pow(dist(p2, p3), alpha);
  const t = t1 + u * (t2 - t1);

  const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  });

  const A = lerp(p0, p1, (t - t0) / (t1 - t0));
  const B = lerp(p1, p2, (t - t1) / (t2 - t1));
  const C = lerp(p2, p3, (t - t2) / (t3 - t2));
  const D = lerp(A, B, (t - t0) / (t2 - t0));
  const E = lerp(B, C, (t - t1) / (t3 - t1));
  return lerp(D, E, (t - t1) / (t2 - t1));
}

/** Sample a closed Catmull-Rom loop through control points. */
export function sampleClosedSpline(control: Vec2[], samplesPerSeg: number): Vec2[] {
  const n = control.length;
  const pts: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = control[(i - 1 + n) % n];
    const p1 = control[i];
    const p2 = control[(i + 1) % n];
    const p3 = control[(i + 2) % n];
    for (let j = 0; j < samplesPerSeg; j++) {
      pts.push(catmullRomSegment(p0, p1, p2, p3, j / samplesPerSeg));
    }
  }
  return pts;
}

/** Build tangents, normals, cumulative arc length and total length. */
export function buildCenterline(pts: Vec2[]): Centerline {
  const n = pts.length;
  const tangents: Vec2[] = [];
  const normals: Vec2[] = [];
  const cumS: number[] = [];
  const spacing: number[] = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const t = { x: tx / len, y: ty / len };
    tangents.push(t);
    normals.push({ x: -t.y, y: t.x }); // left normal
    const d = dist(pts[i], pts[(i + 1) % n]);
    spacing.push(d);
    cumS.push(acc);
    acc += d;
  }
  return { pts, tangents, normals, cumS, spacing, total: acc, n };
}

/** Full pipeline: control points -> sampled centerline. */
export function createCenterline(samplesPerSeg = 50): Centerline {
  return buildCenterline(sampleClosedSpline(createControlPoints(), samplesPerSeg));
}

export interface NearestInfo {
  index: number;
  /** normalized arc position along the loop in [0,1) */
  s: number;
  /** lateral offset from centerline, positive = left of travel direction */
  lateral: number;
  /** distance from centerline */
  dist: number;
  /** projection point on the centerline segment (px, py) */
  px: number;
  py: number;
}

/** Find the closest point on the centerline (sampled polygon). */
export function nearestPoint(cl: Centerline, x: number, y: number): NearestInfo {
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < cl.n; i++) {
    const p = cl.pts[i];
    const d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  // refine on adjacent segments by projection
  const next = (best + 1) % cl.n;
  const prev = (best - 1 + cl.n) % cl.n;
  const proj = (a: number, b: number) => {
    const pa = cl.pts[a];
    const pb = cl.pts[b];
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - pa.x) * dx + (y - pa.y) * dy) / l2)) : 0;
    const cx = pa.x + dx * t;
    const cy = pa.y + dy * t;
    return { t, d2: (cx - x) * (cx - x) + (cy - y) * (cy - y), cx, cy, a, b };
  };
  const cands = [proj(prev, best), proj(best, next)];
  let bestC = cands[0];
  for (const c of cands) if (c.d2 < bestC.d2) bestC = c;

  const i = bestC.a;
  const sAbs = cl.cumS[i] + bestC.t * cl.spacing[i];
  const s = ((sAbs / cl.total) % 1 + 1) % 1;
  const lat = (x - bestC.cx) * cl.normals[i].x + (y - bestC.cy) * cl.normals[i].y;
  return { index: i, s, lateral: lat, dist: Math.sqrt(bestC.d2), px: bestC.cx, py: bestC.cy };
}

/** Cyclic difference s - prevS in (-0.5, 0.5] (progress of one frame). */
export function cyclicDelta(prevS: number, s: number): number {
  let d = s - prevS;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return d;
}
