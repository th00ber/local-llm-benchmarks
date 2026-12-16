export interface Vec2 {
  x: number;
  z: number;
}

/**
 * A closed 2D race track defined by a Catmull-Rom spline through control
 * points, sampled into a ring of points used for rendering and gameplay.
 */
export class Track {
  readonly points: Vec2[] = [];
  readonly tangents: Vec2[] = [];
  readonly count: number;

  constructor(controlPoints: Vec2[], samplesPerSegment = 64) {
    const n = controlPoints.length;
    for (let i = 0; i < n; i++) {
      const p0 = controlPoints[(i - 1 + n) % n];
      const p1 = controlPoints[i];
      const p2 = controlPoints[(i + 1) % n];
      const p3 = controlPoints[(i + 2) % n];
      for (let j = 0; j < samplesPerSegment; j++) {
        this.points.push(catmullRom(p0, p1, p2, p3, j / samplesPerSegment));
      }
    }
    this.count = this.points.length;
    for (let i = 0; i < this.count; i++) {
      const a = this.points[(i - 1 + this.count) % this.count];
      const b = this.points[(i + 1) % this.count];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      this.tangents.push({ x: dx / len, z: dz / len });
    }
  }

  /** Sample index for a normalized position (0..1) along the loop. */
  indexAtFrac(frac: number): number {
    const f = ((frac % 1) + 1) % 1;
    return Math.floor(f * this.count) % this.count;
  }

  pointAt(i: number): Vec2 {
    return this.points[((i % this.count) + this.count) % this.count];
  }

  tangentAt(i: number): Vec2 {
    return this.tangents[((i % this.count) + this.count) % this.count];
  }

  /**
   * Nearest sample index. Pass a `hint` (the previous frame's index) for a
   * fast local search — the car can only move a small arc length per frame.
   */
  nearestIndex(x: number, z: number, hint?: number, window = 40): number {
    if (hint === undefined || !Number.isFinite(hint)) {
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < this.count; i++) {
        const p = this.points[i];
        const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      return best;
    }
    let best = hint;
    let bestD = Infinity;
    for (let o = -window; o <= window; o++) {
      const i = (((hint + o) % this.count) + this.count) % this.count;
      const p = this.points[i];
      const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Signed distance of a point to the centerline at sample `i`. Positive = left of travel direction. */
  lateralSigned(x: number, z: number, i: number): number {
    const p = this.pointAt(i);
    const t = this.tangentAt(i);
    // left-of-travel vector for forward (t.x, t.z) is (t.z, -t.x)
    return (x - p.x) * t.z + (z - p.z) * -t.x;
  }
}

function catmullRom(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    z:
      0.5 *
      (2 * p1.z +
        (-p0.z + p2.z) * t +
        (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
        (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  };
}
