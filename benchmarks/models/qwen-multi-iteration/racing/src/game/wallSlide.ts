/**
 * Pure arcade response for barrier collisions: instead of stopping the car,
 * it slides along the wall while slowing down. Near-head-on hits are
 * deflected into a slide so momentum is never fully killed (the car never
 * stops dead against the barrier). Side-effect free apart from mutating
 * `state`; unit-testable in Node.
 */

import { CarState, forwardVector } from './carPhysics';
import { TrackCurve } from './trackMath';
import { CAR_LATERAL_LIMIT } from './trackLayout';

export interface Vec2Like {
  x: number;
  z: number;
}

export interface WallSlideParams {
  /** Fraction of impact speed bounced back off the wall (0 = fully absorbed). */
  restitution: number;
  /** Extra drag (1/s) applied while in contact with the barrier. */
  scrapeDrag: number;
  /** Heading blend rate toward the slide direction (1/s). */
  alignRate: number;
  /** Minimum impact speed (u/s) that triggers a deflection kick. */
  deflectMinImpact: number;
  /** Fraction of impact speed converted into slide by the kick. */
  deflectFraction: number;
  /** Cap on the slide speed injected by the kick (u/s). */
  deflectMaxSlide: number;
}

export const DEFAULT_WALL_SLIDE_PARAMS: WallSlideParams = {
  // No bounce: the normal velocity is fully absorbed so the car sticks to
  // the barrier and slides along it (a bounce would push it back into the
  // shoulder band where off-road drag stalls it again).
  restitution: 0,
  scrapeDrag: 0.9,
  alignRate: 10,
  deflectMinImpact: 6,
  deflectFraction: 0.45,
  deflectMaxSlide: 20,
};

export interface WallSlideResult {
  /** Speed (u/s) at which the car hit the wall this frame (0 = no impact). */
  impactSpeed: number;
  /** True when a deflection kick was applied. */
  deflected: boolean;
}

/**
 * Resolve contact with a barrier whose outward unit normal is `nrm`
 * (pointing away from the track centre on that side) and whose travel
 * direction along the centerline is `tangent`. The car's position must
 * already be clamped to the wall. Mutates and returns `state`; also returns
 * impact info for FX (sparks / sound / shake).
 *
 * `steer` (-1..1, current steering input) disables the heading alignment
 * while the driver is actively steering: otherwise the nose would stay glued
 * to the wall tangent and the car could never steer back onto the track.
 */
export function applyWallSlide(
  state: CarState,
  nrm: Vec2Like,
  tangent: Vec2Like,
  dt: number,
  params: WallSlideParams = DEFAULT_WALL_SLIDE_PARAMS,
  steer = 0,
): WallSlideResult {
  const p = params;

  // --- Impact response: kill the inward normal velocity (small bounce) ---
  let impactSpeed = 0;
  const vOut = state.vx * nrm.x + state.vz * nrm.z;
  if (vOut > 0) {
    impactSpeed = vOut;
    const remove = vOut * (1 + p.restitution);
    state.vx -= nrm.x * remove;
    state.vz -= nrm.z * remove;
  }

  // --- Deflection kick: a near-head-on hit would otherwise kill all momentum.
  // Convert part of the impact into a slide along the wall so the car keeps
  // gliding instead of stopping dead. Only when the car has little tangential
  // speed already (a glancing hit is already sliding). ---
  let deflected = false;
  if (impactSpeed >= p.deflectMinImpact && dt > 0) {
    const vDotN = state.vx * nrm.x + state.vz * nrm.z;
    const vtX = state.vx - nrm.x * vDotN;
    const vtZ = state.vz - nrm.z * vDotN;
    if (Math.hypot(vtX, vtZ) < 4) {
      // Slide direction: prefer the way the nose points along the wall, fall
      // back to the track travel direction for a perfectly head-on hit.
      const t1x = -nrm.z;
      const t1z = nrm.x;
      let dirSign = 0;
      const f = forwardVector(state.heading);
      const sHead = f.x * t1x + f.z * t1z;
      if (Math.abs(sHead) > 0.25) {
        dirSign = Math.sign(sHead);
      } else {
        const sTan = tangent.x * t1x + tangent.z * t1z;
        dirSign = Math.abs(sTan) > 0.25 ? Math.sign(sTan) : 1;
      }
      const kick = Math.min(impactSpeed * p.deflectFraction, p.deflectMaxSlide);
      state.vx += t1x * dirSign * kick;
      state.vz += t1z * dirSign * kick;
      // Snap the nose to the new slide direction: otherwise lateral grip in
      // stepCar would shred the injected momentum (it is "sideways" relative
      // to the old heading) before the gradual alignment could catch up.
      if (Math.hypot(state.vx, state.vz) > 0.5) {
        state.heading = Math.atan2(state.vx, state.vz);
      }
      deflected = true;
    }
  }

  if (dt <= 0) return { impactSpeed, deflected };

  // --- Scrape friction: slow the slide down without stalling it ---
  const damp = Math.exp(-p.scrapeDrag * dt);
  state.vx *= damp;
  state.vz *= damp;

  // --- Align heading with the actual slide direction (scraping look) ---
  const vDotN2 = state.vx * nrm.x + state.vz * nrm.z;
  let tx = state.vx - nrm.x * vDotN2;
  let tz = state.vz - nrm.z * vDotN2;
  if (Math.hypot(tx, tz) < 0.5) {
    // Nearly stopped: fall back to projecting the heading onto the wall plane.
    const f = forwardVector(state.heading);
    const fDotN = f.x * nrm.x + f.z * nrm.z;
    tx = f.x - nrm.x * fDotN;
    tz = f.z - nrm.z * fDotN;
  }
  const tLen = Math.hypot(tx, tz);
  if (tLen > 1e-6) {
    // Fade the alignment out while steering so the driver can peel off the
    // wall; full scrape look when coasting.
    const alignScale = 1 - Math.min(1, Math.abs(steer));
    const target = Math.atan2(tx / tLen, tz / tLen);
    let diff = target - state.heading;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    state.heading += diff * Math.min(1, p.alignRate * alignScale * dt);
  }

  return { impactSpeed, deflected };
}

export interface BarrierContactResult {
  /** True when the car was in contact with a barrier this frame. */
  clamped: boolean;
  /** Impact speed (u/s) for FX; 0 when not clamped or no inward velocity. */
  impactSpeed: number;
  /** Outward unit normal of the contacted barrier side (null if not clamped). */
  wallNormal: Vec2Like | null;
  /** Point on the physics barrier line where contact occurs (null if not clamped). */
  contactPoint: Vec2Like | null;
}

/**
 * The car counts as touching the barrier when it is within this distance of
 * the barrier line (not only when crossing it): once projected onto the line
 * a sliding car stays exactly on it, so contact must persist while it hugs
 * the wall — that is what sustains scrape drag and spark emission.
 */
export const BARRIER_CONTACT_EPSILON = 0.15;

/**
 * Resolve barrier contact for a car on `track`, using continuous (sub-sample)
 * projection of its position onto the centerline.
 *
 * When the car crosses the barrier line it is pulled back along the local
 * normal by exactly the excess — tangential progress is never erased. (The
 * old approach snapped positions to discrete track samples, which freezes a
 * slowly sliding car in place: per-frame movement below half a sample
 * spacing gets cancelled every frame.)
 *
 * While in contact (within BARRIER_CONTACT_EPSILON of the line) the wall
 * slide response applies: scrape drag slows the slide without stalling it,
 * and heading aligns with the slide direction.
 *
 * Mutates `state` and returns contact info for FX.
 */
export function resolveBarrierContact(
  track: TrackCurve,
  state: CarState,
  hintIndex: number,
  dt: number,
  steer = 0,
  params: WallSlideParams = DEFAULT_WALL_SLIDE_PARAMS,
): BarrierContactResult {
  const np = track.nearestPoint(state.x, state.z, hintIndex);
  const absOff = Math.abs(np.offset);
  if (absOff < CAR_LATERAL_LIMIT - BARRIER_CONTACT_EPSILON) {
    return { clamped: false, impactSpeed: 0, wallNormal: null, contactPoint: null };
  }

  const side = Math.sign(np.offset);
  const wn: Vec2Like = { x: np.normal.x * side, z: np.normal.z * side };
  // Continuous projection back onto the barrier line (only when crossed).
  const excess = absOff - CAR_LATERAL_LIMIT;
  if (excess > 0) {
    state.x -= wn.x * excess;
    state.z -= wn.z * excess;
  }

  const res = applyWallSlide(state, wn, np.tangent, dt, params, steer);
  return {
    clamped: true,
    impactSpeed: res.impactSpeed,
    wallNormal: wn,
    contactPoint: { x: state.x, z: state.z },
  };
}
