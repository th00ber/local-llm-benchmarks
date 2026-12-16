import * as THREE from 'three'

export class ChaseCamera {
  private targetPos = new THREE.Vector3()
  private lookPos = new THREE.Vector3()
  private forward = new THREE.Vector3()

  constructor(
    private camera: THREE.PerspectiveCamera,
    private followSpeed = 4.5,
  ) {}

  snap(x: number, z: number, heading: number): void {
    this.forward.set(Math.sin(heading), 0, -Math.cos(heading))
    this.camera.position.set(
      x - this.forward.x * 8,
      4.5,
      z - this.forward.z * 8,
    )
    this.camera.lookAt(
      x + this.forward.x * 6,
      1.2,
      z + this.forward.z * 6,
    )
  }

  update(x: number, z: number, heading: number, dt: number): void {
    this.forward.set(Math.sin(heading), 0, -Math.cos(heading))
    this.targetPos.set(x - this.forward.x * 8, 4.5, z - this.forward.z * 8)
    const alpha = 1 - Math.exp(-this.followSpeed * dt)
    this.camera.position.lerp(this.targetPos, alpha)
    this.lookPos.set(x + this.forward.x * 6, 1.2, z + this.forward.z * 6)
    this.camera.lookAt(this.lookPos)
  }
}
