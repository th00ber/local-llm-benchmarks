import * as THREE from 'three';

/**
 * Builds the 3D car. The car is built facing +Z (nose at +Z) and its
 * heading is applied via group.rotation.y = heading.
 */
export interface CarMesh {
  group: THREE.Group;
  frontPivots: THREE.Group[];
  spinners: THREE.Group[];
}

function bodyMaterial(color: number, emissive = 0x000000): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: 0.45,
    roughness: 0.28,
    emissive,
    emissiveIntensity: 0.25,
  });
}

export function buildCarMesh(): CarMesh {
  const group = new THREE.Group();

  // ---- main body ----
  const bodyColor = 0xff4d2e; // vivid orange-red
  const bodyMat = bodyMaterial(bodyColor);
  const darkMat = bodyMaterial(0x1d1330, 0x000000);

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.62, 4.35), bodyMat);
  body.position.set(0, 0.72, 0);
  body.castShadow = true;
  group.add(body);

  // nose cone (slightly tapered, low)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.38, 1.15), bodyMat);
  nose.position.set(0, 0.58, 2.35);
  nose.castShadow = true;
  group.add(nose);

  // cabin / cockpit — glossy dark glass
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.52, 2.15), darkMat);
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x0e0a1c,
    metalness: 0.9,
    roughness: 0.12,
    emissive: 0x182035,
    emissiveIntensity: 0.4,
  });
  cabin.material = cabinMat;
  cabin.position.set(0, 1.24, -0.28);
  cabin.castShadow = true;
  group.add(cabin);

  // neon accent stripe on the nose and roof
  const neonMat = new THREE.MeshStandardMaterial({
    color: 0x35f0d0,
    emissive: 0x35f0d0,
    emissiveIntensity: 1.6,
    metalness: 0.2,
    roughness: 0.4,
  });
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 4.0), neonMat);
  stripe.position.set(0, 1.06, 0.12);
  group.add(stripe);

  // spoiler
  const spoilerMat = bodyMaterial(0x191026);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 0.55), spoilerMat);
  wing.position.set(0, 1.5, -2.05);
  wing.castShadow = true;
  group.add(wing);
  const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.22), spoilerMat);
  strutL.position.set(-0.85, 1.2, -2.05);
  group.add(strutL);
  const strutR = strutL.clone();
  strutR.position.x = 0.85;
  group.add(strutR);

  // headlights (emissive amber)
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffe9b0,
    emissive: 0xffd98a,
    emissiveIntensity: 3.2,
    roughness: 0.3,
  });
  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.1), headMat);
  headL.position.set(-0.72, 0.74, 2.62);
  group.add(headL);
  const headR = headL.clone();
  headR.position.x = 0.72;
  group.add(headR);

  // taillights (emissive red)
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2a3c,
    emissive: 0xff2a3c,
    emissiveIntensity: 2.4,
    roughness: 0.3,
  });
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.2, 0.12), tailMat);
  tailL.position.set(-0.72, 0.82, -2.2);
  group.add(tailL);
  const tailR = tailL.clone();
  tailR.position.x = 0.72;
  group.add(tailR);

  // neon underglow plane (additive)
  const underglowMat = new THREE.MeshBasicMaterial({
    color: 0x35f0d0,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const underglow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.5), underglowMat);
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.set(0, 0.08, 0);
  group.add(underglow);

  // ---- wheels ----
  const wheelRadius = 0.55;
  const wheelWidth = 0.44;

  function makeWheel(x: number, z: number): { pivot: THREE.Group; spinner: THREE.Group } {
    const pivot = new THREE.Group();
    pivot.position.set(x, wheelRadius, z);

    const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 18);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x11111a, roughness: 0.85, metalness: 0.1 });
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;

    const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.55, wheelRadius * 0.55, wheelWidth + 0.02, 12);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x35f0d0,
      metalness: 0.85,
      roughness: 0.25,
      emissive: 0x1a5a52,
      emissiveIntensity: 0.6,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.z = Math.PI / 2;

    const spinner = new THREE.Group();
    spinner.add(tire);
    spinner.add(rim);
    pivot.add(spinner);
    group.add(pivot);
    return { pivot, spinner };
  }

  const fl = makeWheel(-1.18, 1.42);
  const fr = makeWheel(1.18, 1.42);
  const rl = makeWheel(-1.18, -1.42);
  const rr = makeWheel(1.18, -1.42);

  return {
    group,
    frontPivots: [fl.pivot, fr.pivot],
    spinners: [fl.spinner, fr.spinner, rl.spinner, rr.spinner],
  };
}
