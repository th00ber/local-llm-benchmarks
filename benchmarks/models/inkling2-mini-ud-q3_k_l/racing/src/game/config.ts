/** Tuning constants for the game — single source of truth. */

export const GAME_CONFIG = {
  title: 'NEON CIRCUIT',
  subtitle: '3D ARCADE RACING',

  totalLaps: 3,

  track: {
    halfWidth: 7.0,
    /** sample every ~1.7 units */
    samples: 420,
    /** checkpoint gate parameter values along the course (0..1, in lap order) */
    gateT: [0.17, 0.38, 0.60, 0.82],
    gateRadius: 8.5,
  },

  car: {
    maxSpeed: 46,
    accel: 27,
    reverseAccel: 13,
    brakeDecel: 42,
    maxReverseSpeed: 14,
    drag: 0.55,
    rollingResistance: 2.2,
    baseTurnRate: 2.9,
    speedSteerPenalty: 0.62,
    radius: 1.35,
    spawnOffsetZ: 4.5, // units behind the finish line
  },

  camera: {
    distance: 11.5,
    height: 5.4,
    lookAhead: 9.5,
    lookHeight: 2.0,
    fov: 62,
    speedFovBoost: 12,
  },

  hud: {
    maxToastQueue: 4,
    toastMs: 1700,
    boundaryHitCooldownMs: 1200,
  },

  speedMultiplier: 4.4, // arcade speedo multiplier (units/s -> km/h)
  oilSlickRadius: 3.4,
  oilSlickSlipMs: 1100,
} as const;

export type GameConfig = typeof GAME_CONFIG;
