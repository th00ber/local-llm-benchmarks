import { TrackCurve, Vec2 } from './trackMath';

/**
 * Track layout: a closed, wavy circuit roughly 500 x 430 units.
 * The start/finish line is at arc-length 0 (the first control point,
 * on the bottom straight, facing roughly +x).
 */
export const TRACK_CONTROL_POINTS: Vec2[] = [
  { x: 0, z: -210 },
  { x: 140, z: -190 },
  { x: 250, z: -110 },
  { x: 230, z: 10 },
  { x: 300, z: 110 },
  { x: 220, z: 210 },
  { x: 90, z: 160 },
  { x: -30, z: 230 },
  { x: -170, z: 190 },
  { x: -260, z: 80 },
  { x: -210, z: -30 },
  { x: -252, z: -122 },
  { x: -150, z: -215 },
];

export const TRACK_SAMPLE_COUNT = 1200;

/** Half width of the drivable road surface (units). */
export const ROAD_HALF_WIDTH = 8;

/** Car center is clamped at this lateral distance from the centerline. */
export const CAR_LATERAL_LIMIT = ROAD_HALF_WIDTH - 0.9;

/**
 * Lateral offset beyond which the car is "off track" (extra drag + a lower
 * speed cap). Set to CAR_LATERAL_LIMIT so there is no pre-contact slowdown:
 * the car keeps full speed until it actually hits the barrier, after which
 * the wall-slide response (scrape drag) is the only thing that slows it.
 */
export const SHOULDER_OFFSET = CAR_LATERAL_LIMIT;

/** Number of laps in the race. */
export const TOTAL_LAPS = 3;

/**
 * Checkpoint arc-length fractions around the course.
 * Index 0 is the start/finish line; the rest are spread around the loop.
 */
export const CHECKPOINT_FRACTIONS = [0, 0.25, 0.5, 0.75];

/**
 * Obstacle layout, expressed as (arc-length fraction, lateral offset).
 * Lateral offset: positive = left of travel, negative = right.
 * Kept away from the start/finish zone (fraction 0 ± 0.03).
 */
export interface ObstacleSpec {
  kind: 'cone' | 'barrier' | 'patrol';
  fraction: number;
  lateral: number;
}

export const OBSTACLE_SPECS: ObstacleSpec[] = [
  // Cones: small hazards, several of them, some in slalom patterns.
  { kind: 'cone', fraction: 0.07, lateral: 2.5 },
  { kind: 'cone', fraction: 0.09, lateral: -2.5 },
  { kind: 'cone', fraction: 0.11, lateral: 2.5 },
  { kind: 'cone', fraction: 0.31, lateral: -3.2 },
  { kind: 'cone', fraction: 0.33, lateral: 0.5 },
  { kind: 'cone', fraction: 0.58, lateral: 3.0 },
  { kind: 'cone', fraction: 0.6, lateral: -1.0 },
  { kind: 'cone', fraction: 0.86, lateral: -3.0 },
  // Static barriers: wide blocks that force a dodge.
  { kind: 'barrier', fraction: 0.18, lateral: -3.4 },
  { kind: 'barrier', fraction: 0.44, lateral: 3.6 },
  { kind: 'barrier', fraction: 0.7, lateral: -3.8 },
  // Moving patrol vehicles: slow traffic on the right side of the road.
  { kind: 'patrol', fraction: 0.0, lateral: 0 },
  { kind: 'patrol', fraction: 0.015, lateral: -6 },
  { kind: 'patrol', fraction: 0.03, lateral: 6 },
  { kind: 'patrol', fraction: 0.04, lateral: 0 },
  { kind: 'patrol', fraction: 0.05, lateral: 0 },
  { kind: 'patrol', fraction: 0.052, lateral: 4 },
  { kind: 'patrol', fraction: 0.07, lateral: -4 },
  { kind: 'patrol', fraction: 0.071, lateral: 3 },
  { kind: 'patrol', fraction: 0.08, lateral: -2 },
  { kind: 'patrol', fraction: 0.085, lateral: 5 },
  { kind: 'patrol', fraction: 0.09, lateral: -3 },
  { kind: 'patrol', fraction: 0.1, lateral: 0 },
];

/** Build the track curve for the game. */
export function createTrackCurve(): TrackCurve {
  return new TrackCurve(TRACK_CONTROL_POINTS, TRACK_SAMPLE_COUNT);
}
