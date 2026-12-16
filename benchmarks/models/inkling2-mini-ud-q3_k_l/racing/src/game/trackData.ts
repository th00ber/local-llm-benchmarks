import * as THREE from 'three';

/**
 * Pure-ish track layout: the control points and helpers used to build the
 * closed-loop course. Keeping this in one module makes it easy to unit test.
 */

/**
 * Control points of the closed loop (x, z). Designed to produce a course
 * ~230 x ~190 units with several turns and one tight hairpin.
 * The loop is oriented so the +Z side of the course runs roughly along -Z...
 * (the finish line sits on the straight near the start point).
 */
export const TRACK_CONTROL_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0, -95],
  [62, -92],
  [108, -66],
  [122, -12],
  [96, 28],
  [80, 62],
  [36, 88],
  [-20, 96],
  [-64, 68],
  [-108, 44],
  [-118, -10],
  [-80, -64],
  [-30, -92],
];

export interface TrackSample {
  /** center point (x, z) */
  x: number;
  z: number;
  /** normalized forward direction (tx, tz) */
  tx: number;
  tz: number;
  /** normalized right direction (rx, rz) = cross(forward, up) */
  rx: number;
  rz: number;
}

export interface TrackData {
  curve: THREE.CatmullRomCurve3;
  length: number;
  samples: TrackSample[];
  halfWidth: number;
  finish: { x: number; z: number; tx: number; tz: number };
  gates: Array<{ x: number; z: number; tx: number; tz: number; side: number }>;
  spawn: { x: number; z: number; heading: number };
}

const UP = new THREE.Vector3(0, 1, 0);

export function buildTrackCurve(): THREE.CatmullRomCurve3 {
  const pts = TRACK_CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
}

export function buildTrackData(halfWidth: number, samples: number, gateT: number[]): TrackData {
  const curve = buildTrackCurve();
  const length = curve.getLength();

  const trackSamples: TrackSample[] = [];
  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const tx = tangent.x;
    const tz = tangent.z;
    const len = Math.hypot(tx, tz) || 1;
    const fx = tx / len;
    const fz = tz / len;
    // right = cross(forward, up) = (-fz, 0, fx)
    const rx = -fz;
    const rz = fx;
    trackSamples.push({ x: p.x, z: p.z, tx: fx, tz: fz, rx, rz });
  }

  const s0 = trackSamples[0];

  // finish line at t=0, gates at configured params
  const gates: TrackData['gates'] = [];
  for (let i = 0; i < gateT.length; i++) {
    const t = gateT[i];
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const len = Math.hypot(tangent.x, tangent.z) || 1;
    gates.push({
      x: p.x,
      z: p.z,
      tx: tangent.x / len,
      tz: tangent.z / len,
      side: 0,
    });
  }

  // spawn just behind the finish line
  const spawnBack = 5.5;
  const spawnX = s0.x - s0.tx * spawnBack;
  const spawnZ = s0.z - s0.tz * spawnBack;
  const spawnHeading = Math.atan2(s0.tx, s0.tz);

  return {
    curve,
    length,
    samples: trackSamples,
    halfWidth,
    finish: { x: s0.x, z: s0.z, tx: s0.tx, tz: s0.tz },
    gates,
    spawn: { x: spawnX, z: spawnZ, heading: spawnHeading },
  };
}

/** Find the sample nearest to (x, z), with a hint for speed. */
export function nearestSample(samples: TrackSample[], x: number, z: number, hint: number = -1): number {
  let best = -1;
  let bestDist = Infinity;
  if (hint >= 0 && hint < samples.length) {
    const start = (hint - 24 + samples.length) % samples.length;
    for (let k = 0; k < 48; k++) {
      const i = (start + k) % samples.length;
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
  }
  if (hint < 0 || bestDist > 400) {
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
  }
  return best;
}

export const UP_VECTOR = UP;
