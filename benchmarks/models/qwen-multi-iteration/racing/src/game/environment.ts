import * as THREE from 'three';
import { TrackCurve } from './trackMath';

/**
 * Environment: dawn sky dome, low-angle sun with shadows, neon grid ground,
 * futuristic city ring, distant mountains and decorative neon objects.
 * Everything is generated procedurally (geometry + canvas textures in code).
 */

export const SUN_DIRECTION = new THREE.Vector3(-0.85, 0.16, -0.48).normalize();

export interface Environment {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  dispose(): void;
}

export function buildEnvironment(scene: THREE.Scene, track: TrackCurve): Environment {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];

  // ---------- Sky dome ----------
  const skyGeo = new THREE.SphereGeometry(1500, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      sunDir: { value: SUN_DIRECTION.clone() },
      horizonColor: { value: new THREE.Color(0xff9a4d) },
      midColor: { value: new THREE.Color(0x8a4f9f) },
      zenithColor: { value: new THREE.Color(0x241e58) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 sunDir;
      uniform vec3 horizonColor;
      uniform vec3 midColor;
      uniform vec3 zenithColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.22, h));
        col = mix(col, zenithColor, smoothstep(0.18, 0.65, h));
        // Sun glow near the horizon.
        float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
        col += vec3(1.0, 0.62, 0.30) * pow(sunAmt, 24.0) * 0.55;
        col += vec3(1.0, 0.45, 0.20) * pow(sunAmt, 5.0) * 0.22;
        // A few faint stars high in the sky (deterministic hash).
        float star = step(0.9985, fract(sin(dot(floor(dir.xz * 220.0) + floor(dir.y * 220.0), vec2(12.9898, 78.233))) * 43758.5453));
        col += vec3(0.9, 0.95, 1.0) * star * smoothstep(0.35, 0.8, h) * 0.6;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.renderOrder = -10;
  group.add(sky);
  disposables.push(skyGeo, skyMat);

  // ---------- Lights ----------
  // Brighter dawn lighting so the car and track read clearly against the sky.
  const hemi = new THREE.HemisphereLight(0xddd3f2, 0xb32e5a, 0.5);
  group.add(hemi);

  const ambient = new THREE.AmbientLight(0xf25b1b, 1);
  group.add(ambient);

  const sun = new THREE.DirectionalLight(0xf25b1b, 4);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(500);
  sun.castShadow = true;
  // 1024 keeps shadows crisp enough while staying fast on low-end / software
  // renderers (a 2048 map roughly doubles shadow-pass cost).
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 50;
  sun.shadow.camera.far = 1400;
  sun.shadow.camera.left = -360;
  sun.shadow.camera.right = 360;
  sun.shadow.camera.top = 360;
  sun.shadow.camera.bottom = -360;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.6;
  group.add(sun);
  group.add(sun.target);

  // Cool fill from the opposite side (sky bounce).
  const fill = new THREE.DirectionalLight(0x6a7cff, 1.75);
  fill.position.set(300, 200, 250);
  group.add(fill);

  // Coarse track polyline shared by terrain + object placement.
  const coarse = buildCoarseTrack(track);

  // ---------- Ground with neon grid (rolling hills right at the track edge) ----------
  const gridTex = makeGridTexture();
  const groundGeo = new THREE.PlaneGeometry(2400, 2400, 128, 128);
  displaceTerrain(groundGeo, coarse);
  const groundMat = new THREE.MeshStandardMaterial({
    map: gridTex,
    emissiveMap: gridTex,
    emissive: 0x2a55ff,
    emissiveIntensity: 0.34,
    color: 0x3a3470,
    roughness: 0.9,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  group.add(ground);
  disposables.push(groundGeo, groundMat, gridTex);

  // ---------- City ring ----------
  const windowTextures = [makeWindowTexture(0), makeWindowTexture(1), makeWindowTexture(2)];
  const city = buildCity(track, windowTextures, disposables, coarse);
  group.add(city);

  // ---------- Distant mountains ----------
  const mountains = buildMountains(disposables, coarse);
  group.add(mountains);

  // ---------- Clouds ----------
  const clouds = buildClouds(disposables);
  group.add(clouds);

  // ---------- Decorative neon objects ----------
  const deco = buildDecorations(track, disposables, coarse);
  group.add(deco);

  scene.add(group);

  return {
    group,
    sun,
    dispose() {
      scene.remove(group);
      for (const d of disposables) d.dispose();
    },
  };
}

// ---------------------------------------------------------------------------

function makeGridTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#151028';
  ctx.fillRect(0, 0, size, size);
  // Minor grid.
  ctx.strokeStyle = 'rgba(80, 120, 255, 0.16)';
  ctx.lineWidth = 2;
  const step = size / 8;
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }
  // Major grid.
  ctx.strokeStyle = 'rgba(53, 240, 255, 0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(48, 48);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Rolling terrain: gentle hills that fade to flat near the track so the road,
// city and decorations stay on level ground.

// The road and its barriers stay perfectly flat; rolling hills begin right
// at the barrier line and are fully formed a short distance out.
const FLAT_RADIUS = 30;
const HILL_RADIUS = 60;

function smoothstep01(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function terrainHeight(x: number, z: number): number {
  // Layered sines = smooth, deterministic rolling hills (max ~40 units).
  // A mix of broad and medium wavelengths reads as "vallonné" close in.
  return (
    Math.sin(x * 0.006) * Math.cos(z * 0.006) * 6 +
    Math.sin(x * 0.013 + 1.7) * Math.cos(z * 0.011 + 0.4) * 4 +
    Math.sin(x * 0.031 + 4.2) * Math.cos(z * 0.027 + 2.1) * 5
  );
}

/** Coarse track polyline [x0, z0, x1, z1, ...] (every 4th sample) for fast
 *  distance queries. Built once and shared by terrain + object placement. */
function buildCoarseTrack(track: TrackCurve): number[] {
  const out: number[] = [];
  for (let i = 0; i < track.sampleCount; i += 4) {
    out.push(track.samples[i].x, track.samples[i].z);
  }
  return out;
}

/** Actual ground height at a world (x, z): flat near the track, hilly out. */
function groundHeight(x: number, z: number, coarse: number[]): number {
  let d2 = Infinity;
  for (let j = 0; j < coarse.length; j += 2) {
    const dx = x - coarse[j];
    const dz = z - coarse[j + 1];
    const dd = dx * dx + dz * dz;
    if (dd < d2) d2 = dd;
  }
  const dist = Math.sqrt(d2);
  const hillFactor = smoothstep01(FLAT_RADIUS, HILL_RADIUS, dist);
  return terrainHeight(x, z) * hillFactor;
}

function displaceTerrain(geo: THREE.PlaneGeometry, coarse: number[]): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    // Plane local (x, y) maps to world (x, -y) after the -90° X rotation.
    const wx = pos.getX(i);
    const wz = -pos.getY(i);
    pos.setZ(i, groundHeight(wx, wz, coarse));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

// ---------------------------------------------------------------------------
// Clouds: soft billboard sprites drifting high above the scene, dawn-lit.

function makeCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  // A few overlapping soft radial blobs = puffy cloud.
  let s = 1337;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const blobs = 7;
  for (let i = 0; i < blobs; i++) {
    const cx = size * (0.3 + rnd() * 0.4);
    const cy = size * (0.42 + rnd() * 0.22);
    const r = size * (0.16 + rnd() * 0.16);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255, 236, 240, 0.9)');
    g.addColorStop(0.55, 'rgba(255, 214, 226, 0.5)');
    g.addColorStop(1, 'rgba(255, 200, 220, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildClouds(disposables: Array<{ dispose(): void }>): THREE.Group {
  const group = new THREE.Group();
  const tex = makeCloudTexture();
  disposables.push(tex);
  let s = 909090;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const count = 14;
  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.5 + rnd() * 0.3,
      depthWrite: false,
      // Dawn-lit tint: warm pink near the horizon, cooler higher up.
      color: new THREE.Color().setHSL(0.9 + rnd() * 0.05, 0.35, 0.72 + rnd() * 0.12),
    });
    disposables.push(mat);
    const sprite = new THREE.Sprite(mat);
    const a = rnd() * Math.PI * 2;
    const r = 420 + rnd() * 700;
    const y = 180 + rnd() * 260;
    sprite.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    const w = 120 + rnd() * 160;
    sprite.scale.set(w, w * (0.42 + rnd() * 0.2), 1);
    group.add(sprite);
  }
  return group;
}

function makeWindowTexture(variant: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  // Deterministic pseudo-random per variant.
  let s = 987654 + variant * 777;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const cols = 6;
  const rows = 14;
  const cw = w / cols;
  const ch = h / rows;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const lit = rnd();
      if (lit < 0.42) {
        const warm = rnd() < 0.6;
        ctx.fillStyle = warm ? 'rgba(255, 205, 130, 0.95)' : 'rgba(150, 220, 255, 0.9)';
      } else if (lit < 0.55) {
        ctx.fillStyle = 'rgba(255, 120, 220, 0.8)';
      } else {
        ctx.fillStyle = 'rgba(20, 18, 40, 1)';
      }
      ctx.fillRect(c * cw + cw * 0.22, r * ch + ch * 0.25, cw * 0.56, ch * 0.5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCity(
  track: TrackCurve,
  windowTextures: THREE.CanvasTexture[],
  disposables: Array<{ dispose(): void }>,
  coarse: number[],
): THREE.Group {
  const group = new THREE.Group();
  const n = track.sampleCount;
  const count = 46;
  let s = 424242;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };

  const sideMatCache = new Map<THREE.CanvasTexture, THREE.MeshStandardMaterial[]>();
  const getMats = (tex: THREE.CanvasTexture) => {
    let mats = sideMatCache.get(tex);
    if (!mats) {
      const side = new THREE.MeshStandardMaterial({
        color: 0x171233,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: 0.85,
        roughness: 0.8,
        metalness: 0.2,
      });
      const top = new THREE.MeshStandardMaterial({ color: 0x0e0a20, roughness: 0.9 });
      mats = [side, side, top, top, side, side];
      sideMatCache.set(tex, mats);
      disposables.push(side, top);
    }
    return mats;
  };

  for (let i = 0; i < count; i++) {
    const idx = Math.floor((i / count) * n + rnd() * 8) % n;
    const p = track.samples[idx];
    const nrm = track.normals[idx];
    // Outward direction = away from the track centroid (approx origin).
    const out = new THREE.Vector2(p.x, p.z).normalize();
    const side = nrm.x * out.x + nrm.z * out.y > 0 ? 1 : -1;
    const dist = 42 + rnd() * 55;
    const x = p.x + nrm.x * side * dist;
    const z = p.z + nrm.z * side * dist;
    const w = 10 + rnd() * 16;
    const d = 10 + rnd() * 16;
    const h = 18 + rnd() * rnd() * 95;
    const geo = new THREE.BoxGeometry(w, h, d);
    const tex = windowTextures[Math.floor(rnd() * windowTextures.length)];
    const mesh = new THREE.Mesh(geo, getMats(tex));
    // Sit the building on the (possibly hilly) ground.
    mesh.position.set(x, groundHeight(x, z, coarse) + h / 2 - 0.4, z);
    mesh.rotation.y = rnd() * Math.PI;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(geo);
  }
  return group;
}

function buildMountains(
  disposables: Array<{ dispose(): void }>,
  coarse: number[],
): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2c2158, roughness: 1, flatShading: true });
  disposables.push(mat);
  let s = 777;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const count = 26;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rnd() * 0.2;
    const r = 780 + rnd() * 260;
    const h = 90 + rnd() * 220;
    const w = 160 + rnd() * 260;
    const mx = Math.cos(a) * r;
    const mz = Math.sin(a) * r;
    const geo = new THREE.ConeGeometry(w, h, 5);
    const m = new THREE.Mesh(geo, mat);
    // Sink the base into the (hilly) ground so no gap shows.
    m.position.set(mx, groundHeight(mx, mz, coarse) + h / 2 - 14, mz);
    m.rotation.y = rnd() * Math.PI;
    group.add(m);
    disposables.push(geo);
  }
  return group;
}

function buildDecorations(
  track: TrackCurve,
  disposables: Array<{ dispose(): void }>,
  coarse: number[],
): THREE.Group {
  const group = new THREE.Group();
  const n = track.sampleCount;

  // Floating neon rings above the track at a few spots.
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a1a,
    emissive: 0x35f0ff,
    emissiveIntensity: 0.6,
    roughness: 0.4,
  });
  const ringMat2 = ringMat.clone();
  ringMat2.emissive.set(0xff3df0);
  disposables.push(ringMat, ringMat2);
  const ringFractions = [0.12, 0.37, 0.62, 0.88];
  ringFractions.forEach((f, i) => {
    const p = track.pointAt(f * track.length);
    const geo = new THREE.TorusGeometry(14, 0.7, 10, 40);
    const ring = new THREE.Mesh(geo, i % 2 === 0 ? ringMat : ringMat2);
    ring.position.set(p.x, 26 + (i % 3) * 6, p.z);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    disposables.push(geo);
  });

  // Glowing monolith pylons beside the track.
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x141026,
    emissive: 0xffb347,
    emissiveIntensity: 0.9,
    roughness: 0.5,
  });
  disposables.push(pylonMat);
  const pylonFractions = [0.05, 0.22, 0.47, 0.72, 0.93];
  pylonFractions.forEach((f, i) => {
    const idx = Math.floor(f * n) % n;
    const p = track.samples[idx];
    const nrm = track.normals[idx];
    const side = i % 2 === 0 ? 1 : -1;
    const h = 16 + (i % 3) * 7;
    const geo = new THREE.BoxGeometry(1.6, h, 1.6);
    const m = new THREE.Mesh(geo, pylonMat);
    const px = p.x + nrm.x * side * 16;
    const pz = p.z + nrm.z * side * 16;
    m.position.set(px, groundHeight(px, pz, coarse) + h / 2 - 0.3, pz);
    m.castShadow = true;
    group.add(m);
    disposables.push(geo);
  });

  // A big "NEON DAWN GP" billboard near the start straight.
  const sign = makeBillboard('NEON DAWN GP', '#35f0ff');
  const startIdx = 0;
  const sp = track.samples[startIdx];
  const sn = track.normals[startIdx];
  const sx1 = sp.x + sn.x * 26;
  const sz1 = sp.z + sn.z * 26;
  sign.position.set(sx1, groundHeight(sx1, sz1, coarse) + 10, sz1);
  sign.lookAt(sp.x, sign.position.y, sp.z);
  group.add(sign);
  for (const d of sign.userData.disposables as Array<{ dispose(): void }>) disposables.push(d);

  const sign2 = makeBillboard('SUNRISE ENERGY', '#ff3df0');
  const idx2 = Math.floor(0.5 * n) % n;
  const p2 = track.samples[idx2];
  const n2 = track.normals[idx2];
  const sx2 = p2.x + n2.x * 24;
  const sz2 = p2.z + n2.z * 24;
  sign2.position.set(sx2, groundHeight(sx2, sz2, coarse) + 12, sz2);
  sign2.lookAt(p2.x, sign2.position.y, p2.z);
  group.add(sign2);
  for (const d of sign2.userData.disposables as Array<{ dispose(): void }>) disposables.push(d);

  return group;
}

function makeBillboard(text: string, color: string): THREE.Group {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(8, 6, 20, 0.92)';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.font = 'bold 56px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  ctx.fillStyle = color;
  ctx.fillText(text, 256, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(22, 5.5);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  const plane = new THREE.Mesh(geo, mat);
  group.add(plane);
  // Support posts.
  const postGeo = new THREE.CylinderGeometry(0.35, 0.35, 10, 8);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x222044, roughness: 0.7 });
  const postL = new THREE.Mesh(postGeo, postMat);
  postL.position.set(-8, -7.5, 0);
  const postR = new THREE.Mesh(postGeo, postMat);
  postR.position.set(8, -7.5, 0);
  group.add(postL, postR);
  group.userData.disposables = [geo, mat, tex, postGeo, postMat];
  return group;
}
