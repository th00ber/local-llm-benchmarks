import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DRIVE_CONFIG,
  stepDriving,
  steerFactor,
  type CarState,
  type DriveInput,
} from '../src/game/driving';

const cfg = DEFAULT_DRIVE_CONFIG;

function freshCar(): CarState {
  return { x: 0, z: 0, heading: 0, speed: 0 };
}

const noInput: DriveInput = { throttle: false, brake: false, steer: 0 };
const gas: DriveInput = { throttle: true, brake: false, steer: 0 };
const brakeInput: DriveInput = { throttle: false, brake: true, steer: 0 };

function simulate(car: CarState, input: DriveInput, seconds: number, dt = 1 / 60): void {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) stepDriving(car, input, dt, cfg);
}

describe('driving physics', () => {
  it('accelerates from rest and approaches the top speed', () => {
    const car = freshCar();
    simulate(car, gas, 10);
    expect(car.speed).toBeGreaterThan(cfg.maxSpeed * 0.9);
    expect(car.speed).toBeLessThanOrEqual(cfg.maxSpeed);
  });

  it('coasts to a stop without input', () => {
    const car = freshCar();
    simulate(car, gas, 5);
    const moving = car.speed;
    simulate(car, noInput, 15);
    expect(moving).toBeGreaterThan(0);
    expect(car.speed).toBe(0);
  });

  it('brakes to a stop then reverses up to the reverse limit', () => {
    const car = freshCar();
    simulate(car, gas, 5);
    simulate(car, brakeInput, 10);
    expect(car.speed).toBeLessThanOrEqual(0);
    expect(car.speed).toBeGreaterThanOrEqual(-cfg.maxReverse);
    expect(car.speed).toBeCloseTo(-cfg.maxReverse, 0);
  });

  it('moves forward along the heading', () => {
    const car = freshCar();
    car.heading = 0; // forward = (0, -1)
    simulate(car, gas, 2);
    expect(car.z).toBeLessThan(0);
    expect(Math.abs(car.x)).toBeLessThan(0.001);
  });

  it('steering left (+1) increases heading, steering right (-1) decreases it', () => {
    const left = freshCar();
    left.speed = 15;
    const right = freshCar();
    right.speed = 15;
    stepDriving(left, { throttle: false, brake: false, steer: 1 }, 0.1, cfg);
    stepDriving(right, { throttle: false, brake: false, steer: -1 }, 0.1, cfg);
    expect(left.heading).toBeGreaterThan(0);
    expect(right.heading).toBeLessThan(0);
  });

  it('a parked car does not steer in place', () => {
    const car = freshCar();
    stepDriving(car, { throttle: false, brake: false, steer: 1 }, 0.5, cfg);
    expect(car.heading).toBe(0);
  });

  it('steering authority is lower at high speed than at low speed', () => {
    expect(steerFactor(0, cfg)).toBe(0);
    const low = steerFactor(8, cfg);
    const high = steerFactor(40, cfg);
    expect(low).toBeGreaterThan(high);
    expect(high).toBeGreaterThan(0);
  });

  it('grip scales the steering response (oil slick)', () => {
    const normal = freshCar();
    normal.speed = 20;
    const oily = freshCar();
    oily.speed = 20;
    const input: DriveInput = { throttle: false, brake: false, steer: 1 };
    stepDriving(normal, input, 0.2, cfg, 1);
    stepDriving(oily, input, 0.2, cfg, 0.12);
    expect(Math.abs(oily.heading)).toBeLessThan(Math.abs(normal.heading));
    expect(oily.heading).toBeGreaterThan(0);
  });

  it('movement is roughly frame-rate independent', () => {
    const a = freshCar();
    const b = freshCar();
    simulate(a, gas, 4, 1 / 60);
    simulate(b, gas, 4, 1 / 30);
    expect(Math.abs(a.x - b.x)).toBeLessThan(Math.abs(a.x) * 0.01 + 0.001);
    expect(Math.abs(a.z - b.z)).toBeLessThan(Math.abs(a.z) * 0.01);
    // Discrete drag integration differs slightly with dt; allow ~1%.
    expect(Math.abs(a.speed - b.speed)).toBeLessThan(a.speed * 0.01);
  });
});