import { describe, it, expect } from 'vitest';
import {
  createCarState,
  stepCar,
  forwardSpeed,
  speedMagnitude,
  forwardVector,
  DEFAULT_CAR_PARAMS,
  CarParams,
} from '../game/carPhysics';

const P: CarParams = DEFAULT_CAR_PARAMS;

function driveFor(seconds: number, throttle: number, brake: number, steer = 0, offTrack = false) {
  const car = createCarState(0, 0, 0);
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    stepCar(car, { throttle, brake, steer }, dt, P, offTrack);
  }
  return car;
}

describe('carPhysics', () => {
  it('accelerates forward with throttle (heading 0 = +z)', () => {
    const car = driveFor(1, 1, 0);
    expect(forwardSpeed(car)).toBeGreaterThan(10);
    expect(car.z).toBeGreaterThan(0);
    expect(Math.abs(car.x)).toBeLessThan(1);
  });

  it('respects the top speed cap', () => {
    const car = driveFor(30, 1, 0);
    expect(speedMagnitude(car)).toBeLessThanOrEqual(P.maxSpeed + 0.01);
    expect(speedMagnitude(car)).toBeGreaterThan(P.maxSpeed * 0.9);
  });

  it('brakes from speed and reverses when nearly stopped', () => {
    const car = driveFor(3, 1, 0);
    const vBefore = forwardSpeed(car);
    expect(vBefore).toBeGreaterThan(20);
    // Brake for 2s: should stop and start reversing.
    const dt = 1 / 60;
    for (let i = 0; i < 120; i++) stepCar(car, { throttle: 0, brake: 1, steer: 0 }, dt, P, false);
    expect(forwardSpeed(car)).toBeLessThan(0);
    expect(forwardSpeed(car)).toBeGreaterThanOrEqual(-P.maxReverse - 0.01);
  });

  it('coasts to a stop without input (drag)', () => {
    const car = driveFor(2, 1, 0);
    const dt = 1 / 60;
    for (let i = 0; i < 600; i++) stepCar(car, { throttle: 0, brake: 0, steer: 0 }, dt, P, false);
    expect(speedMagnitude(car)).toBeLessThan(0.5);
  });

  it('steering changes heading only when moving', () => {
    const stopped = createCarState(0, 0, 0);
    stepCar(stopped, { throttle: 0, brake: 0, steer: 1 }, 0.016, P, false);
    expect(stopped.heading).toBe(0);

    const moving = driveFor(2, 1, 0);
    const h0 = moving.heading;
    stepCar(moving, { throttle: 0, brake: 0, steer: 1 }, 0.5, P, false);
    expect(moving.heading).toBeGreaterThan(h0); // steer left = heading increases
  });

  it('steering is weaker at very high speed than at reference speed', () => {
    const low = driveFor(1.2, 1, 0); // ~ reference speed
    const high = driveFor(30, 1, 0); // max speed
    const hLow0 = low.heading;
    const hHigh0 = high.heading;
    stepCar(low, { throttle: 0, brake: 0, steer: 1 }, 0.2, P, false);
    stepCar(high, { throttle: 0, brake: 0, steer: 1 }, 0.2, P, false);
    const turnLow = low.heading - hLow0;
    const turnHigh = high.heading - hHigh0;
    expect(turnLow).toBeGreaterThan(turnHigh);
  });

  it('off-track driving is much slower', () => {
    const on = driveFor(10, 1, 0, 0, false);
    const off = driveFor(10, 1, 0, 0, true);
    expect(speedMagnitude(off)).toBeLessThan(speedMagnitude(on) * 0.6);
    expect(speedMagnitude(off)).toBeLessThanOrEqual(P.offTrackMaxSpeed + 0.01);
  });

  it('forwardVector is a unit vector and matches heading 0 = +z', () => {
    const f = forwardVector(0);
    expect(f.x).toBeCloseTo(0, 6);
    expect(f.z).toBeCloseTo(1, 6);
    const f2 = forwardVector(Math.PI / 2);
    expect(f2.x).toBeCloseTo(1, 6);
    expect(f2.z).toBeCloseTo(0, 6);
  });

  it('is stable over long simulation (no NaN, bounded speed)', () => {
    const car = createCarState(0, 0, 0);
    const dt = 1 / 30;
    for (let i = 0; i < 60 * 120; i++) {
      const t = i / (60 * 120);
      stepCar(
        car,
        { throttle: 1, brake: 0, steer: Math.sin(t * 2) },
        dt,
        P,
        false,
      );
      expect(Number.isFinite(car.x)).toBe(true);
      expect(Number.isFinite(car.heading)).toBe(true);
      expect(speedMagnitude(car)).toBeLessThanOrEqual(P.maxSpeed + 1);
    }
  });
});
