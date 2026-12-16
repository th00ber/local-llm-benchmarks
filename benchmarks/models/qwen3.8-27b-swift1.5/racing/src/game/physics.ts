export interface CarState {
  x: number;
  z: number;
  /** Yaw in radians. Forward direction is (sin(heading), cos(heading)) in XZ. */
  heading: number;
  /** Signed speed along the heading, m/s. Negative = reversing. */
  speed: number;
}

export interface DriveInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
}

/** Arcade handling constants (meters / seconds). */
export const PHYS = {
  maxSpeed: 46, // ~165 km/h
  maxReverse: -11,
  accel: 24,
  reverseAccel: 10,
  brakeDecel: 38,
  dragCoef: 0.35, // proportional damping per second
  rollingFriction: 4.5, // constant deceleration when coasting
  baseSteer: 2.7, // rad/s at low speed
} as const;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Advance the arcade car by one fixed step of `dt` seconds.
 * Returns a new state (the input state is not mutated).
 */
export function stepCar(s: CarState, input: DriveInput, dt: number): CarState {
  let { x, z, heading, speed } = s;

  if (input.throttle) speed += PHYS.accel * dt;
  if (input.brake) {
    if (speed > 0.5) speed -= PHYS.brakeDecel * dt;
    else speed -= PHYS.reverseAccel * dt;
  }

  // aerodynamic drag + rolling friction
  speed -= speed * PHYS.dragCoef * dt;
  const rf = PHYS.rollingFriction * dt;
  if (speed > 0) speed = Math.max(0, speed - rf);
  else if (speed < 0) speed = Math.min(0, speed + rf);

  speed = clamp(speed, PHYS.maxReverse, PHYS.maxSpeed);

  // Steering: left key increases heading (turns toward the car's left side).
  const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  if (steer !== 0 && Math.abs(speed) > 0.4) {
    const speedFactor = clamp(Math.abs(speed) / 6, 0, 1); // no turning while stopped
    const highSpeedFactor = 1 - 0.5 * (Math.abs(speed) / PHYS.maxSpeed); // less turn at top speed
    heading += steer * PHYS.baseSteer * speedFactor * highSpeedFactor * dt * Math.sign(speed);
  }

  x += Math.sin(heading) * speed * dt;
  z += Math.cos(heading) * speed * dt;

  return { x, z, heading, speed };
}
