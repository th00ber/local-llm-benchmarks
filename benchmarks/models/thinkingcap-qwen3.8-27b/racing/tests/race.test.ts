import { describe, it, expect } from 'vitest'
import { RaceState } from '../src/race'

const N = 100
const CP = 5
const gateAt = (i: number) => (i % 20 === 0 ? (i / 20) % 5 : -1)

describe('RaceState', () => {
  it('counts checkpoints in order and completes a lap at the finish line', () => {
    const s = new RaceState(3, CP, gateAt)
    expect(s.update(0, 20, N)).toEqual([{ type: 'checkpoint', index: 1 }])
    expect(s.update(20, 40, N)).toEqual([{ type: 'checkpoint', index: 2 }])
    expect(s.update(40, 60, N)).toEqual([{ type: 'checkpoint', index: 3 }])
    expect(s.update(60, 80, N)).toEqual([{ type: 'checkpoint', index: 4 }])
    expect(s.update(80, 99, N)).toEqual([])
    expect(s.update(99, 0, N)).toEqual([{ type: 'lap', lap: 2 }])
    expect(s.lap).toBe(2)
    expect(s.completed).toBe(false)
  })

  it('finishes after three laps and stops progression', () => {
    const s = new RaceState(3, CP, gateAt)
    for (let lap = 0; lap < 3; lap++) {
      s.update(0, 20, N)
      s.update(20, 40, N)
      s.update(40, 60, N)
      s.update(60, 80, N)
      const ev = s.update(80, 0, N)
      if (lap < 2) {
        expect(ev).toEqual([{ type: 'lap', lap: lap + 2 }])
      } else {
        expect(ev).toEqual([{ type: 'finished', totalLaps: 3 }])
      }
    }
    expect(s.completed).toBe(true)
    expect(s.lap).toBe(3)
    expect(s.update(0, 20, N)).toEqual([])
  })

  it('does not count backward crossings', () => {
    const s = new RaceState(3, CP, gateAt)
    s.update(0, 20, N)
    expect(s.update(20, 15, N)).toEqual([])
    expect(s.update(15, 10, N)).toEqual([])
    expect(s.lap).toBe(1)
  })

  it('does not count large jumps (teleports)', () => {
    const s = new RaceState(3, CP, gateAt)
    expect(s.update(0, 60, N)).toEqual([])
    expect(s.lap).toBe(1)
  })

  it('requires checkpoints in order before the finish counts', () => {
    const s = new RaceState(3, CP, gateAt)
    s.update(0, 20, N)
    s.update(20, 40, N)
    // drive backward across the finish line without passing gates 3 and 4
    expect(s.update(40, 0, N)).toEqual([])
    expect(s.lap).toBe(1)
    // continue forward properly (re-crossing gates 1 and 2 does not count)
    expect(s.update(0, 20, N)).toEqual([])
    expect(s.update(20, 40, N)).toEqual([])
    expect(s.update(40, 60, N)).toEqual([{ type: 'checkpoint', index: 3 }])
    expect(s.update(60, 80, N)).toEqual([{ type: 'checkpoint', index: 4 }])
    expect(s.update(80, 0, N)).toEqual([{ type: 'lap', lap: 2 }])
  })

  it('handles the start position without awarding a lap', () => {
    const s = new RaceState(3, CP, gateAt)
    expect(s.update(0, 5, N)).toEqual([])
    expect(s.lap).toBe(1)
  })
})
