import { describe, it, expect } from 'vitest'
import { CarPhysics } from '../src/car'
import { CAR } from '../src/config'

const noInput = { throttle: 0, brake: 0, steer: 0 }

describe('CarPhysics', () => {
  it('accelerates up to the speed limit', () => {
    const car = new CarPhysics()
    for (let i = 0; i < 600; i++) {
      car.update(1 / 60, { throttle: 1, brake: 0, steer: 0 })
    }
    expect(car.speed).toBeLessThanOrEqual(CAR.maxSpeed)
    expect(car.speed).toBeGreaterThan(CAR.maxSpeed - 1)
  })

  it('coasts to a stop without input', () => {
    const car = new CarPhysics()
    car.speed = 20
    for (let i = 0; i < 900; i++) {
      car.update(1 / 60, noInput)
    }
    expect(Math.abs(car.speed)).toBeLessThan(0.5)
  })

  it('brakes and then reverses, limited by maxReverse', () => {
    const car = new CarPhysics()
    for (let i = 0; i < 600; i++) {
      car.update(1 / 60, { throttle: 0, brake: 1, steer: 0 })
    }
    expect(car.speed).toBeLessThan(0)
    expect(car.speed).toBeGreaterThanOrEqual(CAR.maxReverse - 0.01)
  })

  it('steering changes heading only while moving', () => {
    const car = new CarPhysics()
    car.update(1 / 60, { throttle: 0, brake: 0, steer: 1 })
    expect(car.heading).toBe(0)
    car.speed = 20
    const h0 = car.heading
    car.update(1 / 60, { throttle: 0, brake: 0, steer: 1 })
    expect(car.heading).toBeGreaterThan(h0)
  })

  it('steering is inverted when reversing', () => {
    const car = new CarPhysics()
    car.speed = -5
    const h0 = car.heading
    car.update(1 / 60, { throttle: 0, brake: 0, steer: 1 })
    expect(car.heading).toBeLessThan(h0)
  })

  it('moves along its heading (heading 0 is -Z)', () => {
    const car = new CarPhysics()
    car.speed = 10
    car.update(1 / 60, noInput)
    expect(car.z).toBeLessThan(0)
    expect(Math.abs(car.x)).toBeLessThan(1e-6)
  })

  it('is frame-rate independent over the same elapsed time', () => {
    const a = new CarPhysics()
    const b = new CarPhysics()
    for (let i = 0; i < 120; i++) a.update(1 / 60, { throttle: 1, brake: 0, steer: 0 })
    for (let i = 0; i < 60; i++) b.update(1 / 30, { throttle: 1, brake: 0, steer: 0 })
    expect(a.speed).toBeCloseTo(b.speed, 0)
  })
})
