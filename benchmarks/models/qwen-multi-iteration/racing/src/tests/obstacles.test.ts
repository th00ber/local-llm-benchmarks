import { describe, it, expect } from 'vitest';
import {
  createObstacles,
  updateObstacles,
  resolveObstacleCollision,
  applyHitEffect,
  CAR_RADIUS,
  CONE_RADIUS,
  BARRIER_RADIUS,
  PATROL_RADIUS,
  PATROL_SPEED,
  Obstacle,
} from '../game/obstacles';
import { createTrackCurve } from '../game/trackLayout';

const curve = createTrackCurve();

describe('obstacles', () => {
  it('creates the full obstacle set from the layout', () => {
    const obs = createObstacles(curve);
    expect(obs.length).toBeGreaterThanOrEqual(10);
    const kinds = new Set(obs.map((o) => o.kind));
    expect(kinds.has('cone')).toBe(true);
    expect(kinds.has('barrier')).toBe(true);
    expect(kinds.has('patrol')).toBe(true);
    for (const o of obs) {
      expect(Number.isFinite(o.x)).toBe(true);
      expect(Number.isFinite(o.z)).toBe(true);
      expect(o.radius).toBeGreaterThan(0);
    }
  });

  it('assigns the right radius per kind', () => {
    const obs = createObstacles(curve);
    for (const o of obs) {
      if (o.kind === 'cone') expect(o.radius).toBe(CONE_RADIUS);
      if (o.kind === 'barrier') expect(o.radius).toBe(BARRIER_RADIUS);
      if (o.kind === 'patrol') expect(o.radius).toBe(PATROL_RADIUS);
    }
  });

  it('does not collide when far apart', () => {
    const car = { x: 0, z: 0, vx: 10, vz: 0 };
    const obs: Obstacle = {
      id: 0, kind: 'cone', x: 50, z: 50, radius: CONE_RADIUS,
      progress: 0, speed: 0, lateral: 0, knocked: false, knockTime: 0, vx: 0, vz: 0,
    };
    const res = resolveObstacleCollision(car, obs, CAR_RADIUS);
    expect(res.hit).toBe(false);
    expect(car.vx).toBe(10);
  });

  it('pushes the car out and damps velocity on collision', () => {
    const obs: Obstacle = {
      id: 0, kind: 'barrier', x: 0, z: 0, radius: BARRIER_RADIUS,
      progress: 0, speed: 0, lateral: 0, knocked: false, knockTime: 0, vx: 0, vz: 0,
    };
    // Car overlapping the barrier (approaching from +x, moving toward it).
    const car = { x: CAR_RADIUS + BARRIER_RADIUS - 0.1, z: 0, vx: -12, vz: 0 };
    const res = resolveObstacleCollision(car, obs, CAR_RADIUS);
    expect(res.hit).toBe(true);
    expect(res.impulse).toBeGreaterThan(0);
    // Car is now outside the obstacle.
    const d = Math.hypot(car.x - obs.x, car.z - obs.z);
    expect(d).toBeGreaterThanOrEqual(CAR_RADIUS + BARRIER_RADIUS - 1e-6);
    // Velocity reflected: now moving away (+x).
    expect(car.vx).toBeGreaterThan(0);
    // Energy lost (restitution < 1).
    expect(Math.abs(car.vx)).toBeLessThan(12);
  });

  it('knocks over cones on a strong hit', () => {
    const obs: Obstacle = {
      id: 0, kind: 'cone', x: 0, z: 0, radius: CONE_RADIUS,
      progress: 0, speed: 0, lateral: 0, knocked: false, knockTime: 0, vx: 0, vz: 0,
    };
    expect(applyHitEffect(obs, 5, 1, 0)).toBe(true);
    expect(obs.knocked).toBe(true);
    expect(obs.vx).toBeGreaterThan(0);
    // A second hit does not re-trigger.
    expect(applyHitEffect(obs, 5, 1, 0)).toBe(false);
  });

  it('does not knock cones on a gentle touch', () => {
    const obs: Obstacle = {
      id: 0, kind: 'cone', x: 0, z: 0, radius: CONE_RADIUS,
      progress: 0, speed: 0, lateral: 0, knocked: false, knockTime: 0, vx: 0, vz: 0,
    };
    expect(applyHitEffect(obs, 0.5, 1, 0)).toBe(false);
    expect(obs.knocked).toBe(false);
  });

  it('patrol vehicles advance along the track and loop', () => {
    const obs = createObstacles(curve);
    const patrol = obs.find((o) => o.kind === 'patrol')!;
    const p0 = patrol.progress;
    const x0 = patrol.x;
    updateObstacles(obs, curve, 1);
    expect(patrol.progress).toBeCloseTo((p0 + PATROL_SPEED) % curve.length, 5);
    expect(Math.hypot(patrol.x - x0, patrol.z - x0)).toBeGreaterThan(1);
    // Loop: a patrol near the end wraps to the start.
    const nearEnd = obs.find((o) => o.kind === 'patrol')!;
    nearEnd.progress = curve.length - 10;
    updateObstacles(obs, curve, 1);
    const expectedProgress = (curve.length - 10 + PATROL_SPEED) % curve.length;
    expect(nearEnd.progress).toBeCloseTo(expectedProgress, 5);
    const expected = curve.pointAt(expectedProgress);
    const en = curve.normalAt(expectedProgress);
    expect(Math.hypot(nearEnd.x - (expected.x + en.x * nearEnd.lateral), nearEnd.z - (expected.z + en.z * nearEnd.lateral))).toBeLessThan(0.01);
  });

  it('knocked cones slide and slow down', () => {
    const obs: Obstacle = {
      id: 0, kind: 'cone', x: 0, z: 0, radius: CONE_RADIUS,
      progress: 0, speed: 0, lateral: 0, knocked: true, knockTime: 0, vx: 6, vz: 0,
    };
    updateObstacles([obs], curve, 1);
    expect(obs.x).toBeGreaterThan(0);
    expect(obs.vx).toBeLessThan(6);
    expect(obs.knockTime).toBeCloseTo(1, 5);
  });
});
