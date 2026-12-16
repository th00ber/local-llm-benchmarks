import * as THREE from 'three';

/** Deterministic PRNG so the procedural city layout is stable across loads. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SUN_DIRECTION = new THREE.Vector3(-0.55, 0.18, -0.81).normalize();

export interface World {
  scene: THREE.Scene;
  sunLight: THREE.DirectionalLight;
  sunTarget: THREE.Object3D;
}

/** Builds the environment: dawn sky, sun, lights, ground and the neon city. */
export function buildWorld(scene: THREE.Scene): World {
  // --- Sky dome (dawn gradient + sun glow) -------------------------------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color('#131b3d') },
      horizonColor: { value: new THREE.Color('#7e6899') },
      sunDir: { value: SUN_DIRECTION.clone() },
      sunColor: { value: new THREE.Color('#ff9e5e') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      void main() {
        vec3 d = normalize(vWorldPos);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
        float s = max(dot(d, sunDir), 0.0);
        col += sunColor * (pow(s, 28.0) * 0.9 + pow(s, 3.0) * 0.28);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(780, 32, 16), skyMat);
  scene.add(sky);

  // Visible sun disc low on the horizon (early morning).
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(46, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd9a8, fog: false, toneMapped: false })
  );
  sunDisc.position.copy(SUN_DIRECTION).multiplyScalar(750);
  sunDisc.lookAt(0, 0, 0);
  scene.add(sunDisc);
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(130, 32),
    new THREE.MeshBasicMaterial({
      color: 0xff9e5e,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    })
  );
  halo.position.copy(SUN_DIRECTION).multiplyScalar(748);
  halo.lookAt(0, 0, 0);
  scene.add(halo);

  // --- Lights -------------------------------------------------------------
  const sunLight = new THREE.DirectionalLight(0xffb27a, 2.4);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -90;
  sunLight.shadow.camera.right = 90;
  sunLight.shadow.camera.top = 90;
  sunLight.shadow.camera.bottom = -90;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 420;
  sunLight.shadow.bias = -0.0006;
  const sunTarget = new THREE.Object3D();
  scene.add(sunTarget);
  sunLight.target = sunTarget;
  scene.add(sunLight);

  const hemi = new THREE.HemisphereLight(0x4a5d9e, 0x2b2140, 0.65);
  scene.add(hemi);

  // --- Ground -------------------------------------------------------------
  const groundTex = makeGridTexture();
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(90, 90);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(780, 64),
    new THREE.MeshStandardMaterial({ map: groundTex, color: 0x2a3350, roughness: 0.95, metalness: 0.1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // --- Fog -----------------------------------------------------------------
  scene.fog = new THREE.Fog(new THREE.Color('#3a4570'), 160, 760);

  // --- Procedural neon city --------------------------------------------------
  const rng = mulberry32(1337);
  buildCityBlocks(scene, rng);
  buildNeonRings(scene, rng);
  buildPylonsAndRocks(scene, rng);

  return { scene, sunLight, sunTarget };
}

function makeGridTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#171d2c';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(96, 148, 224, 0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWindowsTexture(rng: () => number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#070b16';
  ctx.fillRect(0, 0, 128, 256);
  const palette = ['#9be8ff', '#ffd9a8', '#ff9ad5', '#cfd8ff'];
  for (let y = 4; y < 252; y += 12) {
    for (let x = 4; x < 124; x += 12) {
      if (rng() < 0.38) {
        ctx.globalAlpha = 0.45 + rng() * 0.55;
        ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
        ctx.fillRect(x, y, 7, 7);
      }
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCityBlocks(scene: THREE.Scene, rng: () => number): void {
  const COUNT = 48;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x151b2c,
    roughness: 0.85,
    metalness: 0.35,
    emissive: 0xffffff,
    emissiveMap: makeWindowsTexture(rng),
    emissiveIntensity: 0.9,
  });
  const blocks = new THREE.InstancedMesh(geo, mat, COUNT);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  for (let i = 0; i < COUNT; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 300 + rng() * 280;
    pos.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    scl.set(18 + rng() * 42, 25 + rng() * 95, 18 + rng() * 42);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI);
    m.compose(pos.clone().setY(scl.y / 2), q, scl);
    blocks.setMatrixAt(i, m);
  }
  scene.add(blocks);

  // A few taller landmark towers.
  const landmarkMat = new THREE.MeshStandardMaterial({
    color: 0x1a2340,
    roughness: 0.7,
    metalness: 0.5,
    emissive: 0xffffff,
    emissiveMap: mat.emissiveMap!,
    emissiveIntensity: 1.1,
  });
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + rng() * 0.5;
    const radius = 340 + rng() * 120;
    const h = 90 + rng() * 70;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(6, 12, h, 8), landmarkMat);
    tower.position.set(Math.cos(angle) * radius, h / 2, Math.sin(angle) * radius);
    scene.add(tower);
  }
}

function buildNeonRings(scene: THREE.Scene, rng: () => number): void {
  const colors = [0x35e6ff, 0xff5fa8, 0xffb27a];
  for (let i = 0; i < 12; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 210 + rng() * 330;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(10 + rng() * 14, 0.55, 8, 28),
      new THREE.MeshBasicMaterial({ color: colors[i % 3], toneMapped: false })
    );
    ring.position.set(Math.cos(angle) * radius, 8 + rng() * 36, Math.sin(angle) * radius);
    ring.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    scene.add(ring);
  }
}

function buildPylonsAndRocks(scene: THREE.Scene, rng: () => number): void {
  // Glowing pylons scattered well away from the racing line.
  // The circuit lives in an annulus around the origin, so we only place
  // décor deep inside (radius < 40) or far outside (radius > 235).
  const pylonBody = new THREE.MeshStandardMaterial({ color: 0x141a2c, roughness: 0.6, metalness: 0.5 });
  const ringColors = [0x35e6ff, 0xff5fa8];
  let placed = 0;
  let guard = 0;
  while (placed < 14 && guard < 400) {
    guard++;
    const angle = rng() * Math.PI * 2;
    const radius = rng() < 0.5 ? 8 + rng() * 32 : 235 + rng() * 60;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    const h = 5 + rng() * 7;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, h, 8), pylonBody);
    body.position.set(x, h / 2, z);
    scene.add(body);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.6, 0.3, 8, 20),
      new THREE.MeshBasicMaterial({ color: ringColors[placed % 2], toneMapped: false })
    );
    ring.position.set(x, h + 0.4, z);
    ring.rotation.x = Math.PI / 2;
    scene.add(ring);
    placed++;
  }

  // Rocks just outside the barriers for a grounded horizon line.
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x232c44, roughness: 0.95 });
  const COUNT = 60;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, COUNT);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const posV = new THREE.Vector3();
  const scl = new THREE.Vector3();
  for (let i = 0; i < COUNT; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 185 + rng() * 90;
    posV.set(Math.cos(angle) * radius, 0.3, Math.sin(angle) * radius);
    const s = 0.6 + rng() * 1.6;
    scl.set(s, s * (0.5 + rng() * 0.5), s);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI * 2);
    m.compose(posV, q, scl);
    rocks.setMatrixAt(i, m);
  }
  scene.add(rocks);
}
