import { describe, it, expect } from 'vitest'
import { Track } from '../src/track'
import { CarPhysics } from '../src/car'
import { RaceState } from '../src/race'
import { CAR, RACE, TRACK, TRACK_CONTROL_POINTS } from '../src/config'

function angleDiff(a: number, b: number): number {
  let d = a - b
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  return d
}

describe('full race simulation', () => {
  it('completes 3 laps by driving the car around the track', () => {
    const track = new Track(
      TRACK_CONTROL_POINTS,
      TRACK.halfWidth,
      TRACK.sampleCount,
      TRACK.checkpointCount,
    )
    const car = new CarPhysics()
    const s0 = track.samples[0]
    car.reset(s0.pos.x, s0.pos.z, Math.atan2(s0.tangent.x, -s0.tangent.z))
    const race = new RaceState(
      RACE.totalLaps,
      track.checkpointIndices.length,
      (i) => track.gateAt(i),
    )
    let prevIdx = 0
    const dt = 1 / 60
    let time = 0
    let steps = 60 * 180
    while (!race.completed && steps-- > 0) {
      const idx = track.nearestIndex(car.x, car.z, prevIdx)
      const look = track.samples[(idx + 12) % track.length]
      const targetHeading = Math.atan2(look.pos.x - car.x, -(look.pos.z - car.z))
      const dh = angleDiff(targetHeading, car.heading)
      const steer = Math.max(-1, Math.min(1, dh * 2))
      const lookFar = track.samples[(idx + 25) % track.length]
      const dhFar = angleDiff(
        Math.atan2(lookFar.pos.x - car.x, -(lookFar.pos.z - car.z)),
        car.heading,
      )
      const throttle = Math.abs(dhFar) > 0.9 ? 0 : 1
      car.update(dt, { throttle, brake: 0, steer })

      const off = track.lateralOffset(car.x, car.z, idx)
      const maxOff = track.halfWidth - CAR.radius
      if (Math.abs(off) > maxOff) {
        const s = track.samples[idx]
        const sign = Math.sign(off)
        car.x = s.pos.x + s.normal.x * maxOff * sign
        car.z = s.pos.z + s.normal.z * maxOff * sign
      }

      const newIdx = track.nearestIndex(car.x, car.z, prevIdx)
      race.update(prevIdx, newIdx, track.length)
      prevIdx = newIdx
      time += dt
    }
    expect(race.completed).toBe(true)
    expect(race.lap).toBe(RACE.totalLaps)
    expect(time).toBeLessThan(180)
  })
})
