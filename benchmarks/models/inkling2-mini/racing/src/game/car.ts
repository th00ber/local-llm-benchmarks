import * as THREE from 'three';

export interface CarRig {
  group: THREE.Group;
  /** spinner groups (rotate around X for rolling) */
  wheels: THREE.Group[];
  headlights: THREE.SpotLight[];
  steerPivots: THREE.Group[];
}

/** Builds a stylized neon arcade car. Forward axis is +Z. */
export function buildCar(): CarRig {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#ff2d78', roughness: 0.35, metalness: 0.6, emissive: '#ff2d78', emissiveIntensity: 0.18,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#15161f', roughness: 0.5, metalness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0bf0ff', roughness: 0.1, metalness: 0.9, emissive: '#0bf0ff', emissiveIntensity: 0.5,
  });

  // lower body
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.62, 4.4), bodyMat);
  body.position.y = 0.62;
  body.castShadow = true;
  group.add(body);

  // nose wedge
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.42, 1.1), bodyMat);
  nose.position.set(0, 0.56, 2.55);
  nose.castShadow = true;
  group.add(nose);

  // cabin / canopy
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.62, 2.1), glassMat);
  cabin.position.set(0, 1.22, -0.35);
  cabin.castShadow = true;
  group.add(cabin);

  // spoiler
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 0.55), darkMat);
  wing.position.set(0, 1.35, -2.15);
  wing.castShadow = true;
  group.add(wing);
  const wingGlow = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 0.07, 0.14),
    new THREE.MeshStandardMaterial({ color: '#0ff3ff', emissive: '#0ff3ff', emissiveIntensity: 2.4 })
  );
  wingGlow.position.set(0, 1.44, -2.15);
  group.add(wingGlow);
  const strutGeo = new THREE.BoxGeometry(0.16, 0.55, 0.3);
  for (const sx of [-0.85, 0.85]) {
    const strut = new THREE.Mesh(strutGeo, darkMat);
    strut.position.set(sx, 1.0, -2.15);
    group.add(strut);
  }

  // neon underglow
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.9, 5.0),
    new THREE.MeshBasicMaterial({ color: '#19f6ff', transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.06;
  group.add(glow);

  // tail light strip
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.16, 0.1),
    new THREE.MeshStandardMaterial({ color: '#ff2255', emissive: '#ff2255', emissiveIntensity: 2.6 })
  );
  tail.position.set(0, 0.72, -2.22);
  group.add(tail);

  // headlights
  const headlightMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#eaffff', emissiveIntensity: 2.4 });
  const headlightGeo = new THREE.BoxGeometry(0.5, 0.18, 0.08);
  for (const sx of [-0.75, 0.75]) {
    const h = new THREE.Mesh(headlightGeo, headlightMat);
    h.position.set(sx, 0.66, 3.11);
    group.add(h);
  }

  // wheels (front pivots for steering visual)
  const wheels: THREE.Group[] = [];
  const steerPivots: THREE.Group[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.4, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#101018', roughness: 0.7, metalness: 0.4 });
  const hubMat = new THREE.MeshStandardMaterial({ color: '#0ff3ff', emissive: '#0ff3ff', emissiveIntensity: 1.6 });
  const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.46, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const positions: Array<[number, number, boolean]> = [
    [-1.18, 1.45, true],
    [1.18, 1.45, true],
    [-1.18, -1.45, false],
    [1.18, -1.45, false],
  ];
  for (const [wx, wz, front] of positions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0.48, wz);
    const spinner = new THREE.Group();
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.castShadow = true;
    spinner.add(wheel);
    const hub = new THREE.Mesh(hubGeo, hubMat);
    spinner.add(hub);
    pivot.add(spinner);
    group.add(pivot);
    wheels.push(spinner);
    if (front) steerPivots.push(pivot);
  }

  // headlight spotlights
  const headlights: THREE.SpotLight[] = [];
  for (const sx of [-0.75, 0.75]) {
    const spot = new THREE.SpotLight('#cfeaff', 55, 40, 0.5, 0.45, 1.2);
    spot.position.set(sx, 0.7, 3.0);
    const target = new THREE.Object3D();
    target.position.set(sx * 1.5, 0.2, 14);
    group.add(target);
    spot.target = target;
    group.add(spot);
    headlights.push(spot);
  }

  return { group, wheels, headlights, steerPivots };
}
