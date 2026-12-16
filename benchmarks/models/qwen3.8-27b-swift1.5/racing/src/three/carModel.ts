import * as THREE from 'three';

/**
 * A stylized futuristic sports car built from primitives.
 * The model faces local +Z (front of the car).
 */
export class CarModel {
  readonly root = new THREE.Group();

  private wheelGroups: THREE.Object3D[] = [];
  private frontWheelGroups: THREE.Object3D[] = [];
  private glowMat: THREE.MeshBasicMaterial;

  constructor() {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x18243e, roughness: 0.32, metalness: 0.75 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0b111f, roughness: 0.6, metalness: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x9beaff,
      roughness: 0.12,
      metalness: 0.6,
      transparent: true,
      opacity: 0.55,
    });
    const neonCyan = new THREE.MeshBasicMaterial({ color: 0x35e6ff, toneMapped: false });

    // Chassis + lower skirt
    const body = this.part(new THREE.BoxGeometry(1.85, 0.52, 4.3), bodyMat);
    body.position.set(0, 0.62, 0);
    const skirt = this.part(new THREE.BoxGeometry(1.95, 0.26, 4.0), darkMat);
    skirt.position.set(0, 0.3, 0);

    // Cabin (slightly behind center) + hood block
    const cabin = this.part(new THREE.BoxGeometry(1.5, 0.44, 1.9), glassMat);
    cabin.position.set(0, 1.02, -0.35);
    const hood = this.part(new THREE.BoxGeometry(1.6, 0.18, 1.5), bodyMat);
    hood.position.set(0, 0.94, 1.3);

    // Front splitter + rear spoiler
    const splitter = this.part(new THREE.BoxGeometry(1.9, 0.16, 0.5), darkMat);
    splitter.position.set(0, 0.42, 2.12);
    const wing = this.part(new THREE.BoxGeometry(1.95, 0.1, 0.55), bodyMat);
    wing.position.set(0, 1.22, -1.98);
    for (const sx of [-0.7, 0.7]) {
      const strut = this.part(new THREE.BoxGeometry(0.12, 0.34, 0.12), darkMat);
      strut.position.set(sx, 1.05, -1.98);
    }

    // Neon side strips + underglow
    for (const sx of [-0.97, 0.97]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 3.4), neonCyan);
      strip.position.set(sx, 0.58, 0);
      this.root.add(strip);
    }
    this.glowMat = new THREE.MeshBasicMaterial({
      color: 0x1fd7ff,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const underglow = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 5.2), this.glowMat);
    underglow.rotation.x = -Math.PI / 2;
    underglow.position.y = 0.04;
    this.root.add(underglow);

    // Headlights + taillight bar
    for (const sx of [-0.58, 0.58]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.1), neonCyan);
      hl.position.set(sx, 0.7, 2.14);
      this.root.add(hl);
    }
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.15, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xff2d55, toneMapped: false })
    );
    tail.position.set(0, 0.72, -2.14);
    this.root.add(tail);

    // Wheels (front pair steers visually)
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0a0d13, roughness: 0.9 });
    const hubMat = neonCyan;
    for (const [sx, sz] of [
      [-0.98, 1.42],
      [0.98, 1.42],
      [-0.98, -1.45],
      [0.98, -1.45],
    ] as const) {
      const group = new THREE.Group();
      group.position.set(sx, 0.42, sz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.36, 14), tireMat);
      tire.rotation.z = Math.PI / 2;
      group.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 10), hubMat);
      hub.rotation.z = Math.PI / 2;
      group.add(hub);
      this.root.add(group);
      this.wheelGroups.push(group);
      if (sz > 0) this.frontWheelGroups.push(group);
    }

    for (const o of this.root.children) {
      if (o instanceof THREE.Mesh && o.material !== this.glowMat) o.castShadow = true;
    }
  }

  /** Visual update: wheel spin, front-wheel steer and speed-based underglow. */
  update(dt: number, speed: number, steerVisual: number): void {
    const spin = (speed / 0.42) * dt;
    for (const w of this.wheelGroups) w.rotation.x += spin;
    for (const w of this.frontWheelGroups) w.rotation.y = -steerVisual * 0.42;
    this.glowMat.opacity = 0.3 + Math.min(Math.abs(speed) / 46, 1) * 0.5;
  }

  private part(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, mat);
    this.root.add(mesh);
    return mesh;
  }
}
