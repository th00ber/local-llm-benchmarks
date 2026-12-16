import * as THREE from 'three';
import { TrackCurve } from './trackMath';
import { ROAD_HALF_WIDTH, CHECKPOINT_FRACTIONS } from './trackLayout';

/**
 * Builds the visible track: road ribbon, neon edge lines, dashed center line,
 * barrier walls, start/finish line + gantry, and checkpoint light gates.
 */

export interface TrackMeshes {
  group: THREE.Group;
  dispose(): void;
}

export function buildTrack(curve: TrackCurve): TrackMeshes {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const halfW = ROAD_HALF_WIDTH;

  // ---------- Road surface ----------
  // Neutral grey tarmac, clearly distinct from the blue neon terrain. The
  // asphalt texture is also used as an emissive map so the road self-illuminates
  // (the low dawn sun barely grazes it) and always reads as solid grey asphalt
  // rather than another patch of dark blue ground.
  const asphaltTex = makeAsphaltTexture();
  // Full road width: centred ribbon spanning -halfW..+halfW (16 units).
  const roadGeo = buildRibbon(curve, 0, 0, 2 * halfW, 2);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    color: 0xffffff,
    // Cool neutral self-emission so the road reads as solid grey asphalt and
    // the pink dawn ambient doesn't wash it out.
    emissive: 0x9a9ab2,
    emissiveMap: asphaltTex,
    emissiveIntensity: 0.55,
    roughness: 0.95,
    metalness: 0.0,
  });
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.receiveShadow = true;
  group.add(road);
  disposables.push(roadGeo, roadMat, asphaltTex);

  // ---------- Neon edge lines ----------
  const edgeGeoL = buildRibbon(curve, halfW - 0.55, 0.02, 0.3);
  const edgeGeoR = buildRibbon(curve, -(halfW - 0.55), 0.02, 0.3);
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x06222a,
    emissive: 0x35f0ff,
    emissiveIntensity: 1.8,
    roughness: 0.4,
  });
  const edgeL = new THREE.Mesh(edgeGeoL, edgeMat);
  const edgeR = new THREE.Mesh(edgeGeoR, edgeMat);
  group.add(edgeL, edgeR);
  disposables.push(edgeGeoL, edgeGeoR, edgeMat);

  // ---------- Dashed center line ----------
  const dashGeo = new THREE.PlaneGeometry(0.32, 2.4);
  dashGeo.rotateX(-Math.PI / 2); // bake flat: normal up, width along local X
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x2a0a2a,
    emissive: 0xff3df0,
    emissiveIntensity: 2.0,
    roughness: 0.5,
  });
  const dashCount = Math.floor(curve.length / 11);
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const scaleV = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < dashCount; i++) {
    const s = (i / dashCount) * curve.length;
    const p = curve.pointAt(s);
    const t = curve.tangentAt(s);
    const yaw = Math.atan2(t.x, t.z);
    q.setFromAxisAngle(up, yaw);
    m4.compose(new THREE.Vector3(p.x, 0.03, p.z), q, scaleV);
    dashes.setMatrixAt(i, m4);
  }
  dashes.instanceMatrix.needsUpdate = true;
  group.add(dashes);
  disposables.push(dashGeo, dashMat);

  // ---------- Barrier walls ----------
  const barrierGeo = buildWall(curve, halfW + 1.5, 1.15);
  const barrierMat = new THREE.MeshStandardMaterial({
    color: 0x1b1836,
    roughness: 0.6,
    metalness: 0.35,
  });
  const barrier = new THREE.Mesh(barrierGeo, barrierMat);
  barrier.castShadow = true;
  barrier.receiveShadow = true;
  group.add(barrier);
  disposables.push(barrierGeo, barrierMat);

  // Neon strip on top of the barriers.
  const stripGeo = buildRibbon(curve, halfW + 1.5, 1.18, 0.22);
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0x201030,
    emissive: 0xff3df0,
    emissiveIntensity: 2.0,
  });
  const strip = new THREE.Mesh(stripGeo, stripMat);
  group.add(strip);
  disposables.push(stripGeo, stripMat);

  // ---------- Start / finish line ----------
  const startGroup = buildStartFinish(curve, disposables);
  group.add(startGroup);

  // ---------- Checkpoint gates ----------
  for (let i = 1; i < CHECKPOINT_FRACTIONS.length; i++) {
    const gate = buildCheckpointGate(curve, CHECKPOINT_FRACTIONS[i], disposables);
    group.add(gate);
  }

  return {
    group,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// ---------------------------------------------------------------------------

/**
 * Flat ribbon along the track: for each sample, two vertices at
 * center ± normal * (offset ± width/2). `offset` shifts the ribbon laterally,
 * `width` is its lateral size, `y` the height.
 */
function buildRibbon(
  curve: TrackCurve,
  offset: number,
  y: number,
  width: number,
  uRepeat = 1,
): THREE.BufferGeometry {
  const n = curve.sampleCount;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];
  const vScale = 1 / 8; // texture repeat scale along the track

  for (let i = 0; i < n; i++) {
    const p = curve.samples[i];
    const nrm = curve.normals[i];
    const inner = offset - width / 2;
    const outer = offset + width / 2;
    positions[i * 6 + 0] = p.x + nrm.x * inner;
    positions[i * 6 + 1] = y;
    positions[i * 6 + 2] = p.z + nrm.z * inner;
    positions[i * 6 + 3] = p.x + nrm.x * outer;
    positions[i * 6 + 4] = y;
    positions[i * 6 + 5] = p.z + nrm.z * outer;
    uvs[i * 4 + 0] = 0;
    uvs[i * 4 + 1] = curve.cumLength[i] * vScale;
    uvs[i * 4 + 2] = uRepeat;
    uvs[i * 4 + 3] = curve.cumLength[i] * vScale;
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = ((i + 1) % n) * 2;
    const d = ((i + 1) % n) * 2 + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Vertical wall ribbon (barrier): 4 vertices per sample (bottom/inner,
 * bottom/outer, top/inner, top/outer) forming two quads per segment.
 */
function buildWall(curve: TrackCurve, offset: number, height: number): THREE.BufferGeometry {
  const n = curve.sampleCount;
  const width = 0.5;
  const positions = new Float32Array(n * 4 * 3);
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const p = curve.samples[i];
    const nrm = curve.normals[i];
    const inner = offset - width / 2;
    const outer = offset + width / 2;
    const base = i * 12;
    positions[base + 0] = p.x + nrm.x * inner;
    positions[base + 1] = 0;
    positions[base + 2] = p.z + nrm.z * inner;
    positions[base + 3] = p.x + nrm.x * outer;
    positions[base + 4] = 0;
    positions[base + 5] = p.z + nrm.z * outer;
    positions[base + 6] = p.x + nrm.x * inner;
    positions[base + 7] = height;
    positions[base + 8] = p.z + nrm.z * inner;
    positions[base + 9] = p.x + nrm.x * outer;
    positions[base + 10] = height;
    positions[base + 11] = p.z + nrm.z * outer;
  }
  for (let i = 0; i < n; i++) {
    const i0 = i * 4;
    const i1 = ((i + 1) % n) * 4;
    // Bottom quad.
    indices.push(i0, i1, i0 + 1, i0 + 1, i1, i1 + 1);
    // Top quad.
    indices.push(i0 + 2, i0 + 3, i1 + 2, i0 + 3, i1 + 3, i1 + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeAsphaltTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let s = 31337;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  // Base asphalt: light neutral grey (deliberately NOT blue, so it reads as
  // real tarmac against the dark blue neon terrain).
  ctx.fillStyle = '#0c222a';
  ctx.fillRect(0, 0, size, size);
  // Large tonal patches (subtle wear / oxidation variation).
  for (let i = 0; i < 30; i++) {
    const cx = rnd() * size;
    const cy = rnd() * size;
    const r = 40 + rnd() * 100;
    const dark = rnd() < 0.5;
    const v = dark ? 110 : 190;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${v}, ${v}, ${v + 4}, 0.05)`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0.1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fine aggregate grain: thousands of tiny light + dark speckles (neutral).
  for (let i = 0; i < 14000; i++) {
    const light = rnd() < 0.5;
    const v = light ? 200 + Math.floor(rnd() * 55) : 90 + Math.floor(rnd() * 50);
    ctx.fillStyle = `rgba(${v}, ${v}, ${v + 3}, ${0.16 + rnd() * 0.28})`;
    const sz = rnd() * 2;
    ctx.fillRect(rnd() * size, rnd() * size, sz, sz);
  }
  // Cracks: thin dark branching polylines.
  ctx.strokeStyle = 'rgba(133, 59, 103, 0.55)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 20; i++) {
    let x = rnd() * size;
    let y = rnd() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const segs = 4 + Math.floor(rnd() * 7);
    for (let j = 0; j < segs; j++) {
      x += (rnd() - 0.5) * 70;
      y += (rnd() - 0.5) * 70;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStartFinish(curve: TrackCurve, disposables: Array<{ dispose(): void }>): THREE.Group {
  const group = new THREE.Group();
  const p = curve.samples[0];
  const nrm = curve.normals[0];
  const halfW = ROAD_HALF_WIDTH;

  // Checkered strip: 2 rows x 14 columns.
  const cols = 14;
  const rows = 2;
  const cw = (halfW * 2) / cols;
  const ch = 1.4;
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, emissive: 0x888888, emissiveIntensity: 0.25 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x101018, emissive: 0x000000 });
  disposables.push(whiteMat, blackMat);
  const quadGeo = new THREE.PlaneGeometry(cw, ch);
  quadGeo.rotateX(-Math.PI / 2); // bake flat: normal up, width along local X
  disposables.push(quadGeo);
  const yaw = Math.atan2(curve.tangents[0].x, curve.tangents[0].z);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const mat = (r + c) % 2 === 0 ? whiteMat : blackMat;
      const quad = new THREE.Mesh(quadGeo, mat);
      const lateral = -halfW + cw * (c + 0.5);
      const along = (r - (rows - 1) / 2) * ch;
      const t = curve.tangents[0];
      quad.position.set(
        p.x + nrm.x * lateral + t.x * along,
        0.04,
        p.z + nrm.z * lateral + t.z * along,
      );
      quad.rotation.y = yaw;
      quad.receiveShadow = true;
      group.add(quad);
    }
  }

  // Gantry: two pillars + beam with START / FINISH sign.
  const pillarGeo = new THREE.BoxGeometry(1.2, 7.5, 1.2);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x232048, roughness: 0.5, metalness: 0.4 });
  disposables.push(pillarGeo, pillarMat);
  const pillarL = new THREE.Mesh(pillarGeo, pillarMat);
  pillarL.position.set(p.x + nrm.x * (halfW + 1.5), 3.75, p.z + nrm.z * (halfW + 1.5));
  const pillarR = new THREE.Mesh(pillarGeo, pillarMat);
  pillarR.position.set(p.x - nrm.x * (halfW + 1.5), 3.75, p.z - nrm.z * (halfW + 1.5));
  pillarL.castShadow = true;
  pillarR.castShadow = true;
  group.add(pillarL, pillarR);

  const beamGeo = new THREE.BoxGeometry(halfW * 2 + 4, 2.2, 1.0);
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x191636, roughness: 0.5, metalness: 0.3 });
  disposables.push(beamGeo, beamMat);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(p.x, 7.6, p.z);
  beam.rotation.y = yaw;
  beam.castShadow = true;
  group.add(beam);

  // Sign face on the beam.
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0b0920';
  ctx.fillRect(0, 0, 1024, 128);
  ctx.font = 'bold 84px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#35f0ff';
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#35f0ff';
  ctx.fillText('START  /  FINISH', 512, 68);
  const signTex = new THREE.CanvasTexture(canvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signGeo = new THREE.PlaneGeometry(halfW * 2 + 3.4, 1.9);
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
  disposables.push(signTex, signGeo, signMat);
  const sign = new THREE.Mesh(signGeo, signMat);
  sign.position.set(p.x, 7.6, p.z);
  sign.rotation.y = yaw + Math.PI; // face the approaching driver
  group.add(sign);

  return group;
}

function buildCheckpointGate(curve: TrackCurve, fraction: number, disposables: Array<{ dispose(): void }>): THREE.Group {
  const group = new THREE.Group();
  const s = fraction * curve.length;
  const p = curve.pointAt(s);
  const nrm = curve.normalAt(s);
  const halfW = ROAD_HALF_WIDTH;
  const yaw = Math.atan2(curve.tangentAt(s).x, curve.tangentAt(s).z);

  const postGeo = new THREE.CylinderGeometry(0.45, 0.55, 5.2, 10);
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x141230,
    emissive: 0x35f0ff,
    emissiveIntensity: 1,
    roughness: 0.4,
  });
  disposables.push(postGeo, postMat);
  const postL = new THREE.Mesh(postGeo, postMat);
  postL.position.set(p.x + nrm.x * (halfW + 1.2), 2.6, p.z + nrm.z * (halfW + 1.2));
  const postR = new THREE.Mesh(postGeo, postMat);
  postR.position.set(p.x - nrm.x * (halfW + 1.2), 2.6, p.z - nrm.z * (halfW + 1.2));
  postL.castShadow = true;
  postR.castShadow = true;
  group.add(postL, postR);

  // Translucent light gate across the road.
  const gateGeo = new THREE.PlaneGeometry(halfW * 2 + 1.5, 4.6);
  const gateMat = new THREE.MeshBasicMaterial({
    color: 0x35f0ff,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(gateGeo, gateMat);
  const gate = new THREE.Mesh(gateGeo, gateMat);
  gate.position.set(p.x, 2.5, p.z);
  gate.rotation.y = yaw; // width spans the road, faces the driver
  group.add(gate);

  // Top beam.
  const beamGeo = new THREE.BoxGeometry(halfW * 2 + 3, 0.5, 0.5);
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0x101028,
    emissive: 0x35f0ff,
    emissiveIntensity: 1.4,
  });
  disposables.push(beamGeo, beamMat);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(p.x, 5.1, p.z);
  beam.rotation.y = yaw;
  group.add(beam);

  return group;
}
