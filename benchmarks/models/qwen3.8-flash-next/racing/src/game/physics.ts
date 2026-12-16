/**
 * Arcade-style car physics. Pure logic (no Three.js), unit-tested.
 * Positions in meters, speeds in m/s. heading = yaw in radians
 * (0 = +X direction, positive = counter-clockwise).
 */

export interface CarState {
  x: number;
  y: number;
  heading: number;
  speed: number;
  /** visual wheel angle, radians */
  steerVisual: number;
}

export interface CarInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
}

export interface PhysicsParams {
  accel: number; // m/s^2
  brake: number; // m/s^2
  drag: number; // per second, exponential decay when coasting
  maxSpeed: number; // m/s forward, on road
  maxReverse: number; // m/s
  steerRate: number; // rad/s at full speed factor
  offRoadDrag: number;
  offRoadMaxSpeed: number;
}

export const DEFAULT_PHYSICS: PhysicsParams = {
  accel: 14,
  brake: 24,
  drag: 0.9,
  maxSpeed: 42, // ~151 km/h
  maxReverse: 9,
  steerRate: 1.15,
  offRoadDrag: 3.2,
  offRoadMaxSpeed: 12,
};

export function createCarState(x: number, y: number, heading: number): CarState {
  return { x, y, heading, speed: 0, steerVisual: 0 };
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Advance the car by dt seconds. Mutates `car`.
 * `onRoad` = true when the car is on the driving surface.
 */
export function stepCar(car: CarState, input: CarInput, dt: number, onRoad: boolean, p: PhysicsParams = DEFAULT_PHYSICS): void {
  // Longitudinal acceleration
  if (input.throttle) {
    car.speed += p.accel * dt;
  } else if (input.brake) {
    if (car.speed > 0.5) {
      car.speed -= p.brake * dt;
    } else {
      // nearly stopped -> reverse
      car.speed -= p.accel * 0.6 * dt;
    }
  } else {
    // coasting: exponential drag toward 0
    const decay = Math.exp(-p.drag * dt);
    car.speed *= decay;
    if (Math.abs(car.speed) < 0.05) car.speed = 0;
  }

  // Off-road: extra drag + hard speed limit
  if (!onRoad) {
    car.speed *= Math.exp(-p.offRoadDrag * dt);
    if (car.speed > p.offRoadMaxSpeed) {
      car.speed = Math.max(p.offRoadMaxSpeed, car.speed * Math.exp(-p.offRoadDrag * 2 * dt));
    }
    if (car.speed < -p.offRoadMaxSpeed) car.speed = -p.offRoadMaxSpeed;
  }

  car.speed = clamp(car.speed, -p.maxReverse, p.maxSpeed);

  // Steering: speed-dependent, inverted when reversing.
  // Scene mapping is (x, z) = (x, -y) relative to the (x, y) physics plane, so
  // the model yaw mirrors z: pressing left must DECREASE heading for the car to
  // visually turn left (the nose tilts to -Z, the camera's left).
  const steerInput = (input.right ? 1 : 0) + (input.left ? -1 : 0);
  const speedFactor = clamp(car.speed / 12, -1, 1);
  car.heading += steerInput * p.steerRate * speedFactor * dt;
  if (car.heading > Math.PI) car.heading -= 2 * Math.PI;
  if (car.heading < -Math.PI) car.heading += 2 * Math.PI;
  car.steerVisual = steerInput * 0.45;

  // Movement
  car.x += Math.cos(car.heading) * car.speed * dt;
  car.y += Math.sin(car.heading) * car.speed * dt;
}

/** Headless simulation helper (used by tests to drive the car along a heading). */
export function runSimulation(car: CarState, input: CarInput, seconds: number, dt = 1 / 60, p: PhysicsParams = DEFAULT_PHYSICS): void {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) stepCar(car, input, dt, true, p);
}

export function speedKmh(speed: number): number {
  return Math.round(Math.abs(speed) * 3.6);
}
