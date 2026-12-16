/**
 * Arcade-style car physics. Pure functions / plain data — no three.js imports,
 * so they are trivially unit-testable in Node.
 */

export interface CarState {
  /** world position (x: right, z: forward at heading 0) */
  x: number;
  z: number;
  /** heading in radians; forward = (sin(heading), 0, cos(heading)) */
  heading: number;
  /** signed speed in units/second along the heading (negative = reversing) */
  speed: number;
}

export interface CarInput {
  /** 0..1 forward throttle */
  throttle: number;
  /** 0..1 brake / reverse input */
  brake: number;
  /** -1 (right) .. +1 (left) */
  steer: number;
}

export interface CarParams {
  /** top speed in units/second */
  maxSpeed: number;
  /** forward acceleration in units/second^2 */
  accel: number;
  /** reverse acceleration */
  reverseAccel: number;
  /** deceleration when braking */
  brakeDecel: number;
  /** max reverse speed */
  maxReverseSpeed: number;
  /** linear drag coefficient (per second) */
  drag: number;
  /** rolling resistance in units/second^2 */
  rollingResistance: number;
  /** base turn rate at low speed (rad/s) */
  baseTurnRate: number;
  /** how much turn rate is lost by max speed (0..1) */
  speedSteerPenalty: number;
}

export const DEFAULT_CAR_PARAMS: CarParams = {
  maxSpeed: 46,
  accel: 27,
  reverseAccel: 13,
  brakeDecel: 42,
  maxReverseSpeed: 14,
  drag: 0.55,
  rollingResistance: 2.2,
  baseTurnRate: 2.9,
  speedSteerPenalty: 0.62,
};

/** Speed at which full steering authority begins to fade. */
export const STEER_SPEED_FULL = 9;

/** Effective turn rate (rad/s) for a given speed and slippery factor. */
export function effectiveTurnRate(speed: number, slippery: number, params: CarParams = DEFAULT_CAR_PARAMS): number {
  const abs = Math.abs(speed);
  if (abs < 0.6) return 0;
  const speedNorm = Math.min(1, abs / params.maxSpeed);
  const authority = (1 - params.speedSteerPenalty * speedNorm) * (1 - 0.68 * slippery);
  const lowSpeedBoost = Math.min(1, abs / STEER_SPEED_FULL);
  return params.baseTurnRate * authority * lowSpeedBoost;
}

export function forwardOf(heading: number): { x: number; z: number } {
  return { x: Math.sin(heading), z: Math.cos(heading) };
}

export function stepCar(
  state: CarState,
  input: CarInput,
  dt: number,
  params: CarParams = DEFAULT_CAR_PARAMS,
  slippery: number = 0,
): CarState {
  if (dt <= 0) return { ...state };

  let { x, z, heading, speed } = state;

  // --- longitudinal ---
  const throttle = clamp01(input.throttle);
  const brake = clamp01(input.brake);

  if (throttle > 0) {
    // throttle builds speed up beyond the current direction
    if (speed < 0) {
      // throttle while reversing acts as brake first
      speed += params.brakeDecel * throttle * dt;
      if (speed > 0) speed = 0;
    } else {
      speed += params.accel * throttle * dt;
    }
  }

  if (brake > 0) {
    if (speed > 0.4) {
      // braking the vehicle down
      speed -= params.brakeDecel * brake * dt;
      if (speed < 0) speed = 0;
    } else {
      // nearly stopped: go into reverse
      speed -= params.reverseAccel * brake * dt;
      if (speed < -params.maxReverseSpeed) speed = -params.maxReverseSpeed;
    }
  }

  // drag + rolling resistance (always applied, sign-preserving)
  if (speed !== 0) {
    const dragForce = params.drag * speed;
    const rr = Math.min(Math.abs(speed), params.rollingResistance * dt) * Math.sign(speed);
    speed -= (dragForce + rr) * dt;
    if (Math.abs(speed) < 0.02) speed = 0;
  }

  // clamp speed
  if (speed > params.maxSpeed) speed = params.maxSpeed;
  if (speed < -params.maxReverseSpeed) speed = -params.maxReverseSpeed;

  // --- steering ---
  const steer = clamp(input.steer, -1, 1);
  const turnRate = effectiveTurnRate(speed, slippery, params);
  const dir = speed >= 0 ? 1 : -1;
  if (steer !== 0 && Math.abs(speed) > 0.6) {
    heading += steer * turnRate * dir * dt;
    // normalize heading into [-PI, PI] to avoid unbounded growth
    heading = ((heading + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  }

  // --- translation ---
  const fwd = forwardOf(heading);
  x += fwd.x * speed * dt;
  z += fwd.z * speed * dt;

  return { x, z, heading, speed };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
