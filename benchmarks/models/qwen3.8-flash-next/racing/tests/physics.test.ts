import { describe, expect, test } from "vitest";
import { createCarState, runSimulation, speedKmh, stepCar, DEFAULT_PHYSICS, clamp } from "../src/game/physics";

const NO_INPUT = { throttle: false, brake: false, left: false, right: false };
const FULL_THROTTLE = { throttle: true, brake: false, left: false, right: false };
const FULL_BRAKE = { throttle: false, brake: true, left: false, right: false };
const TURN_LEFT = { throttle: true, brake: false, left: true, right: false };
const TURN_RIGHT = { throttle: true, brake: false, left: false, right: true };

describe("physics", () => {
  test("throttle accelerates the car from standstill", () => {
    const car = createCarState(0, 0, 0);
    runSimulation(car, FULL_THROTTLE, 2);
    expect(car.speed).toBeGreaterThan(0);
    // moved forward along heading (+X)
    expect(car.x).toBeGreaterThan(0);
    expect(car.y).toBeCloseTo(0, 3);
    expect(car.speed).toBeLessThan(DEFAULT_PHYSICS.maxSpeed);
  });

  test("speed is clamped at the maximum", () => {
    const car = createCarState(0, 0, 0);
    runSimulation(car, FULL_THROTTLE, 60);
    expect(car.speed).toBeLessThanOrEqual(DEFAULT_PHYSICS.maxSpeed);
    expect(car.speed).toBeGreaterThan(DEFAULT_PHYSICS.maxSpeed * 0.9);
  });

  test("braking decelerates a moving car", () => {
    const car = createCarState(0, 0, 0);
    runSimulation(car, FULL_THROTTLE, 3);
    const before = car.speed;
    runSimulation(car, FULL_BRAKE, 2);
    expect(car.speed).toBeLessThan(before * 0.25);
    expect(car.x).toBeGreaterThan(0); // kept rolling forward while braking
  });

  test("braking at standstill reverses the car", () => {
    const car = createCarState(0, 0, 0);
    runSimulation(car, FULL_BRAKE, 2);
    expect(car.speed).toBeLessThan(0);
    expect(car.x).toBeLessThan(0);
    expect(car.speed).toBeGreaterThanOrEqual(-DEFAULT_PHYSICS.maxReverse);
  });

  test("coasting slows down over time", () => {
    const car = createCarState(0, 0, 0);
    runSimulation(car, FULL_THROTTLE, 2);
    const before = car.speed;
    runSimulation(car, NO_INPUT, 3);
    expect(car.speed).toBeLessThan(before);
    expect(car.speed).toBeGreaterThanOrEqual(0);
  });

  test("steering: left press decreases heading (car visually turns left), right press increases it", () => {
    const left = createCarState(0, 0, 0);
    runSimulation(left, TURN_LEFT, 2);
    expect(left.heading).toBeLessThan(0);
    expect(left.x).toBeLessThan(DEFAULT_PHYSICS.maxSpeed * 2); // curved path, not straight

    const right = createCarState(0, 0, 0);
    runSimulation(right, TURN_RIGHT, 2);
    expect(right.heading).toBeGreaterThan(0);
  });

  test("steering has no effect at standstill (arcade, no spin in place)", () => {
    const car = createCarState(0, 0, 0.5);
    runSimulation(car, { throttle: false, brake: false, left: true, right: false }, 1);
    expect(car.heading).toBeCloseTo(0.5, 6);
  });

  test("steering inverts when reversing", () => {
    const car = createCarState(0, 0, 0);
    runSimulation(car, FULL_BRAKE, 2);
    const headingBefore = car.heading;
    runSimulation(car, { throttle: false, brake: true, left: false, right: true }, 1);
    expect(car.heading).toBeLessThan(headingBefore); // reversing + "right" -> heading decreases (wheel effect inverted)
  });

  test("off-road driving decays speed below the off-road limit", () => {
    const car = createCarState(0, 0, 0);
    runSimulation(car, FULL_THROTTLE, 10); // fast, on-road
    expect(car.speed).toBeGreaterThan(DEFAULT_PHYSICS.offRoadMaxSpeed);
    runSimulation(car, FULL_THROTTLE, 5, 1 / 60, DEFAULT_PHYSICS);
    // simulate off-road explicitly
    for (let i = 0; i < 300; i++) stepCar(car, FULL_THROTTLE, 1 / 60, false);
    expect(car.speed).toBeLessThanOrEqual(DEFAULT_PHYSICS.offRoadMaxSpeed + 0.5);
  });

  test("position integration: heading 90deg moves along +Y", () => {
    const car = createCarState(0, 0, Math.PI / 2);
    runSimulation(car, FULL_THROTTLE, 1);
    expect(car.y).toBeGreaterThan(0.5);
    expect(Math.abs(car.x)).toBeLessThan(1.5);
  });

  test("speedKmh converts m/s to km/h", () => {
    expect(speedKmh(10)).toBe(36);
    expect(speedKmh(-10)).toBe(36); // speed shown as magnitude
    expect(speedKmh(0)).toBe(0);
  });

  test("clamp utility", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  test("simulation is stable for very large time steps (clamped dt keeps it sane)", () => {
    const car = createCarState(0, 0, 0);
    runSimulation(car, FULL_THROTTLE, 5, 1 / 30);
    expect(Number.isFinite(car.x)).toBe(true);
    expect(Number.isFinite(car.y)).toBe(true);
    expect(Number.isFinite(car.speed)).toBe(true);
  });
});
