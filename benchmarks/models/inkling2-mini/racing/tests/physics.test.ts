import { describe, it, expect } from 'vitest';
import { stepCarPhysics, forwardVector, trackSampleInfo, DEFAULT_HANDLING, CarState } from '../src/game/physics';

const base: CarState = { x: 0, z: 0, heading: 0, speed: 0 };
const noInput = { accelerate: false, brake: false, steerLeft: false, steerRight: false };

describe('stepCarPhysics', () => {
  it('accelerates from rest under accelerate input', () => {
    const next = stepCarPhysics(base, { ...noInput, accelerate: true }, 0.016);
    expect(next.speed).toBeGreaterThan(0);
  });

  it('respects the max speed limit', () => {
    let s: CarState = { ...base };
    for (let i = 0; i < 200; i++) {
      s = stepCarPhysics(s, { ...noInput, accelerate: true }, 0.05);
    }
    expect(s.speed).toBeLessThanOrEqual(DEFAULT_HANDLING.maxSpeed + 1e-6);
    expect(s.speed).toBeGreaterThan(DEFAULT_HANDLING.maxSpeed - 2);
  });

  it('decelerates with drag when no input', () => {
    const s: CarState = { ...base, speed: 20 };
    const next = stepCarPhysics(s, noInput, 0.5);
    expect(next.speed).toBeLessThan(20);
    expect(next.speed).toBeGreaterThanOrEqual(0);
  });

  it('brakes from forward motion and then reverses when stopped', () => {
    let s: CarState = { ...base, speed: 10 };
    s = stepCarPhysics(s, { ...noInput, brake: true }, 0.5); // should clamp at 0
    expect(s.speed).toBe(0);
    for (let i = 0; i < 60; i++) {
      s = stepCarPhysics(s, { ...noInput, brake: true }, 0.05);
    }
    expect(s.speed).toBeLessThan(0);
  });

  it('limits reverse speed', () => {
    let s: CarState = { ...base, speed: -5 };
    for (let i = 0; i < 100; i++) {
      s = stepCarPhysics(s, { ...noInput, brake: true }, 0.05);
    }
    expect(s.speed).toBeGreaterThanOrEqual(-DEFAULT_HANDLING.maxReverse - 1e-6);
  });

  it('turns left under steering input while moving', () => {
    const s: CarState = { ...base, heading: 0, speed: 25 };
    const next = stepCarPhysics(s, { ...noInput, steerLeft: true }, 0.1);
    expect(next.heading).toBeGreaterThan(0); // left turn increases heading
  });

  it('turns right under steering input while moving', () => {
    const s: CarState = { ...base, heading: 0, speed: 25 };
    const next = stepCarPhysics(s, { ...noInput, steerRight: true }, 0.1);
    expect(next.heading).toBeLessThan(0);
  });

  it('does not turn while stopped', () => {
    const s: CarState = { ...base, speed: 0 };
    const next = stepCarPhysics(s, { ...noInput, steerLeft: true }, 0.1);
    expect(next.heading).toBeCloseTo(0, 6);
  });

  it('moves the car along its heading', () => {
    const s: CarState = { x: 0, z: 0, heading: Math.PI / 2, speed: 10 }; // facing +X
    const next = stepCarPhysics(s, noInput, 0.5);
    expect(next.x).toBeGreaterThan(0);
    expect(Math.abs(next.z)).toBeLessThan(0.001);
  });

  it('reduced grip makes steering weaker', () => {
    const s: CarState = { ...base, speed: 25 };
    const lowGrip = stepCarPhysics(s, { ...noInput, steerLeft: true }, 0.1, DEFAULT_HANDLING, 0.35);
    const fullGrip = stepCarPhysics(s, { ...noInput, steerLeft: true }, 0.1, DEFAULT_HANDLING, 1);
    expect(lowGrip.heading).toBeLessThan(fullGrip.heading);
    expect(fullGrip.heading).toBeGreaterThan(0);
  });
});

describe('forwardVector', () => {
  it('returns +Z at heading 0', () => {
    const v = forwardVector(0);
    expect(v.fx).toBeCloseTo(0, 6);
    expect(v.fz).toBeCloseTo(1, 6);
  });
  it('returns +X at heading PI/2', () => {
    const v = forwardVector(Math.PI / 2);
    expect(v.fx).toBeCloseTo(1, 6);
    expect(v.fz).toBeCloseTo(0, 6);
  });
});

describe('trackSampleInfo', () => {
  it('finds nearest sample and lateral offset', () => {
    const samples: Array<{ x: number; z: number; fx: number; fz: number }> = [];
    for (let i = 0; i < 10; i++) {
      samples.push({ x: 0, z: i * 10, fx: 0, fz: 1 }); // straight line along +Z
    }
    const info = trackSampleInfo(samples, 3, 25, 5);
    expect(Math.abs(info.lateral)).toBeCloseTo(3, 1); // car 3 units to the right of the line
  });
});
