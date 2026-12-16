import * as THREE from 'three';
import type { TrackData } from './trackData';

/* ---------- textures (procedural canvas, no external assets) ---------- */

function makeAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // brighter asphalt so the track reads clearly against the dark ground
  ctx.fillStyle = '#4a455c';
  ctx.fillRect(0, 0, 256, 256);
  // noise
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = Math.random();
    ctx.fillStyle = v > 0.5 ? 'rgba(78,73,96,0.55)' : 'rgba(58,54,74,0.55)';
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  // edge lines (teal, brighter)
  ctx.fillStyle = '#4cf0d2';
  ctx.fillRect(5, 0, 8, 256);
  ctx.fillRect(243, 0, 8, 256);
  // center dashed line (brighter)
  ctx.fillStyle = '#ffedd2';
  for (let y = 0; y < 256; y += 64) {
    ctx.fillRect(122, y + 10, 12, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCheckerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const cols = 8;
  const rows = 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#16151f' : '#f4f2f7';
      ctx.fillRect((c * 128) / cols, (r * 32) / rows, 128 / cols, 32 / rows);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeChevronTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffb020';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#16151f';
  ctx.lineWidth = 14;
  for (let x = -32; x < 160; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 72);
    ctx.lineTo(x + 32, 0);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------- road ribbon ---------- */

function ribbonGeometry(
  samples: Array<{ x: number; z: number; rx: number; rz: number }>,
  halfWidth: number,
  vRepeat: number,
  y = 0,
  offsetHalfWidth = 0,
): THREE.BufferGeometry {
  const n = samples.length;
  const hw = halfWidth + offsetHalfWidth;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const u = i / n;
    // right point
    positions.set([s.x + s.rx * hw, y, s.z + s.rz * hw], i * 6);
    // left point
    positions.set([s.x - s.rx * hw, y, s.z - s.rz * hw], i * 6 + 3);
    uvs.set([1, u * vRepeat], i * 4);
    uvs.set([0, u * vRepeat], i * 4 + 2);
    if (i < n) {
      const base = i * 2;
      const next = base + 2;
      indices.push(base, next, base + 1, base + 1, next, next + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Vertical wall strip along one edge of the road (from y=0.02 to y=height). */
function wallGeometry(
  samples: Array<{ x: number; z: number; rx: number; rz: number }>,
  halfWidth: number,
  offset: number,
  height: number,
): THREE.BufferGeometry {
  const n = samples.length;
  const positions = new Float32Array((n + 1) * 4 * 3);
  const uvs = new Float32Array((n + 1) * 4 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const x = s.x + s.rx * offset;
    const z = s.z + s.rz * offset;
    // 4 verts: outer bottom, outer top, inner bottom, inner top
    const w = 0.5;
    positions.set([x + 0, 0.02, z + 0], i * 12);
    positions.set([x + 0, height, z + 0], i * 12 + 3);
    positions.set([x - s.rx * w, 0.02, z - s.rz * w], i * 12 + 6);
    positions.set([x - s.rx * w, height, z - s.rz * w], i * 12 + 9);
    uvs.set([0, 0], i * 8);
    uvs.set([0, 1], i * 8 + 2);
    uvs.set([1, 0], i * 8 + 4);
    uvs.set([1, 1], i * 8 + 6);
    if (i < n) {
      const base = i * 4;
      const next = base + 4;
      // outer face (normal +rx, away from track): bottom_i, bottom_{i+1}, top_i / top_i, bottom_{i+1}, top_{i+1}
      indices.push(base, next, base + 1, base + 1, next, next + 1);
      // inner face (normal -rx, toward track): top_i, bottom_{i+1}, bottom_i / top_i, top_{i+1}, bottom_{i+1}
      indices.push(base + 3, next + 2, base + 2, base + 3, next + 3, next + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Flat neon strip along the top of a wall. */
function glowStripGeometry(
  samples: Array<{ x: number; z: number; rx: number; rz: number }>,
  offset: number,
  y: number,
  width: number,
): THREE.BufferGeometry {
  const n = samples.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices: number[] = [];
  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const x = s.x + s.rx * offset;
    const z = s.z + s.rz * offset;
    positions.set([x - s.rx * width, y, z - s.rz * width], i * 6);
    positions.set([x + s.rx * width, y, z + s.rz * width], i * 6 + 3);
    uvs.set([0, i], i * 4);
    uvs.set([1, i], i * 4 + 2);
    if (i < n) {
      const base = i * 2;
      const next = base + 2;
      indices.push(base, next, base + 1, base + 1, next, next + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/* ---------- gates & gantry ---------- */

function makeCheckeredBanner(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  // checkered border top/bottom
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    for (let x = 0; x < 1024; x += 32) {
      ctx.fillStyle = (Math.floor(x / 32) + r) % 2 === 0 ? '#111019' : '#f4f2f7';
      ctx.fillRect(x, r * 16, 32, 16);
      ctx.fillRect(x, 160 - (r + 1) * 16, 32, 16);
    }
  }
  ctx.fillStyle = '#191026';
  ctx.fillRect(0, 48, 1024, 64);
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#ffb36b';
  ctx.shadowBlur = 18;
  ctx.fillText(text, 512, 82);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface BuiltTrack {
  group: THREE.Group;
  gates: Array<{ group: THREE.Group; number: number; mats: THREE.MeshStandardMaterial[] }>;
  finishLineMesh: THREE.Mesh;
}

export function buildTrackMeshes(track: TrackData): BuiltTrack {
  const group = new THREE.Group();
  const { samples, halfWidth, finish, gates, length } = track;

  // ---- asphalt surface ----
  const asphaltTex = makeAsphaltTexture();
  asphaltTex.repeat.set(1, length / 12);
  const roadGeo = ribbonGeometry(samples, halfWidth, length / 6, 0, 0);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.85,
    metalness: 0.0,
    emissive: 0x11101c,
    emissiveIntensity: 0.85,
  });
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.receiveShadow = true;
  group.add(road);

  // ---- neon edge rails (walls + glow strips) ----
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x2c2140, roughness: 0.8 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x2ee6c8,
    emissive: 0x2ee6c8,
    emissiveIntensity: 1.05,
    roughness: 0.4,
  });
  for (const side of [1, -1]) {
    const offset = (halfWidth + 0.55) * side;
    const wall = new THREE.Mesh(wallGeometry(samples, halfWidth, offset, 1.05), wallMat);
    wall.castShadow = true;
    group.add(wall);
    const glow = new THREE.Mesh(glowStripGeometry(samples, offset, 1.08, 0.42), glowMat);
    group.add(glow);
  }

  // ---- edge posts (instanced glowing dots) ----
  const postGeo = new THREE.BoxGeometry(0.34, 1.35, 0.34);
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x35f0d0,
    emissive: 0x35f0d0,
    emissiveIntensity: 1.8,
    roughness: 0.5,
  });
  const postCount = Math.floor(samples.length / 14);
  const posts = new THREE.InstancedMesh(postGeo, postMat, postCount * 2);
  const dummy = new THREE.Object3D();
  let pi = 0;
  for (let k = 0; k < postCount; k++) {
    const s = samples[Math.floor((k / postCount) * samples.length)];
    for (const side of [1, -1]) {
      dummy.position.set(s.x + s.rx * side * (halfWidth + 0.55), 0.67, s.z + s.rz * side * (halfWidth + 0.55));
      dummy.rotation.y = Math.atan2(s.tx, s.tz);
      dummy.updateMatrix();
      posts.setMatrixAt(pi++, dummy.matrix);
    }
  }
  posts.instanceMatrix.needsUpdate = true;
  group.add(posts);

  // ---- start / finish checkered band ----
  const checkerTex = makeCheckerTexture();
  checkerTex.repeat.set(1, 1);
  const lineGeo = new THREE.PlaneGeometry(halfWidth * 2, 2.6);
  lineGeo.rotateX(-Math.PI / 2);
  const lineMat = new THREE.MeshBasicMaterial({ map: checkerTex });
  const line = new THREE.Mesh(lineGeo, lineMat);
  const startHeading = Math.atan2(finish.tx, finish.tz);
  line.position.set(finish.x, 0.03, finish.z);
  line.rotation.y = startHeading;
  group.add(line);

  // ---- start / finish gantry ----
  const gantry = new THREE.Group();
  const heading = Math.atan2(finish.tx, finish.tz);
  const rightX = -finish.tz;
  const rightZ = finish.tx;

  const postGeo2 = new THREE.BoxGeometry(0.7, 7.6, 0.7);
  const postMat2 = new THREE.MeshStandardMaterial({ color: 0x1c1430, roughness: 0.6, metalness: 0.4 });
  for (const side of [1, -1]) {
    const post = new THREE.Mesh(postGeo2, postMat2);
    post.position.set(finish.x + rightX * side * (halfWidth + 1.4), 3.8, finish.z + rightZ * side * (halfWidth + 1.4));
    post.castShadow = true;
    gantry.add(post);
  }
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry((halfWidth + 1.4) * 2 + 0.7, 0.55, 0.55),
    new THREE.MeshStandardMaterial({
      color: 0x35f0d0,
      emissive: 0x35f0d0,
      emissiveIntensity: 1.6,
      roughness: 0.5,
    }),
  );
  // beam's local X spans across the track; local Z aligns with track direction
  beam.position.set(finish.x, 7.4, finish.z);
  beam.rotation.y = heading;
  gantry.add(beam);

  const bannerTex = makeCheckeredBanner('START / FINISH');
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(halfWidth * 2 + 2.4, 3.0),
    new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide }),
  );
  banner.position.set(finish.x, 6.1, finish.z);
  // face the banner toward the driver approaching the line
  banner.rotation.y = heading + Math.PI;
  gantry.add(banner);
  group.add(gantry);

  // ---- checkpoint gates ----
  const gateViews: BuiltTrack['gates'] = [];
  gates.forEach((g, idx) => {
    const gate = new THREE.Group();
    const rightX = -g.tz;
    const rightZ = g.tx;

    const postMat3 = new THREE.MeshStandardMaterial({ color: 0x1c1430, roughness: 0.6, metalness: 0.4 });
    const glowMats: THREE.MeshStandardMaterial[] = [];
    for (const side of [1, -1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.6, 0.55), postMat3);
      post.position.set(g.x + rightX * side * (halfWidth + 0.9), 2.8, g.z + rightZ * side * (halfWidth + 0.9));
      post.castShadow = true;
      gate.add(post);

      const capMat = new THREE.MeshStandardMaterial({
        color: 0x35f0d0,
        emissive: 0x35f0d0,
        emissiveIntensity: 2.2,
        roughness: 0.4,
      });
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.9), capMat);
      cap.position.set(g.x + rightX * side * (halfWidth + 0.9), 5.7, g.z + rightZ * side * (halfWidth + 0.9));
      gate.add(cap);
      glowMats.push(capMat);
    }

    const beamMat = new THREE.MeshStandardMaterial({
      color: 0x35f0d0,
      emissive: 0x35f0d0,
      emissiveIntensity: 1.5,
      roughness: 0.4,
      transparent: true,
      opacity: 0.9,
    });
    const beam2 = new THREE.Mesh(new THREE.BoxGeometry((halfWidth + 0.9) * 2, 0.3, 0.3), beamMat);
    beam2.position.set(g.x, 5.6, g.z);
    beam2.rotation.y = Math.atan2(g.tx, g.tz);
    gate.add(beam2);
    glowMats.push(beamMat);

    // floating number sprite
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(16,12,30,0.9)';
    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#35f0d0';
    ctx.stroke();
    ctx.fillStyle = '#d7fff7';
    ctx.font = 'bold 62px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), 64, 68);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sprite.position.set(g.x, 7.0, g.z);
    sprite.scale.set(2.4, 2.4, 1);
    gate.add(sprite);

    group.add(gate);
    gateViews.push({ group: gate, number: idx + 1, mats: glowMats });
  });

  return { group, gates: gateViews, finishLineMesh: line };
}