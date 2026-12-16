import { describe, it, expect } from 'vitest'
import { Track } from '../src/track'
import { TRACK, TRACK_CONTROL_POINTS } from '../src/config'

const track = new Track(
  TRACK_CONTROL_POINTS,
  TRACK.halfWidth,
  TRACK.sampleCount,
  TRACK.checkpointCount,
)

describe('Track', () => {
  it('is a closed loop', () => {
    const a = track.samples[0].pos
    const b = track.samples[track.samples.length - 1].pos
    expect(a.distanceTo(b)).toBeLessThan(5)
  })

  it('has the expected number of samples', () => {
    expect(track.samples.length).toBe(TRACK.sampleCount)
  })

  it('has distinct, ordered checkpoint indices including 0', () => {
    const ci = track.checkpointIndices
    expect(ci.length).toBe(TRACK.checkpointCount)
    expect(ci[0]).toBe(0)
    expect(new Set(ci).size).toBe(ci.length)
    for (let i = 1; i < ci.length; i++) {
      expect(ci[i]).toBeGreaterThan(ci[i - 1])
    }
  })

  it('maps checkpoint indices to gate numbers', () => {
    for (let k = 0; k < track.checkpointIndices.length; k++) {
      expect(track.gateAt(track.checkpointIndices[k])).toBe(k)
    }
    expect(track.gateAt(1)).toBe(-1)
  })

  it('has orthonormal tangent and normal at every sample', () => {
    for (const s of track.samples) {
      expect(s.tangent.length()).toBeCloseTo(1, 5)
      expect(s.normal.length()).toBeCloseTo(1, 5)
      expect(s.tangent.dot(s.normal)).toBeCloseTo(0, 5)
      expect(Math.abs(s.tangent.y)).toBeLessThan(1e-9)
    }
  })

  it('nearestIndex finds the centerline sample', () => {
    const s = track.samples[123]
    expect(track.nearestIndex(s.pos.x, s.pos.z, 123)).toBe(123)
  })

  it('nearestIndex works across the wraparound', () => {
    const s = track.samples[2]
    expect(track.nearestIndex(s.pos.x, s.pos.z, track.samples.length - 2)).toBe(2)
  })

  it('lateralOffset is ~0 on the centerline and ~halfWidth at the edge', () => {
    const s = track.samples[50]
    expect(Math.abs(track.lateralOffset(s.pos.x, s.pos.z, 50))).toBeLessThan(1e-6)
    const ex = s.pos.x + s.normal.x * track.halfWidth
    const ez = s.pos.z + s.normal.z * track.halfWidth
    expect(track.lateralOffset(ex, ez, 50)).toBeCloseTo(track.halfWidth, 3)
  })

  it('is large enough for meaningful driving', () => {
    let len = 0
    for (let i = 1; i < track.samples.length; i++) {
      len += track.samples[i - 1].pos.distanceTo(track.samples[i].pos)
    }
    len += track.samples[track.samples.length - 1].pos.distanceTo(track.samples[0].pos)
    expect(len).toBeGreaterThan(500)
  })
})
