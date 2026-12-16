import { describe, it, expect } from 'vitest';
import { stepCar, PHYS, type CarState, type DriveInput } from '../src/game/physics';

const idle: DriveInput = { throttle: false, brake: false, left: false, right: false };

function state(o: Partial<CarState> = {}): CarState {
  return { x: 0, z: 0, heading: 0, speed: 20, ...o };
}

function run(s: CarState, input: DriveInput, seconds: number, dt = 1 / 60): CarState {
  let cur = s;
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) cur = stepCar(cur, input, dt);
  return cur;
}

describe('arcade physics', () => {
  it('accelerates toward the top speed and never exceeds it', () => {
    const s1 = run(state({ speed: 0 }), { ...idle, throttle: true }, 2);
    // drag + rolling friction reduce the net acceleration
    expect(s1.speed).toBeGreaterThan(25);
    const s2 = run(state({ speed: 0 }), { ...idle, throttle: true }, 20);
    expect(s2.speed).toBeLessThanOrEqual(PHYS.maxSpeed + 1e-9);
    expect(s2.speed).toBeCloseTo(PHYS.maxSpeed, 5);
  });

  it('moves forward along the heading direction', () => {
    const s = run(state({ speed: 30 }), idle, 1);
    // heading 0 => forward is +Z (drag slows the car a little)
    expect(s.z).toBeGreaterThan(15);
    expect(s.z).toBeLessThan(30.5);
    expect(Math.abs(s.x)).toBeLessThan(1e-6);
  });

  it('brakes to a stop and then reverses (with a cap)', () => {
    const stopped = run(state({ speed: 5 }), { ...idle, brake: true }, 0.4);
    expect(stopped.speed).toBeLessThan(1);
    const reversed = run(state({ speed: 0 }), { ...idle, brake: true }, 3);
    expect(reversed.speed).toBeLessThan(-1);
    expect(Math.abs(reversed.speed)).toBeLessThanOrEqual(-PHYS.maxReverse + 1e-9);
  });

  it('coasts to a stop without input (drag + rolling friction)', () => {
    const s = run(state({ speed: 20 }), idle, 6);
    expect(s.speed).toBeLessThan(0.5);
  });

  it('steering left increases heading while moving forward', () => {
    const s = run(state({ speed: 20, heading: 0 }), { ...idle, left: true }, 0.5);
    expect(s.heading).toBeGreaterThan(0.3);
  });

  it('steering right decreases heading while moving forward', () => {
    const s = run(state({ speed: 20, heading: 0 }), { ...idle, right: true }, 0.5);
    expect(s.heading).toBeLessThan(-0.3);
  });

  it('steering inverts when reversing (like a real car)', () => {
    const forward = run(state({ speed: 20, heading: 0 }), { ...idle, right: true }, 0.5);
    const reverse = run(state({ speed: -8, heading: 0 }), { ...idle, right: true }, 0.5);
    expect(forward.heading).toBeLessThan(0);
    expect(reverse.heading).toBeGreaterThan(0);
  });

  it('does not turn while (nearly) stopped', () => {
    const s = run(state({ speed: 0, heading: 1 }), { ...idle, throttle: false, left: true }, 2);
    expect(s.heading).toBeCloseTo(1, 6);
  });

  it('steering authority decreases at top speed', () => {
    const low = run(state({ speed: 8, heading: 0 }), { ...idle, left: true }, 0.3);
    const high = run(state({ speed: PHYS.maxSpeed, heading: 0 }), { ...idle, left: true }, 0.3);
    expect(low.heading).toBeGreaterThan(high.heading);
  });

  it('is deterministic for the same input', () => {
    const a = run(state(), { ...idle, throttle: true, left: true }, 1);
    const b = run(state(), { ...idle, throttle: true, left: true }, 1);
    expect(a).toEqual(b);
  });
});
