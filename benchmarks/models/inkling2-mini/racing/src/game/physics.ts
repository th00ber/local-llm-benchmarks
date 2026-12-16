/** Pure arcade-car physics step. Kept free of Three.js for unit testing. */

export interface CarState {
  x: number;
  z: number;
  heading: number; // radians, 0 = +Z? -> forward vector = (sin(heading), cos(heading))
  speed: number; // signed scalar along forward axis (units/sec)
}

export interface CarInput {
  accelerate: boolean;
  brake: boolean;
  steerLeft: boolean;
  steerRight: boolean;
}

export interface Handling {
  maxSpeed: number;
  maxReverse: number;
  acceleration: number;
  braking: number;
  drag: number;
  reverseAcceleration: number;
  baseTurnRate: number; // rad/sec at low speed
  turnRateFalloff: number; // reduces steering at high speed
}

export const DEFAULT_HANDLING: Handling = {
  maxSpeed: 62,
  maxReverse: 18,
  acceleration: 34,
  braking: 55,
  drag: 14,
  reverseAcceleration: 22,
  baseTurnRate: 2.4,
  turnRateFalloff: 0.55,
};

export interface StepResult {
  state: CarState;
  /** lateral grip multiplier applied (e.g. reduced by oil slick) */
  grip: number;
}

export function forwardVector(heading: number): { fx: number; fz: number } {
  return { fx: Math.sin(heading), fz: Math.cos(heading) };
}

/**
 * Advance the car by dt seconds.
 * @param grip 0..1 multiplier on steering/braking response (oil slick reduces it)
 */
export function stepCarPhysics(
  state: CarState,
  input: CarInput,
  dt: number,
  handling: Handling = DEFAULT_HANDLING,
  grip = 1,
): CarState {
  const next = { ...state };

  // Steering — speed-dependent, reduced at very high speed
  const absSpeed = Math.abs(next.speed);
  const speedFactor = Math.min(1, absSpeed / 14); // no turn while fully stopped
  const highSpeedFactor = 1 - handling.turnRateFalloff * Math.min(1, absSpeed / handling.maxSpeed);
  const turnRate = handling.baseTurnRate * highSpeedFactor * Math.max(0.25, grip);
  const direction = Math.sign(next.speed) >= 0 ? 1 : -1;
  if (input.steerLeft) next.heading += turnRate * speedFactor * dt * direction * (0.4 + 0.6 * grip);
  if (input.steerRight) next.heading -= turnRate * speedFactor * dt * direction * (0.4 + 0.6 * grip);

  // Longitudinal
  if (input.accelerate) {
    if (next.speed < 0) {
      // braking while reversing
      next.speed += handling.braking * dt * grip;
      if (next.speed > 0) next.speed = 0;
    } else {
      next.speed += handling.acceleration * dt;
      if (next.speed > handling.maxSpeed) next.speed = handling.maxSpeed;
    }
  } else if (input.brake) {
    if (next.speed > 0) {
      next.speed -= handling.braking * dt * grip;
      if (next.speed < 0) next.speed = 0;
    } else {
      // reverse
      next.speed -= handling.reverseAcceleration * dt;
      if (next.speed < -handling.maxReverse) next.speed = -handling.maxReverse;
    }
  } else {
    // drag toward stop
    const d = handling.drag * dt;
    if (Math.abs(next.speed) <= d) next.speed = 0;
    else next.speed -= Math.sign(next.speed) * d;
  }

  // Integrate position
  const { fx, fz } = forwardVector(next.heading);
  next.x += fx * next.speed * dt;
  next.z += fz * next.speed * dt;

  return next;
}

/** Lateral offset of a point relative to track centerline data. */
export function trackSampleInfo(
  samples: Array<{ x: number; z: number; fx: number; fz: number }>,
  x: number,
  z: number,
  searchStart: number,
  searchRadius = 40,
): { index: number; lateral: number; longitudinal: number } {
  const n = samples.length;
  let best = -1;
  let bestDist = Infinity;
  for (let k = -searchRadius; k <= searchRadius; k++) {
    const i = (searchStart + k + n * 1000) % n;
    const s = samples[i];
    const dx = x - s.x;
    const dz = z - s.z;
    const d = dx * dx + dz * dz;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  if (best === -1) {
    // wide search fallback
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const d = dx * dx + dz * dz;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
  }
  const s = samples[best];
  const rx = -s.fz; // right vector perpendicular to forward
  const rz = s.fx;
  const lateral = (x - s.x) * rx + (z - s.z) * rz;
  const longitudinal = (x - s.x) * s.fx + (z - s.z) * s.fz;
  return { index: best, lateral, longitudinal };
}
