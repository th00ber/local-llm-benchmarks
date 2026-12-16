/**
 * Pure arcade driving physics — no rendering dependencies, fully unit-testable.
 * Heading convention: forward = (-sin(heading), 0, -cos(heading)), matching
 * THREE.Object3D.rotation.y for a model that faces -Z.
 */

export interface DriveInput {
  throttle: boolean;
  brake: boolean;
  /** +1 = steer left, -1 = steer right. */
  steer: number;
}

export interface CarState {
  x: number;
  z: number;
  heading: number;
  speed: number;
}

export interface DriveConfig {
  accel: number;
  brake: number;
  reverseAccel: number;
  maxSpeed: number;
  maxReverse: number;
  /** Linear drag coefficient (1/s). */
  drag: number;
  /** Maximum steering rate in rad/s at favorable speeds. */
  steerRate: number;
  /** Speed at which steering reaches its peak authority. */
  steerPeakSpeed: number;
}

export const DEFAULT_DRIVE_CONFIG: DriveConfig = {
  accel: 26,
  brake: 40,
  reverseAccel: 12,
  maxSpeed: 44,
  maxReverse: 9,
  drag: 0.55,
  steerRate: 2.4,
  steerPeakSpeed: 10,
};

/**
 * Steering authority curve: ramps in from standstill (so a parked car does
 * not pivot in place), then falls off with speed so high-speed steering is
 * gentler than low-speed steering.
 */
export function steerFactor(speed: number, cfg: DriveConfig): number {
  const s = Math.abs(speed);
  const ramp = Math.min(1, s / cfg.steerPeakSpeed);
  const falloff = 1 / (1 + s / 45);
  return ramp * falloff;
}

/** Advance the car by dt seconds. Mutates `car`. `grip` scales steering (oil = low). */
export function stepDriving(
  car: CarState,
  input: DriveInput,
  dt: number,
  cfg: DriveConfig = DEFAULT_DRIVE_CONFIG,
  grip = 1,
): void {
  if (input.throttle) {
    car.speed += cfg.accel * dt;
  }
  if (input.brake) {
    if (car.speed > 0.5) {
      car.speed -= cfg.brake * dt;
      if (car.speed < 0) car.speed = 0;
    } else {
      car.speed -= cfg.reverseAccel * dt;
    }
  }
  // Drag always opposes motion.
  car.speed -= car.speed * cfg.drag * dt;
  car.speed = Math.max(-cfg.maxReverse, Math.min(cfg.maxSpeed, car.speed));
  if (Math.abs(car.speed) < 0.02 && !input.throttle && !input.brake) car.speed = 0;

  car.heading += input.steer * cfg.steerRate * steerFactor(car.speed, cfg) * grip * dt;

  // Move along the heading (negative speed = reversing).
  car.x += -Math.sin(car.heading) * car.speed * dt;
  car.z += -Math.cos(car.heading) * car.speed * dt;
}