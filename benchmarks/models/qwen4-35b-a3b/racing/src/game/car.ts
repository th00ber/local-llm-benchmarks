import * as THREE from 'three';

export interface CarVisuals {
  group: THREE.Group;
  /** Spin these while driving. */
  wheels: THREE.Mesh[];
  /** Body used for roll/pitch lean effects. */
  body: THREE.Group;
  headlightMat: THREE.MeshBasicMaterial;
  taillightMat: THREE.MeshBasicMaterial;
  underglowMat: THREE.MeshBasicMaterial;
}

/**
 * Procedurally built arcade racer. The model faces -Z (its forward direction).
 */
export function buildCar(): CarVisuals {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const paint = new THREE.MeshStandardMaterial({
    color: 0x101020,
    metalness: 0.85,
    roughness: 0.25,
    emissive: 0x120a2a,
    emissiveIntensity: 0.4,
  });
  const neonTrim = new THREE.MeshBasicMaterial({ color: 0x00f0ff, toneMapped: false });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x0a1420,
    metalness: 0.9,
    roughness: 0.1,
    emissive: 0x0a3040,
    emissiveIntensity: 0.5,
  });

  // Main chassis (low, wide wedge look).
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 4.4), paint);
  chassis.position.y = 0.55;
  body.add(chassis);

  // Nose wedge.
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.32, 1.1), paint);
  nose.position.set(0, 0.45, -2.5);
  nose.rotation.x = 0.12;
  body.add(nose);

  // Cabin.
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.9), glass);
  cabin.position.set(0, 1.02, 0.15);
  body.add(cabin);

  // Rear wing.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.55), paint);
  wing.position.set(0, 1.25, 2.0);
  body.add(wing);
  const wingStrutL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.12), paint);
  wingStrutL.position.set(-0.8, 1.0, 2.0);
  body.add(wingStrutL);
  const wingStrutR = wingStrutL.clone();
  wingStrutR.position.x = 0.8;
  body.add(wingStrutR);

  // Neon side skirts.
  const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 4.2), neonTrim);
  skirtL.position.set(-1.02, 0.32, 0);
  body.add(skirtL);
  const skirtR = skirtL.clone();
  skirtR.position.x = 1.02;
  body.add(skirtR);

  // Headlights (front = -Z).
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xcffcff, toneMapped: false });
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.06), headlightMat);
  hlL.position.set(-0.55, 0.6, -2.98);
  body.add(hlL);
  const hlR = hlL.clone();
  hlR.position.x = 0.55;
  body.add(hlR);

  // Taillights.
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff2255, toneMapped: false });
  const tl = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.06), taillightMat);
  tl.position.set(0, 0.72, 2.22);
  body.add(tl);

  // Wheels.
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0a0a12, roughness: 0.8 });
  const rimMat = new THREE.MeshBasicMaterial({ color: 0xff5fd2, toneMapped: false });
  const wheels: THREE.Mesh[] = [];
  const wheelPos: Array<[number, number]> = [
    [-1.0, -1.5],
    [1.0, -1.5],
    [-1.0, 1.55],
    [1.0, 1.55],
  ];
  for (const [x, z] of wheelPos) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.position.set(x, 0.42, z);
    group.add(wheel);
    wheels.push(wheel);
    // Glowing rim disc (child of wheel so it spins along).
    const rim = new THREE.Mesh(new THREE.CircleGeometry(0.26, 16), rimMat);
    rim.position.x = x > 0 ? 0.18 : -0.18;
    rim.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2;
    wheel.add(rim);
  }

  // Underglow.
  const underglowMat = new THREE.MeshBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.22,
    toneMapped: false,
    depthWrite: false,
  });
  const underglow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.6), underglowMat);
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.y = 0.06;
  group.add(underglow);

  return { group, wheels, body, headlightMat, taillightMat, underglowMat };
}