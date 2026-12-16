import * as THREE from 'three';

/**
 * A lightweight pooled spark particle system used for wall-scrape effects.
 * Particles are rendered as additive points; dead particles are parked far
 * below the scene so they never show.
 */
export class SparkSystem {
  private readonly count: number;
  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private cursor = 0;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.PointsMaterial;
  private readonly points: THREE.Points;
  /** Frame-rate independent emission accumulator (sparks). */
  private emitAccumulator = 0;
  /** Whether any spark is currently alive (drives visibility + uploads). */
  private active = false;

  constructor(count = 384) {
    this.count = count;
    this.positions = new Float32Array(count * 3);
    this.velocities = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.positions[i * 3 + 1] = -1000; // hidden
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.material = new THREE.PointsMaterial({
      color: 0xff8a2a,
      size: 0.3,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.visible = false; // nothing to draw until the first spark
  }

  /**
   * Queue sparks to be emitted over the next frames. `rate` is sparks per
   * second; the call is frame-rate independent (accumulate with dt).
   */
  addEmission(rate: number, dt: number): void {
    this.emitAccumulator += rate * dt;
  }

  /**
   * Emit the accumulated sparks at `pos` along `dir` (unit vector) with the
   * given base `speed`. Call once per frame after addEmission.
   */
  emit(pos: THREE.Vector3, dir: THREE.Vector3, speed: number): void {
    let n = Math.floor(this.emitAccumulator);
    this.emitAccumulator -= n;
    if (n > this.count) n = this.count;
    for (let k = 0; k < n; k++) this.spawn(pos, dir, speed);
    if (n > 0) {
      this.active = true;
      this.points.visible = true;
    }
  }

  /** Emit `count` sparks immediately (one-shot impact burst). */
  burst(pos: THREE.Vector3, dir: THREE.Vector3, count: number, speed: number): void {
    const n = Math.max(0, Math.min(count, this.count));
    for (let k = 0; k < n; k++) this.spawn(pos, dir, speed);
    if (n > 0) {
      this.active = true;
      this.points.visible = true;
    }
  }

  /** Spawn a single spark at `pos` along `dir` with base `speed`. */
  private spawn(pos: THREE.Vector3, dir: THREE.Vector3, speed: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    this.positions[i * 3] = pos.x;
    this.positions[i * 3 + 1] = pos.y;
    this.positions[i * 3 + 2] = pos.z;
    const spread = 0.5;
    const vx = dir.x + (Math.random() - 0.5) * spread;
    const vy = dir.y + (Math.random() - 0.5) * spread;
    const vz = dir.z + (Math.random() - 0.5) * spread;
    const s = speed * (0.55 + Math.random() * 0.6);
    this.velocities[i * 3] = vx * s;
    this.velocities[i * 3 + 1] = vy * s;
    this.velocities[i * 3 + 2] = vz * s;
    const l = 0.35 + Math.random() * 0.35;
    this.life[i] = l;
    this.maxLife[i] = l;
  }

  update(dt: number): void {
    if (!this.active) return; // no live sparks: skip work and rendering
    const gravity = -14;
    let anyAlive = false;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.positions[i * 3 + 1] = -1000;
        continue;
      }
      anyAlive = true;
      this.velocities[i * 3 + 1] += gravity * dt;
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
    }
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    if (!anyAlive) {
      this.active = false;
      this.points.visible = false;
    }
  }

  get object(): THREE.Points {
    return this.points;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
