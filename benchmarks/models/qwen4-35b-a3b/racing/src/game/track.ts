import * as THREE from 'three';

/** Half width of the driving surface (track is 16 units wide). */
export const TRACK_HALF_WIDTH = 8;

/** Fractions along the track where checkpoint gates are placed. */
export const CHECKPOINT_FRACTIONS = [0.2, 0.4, 0.6, 0.8];

/** Control points (x, z) of the closed race loop. */
export const CONTROL_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [110, -15],
  [190, -70],
  [215, -150],
  [185, -230],
  [110, -275],
  [25, -265],
  [-35, -215],
  [-95, -235],
  [-165, -235],
  [-225, -195],
  [-245, -125],
  [-225, -55],
  [-165, -15],
  [-90, 5],
  [-40, 25],
];

export interface NearestResult {
  /** Index of the closest sample on the path. */
  index: number;
  /** Signed lateral offset from the centerline (positive = left of travel). */
  lateral: number;
  /** Distance from the centerline. */
  distance: number;
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Arc-length sampled representation of the closed race track centerline.
 */
export class TrackPath {
  readonly positions: THREE.Vector3[] = [];
  readonly tangents: THREE.Vector3[] = [];
  readonly sides: THREE.Vector3[] = [];
  readonly count: number;
  readonly length: number;

  constructor(points: ReadonlyArray<readonly [number, number]> = CONTROL_POINTS, samples = 2400) {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      true,
      'centripetal',
    );
    this.length = curve.getLength();
    this.count = samples;
    const tangent = new THREE.Vector3();
    for (let i = 0; i < samples; i++) {
      const t = i / samples;
      this.positions.push(curve.getPointAt(t));
      curve.getTangentAt(t, tangent);
      tangent.y = 0;
      tangent.normalize();
      this.tangents.push(tangent.clone());
      this.sides.push(new THREE.Vector3().crossVectors(UP, tangent).normalize());
    }
  }

  private wrap(i: number): number {
    return ((i % this.count) + this.count) % this.count;
  }

  positionAt(i: number): THREE.Vector3 {
    return this.positions[this.wrap(i)];
  }

  tangentAt(i: number): THREE.Vector3 {
    return this.tangents[this.wrap(i)];
  }

  sideAt(i: number): THREE.Vector3 {
    return this.sides[this.wrap(i)];
  }

  indexAtFraction(fraction: number): number {
    return this.wrap(Math.round(fraction * this.count));
  }

  /** Heading angle (rotation.y) whose forward direction matches the tangent at index i. */
  headingAt(i: number): number {
    const t = this.tangentAt(i);
    return Math.atan2(-t.x, -t.z);
  }

  private scan(i: number, pos: { x: number; z: number }, out: { d2: number; index: number }): void {
    const idx = this.wrap(i);
    const p = this.positions[idx];
    const dx = pos.x - p.x;
    const dz = pos.z - p.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < out.d2) {
      out.d2 = d2;
      out.index = idx;
    }
  }

  /**
   * Find the closest centerline sample to `pos`.
   * Uses a window around `hint` for speed; falls back to a full scan.
   */
  nearest(pos: { x: number; z: number }, hint = -1): NearestResult {
    const best = { d2: Infinity, index: 0 };
    if (hint >= 0) {
      for (let d = -90; d <= 90; d++) this.scan(hint + d, pos, best);
    }
    if (best.d2 > 2500) {
      // Hint was stale (or absent): coarse full scan, then refine.
      best.d2 = Infinity;
      for (let i = 0; i < this.count; i += 8) this.scan(i, pos, best);
      const coarse = best.index;
      best.d2 = Infinity;
      for (let d = -10; d <= 10; d++) this.scan(coarse + d, pos, best);
    }
    const idx = best.index;
    const p = this.positions[idx];
    const dx = pos.x - p.x;
    const dz = pos.z - p.z;
    const side = this.sides[idx];
    const lateral = dx * side.x + dz * side.z;
    return { index: idx, lateral, distance: Math.sqrt(best.d2) };
  }
}

/** Forward (increasing index) distance from a to b on a ring of size N. */
export function forwardDelta(a: number, b: number, n: number): number {
  return ((b - a) % n + n) % n;
}