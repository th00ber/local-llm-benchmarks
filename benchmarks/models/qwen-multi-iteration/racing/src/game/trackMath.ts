/**
 * Pure 2D (x, z) track math: closed Catmull-Rom spline, arc-length sampling,
 * tangents/normals and nearest-point lookup. No Three.js dependency so it can
 * be unit tested in Node.
 */

export interface Vec2 {
  x: number;
  z: number;
}

export function vec2(x: number, z: number): Vec2 {
  return { x, z };
}

export function v2sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, z: a.z - b.z };
}

export function v2add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, z: a.z + b.z };
}

export function v2scale(a: Vec2, s: number): Vec2 {
  return { x: a.x * s, z: a.z * s };
}

export function v2len(a: Vec2): number {
  return Math.hypot(a.x, a.z);
}

export function v2dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function v2normalize(a: Vec2): Vec2 {
  const l = v2len(a);
  if (l < 1e-9) return { x: 0, z: -1 };
  return { x: a.x / l, z: a.z / l };
}

/** Left-hand normal of a direction (for a direction in the x/z plane, y up). */
export function v2left(a: Vec2): Vec2 {
  return { x: a.z, z: -a.x };
}

/**
 * Closed Catmull-Rom spline sampled at a fixed number of points.
 * The spline passes through every control point and loops back to the first.
 */
export class TrackCurve {
  readonly controlPoints: Vec2[];
  readonly samples: Vec2[];
  readonly tangents: Vec2[];
  readonly normals: Vec2[];
  readonly cumLength: number[];
  readonly length: number;
  readonly sampleCount: number;

  constructor(controlPoints: Vec2[], sampleCount = 1200) {
    if (controlPoints.length < 3) {
      throw new Error('TrackCurve needs at least 3 control points');
    }
    this.controlPoints = controlPoints.map((p) => ({ ...p }));
    this.sampleCount = sampleCount;

    const n = this.controlPoints.length;
    const base = Math.max(4, Math.floor(sampleCount / n));
    const extra = Math.max(0, Math.min(n, sampleCount - base * n));
    const samples: Vec2[] = [];

    for (let i = 0; i < n; i++) {
      const per = base + (i < extra ? 1 : 0);
      const p0 = this.controlPoints[(i - 1 + n) % n];
      const p1 = this.controlPoints[i];
      const p2 = this.controlPoints[(i + 1) % n];
      const p3 = this.controlPoints[(i + 2) % n];
      for (let j = 0; j < per; j++) {
        const t = j / per;
        samples.push(catmullRom(p0, p1, p2, p3, t));
      }
    }

    this.samples = samples;
    this.sampleCount = samples.length;

    // Tangents via central differences, normals = left of tangent.
    this.tangents = samples.map((_, i) => {
      const a = samples[(i - 1 + samples.length) % samples.length];
      const b = samples[(i + 1) % samples.length];
      return v2normalize(v2sub(b, a));
    });
    this.normals = this.tangents.map((t) => v2left(t));

    // Cumulative arc length.
    this.cumLength = new Array(samples.length).fill(0);
    let total = 0;
    for (let i = 1; i <= samples.length; i++) {
      const a = samples[i - 1];
      const b = samples[i % samples.length];
      if (i < samples.length) {
        total += v2dist(a, b);
        this.cumLength[i] = total;
      }
    }
    // Close the loop.
    total += v2dist(samples[samples.length - 1], samples[0]);
    this.length = total;
  }

  /** Sample index for a given arc-length position s (wraps). */
  indexAt(s: number): number {
    const L = this.length;
    let ss = ((s % L) + L) % L;
    if (ss >= L) ss = L - 1e-6;
    // Binary search over cumLength (monotonic, cumLength[0] = 0).
    let lo = 0;
    let hi = this.cumLength.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cumLength[mid] < ss) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /** Position at arc-length s (linear interpolation between samples). */
  pointAt(s: number): Vec2 {
    const L = this.length;
    let ss = ((s % L) + L) % L;
    if (ss >= L) ss = L - 1e-6;
    const i = this.indexAt(ss);
    const i2 = (i + 1) % this.sampleCount;
    const l0 = this.cumLength[i];
    const l1 = i2 === 0 ? L : this.cumLength[i2];
    const span = l1 - l0;
    const t = span > 1e-9 ? (ss - l0) / span : 0;
    const a = this.samples[i];
    const b = this.samples[i2];
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  }

  tangentAt(s: number): Vec2 {
    const i = this.indexAt(s);
    return this.tangents[i];
  }

  normalAt(s: number): Vec2 {
    const i = this.indexAt(s);
    return this.normals[i];
  }

  /**
   * Index of the sample nearest to (x, z).
   * When `hint` is given, only a window around it is searched (fast, and
   * prevents snapping to a distant, parallel section of the track).
   */
  nearestIndex(x: number, z: number, hint?: number, windowSize = 90): number {
    const n = this.sampleCount;
    let best = 0;
    let bestD = Infinity;
    const search = (i: number) => {
      const p = this.samples[i];
      const dx = p.x - x;
      const dz = p.z - z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    };
    if (hint === undefined) {
      for (let i = 0; i < n; i++) search(i);
    } else {
      const h = ((hint % n) + n) % n;
      for (let o = -windowSize; o <= windowSize; o++) {
        search((h + o + n) % n);
      }
    }
    return best;
  }

  /**
   * Signed lateral offset of point (x, z) from the track centerline:
   * positive = left of travel direction, negative = right.
   * `hintIndex` is the nearest sample index (see nearestIndex).
   */
  lateralOffset(x: number, z: number, hintIndex: number): number {
    const p = this.samples[hintIndex];
    const nrm = this.normals[hintIndex];
    return (x - p.x) * nrm.x + (z - p.z) * nrm.z;
  }

  /**
   * Continuous (sub-sample) projection of a point onto the centerline.
   *
   * Unlike nearestIndex/lateralOffset — which are quantized to discrete
   * samples (~1.5 units apart here) — this refines the projection onto the
   * segments adjacent to the nearest sample, giving an exact arc-length,
   * offset and interpolated tangent/normal. Essential for constraint
   * resolution: snapping positions to discrete samples erases tangential
   * progress whenever per-frame movement is smaller than half a sample
   * spacing (a car sliding slowly along a barrier would freeze in place).
   */
  nearestPoint(x: number, z: number, hint?: number): NearestTrackPoint {
    const n = this.sampleCount;
    const i = this.nearestIndex(x, z, hint);

    // Refine: project onto the two segments adjacent to sample i. The true
    // closest point on the polyline is either at sample i or on one of its
    // adjacent segments (any other segment is bounded below by a farther
    // endpoint).
    let bestS = this.cumLength[i];
    let bestD2 = Infinity;
    for (const ia of [i - 1, i]) {
      const a = ((ia % n) + n) % n;
      const b = (a + 1) % n;
      const pa = this.samples[a];
      const pb = this.samples[b];
      const abx = pb.x - pa.x;
      const abz = pb.z - pa.z;
      const len2 = abx * abx + abz * abz;
      let t = len2 > 1e-12 ? ((x - pa.x) * abx + (z - pa.z) * abz) / len2 : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const qx = pa.x + abx * t;
      const qz = pa.z + abz * t;
      const dx = x - qx;
      const dz = z - qz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        const la = this.cumLength[a];
        const lb = b === 0 ? this.length : this.cumLength[b];
        bestS = la + (lb - la) * t;
      }
    }

    // Interpolated tangent/normal at the refined arc-length.
    const i2 = this.indexAt(bestS);
    const i3 = (i2 + 1) % n;
    const l0 = this.cumLength[i2];
    const l1 = i3 === 0 ? this.length : this.cumLength[i3];
    const f = l1 - l0 > 1e-9 ? (bestS - l0) / (l1 - l0) : 0;
    const t0 = this.tangents[i2];
    const t1 = this.tangents[i3];
    let tx = t0.x + (t1.x - t0.x) * f;
    let tz = t0.z + (t1.z - t0.z) * f;
    const tl = Math.hypot(tx, tz);
    if (tl < 1e-9) {
      tx = t0.x;
      tz = t0.z;
    } else {
      tx /= tl;
      tz /= tl;
    }
    const tangent: Vec2 = { x: tx, z: tz };
    const normal = v2left(tangent);
    const point = this.pointAt(bestS);

    return {
      index: i,
      s: bestS,
      offset: (x - point.x) * normal.x + (z - point.z) * normal.z,
      point,
      tangent,
      normal,
    };
  }
}

/** Result of a continuous projection onto the track centerline. */
export interface NearestTrackPoint {
  /** Index of the nearest sample (for progress tracking / search hints). */
  index: number;
  /** Continuous arc-length of the projected centerline point. */
  s: number;
  /** Signed lateral offset at the projection (positive = left of travel). */
  offset: number;
  /** Projected point on the centerline. */
  point: Vec2;
  /** Unit tangent at `s` (interpolated between samples). */
  tangent: Vec2;
  /** Left unit normal at `s`. */
  normal: Vec2;
}

function catmullRom(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
  return { x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) };
}

/**
 * Minimum distance between non-adjacent samples. Used to verify the track
 * does not self-intersect or come too close to itself (which would break the
 * nearest-point progress tracking).
 */
export function minNonAdjacentDistance(curve: TrackCurve, gap = 40): number {
  const n = curve.sampleCount;
  let min = Infinity;
  for (let i = 0; i < n; i += 2) {
    for (let o = gap; o < n / 2; o += 2) {
      const j = (i + o) % n;
      const d = v2dist(curve.samples[i], curve.samples[j]);
      if (d < min) min = d;
    }
  }
  return min;
}
