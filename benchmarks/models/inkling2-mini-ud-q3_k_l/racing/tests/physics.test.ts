import { describe, it, expect } from 'vitest';
import { stepCar, effectiveTurnRate, forwardOf, DEFAULT_CAR_PARAMS, type CarState, type CarInput } from '../src/game/physics';

const P = DEFAULT_CAR_PARAMS;

function at(x: number, z: number, heading: number, speed: number): CarState {
  return { x, z, heading, speed };
}

const idle: CarInput = { throttle: 0, brake: 0, steer: 0 };

describe('physics — longitudinal', () => {
  it('accelerates from rest when throttling', () => {
    const s = stepCar(at(0, 0, 0, 0), { throttle: 1, brake: 0, steer: 0 }, 0.1, P);
    expect(s.speed).toBeGreaterThan(0);
    expect(s.speed).toBeLessThan(P.accel * 0.1 + 0.001);
  });

  it('does not exceed max speed', () => {
    let s = at(0, 0, 0, P.maxSpeed);
    for (let i = 0; i < 50; i++) {
      s = stepCar(s, { throttle: 1, brake: 0, steer: 0 }, 0.05, P);
    }
    expect(s.speed).toBeLessThanOrEqual(P.maxSpeed + 0.01);
  });

  it('decelerates with no input (drag + rolling resistance)', () => {
    const s = stepCar(at(0, 0, 0, 20), idle, 0.2, P);
    expect(s.speed).toBeLessThan(20);
    expect(s.speed).toBeGreaterThan(0);
  });

  it('brakes hard while moving forward', () => {
    const s = stepCar(at(0, 0, 0, 30), { throttle: 0, brake: 1, steer: 0 }, 0.1, P);
    expect(s.speed).toBeLessThan(30 - 30 * 0.1 * 0.5);
  });

  it('reverses when brake is held at a stop', () => {
    let s = at(0, 0, 0, 0);
    for (let i = 0; i < 120; i++) {
      s = stepCar(s, { throttle: 0, brake: 1, steer: 0 }, 0.1, P);
    }
    expect(s.speed).toBeLessThan(0);
    expect(s.speed).toBeGreaterThanOrEqual(-P.maxReverseSpeed - 0.01);
  });

  it('cannot reverse beyond max reverse speed', () => {
    let s = at(0, 0, 0, -P.maxReverseSpeed);
    for (let i = 0; i < 20; i++) {
      s = stepCar(s, { throttle: 0, brake: 1, steer: 0 }, 0.1, P);
    }
    expect(s.speed).toBeGreaterThanOrEqual(-P.maxReverseSpeed - 0.01);
  });

  it('throttle while reversing acts as a brake first', () => {
    const s = stepCar(at(0, 0, 0, -5), { throttle: 1, brake: 0, steer: 0 }, 0.05, P);
    expect(s.speed).toBeGreaterThan(-5); // slows down (less negative)
  });
});

describe('physics — steering & motion', () => {
  it('steers left (heading increases) when steer = +1 and moving forward', () => {
    const s = stepCar(at(0, 0, 0, 12), { throttle: 0, brake: 0, steer: 1 }, 0.1, P);
    expect(s.heading).toBeGreaterThan(0);
  });

  it('steers right (heading decreases) when steer = -1 and moving forward', () => {
    const s = stepCar(at(0, 0, 0, 12), { throttle: 0, brake: 0, steer: -1 }, 0.1, P);
    expect(s.heading).toBeLessThan(0);
  });

  it('does not steer at a complete stop', () => {
    const s = stepCar(at(0, 0, 0, 0), { throttle: 0, brake: 0, steer: 1 }, 0.1, P);
    expect(s.heading).toBe(0);
  });

  it('reverses steering direction in reverse', () => {
    const s = stepCar(at(0, 0, 0, -5), { throttle: 0, brake: 1, steer: 1 }, 0.1, P);
    expect(s.heading).toBeLessThan(0); // left steer while reversing swings nose right
  });

  it('turns less at higher speeds (speed-sensitive steering)', () => {
    const low = effectiveTurnRate(8, 0, P);
    const high = effectiveTurnRate(P.maxSpeed, 0, P);
    expect(low).toBeGreaterThan(high);
    expect(low).toBeGreaterThan(0);
  });

  it('reduces turn rate on slippery surfaces', () => {
    const normal = effectiveTurnRate(20, 0, P);
    const slippery = effectiveTurnRate(20, 1, P);
    expect(slippery).toBeLessThan(normal);
  });

  it('moves along the heading', () => {
    const s0 = at(0, 0, 0, 10);
    const s = stepCar(s0, idle, 0.5, P);
    const fwd = forwardOf(s.heading);
    const dx = s.x - s0.x;
    const dz = s.z - s0.z;
    expect(dx).toBeCloseTo(fwd.x * s.speed * 0.5, 3);
    expect(dz).toBeCloseTo(fwd.z * s.speed * 0.5, 3);
  });

  it('returns the same state object when dt is zero', () => {
    const state = at(1, 2, 0.5, 3);
    const out = stepCar(state, { throttle: 1, brake: 0, steer: 0 }, 0, P);
    expect(out).toEqual(state);
  });

  it('keeps heading within [-PI, PI]', () => {
    let state = at(0, 0, 0, 12);
    for (let i = 0; i < 400; i++) {
      state = stepCar(state, { throttle: 0, brake: 0, steer: 1 }, 0.1, P);
    }
    expect(state.heading).toBeGreaterThanOrEqual(-Math.PI);
    expect(state.heading).toBeLessThanOrEqual(Math.PI);
  });
});
