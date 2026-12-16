/**
 * Pure arcade car physics. The car state is a position (x, z), a heading
 * angle (radians, 0 = +z direction, increasing = turning left when viewed
 * from above with +x right / +z down... see forwardVector) and a 2D velocity
 * vector. All functions are side-effect free and unit-testable.
 */

export interface CarState {
  x: number;
  z: number;
  /** Heading in radians. forward = (sin h, cos h). */
  heading: number;
  vx: number;
  vz: number;
}

export interface CarInput {
  /** -1..1 (positive = accelerate). */
  throttle: number;
  /** 0..1 (braking / reversing). */
  brake: number;
  /** -1..1 (positive = steer left). */
  steer: number;
}

export interface CarParams {
  engineAccel: number; // u/s^2
  brakeDecel: number; // u/s^2
  reverseAccel: number; // u/s^2
  maxSpeed: number; // u/s
  maxReverse: number; // u/s
  drag: number; // 1/s, proportional to speed
  rollingDrag: number; // 1/s, small constant-ish term
  lateralGrip: number; // 1/s, damps sideways velocity (drift feel)
  turnRate: number; // rad/s at reference speed
  steerRefSpeed: number; // u/s, speed at which steering is fully effective
  highSpeedSteerFalloff: number; // 0..1, steering reduction at max speed
  offTrackDrag: number; // extra 1/s drag when off the road surface
  offTrackMaxSpeed: number; // u/s, soft cap off track
}

export const DEFAULT_CAR_PARAMS: CarParams = {
  engineAccel: 30,
  brakeDecel: 48,
  reverseAccel: 16,
  maxSpeed: 40,
  maxReverse: 11,
  drag: 0.55,
  rollingDrag: 0.35,
  lateralGrip: 6.5,
  turnRate: 2.4,
  steerRefSpeed: 9,
  highSpeedSteerFalloff: 0.35,
  offTrackDrag: 2.6,
  offTrackMaxSpeed: 16,
};

export function createCarState(x: number, z: number, heading: number): CarState {
  return { x, z, heading, vx: 0, vz: 0 };
}

/** Unit forward vector for a heading. */
export function forwardVector(heading: number): { x: number; z: number } {
  return { x: Math.sin(heading), z: Math.cos(heading) };
}

/** Forward component of the velocity (signed: negative = reversing). */
export function forwardSpeed(state: CarState): number {
  const f = forwardVector(state.heading);
  return state.vx * f.x + state.vz * f.z;
}

/** Total speed magnitude. */
export function speedMagnitude(state: CarState): number {
  return Math.hypot(state.vx, state.vz);
}

/**
 * Integrate the car by dt seconds. Mutates and returns `state`.
 * `offTrack` applies extra drag and a lower speed cap (shoulder/grass).
 */
export function stepCar(state: CarState, input: CarInput, dt: number, params: CarParams, offTrack: boolean): CarState {
  if (dt <= 0) return state;
  const p = params;

  const f = forwardVector(state.heading);
  let vFwd = state.vx * f.x + state.vz * f.z;
  // Right vector = forward rotated -90deg: (cos h, -sin h).
  const r = { x: Math.cos(state.heading), z: -Math.sin(state.heading) };
  let vLat = state.vx * r.x + state.vz * r.z;

  // --- Longitudinal forces ---
  if (input.throttle > 0) {
    vFwd += p.engineAccel * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (vFwd > 0.5) {
      vFwd -= p.brakeDecel * input.brake * dt;
    } else {
      vFwd -= p.reverseAccel * input.brake * dt;
    }
  }

  // Drag + rolling resistance.
  vFwd -= (p.drag * vFwd + p.rollingDrag * Math.sign(vFwd) * Math.min(Math.abs(vFwd), 1)) * dt;
  if (offTrack) {
    vFwd -= p.offTrackDrag * vFwd * dt;
  }

  // Speed caps.
  const maxFwd = offTrack ? Math.min(p.maxSpeed, p.offTrackMaxSpeed) : p.maxSpeed;
  if (vFwd > maxFwd) vFwd = maxFwd;
  if (vFwd < -p.maxReverse) vFwd = -p.maxReverse;

  // --- Lateral grip (arcade drift) ---
  const gripDamp = Math.min(1, p.lateralGrip * dt);
  vLat -= vLat * gripDamp;

  // --- Steering (speed dependent) ---
  const speed = Math.abs(vFwd);
  if (speed > 0.05 && input.steer !== 0) {
    const speedFactor = Math.min(1, speed / p.steerRefSpeed);
    const falloff = 1 - p.highSpeedSteerFalloff * Math.min(1, speed / p.maxSpeed);
    const dir = vFwd >= 0 ? 1 : -1; // reversing steers like a real car
    state.heading += input.steer * p.turnRate * speedFactor * falloff * dir * dt;
  }

  // Recompose velocity with (possibly new) heading.
  const nf = forwardVector(state.heading);
  const nr = { x: Math.cos(state.heading), z: -Math.sin(state.heading) };
  state.vx = nf.x * vFwd + nr.x * vLat;
  state.vz = nf.z * vFwd + nr.z * vLat;

  // --- Integrate position ---
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  return state;
}
