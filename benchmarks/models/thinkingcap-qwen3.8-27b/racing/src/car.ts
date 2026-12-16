import { CAR } from './config'

export interface CarInput {
  throttle: number
  brake: number
  steer: number
}

export class CarPhysics {
  x = 0
  z = 0
  heading = 0
  speed = 0

  reset(x: number, z: number, heading: number): void {
    this.x = x
    this.z = z
    this.heading = heading
    this.speed = 0
  }

  update(dt: number, input: CarInput): void {
    if (input.throttle > 0) {
      this.speed += CAR.accel * input.throttle * dt
    }
    if (input.brake > 0) {
      if (this.speed > 0.5) {
        this.speed -= CAR.brakeDecel * input.brake * dt
      } else {
        this.speed -= CAR.reverseAccel * input.brake * dt
      }
    }
    this.speed -= CAR.dragLinear * this.speed * dt
    this.speed -= CAR.dragQuadratic * this.speed * Math.abs(this.speed) * dt
    this.speed = Math.max(CAR.maxReverse, Math.min(CAR.maxSpeed, this.speed))
    if (Math.abs(this.speed) < 0.01 && input.throttle === 0 && input.brake === 0) {
      this.speed = 0
    }

    const steerFactor = Math.min(1, Math.abs(this.speed) / CAR.steerSpeedRef)
    const dir = this.speed >= 0 ? 1 : -1
    this.heading += input.steer * CAR.steerRate * steerFactor * dir * dt

    const fx = Math.sin(this.heading)
    const fz = -Math.cos(this.heading)
    this.x += fx * this.speed * dt
    this.z += fz * this.speed * dt
  }
}
