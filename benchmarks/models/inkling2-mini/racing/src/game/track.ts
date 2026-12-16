import * as THREE from 'three';

export const TRACK_WIDTH = 16;
export const HALF_WIDTH = TRACK_WIDTH / 2;
export const SAMPLE_COUNT = 400;

export interface TrackData {
  curve: THREE.CatmullRomCurve3;
  samples: Array<{ x: number; z: number; fx: number; fz: number }>;
  length: number;
  group: THREE.Group;
  startPosition: { x: number; z: number; heading: number };
}

const CONTROL_POINTS: Array<[number, number]> = [
  [0, -150],
  [85, -132],
  [140, -78],
  [152, 2],
  [118, 82],
  [48, 108],
  [-32, 118],
  [-108, 96],
  [-152, 18],
  [-128, -74],
  [-66, -126],
];

function asphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#23242e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const g = 30 + Math.random() * 28;
    ctx.fillStyle = `rgb(${g},${g},${g + 10})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  ctx.fillStyle = '#0ff3ff';
  ctx.fillRect(0, 0, 10, 256);
  ctx.fillRect(246, 0, 10, 256);
  ctx.fillStyle = '#d9f36b';
  ctx.fillRect(122, 20, 12, 60);
  ctx.fillRect(122, 150, 12, 60);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function checkerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f5f5f5' : '#101018';
      ctx.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTrack(scene: THREE.Scene): TrackData {
  const group = new THREE.Group();
  const pts = CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const length = curve.getLength();
  const samples: TrackData['samples'] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const u = i / SAMPLE_COUNT;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u).normalize();
    samples.push({ x: p.x, z: p.z, fx: t.x, fz: t.z });
  }

  // asphalt ribbon
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const s = samples[i % SAMPLE_COUNT];
    const rx = -s.fz;
    const rz = s.fx;
    const nx = i / SAMPLE_COUNT;
    positions.push(s.x + rx * HALF_WIDTH, 0.02, s.z + rz * HALF_WIDTH);
    positions.push(s.x - rx * HALF_WIDTH, 0.02, s.z - rz * HALF_WIDTH);
    uvs.push(0, nx * 70);
    uvs.push(1, nx * 70);
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = ((i + 1) % SAMPLE_COUNT) * 2;
    const d = ((i + 1) % SAMPLE_COUNT) * 2 + 1;
    indices.push(a, c, b, b, c, d);
  }
  const asphaltGeo = new THREE.BufferGeometry();
  asphaltGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  asphaltGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  asphaltGeo.setIndex(indices);
  asphaltGeo.computeVertexNormals();
  const asphalt = new THREE.Mesh(
    asphaltGeo,
    new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.9, metalness: 0.1 })
  );
  asphalt.receiveShadow = true;
  group.add(asphalt);

  // continuous neon edge walls + pylons
  buildEdgeWall(group, samples, 1);
  buildEdgeWall(group, samples, -1);

  // --- start/finish line  // start/finish line
  const finishTex = checkerTexture();
  const s0 = samples[0];
  const finishGroup = new THREE.Group();
  finishGroup.position.set(s0.x, 0.06, s0.z);
  finishGroup.rotation.y = Math.atan2(s0.fx, s0.fz);
  const finish = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_WIDTH, 2.6),
    new THREE.MeshStandardMaterial({ map: finishTex, emissive: '#ffffff', emissiveIntensity: 0.25, roughness: 0.6 })
  );
  finish.rotation.x = -Math.PI / 2;
  finishGroup.add(finish);
  group.add(finishGroup);

  // start gantry
  const gantryGroup = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({
    color: '#181826', roughness: 0.4, metalness: 0.7, emissive: '#0ff3ff', emissiveIntensity: 0.6,
  });
  const postGeo = new THREE.CylinderGeometry(0.5, 0.5, 7, 10);
  const rx0 = -s0.fz;
  const rz0 = s0.fx;
  const postL = new THREE.Mesh(postGeo, postMat);
  postL.position.set(s0.x + rx0 * (HALF_WIDTH + 1.4), 3.5, s0.z + rz0 * (HALF_WIDTH + 1.4));
  const postR = new THREE.Mesh(postGeo, postMat);
  postR.position.set(s0.x - rx0 * (HALF_WIDTH + 1.4), 3.5, s0.z - rz0 * (HALF_WIDTH + 1.4));
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(TRACK_WIDTH + 4, 1.2, 1.4),
    new THREE.MeshStandardMaterial({ color: '#13131f', roughness: 0.35, metalness: 0.8, emissive: '#ffd166', emissiveIntensity: 0.9 })
  );
  beam.position.set(s0.x, 7, s0.z);
  beam.rotation.y = Math.atan2(s0.fx, s0.fz);
  gantryGroup.add(postL, postR, beam);
  gantryGroup.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  group.add(gantryGroup);

  // checkpoint gates (visuals)
  const checkpointUs = [0.2, 0.4, 0.6, 0.8];
  for (const u of checkpointUs) {
    const i = Math.floor(u * SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = samples[i];
    const rx = -s.fz;
    const rz = s.fx;
    const gate = new THREE.Group();
    const postGeo2 = new THREE.CylinderGeometry(0.35, 0.35, 4.4, 8);
    const postMat2 = new THREE.MeshStandardMaterial({
      color: '#1a1a28', roughness: 0.4, metalness: 0.6, emissive: '#0ff3ff', emissiveIntensity: 1.4,
    });
    const pl = new THREE.Mesh(postGeo2, postMat2);
    pl.position.set(s.x + rx * (HALF_WIDTH + 0.4), 2.2, s.z + rz * (HALF_WIDTH + 0.4));
    const pr = new THREE.Mesh(postGeo2, postMat2);
    pr.position.set(s.x - rx * (HALF_WIDTH + 0.4), 2.2, s.z - rz * (HALF_WIDTH + 0.4));
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.28, 10, 24),
      new THREE.MeshStandardMaterial({ color: '#101018', emissive: '#0ff3ff', emissiveIntensity: 2.2, roughness: 0.4 })
    );
    ring.position.set(s.x, 4.6, s.z);
    ring.rotation.y = Math.atan2(s.fx, s.fz);
    gate.add(pl, pr, ring);
    group.add(gate);
  }

  scene.add(group);

  const startU = 0.012;
  const sp = samples[Math.floor(startU * SAMPLE_COUNT)];
  return {
    curve,
    samples,
    length,
    group,
    startPosition: {
      x: sp.x,
      z: sp.z,
      heading: Math.atan2(sp.fx, sp.fz),
    },
  };
}



/** Continuous low edge wall with a glowing top strip and periodic pylons. */
function buildEdgeWall(group: THREE.Group, samples: TrackData['samples'], side: 1 | -1): void {
  const hw = HALF_WIDTH + 0.55;
  const wallHeight = 1.0;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const s = samples[i % SAMPLE_COUNT];
    const rx = -s.fz;
    const rz = s.fx;
    const x = s.x + rx * hw * side;
    const z = s.z + rz * hw * side;
    positions.push(x, 0, z, x, wallHeight, z);
    uvs.push(0, i * 0.4, 0, i * 0.4 + 1);
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = ((i + 1) % SAMPLE_COUNT) * 2;
    const d = ((i + 1) % SAMPLE_COUNT) * 2 + 1;
    indices.push(a, b, c, b, d, c);
  }
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  wallGeo.setIndex(indices);
  wallGeo.computeVertexNormals();
  const wall = new THREE.Mesh(
    wallGeo,
    new THREE.MeshStandardMaterial({ color: '#3a3d58', roughness: 0.6, metalness: 0.4, emissive: '#ff3d81', emissiveIntensity: 0.08, side: THREE.DoubleSide })
  );
  wall.receiveShadow = true;
  group.add(wall);

  // glowing top strip
  const stripPositions: number[] = [];
  const stripUVs: number[] = [];
  const stripIndices: number[] = [];
  const stripW = 0.42;
  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const s = samples[i % SAMPLE_COUNT];
    const rx = -s.fz;
    const rz = s.fx;
    const x = s.x + rx * (hw + 0.05 * side) * side;
    const z = s.z + rz * (hw + 0.05 * side) * side;
    stripPositions.push(x - rx * stripW, wallHeight + 0.03, z - rz * stripW);
    stripPositions.push(x + rx * stripW, wallHeight + 0.03, z + rz * stripW);
    stripUVs.push(0, i * 0.4, 1, i * 0.4);
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = ((i + 1) % SAMPLE_COUNT) * 2;
    const d = ((i + 1) % SAMPLE_COUNT) * 2 + 1;
    stripIndices.push(a, b, c, b, d, c);
  }
  const stripGeo = new THREE.BufferGeometry();
  stripGeo.setAttribute('position', new THREE.Float32BufferAttribute(stripPositions, 3));
  stripGeo.setAttribute('uv', new THREE.Float32BufferAttribute(stripUVs, 2));
  stripGeo.setIndex(stripIndices);
  stripGeo.computeVertexNormals();
  const strip = new THREE.Mesh(
    stripGeo,
    new THREE.MeshStandardMaterial({
      color: '#571730', emissive: '#ff3d81', emissiveIntensity: 1.9, roughness: 0.35, side: THREE.DoubleSide,
    })
  );
  group.add(strip);

  // periodic pylons
  const pylonGeo = new THREE.CylinderGeometry(0.2, 0.28, 2.3, 8);
  const pylonMat = new THREE.MeshStandardMaterial({
    color: '#181826', emissive: '#ff3d81', emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.6,
  });
  const every = SAMPLE_COUNT / 18;
  const pylons = new THREE.InstancedMesh(pylonGeo, pylonMat, 18);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3(1, 1, 1);
  let idx = 0;
  for (let k = 0; k < 18; k++) {
    const i = Math.floor(k * every) % SAMPLE_COUNT;
    const s = samples[i];
    const rx = -s.fz;
    const rz = s.fx;
    const x = s.x + rx * (hw + 0.05) * side;
    const z = s.z + rz * (hw + 0.05) * side;
    q.setFromAxisAngle(up, Math.atan2(s.fx, s.fz));
    m.compose(new THREE.Vector3(x, 1.15, z), q, v);
    pylons.setMatrixAt(idx++, m);
  }
  pylons.count = idx;
  pylons.castShadow = true;
  group.add(pylons);
}

export function pointAt(data: TrackData, u: number): { x: number; z: number; fx: number; fz: number; heading: number } {
  const i = ((Math.round(u * SAMPLE_COUNT) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  const s = data.samples[i];
  return { x: s.x, z: s.z, fx: s.fx, fz: s.fz, heading: Math.atan2(s.fx, s.fz) };
}
