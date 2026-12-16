import * as THREE from 'three';

/**
 * Smooth third-person chase camera with speed-based FOV and collision shake.
 */
export class ChaseCamera {
  private camera: THREE.PerspectiveCamera;
  private pos = new THREE.Vector3();
  private lookAt = new THREE.Vector3();
  private initialized = false;
  private fov = 62;
  private shake = 0;
  private tmp = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
  }

  addShake(amount: number): void {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  /**
   * @param carPos world position of the car
   * @param heading car heading (radians)
   * @param speed current speed magnitude
   * @param maxSpeed for FOV scaling
   */
  update(dt: number, carPos: THREE.Vector3, heading: number, speed: number, maxSpeed: number): void {
    const fwd = this.tmp.set(Math.sin(heading), 0, Math.cos(heading));

    const desired = new THREE.Vector3()
      .copy(carPos)
      .addScaledVector(fwd, -10.5)
      .add(new THREE.Vector3(0, 4.6, 0));

    if (!this.initialized) {
      this.pos.copy(desired);
      this.lookAt.copy(carPos).addScaledVector(fwd, 6);
      this.initialized = true;
    } else {
      const k = 1 - Math.exp(-4.2 * dt);
      this.pos.lerp(desired, k);
      const targetLook = new THREE.Vector3().copy(carPos).addScaledVector(fwd, 7).add(new THREE.Vector3(0, 1.1, 0));
      this.lookAt.lerp(targetLook, 1 - Math.exp(-6 * dt));
    }

    // Collision shake.
    if (this.shake > 0.002) {
      const s = this.shake;
      this.pos.x += (Math.random() - 0.5) * s * 0.5;
      this.pos.y += (Math.random() - 0.5) * s * 0.35;
      this.pos.z += (Math.random() - 0.5) * s * 0.5;
      this.shake *= Math.exp(-6 * dt);
    }

    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.lookAt);

    // Speed-based FOV.
    const targetFov = 62 + 16 * Math.min(1, speed / maxSpeed);
    this.fov += (targetFov - this.fov) * (1 - Math.exp(-3 * dt));
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
