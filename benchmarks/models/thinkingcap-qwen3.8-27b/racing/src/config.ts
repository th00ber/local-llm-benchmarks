export const TRACK_CONTROL_POINTS: [number, number][] = [
  [0, -100],
  [70, -80],
  [100, -20],
  [80, 40],
  [40, 60],
  [60, 100],
  [0, 120],
  [-70, 100],
  [-100, 40],
  [-80, -30],
  [-40, -70],
  [-20, -95],
]

export const TRACK = {
  halfWidth: 8,
  sampleCount: 600,
  checkpointCount: 5,
}

export const CAR = {
  radius: 1.4,
  maxSpeed: 42,
  maxReverse: -12,
  accel: 30,
  brakeDecel: 50,
  reverseAccel: 18,
  dragLinear: 0.25,
  dragQuadratic: 0.008,
  steerRate: 2.4,
  steerSpeedRef: 9,
}

export const RACE = {
  totalLaps: 3,
}
