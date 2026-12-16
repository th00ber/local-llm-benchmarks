import { TrackCurve } from './trackMath';
import { OBSTACLE_SPECS, ObstacleSpec } from './trackLayout';

/**
 * Obstacles: cones (knockable), static barriers, and slow patrol vehicles
 * that drive the circuit. Collision math is pure and unit-testable; the
 * Three.js meshes are built separately in the game layer.
 */

export type ObstacleKind = 'cone' | 'barrier' | 'patrol';

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  z: number;
  radius: number;
  /** Patrol vehicles only: arc-length progress along the track. */
  progress: number;
  /** Patrol vehicles only: forward speed (u/s). */
  speed: number;
  /** Patrol vehicles only: lateral offset from centerline. */
  lateral: number;
  /** Cones only: knock-over animation state. */
  knocked: boolean;
  knockTime: number;
  /** Cones only: slide velocity after being hit. */
  vx: number;
  vz: number;
}

export const CONE_RADIUS = 0.55;
export const BARRIER_RADIUS = 2.3;
export const PATROL_RADIUS = 1.7;
export const PATROL_SPEED = 30;
export const CAR_RADIUS = 1.15;

export function radiusFor(kind: ObstacleKind): number {
  switch (kind) {
    case 'cone':
      return CONE_RADIUS;
    case 'barrier':
      return BARRIER_RADIUS;
    case 'patrol':
      return PATROL_RADIUS;
  }
}

/** Create the obstacle set from the layout specs. */
export function createObstacles(curve: TrackCurve, specs: ObstacleSpec[] = OBSTACLE_SPECS): Obstacle[] {
  return specs.map((spec, i) => {
    const s = spec.fraction * curve.length;
    const p = curve.pointAt(s);
    const n = curve.normalAt(s);
    return {
      id: i,
      kind: spec.kind,
      x: p.x + n.x * spec.lateral,
      z: p.z + n.z * spec.lateral,
      radius: radiusFor(spec.kind),
      progress: s,
      speed: spec.kind === 'patrol' ? PATROL_SPEED : 0,
      lateral: spec.kind === 'patrol' ? spec.lateral : 0,
      knocked: false,
      knockTime: 0,
      vx: 0,
      vz: 0,
    };
  });
}

/** Advance dynamic obstacles (patrol vehicles loop the track, cones slide). */
export function updateObstacles(obstacles: Obstacle[], curve: TrackCurve, dt: number): void {
  for (const o of obstacles) {
    if (o.kind === 'patrol') {
      o.progress = (o.progress + o.speed * dt) % curve.length;
      const p = curve.pointAt(o.progress);
      const n = curve.normalAt(o.progress);
      o.x = p.x + n.x * o.lateral;
      o.z = p.z + n.z * o.lateral;
    } else if (o.kind === 'cone' && o.knocked) {
      o.knockTime += dt;
      o.x += o.vx * dt;
      o.z += o.vz * dt;
      const damp = Math.max(0, 1 - 3 * dt);
      o.vx *= damp;
      o.vz *= damp;
    }
  }
}

export interface CollisionResult {
  hit: boolean;
  /** Impulse magnitude applied to the car (0 if no hit). */
  impulse: number;
}

/**
 * Circle-vs-circle collision between the car and one obstacle.
 * Mutates the car state (position + velocity) on hit.
 * Returns whether a collision occurred and the impulse magnitude.
 */
export function resolveObstacleCollision(
  car: { x: number; z: number; vx: number; vz: number },
  obs: Obstacle,
  carRadius: number = CAR_RADIUS,
  restitution: number = 0.35,
): CollisionResult {
  const dx = car.x - obs.x;
  const dz = car.z - obs.z;
  const minDist = carRadius + obs.radius;
  const d2 = dx * dx + dz * dz;
  if (d2 >= minDist * minDist) return { hit: false, impulse: 0 };

  const d = Math.sqrt(d2);
  const nx = d > 1e-6 ? dx / d : 1;
  const nz = d > 1e-6 ? dz / d : 0;

  // Push the car out of the obstacle.
  const overlap = minDist - d;
  car.x += nx * overlap;
  car.z += nz * overlap;

  // Reflect the velocity component along the collision normal.
  const vDotN = car.vx * nx + car.vz * nz;
  let impulse = 0;
  if (vDotN < 0) {
    const j = -(1 + restitution) * vDotN;
    car.vx += j * nx;
    car.vz += j * nz;
    impulse = j;
  }

  return { hit: true, impulse };
}

/**
 * Apply the arcade consequence of a hit: cones get knocked over and slide
 * away from the impact. Returns true if the obstacle state changed.
 * `nx, nz` is the collision normal (from obstacle toward car).
 */
export function applyHitEffect(obs: Obstacle, impulse: number, nx: number, nz: number): boolean {
  if (obs.kind === 'cone' && !obs.knocked && impulse > 1.5) {
    obs.knocked = true;
    obs.knockTime = 0;
    obs.vx = nx * impulse * 0.9;
    obs.vz = nz * impulse * 0.9;
    return true;
  }
  return false;
}
