import { describe, it, expect } from 'vitest';
import { createCarState, speedMagnitude, stepCar, DEFAULT_CAR_PARAMS, CarState } from '../game/carPhysics';
import { applyWallSlide, resolveBarrierContact, BARRIER_CONTACT_EPSILON, DEFAULT_WALL_SLIDE_PARAMS } from '../game/wallSlide';
import { createTrackCurve, CAR_LATERAL_LIMIT, SHOULDER_OFFSET } from '../game/trackLayout';

const dt = 1 / 60;
/** Wall at x > car with outward normal +x. */
const NRM = { x: 1, z: 0 };
/** Track travel direction along the wall (+z). */
const TAN = { x: 0, z: 1 };

/** Car approaching the wall at `angleDeg` to the wall plane (90 = head-on). */
function carAimingAtWall(angleDeg: number, speed: number): CarState {
  const a = (angleDeg * Math.PI) / 180;
  const dx = Math.sin(a); // toward the wall (+x)
  const dz = Math.cos(a); // along the wall
  const car = createCarState(-2, 0, Math.atan2(dx, dz));
  car.vx = dx * speed;
  car.vz = dz * speed;
  return car;
}

describe('wallSlide', () => {
  it('removes inward velocity without a bounce (car sticks to the wall)', () => {
    const car = carAimingAtWall(90, 28);
    applyWallSlide(car, NRM, TAN, dt);
    // Normal component fully absorbed: no penetration and no rebound.
    expect(Math.abs(car.vx)).toBeLessThan(1);
  });

  it('glancing hit keeps most of the tangential speed (car slides)', () => {
    const car = carAimingAtWall(35, 28);
    applyWallSlide(car, NRM, TAN, dt);
    expect(Math.abs(car.vz)).toBeGreaterThan(18); // ~23 expected
    expect(speedMagnitude(car)).toBeGreaterThan(20);
  });

  it('head-on hit deflects into a slide instead of stopping dead', () => {
    const car = carAimingAtWall(90, 28);
    const res = applyWallSlide(car, NRM, TAN, dt);
    expect(res.deflected).toBe(true);
    // Kick ≈ min(28 * 0.45, 20) ≈ 12.6 u/s along the wall (+ small bounce).
    expect(speedMagnitude(car)).toBeGreaterThan(9);
  });

  it('deflection follows the track travel direction for a perfect head-on hit', () => {
    const car = createCarState(-2, 0, Math.PI / 2); // heading straight into +x wall
    car.vx = 28;
    applyWallSlide(car, NRM, TAN, dt);
    expect(car.vz).toBeGreaterThan(9); // slides along +z (travel direction)
  });

  it('gentle contact does not trigger a deflection kick', () => {
    const car = carAimingAtWall(90, 3);
    const res = applyWallSlide(car, NRM, TAN, dt);
    expect(res.deflected).toBe(false);
    expect(speedMagnitude(car)).toBeLessThan(2.5);
  });

  it('does not register an impact for a car moving away from the wall', () => {
    const car = createCarState(-2, 0, Math.PI); // heading -x (away)
    car.vx = -10;
    car.vz = 3;
    const res = applyWallSlide(car, NRM, TAN, dt);
    expect(res.impactSpeed).toBe(0);
    expect(res.deflected).toBe(false);
    // Only scrape drag is applied to the velocity.
    expect(car.vx).toBeCloseTo(-10 * Math.exp(-DEFAULT_WALL_SLIDE_PARAMS.scrapeDrag * dt), 5);
  });

  it('slide decays over time but lasts well beyond one second', () => {
    const car = carAimingAtWall(90, 28); // head-on → deflected slide ≈ 13 u/s
    applyWallSlide(car, NRM, TAN, dt);
    for (let i = 0; i < 60; i++) applyWallSlide(car, NRM, TAN, dt); // 1 s of scraping
    expect(speedMagnitude(car)).toBeGreaterThan(4);
    for (let i = 0; i < 120; i++) applyWallSlide(car, NRM, TAN, dt); // +2 s
    expect(speedMagnitude(car)).toBeLessThan(3); // eventually slows to a stop
  });

  it('does not force-align the heading while steering (peel-off possible)', () => {
    // Nose pointing partly into the wall, sliding along +z.
    const car = createCarState(-2, 0, Math.PI / 3);
    car.vz = 12;
    applyWallSlide(car, NRM, TAN, dt, undefined, -1); // full steer away from wall
    expect(car.heading).toBeCloseTo(Math.PI / 3, 5); // untouched: stepCar's steering is free to rotate it

    const car2 = createCarState(-2, 0, Math.PI / 3);
    car2.vz = 12;
    applyWallSlide(car2, NRM, TAN, dt); // coasting → aligns toward the slide direction (+z)
    expect(Math.abs(car2.heading)).toBeLessThan(Math.PI / 3);
  });

  it('aligns the heading toward the slide direction', () => {
    const car = createCarState(-2, 0, Math.PI / 2); // nose into the wall
    car.vx = 14;
    applyWallSlide(car, NRM, TAN, dt);
    for (let i = 0; i < 30; i++) applyWallSlide(car, NRM, TAN, dt); // 0.5 s
    // Heading should have rotated away from the wall normal (+x) toward +z.
    const f = { x: Math.sin(car.heading), z: Math.cos(car.heading) };
    expect(f.x).toBeLessThan(0.35);
    expect(Math.abs(f.z)).toBeGreaterThan(0.9);
  });
});

// ---------- resolveBarrierContact (continuous projection on the real track) ----------

const track = createTrackCurve();

/** Index of a straight section (low cumulative heading change). */
function straightestIndex(): number {
  const n = track.sampleCount;
  let bestIdx = 0;
  let bestScore = Infinity;
  for (let i = 20; i < n - 20; i += 4) {
    let score = 0;
    for (let k = i - 15; k < i + 15; k++) {
      const a = track.tangents[k];
      const b = track.tangents[(k + 1) % n];
      score += Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z));
    }
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/** Place the car on the barrier line of a straight section, moving along it. */
function carOnBarrier(speed: number): { state: CarState; hint: number } {
  const idx0 = straightestIndex();
  const p = track.samples[idx0];
  const nrm = track.normals[idx0];
  const tan = track.tangents[idx0];
  const state = createCarState(
    p.x + nrm.x * CAR_LATERAL_LIMIT,
    p.z + nrm.z * CAR_LATERAL_LIMIT,
    Math.atan2(tan.x, tan.z),
  );
  state.vx = tan.x * speed;
  state.vz = tan.z * speed;
  return { state, hint: idx0 };
}

/** Run the game-loop sequence (offset check → physics → barrier contact). */
function runFrames(state: CarState, hint: number, frames: number, throttle: number): number {
  const s0 = track.nearestPoint(state.x, state.z, hint).s;
  let h = hint;
  for (let i = 0; i < frames; i++) {
    const np = track.nearestPoint(state.x, state.z, h);
    h = np.index;
    stepCar(state, { throttle, brake: 0, steer: 0 }, dt, DEFAULT_CAR_PARAMS, false);
    resolveBarrierContact(track, state, h, dt);
  }
  const s1 = track.nearestPoint(state.x, state.z, h).s;
  let ds = Math.abs(s1 - s0);
  if (ds > track.length / 2) ds = track.length - ds;
  return ds;
}

describe('resolveBarrierContact', () => {
  it('a car sliding slowly along a barrier keeps moving (regression: no freeze)', () => {
    // Regression test for the discrete-snap bug: with per-frame movement
    // below half a sample spacing, snapping to samples cancelled all forward
    // progress and the car froze against the wall while speed stayed > 0.
    const { state, hint } = carOnBarrier(4);
    const ds = runFrames(state, hint, 300, 1); // 5 s with throttle
    expect(ds).toBeGreaterThan(40); // old code: ~6 units
    expect(speedMagnitude(state)).toBeGreaterThan(10);
  });

  it('a car sliding without throttle slows down but does not stop dead', () => {
    const { state, hint } = carOnBarrier(12);
    const ds = runFrames(state, hint, 300, 0); // 5 s coasting
    expect(ds).toBeGreaterThan(4); // it slides for a while
    expect(speedMagnitude(state)).toBeLessThan(6); // ...while slowing down
  });

  it('sustained contact applies scrape drag and reports no repeated impact', () => {
    const { state, hint } = carOnBarrier(15);
    let h = hint;
    for (let i = 0; i < 60; i++) {
      // Let the slide settle onto the barrier line.
      resolveBarrierContact(track, state, h, dt);
      h = track.nearestPoint(state.x, state.z, h).index;
    }
    const res = resolveBarrierContact(track, state, h, dt);
    expect(res.clamped).toBe(true); // still in contact while hugging the wall
    expect(res.impactSpeed).toBe(0); // no repeated impact FX
  });

  it('a car away from the barrier is not clamped', () => {
    const { state, hint } = carOnBarrier(15);
    // Pull the car back toward the centerline.
    const np = track.nearestPoint(state.x, state.z, hint);
    state.x -= np.normal.x * 3;
    state.z -= np.normal.z * 3;
    const res = resolveBarrierContact(track, state, hint, dt);
    expect(res.clamped).toBe(false);
  });

  it('a car driving wide near the barrier keeps full speed (no pre-contact slowdown)', () => {
    // Regression: the old shoulder band (offset 5.5..6.4) applied off-road
    // drag and a 16 u/s cap before the car ever touched the wall. Speed must
    // now only change on wall contact / scrape.
    const idx0 = straightestIndex();
    const p = track.samples[idx0];
    const nrm = track.normals[idx0];
    const tan = track.tangents[idx0];
    const state = createCarState(
      p.x + nrm.x * 6.0,
      p.z + nrm.z * 6.0,
      Math.atan2(tan.x, tan.z),
    );
    state.vx = tan.x * 25;
    state.vz = tan.z * 25;
    let h = idx0;
    let clampedOnce = false;
    for (let i = 0; i < 60; i++) {
      // 1 s at full throttle, hugging the wall but not touching it.
      // offTrack computed exactly like game.ts frame():
      const np = track.nearestPoint(state.x, state.z, h);
      stepCar(state, { throttle: 1, brake: 0, steer: 0 }, dt, DEFAULT_CAR_PARAMS, Math.abs(np.offset) > SHOULDER_OFFSET);
      const res = resolveBarrierContact(track, state, h, dt);
      if (res.clamped) clampedOnce = true;
      h = np.index;
    }
    expect(clampedOnce).toBe(false); // never touched the barrier
    expect(speedMagnitude(state)).toBeGreaterThan(20); // no pre-contact drag
  });

  it('contact band starts just inside the barrier line', () => {
    const { state, hint } = carOnBarrier(15);
    // Move slightly away from the wall: still in contact (within epsilon).
    const np = track.nearestPoint(state.x, state.z, hint);
    state.x -= np.normal.x * BARRIER_CONTACT_EPSILON * 0.5;
    state.z -= np.normal.z * BARRIER_CONTACT_EPSILON * 0.5;
    expect(resolveBarrierContact(track, state, hint, dt).clamped).toBe(true);
    // Move clearly away: no contact.
    const np2 = track.nearestPoint(state.x, state.z, hint);
    state.x -= np2.normal.x * BARRIER_CONTACT_EPSILON * 3;
    state.z -= np2.normal.z * BARRIER_CONTACT_EPSILON * 3;
    expect(resolveBarrierContact(track, state, hint, dt).clamped).toBe(false);
  });
});
