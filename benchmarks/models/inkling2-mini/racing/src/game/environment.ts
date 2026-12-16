import * as THREE from 'three';

export interface Environment {
  sky: THREE.Mesh;
  sun: THREE.DirectionalLight;
  update: (dt: number) => void;
}

function skyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#1b1440');   // deep indigo zenith
  grad.addColorStop(0.42, '#4a2266'); // purple
  grad.addColorStop(0.62, '#c23a6e'); // pink
  grad.addColorStop(0.78, '#ff9a4d'); // warm orange horizon
  grad.addColorStop(1, '#ffd166');    // golden base
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function terrain(): THREE.Mesh {
  const geo = new THREE.CircleGeometry(620, 48);
  const mat = new THREE.MeshStandardMaterial({ color: '#1d2130', roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.05;
  mesh.receiveShadow = true;
  return mesh;
}

/** Simple deterministic PRNG */
function makeRand(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Flat-topped hills beyond the track */
function buildHills(scene: THREE.Scene, rand: () => number): void {
  const hillMat = new THREE.MeshStandardMaterial({
    color: '#26203a', roughness: 1, metalness: 0, flatShading: true,
  });
  for (let i = 0; i < 12; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 280 + rand() * 170;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const w = 55 + rand() * 95;
    const h = 12 + rand() * 22;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(w, h, 7, 1), hillMat);
    hill.position.set(x, h * 0.38, z);
    hill.rotation.y = rand() * Math.PI;
    hill.castShadow = false;
    hill.receiveShadow = true;
    scene.add(hill);
  }
}

/** Cypress-like trees with a small lit trunk */
function buildTrees(scene: THREE.Scene, rand: () => number): void {
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#2a1e2e', roughness: 0.9 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: '#14304a', roughness: 0.85 });
  const foliageMat2 = new THREE.MeshStandardMaterial({ color: '#1b3a42', roughness: 0.85 });
  for (let i = 0; i < 34; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 178 + rand() * 85;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const group = new THREE.Group();
    const trunkH = 1.6 + rand() * 1.4;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, trunkH, 7), trunkMat);
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    group.add(trunk);
    const layerCount = 2 + Math.floor(rand() * 2);
    let baseY = trunkH;
    for (let l = 0; l < layerCount; l++) {
      const size = 2.6 - l * 0.7 + rand() * 0.3;
      const coneH = 3.2 + rand() * 1.6;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(size, coneH, 8),
        rand() > 0.5 ? foliageMat : foliageMat2
      );
      cone.position.y = baseY + coneH / 2 - 0.5;
      cone.castShadow = true;
      group.add(cone);
      baseY += coneH * 0.55;
    }
    group.position.set(x, 0, z);
    group.rotation.y = rand() * Math.PI * 2;
    scene.add(group);
  }
}

/** Emissive-windowed towers forming a small skyline beyond the track */
function buildingFacade(seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d')!;
  let s = seed;
  const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  ctx.fillStyle = '#0d1020';
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 12; y < 244; y += 22) {
    for (let x = 10; x < 118; x += 20) {
      const lit = rand();
      if (lit < 0.24) continue;
      ctx.fillStyle = lit < 0.55 ? '#ffd166' : lit < 0.8 ? '#0ff3ff' : '#ff9a4d';
      ctx.globalAlpha = 0.55 + rand() * 0.45;
      ctx.fillRect(x, y, 9, 12);
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildCity(scene: THREE.Scene, rand: () => number): void {
  const facades = [buildingFacade(11), buildingFacade(42), buildingFacade(77)];
  const neonMat = new THREE.MeshStandardMaterial({
    color: '#141426', emissive: '#ff3d81', emissiveIntensity: 1.4, roughness: 0.4, metalness: 0.4,
  });
  const neonMat2 = new THREE.MeshStandardMaterial({
    color: '#141426', emissive: '#0ff3ff', emissiveIntensity: 1.3, roughness: 0.4, metalness: 0.4,
  });
  for (let i = 0; i < 14; i++) {
    const angle = -0.75 + (i / 14) * 1.55 + rand() * 0.1;
    const radius = 240 + rand() * 95;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const w = 10 + rand() * 9;
    const h = 24 + rand() * 44;
    const depth = 10 + rand() * 8;
    const facade = facades[i % facades.length].clone();
    facade.repeat.set(Math.max(1, Math.round(w / 14)), Math.max(1, Math.round(h / 24)));
    facade.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      map: facade, color: '#2a2c44', roughness: 0.55, metalness: 0.45,
    });
    const building = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), mat);
    building.position.set(x, h / 2 - 1, z);
    building.rotation.y = rand() * Math.PI * 0.5;
    building.castShadow = true;
    scene.add(building);
    // rooftop neon strip
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.7, 0.55, depth * 0.7),
      i % 2 === 0 ? neonMat : neonMat2
    );
    strip.position.set(x, h - 0.5, z);
    strip.rotation.y = building.rotation.y;
    scene.add(strip);
  }
}

/** Clusters of flat-shaded clouds drifting slowly */
function buildClouds(scene: THREE.Scene, rand: () => number): Array<{ group: THREE.Group; speed: number }> {
  const cloudMat = new THREE.MeshBasicMaterial({
    color: '#f7cfe6', transparent: true, opacity: 0.85, fog: false,
  });
  const amberMat = new THREE.MeshBasicMaterial({
    color: '#ffd9a8', transparent: true, opacity: 0.6, fog: false,
  });
  const clouds: Array<{ group: THREE.Group; speed: number }> = [];
  for (let i = 0; i < 9; i++) {
    const group = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(6 + rand() * 8, 12, 10), rand() > 0.4 ? cloudMat : amberMat);
      puff.scale.set(1 + rand() * 0.9, 0.32 + rand() * 0.18, 0.9 + rand() * 0.5);
      puff.position.set((p - puffs / 2) * 9 + rand() * 5, rand() * 3, rand() * 6 - 3);
      group.add(puff);
    }
    const angle = rand() * Math.PI * 2;
    const radius = 180 + rand() * 300;
    group.position.set(Math.cos(angle) * radius, 42 + rand() * 34, Math.sin(angle) * radius);
    group.rotation.y = rand() * Math.PI;
    scene.add(group);
    clouds.push({ group, speed: 2.2 + rand() * 2.6 });
  }
  return clouds;
}

/** Glowing crystals kept as ambient markers, kept small */
function buildCrystals(scene: THREE.Scene, rand: () => number): void {
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#0ff3ff', emissive: '#0ff3ff', emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.6,
  });
  for (let i = 0; i < 22; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 172 + rand() * 120;
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.1 + rand() * 1.8, 0),
      crystalMat
    );
    crystal.position.set(Math.cos(angle) * radius, 1.6 + rand() * 1.6, Math.sin(angle) * radius);
    crystal.rotation.set(rand() * 0.6, rand() * Math.PI, rand() * 0.6);
    crystal.castShadow = true;
    scene.add(crystal);
  }
}

export function buildEnvironment(scene: THREE.Scene): Environment {
  const rand = makeRand(987654321);

  // sky dome
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false })
  );
  scene.add(sky);

  scene.fog = new THREE.Fog('#5a2a55', 260, 820);

  // lights — low-angle warm sun (early morning)
  const sun = new THREE.DirectionalLight('#ffb36b', 3.2);
  sun.position.set(-260, 90, 120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -220;
  sun.shadow.camera.right = 220;
  sun.shadow.camera.top = 220;
  sun.shadow.camera.bottom = -220;
  sun.shadow.camera.far = 800;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  scene.add(sun.target);

  const hemi = new THREE.HemisphereLight('#9a6a9c', '#2a1f2e', 1.28);
  scene.add(hemi);

  const rim = new THREE.DirectionalLight('#0ff3ff', 0.5);
  rim.position.set(180, 60, -180);
  scene.add(rim);

  scene.add(terrain());
  buildHills(scene, rand);
  buildTrees(scene, rand);
  buildCity(scene, rand);
  buildCrystals(scene, rand);
  const clouds = buildClouds(scene, rand);

  const update = (dt: number): void => {
    for (const c of clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 640) c.group.position.x = -640;
    }
  };

  return { sky, sun, update };
}
