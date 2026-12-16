import { describe, expect, test } from "vitest";
import { createCenterline, nearestPoint } from "../src/game/trackGeometry";
import { createCarState, stepCar, DEFAULT_PHYSICS, type CarState } from "../src/game/physics";
import { createRace, startRace, updateRace } from "../src/game/race";
import { ROAD_HALF, WALL_OFFSET } from "../src/game/trackView";

/**
 * Integration test: a simple autopilot (steer toward a look-ahead point on
 * the centerline) drives the car around the real track geometry using the
 * real physics, and must complete laps counted by the real race logic.
 */
function autopilotStep(car: CarState, cl: ReturnType<typeof createCenterline>, s: number) {
  const nearest = nearestPoint(cl, car.x, car.y);
  // look ~20 m ahead along the loop
  const lookIdx = Math.floor(((s + 0.016) % 1) * cl.n) % cl.n;
  const tp = cl.pts[lookIdx];
  const angleToTarget = Math.atan2(tp.y - car.y, tp.x - car.x);
  let diff = angleToTarget - car.heading;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  // lateral feedback: steer back toward the centerline when drifting
  const latEff = Math.max(-0.4, Math.min(0.4, -nearest.lateral * 0.04));
  const diffEff = diff + latEff;
  const turnMag = Math.abs(diff);
  const targetSpeed = turnMag > 0.15 ? 12 : 22; // slow for corners
  const input = {
    throttle: car.speed < targetSpeed,
    brake: car.speed > targetSpeed + 4,
    left: diffEff < -0.008,
    right: diffEff > 0.008,
  };
  const onRoad = Math.abs(nearest.lateral) < ROAD_HALF - 0.4;
  stepCar(car, input, 1 / 30, onRoad, DEFAULT_PHYSICS);
  // wall clamp, same rule as the game
  const post = nearestPoint(cl, car.x, car.y);
  const limit = WALL_OFFSET - 1.0;
  if (Math.abs(post.lateral) > limit) {
    const clamped = Math.max(-limit, Math.min(limit, post.lateral));
    const n = cl.normals[post.index];
    car.x = post.px + n.x * clamped;
    car.y = post.py + n.y * clamped;
    // penalty only for the velocity component pushing INTO the wall
    const nOut = post.lateral > 0 ? 1 : -1;
    const vn = (Math.cos(car.heading) * n.x + Math.sin(car.heading) * n.y) * nOut;
    if (vn > 2) car.speed *= 0.45; // hard impact
    else if (vn > 0.3) car.speed *= 0.85;
    if (car.speed < 4) car.speed = 4; // crawl away from wall
  }
  return post;
}

describe("integration: car driving the real track", () => {
  test("autopilot drives a full lap and the race counts it", () => {
    const cl = createCenterline(50);
    const startIdx = Math.floor(0.03 * cl.n);
    const sp = cl.pts[startIdx];
    const st = cl.tangents[startIdx];
    const car = createCarState(sp.x, sp.y, Math.atan2(st.y, st.x));
    const race = createRace(3);
    race.prevS = startIdx / cl.n;
    startRace(race);

    const dt = 1 / 30;
    let maxLateral = 0;
    const maxSteps = 30 * 420; // 420 simulated seconds
    for (let i = 0; i < maxSteps && !race.finished; i++) {
      const post = autopilotStep(car, cl, race.prevS);
      maxLateral = Math.max(maxLateral, Math.abs(post.lateral));
      updateRace(race, post.s, post.lateral, dt);
    }

    expect(race.started).toBe(true);
    expect(race.lapsDone).toBeGreaterThanOrEqual(1);
    expect(race.finished).toBe(true);
    expect(race.lapsDone).toBe(3);
    expect(Number.isFinite(car.x)).toBe(true);
    expect(maxLateral).toBeLessThanOrEqual(WALL_OFFSET);
    expect(race.finishedTime).toBeGreaterThan(0);
  });

  test("car never leaves the track corridor and physics stays finite", () => {
    const cl = createCenterline(50);
    const startIdx = Math.floor(0.03 * cl.n);
    const car = createCarState(cl.pts[startIdx].x, cl.pts[startIdx].y, Math.atan2(cl.tangents[startIdx].y, cl.tangents[startIdx].x));
    let s = startIdx / cl.n;
    for (let i = 0; i < 30 * 100; i++) {
      const post = autopilotStep(car, cl, s);
      s = post.s;
      expect(Math.abs(post.lateral)).toBeLessThanOrEqual(WALL_OFFSET);
      expect(Number.isFinite(car.x)).toBe(true);
      expect(Number.isFinite(car.y)).toBe(true);
      expect(car.speed).toBeGreaterThanOrEqual(-DEFAULT_PHYSICS.maxReverse);
      expect(car.speed).toBeLessThanOrEqual(DEFAULT_PHYSICS.maxSpeed);
    }
  });
});
