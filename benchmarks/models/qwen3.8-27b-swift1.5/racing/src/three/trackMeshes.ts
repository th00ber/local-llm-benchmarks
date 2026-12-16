import * as THREE from 'three';
import { Track } from '../game/track';

export interface ObstacleView {
  group: THREE.Group;
  x: number;
  z: number;
  r: number; // collision radius
  hitT: number; // -1 = not hit, else seconds since hit
}

export interface TrackVisuals {
  group: THREE.Group;
  obstacles: ObstacleView[];
  gateArches: THREE.Group[]; // index-aligned with the gates passed in
}

export interface ObstacleSpec {
  t: number; // fraction around the loop
  lat: number; // signed lateral offset (positive = left of travel)
  kind: 'cone' | 'barrel';
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Builds every visible piece of the circuit: road surface, neon edge strips,
 * center dashes, start/finish line + gantry, checkpoint arches, perimeter
 * barriers and drivable obstacles.
 */
export function buildTrackVisuals(
  scene: THREE.Scene,
  track: Track,
  gateFracs: number[],
  obstacleSpecs: ObstacleSpec[]
): TrackVisuals {
  const group = new THREE.Group();
  scene.add(group);

  const HALF_W = 7;

  // --- Road surface --------------------------------------------------------
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x262b3a, roughness: 0.92, metalness: 0.12 });
  const road = new THREE.Mesh(ribbonGeometry(track, HALF_W, -HALF_W, 0.05), roadMat);
  road.receiveShadow = true;
  group.add(road);

  // --- Neon edge strips ------------------------------------------------------
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x2ee6ff, toneMapped: false });
  for (const s of [HALF_W + 0.28, -(HALF_W + 0.28)]) {
    const strip = new THREE.Mesh(ribbonGeometry(track, s + 0.24, s - 0.24, 0.1), stripMat);
    group.add(strip);
  }

  // --- Center dashed line (merged into one draw call) ------------------------
  const dashGeo = buildDashGeometry(track, 6);
  const dashes = new THREE.Mesh(dashGeo, new THREE.MeshBasicMaterial({ color: 0xdff3ff, toneMapped: false }));
  group.add(dashes);

  // --- Gates (checkpoint arches + start/finish gantry) ------------------------
  const gateArches: THREE.Group[] = [];
  const finishIndex = gateFracs.length - 1;
  gateFracs.forEach((frac, gi) => {
    const i = track.indexAtFrac(frac);
    const arch = buildGateArch(track, i, gi === finishIndex ? '#7df9ff' : '#ff5fa8', gi === finishIndex);
    group.add(arch);
    gateArches.push(arch);
  });

  // --- Perimeter barriers (instanced) ----------------------------------------
  addBarriers(group, track, HALF_W + 0.42);

  // --- Obstacles ---------------------------------------------------------------
  const obstacles: ObstacleView[] = obstacleSpecs.map((spec) => {
    const i = track.indexAtFrac(spec.t);
    const p = track.pointAt(i);
    const t = track.tangentAt(i);
    const x = p.x + t.z * spec.lat;
    const z = p.z - t.x * spec.lat;
    const g = spec.kind === 'cone' ? buildCone() : buildBarrel();
    g.position.set(x, 0, z);
    group.add(g);
    return { group: g, x, z, r: spec.kind === 'cone' ? 0.85 : 0.95, hitT: -1 };
  });

  return { group, obstacles, gateArches };
}

/** Ribbon geometry between two signed lateral offsets of the centerline. */
function ribbonGeometry(track: Track, sLeft: number, sRight: number, y: number): THREE.BufferGeometry {
  const n = track.count;
  const positions = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const p = track.pointAt(i);
    const t = track.tangentAt(i);
    // left-of-travel vector
    const lx = t.z;
    const lz = -t.x;
    positions[i * 6 + 0] = p.x + lx * sLeft;
    positions[i * 6 + 1] = y;
    positions[i * 6 + 2] = p.z + lz * sLeft;
    positions[i * 6 + 3] = p.x + lx * sRight;
    positions[i * 6 + 4] = y;
    positions[i * 6 + 5] = p.z + lz * sRight;
  }
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = ((i + 1) % n) * 2;
    const d = ((i + 1) % n) * 2 + 1;
    indices.push(a, b, c, b, d, c);
  }
  const idxData = Uint32Array.from(indices);
  const idxAttr = new THREE.BufferAttribute(idxData, 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(idxAttr);
  geo.computeVertexNormals();
  // Ensure the surface faces up.
  if (geo.getAttribute('normal').getY(0) < 0) {
    for (let k = 0; k < idxData.length; k += 3) {
      const tmp = idxData[k];
      idxData[k] = idxData[k + 2];
      idxData[k + 2] = tmp;
    }
    idxAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

function buildDashGeometry(track: Track, stepSamples: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0, v = 0; i < track.count; i += stepSamples, v++) {
    const p = track.pointAt(i);
    const t = track.tangentAt(i);
    const lx = t.z;
    const lz = -t.x;
    const hw = 0.18; // half width of the dash
    const hl = 0.9; // half length
    positions.push(
      p.x + lx * hw - t.x * hl, 0.08, p.z + lz * hw - t.z * hl,
      p.x - lx * hw - t.x * hl, 0.08, p.z - lz * hw - t.z * hl,
      p.x - lx * hw + t.x * hl, 0.08, p.z - lz * hw + t.z * hl,
      p.x + lx * hw + t.x * hl, 0.08, p.z + lz * hw + t.z * hl
    );
    const a = v * 4;
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(indices), 1));
  geo.computeVertexNormals();
  return geo;
}

function buildGateArch(track: Track, i: number, colorHex: string, isFinish: boolean): THREE.Group {
  const p = track.pointAt(i);
  const t = track.tangentAt(i);
  const yaw = Math.atan2(t.x, t.z);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex), toneMapped: false });
  const arch = new THREE.Group();
  arch.position.set(p.x, 0, p.z);
  arch.quaternion.setFromAxisAngle(UP, yaw);

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.4, 0.55), mat);
    // local +X is the track's left direction after this yaw
    pillar.position.set(side * (7 + 0.9), 1.7, 0);
    arch.add(pillar);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(7 * 2 + 2.4, 0.5, 0.5), mat);
  bar.position.set(0, 3.5, 0);
  arch.add(bar);

  if (isFinish) {
    // Gantry banner with procedurally drawn neon title text.
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 192;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 1024, 192);
    const grad = ctx.createLinearGradient(0, 0, 1024, 0);
    grad.addColorStop(0, '#35e6ff');
    grad.addColorStop(1, '#ff5fa8');
    ctx.fillStyle = grad;
    ctx.font = 'bold 96px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#35e6ff';
    ctx.shadowBlur = 24;
    ctx.fillText('NEON DAWN GP', 512, 96);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 2.4),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, side: THREE.DoubleSide })
    );
    banner.position.set(0, 5.0, -0.4); // faces approaching drivers (local -Z is behind the line)
    arch.add(banner);
  }

  return arch;
}

function addBarriers(group: THREE.Group, track: Track, edgeOffset: number): void {
  const step = 4;
  const perSide = Math.floor(track.count / step);
  const total = perSide * 2;
  const bodyGeo = new THREE.BoxGeometry(1, 1.15, 0.5);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x39415c, roughness: 0.6, metalness: 0.5 });
  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, total);
  bodies.castShadow = true;
  bodies.receiveShadow = true;

  const stripGeo = new THREE.BoxGeometry(1, 0.14, 0.62);
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x2ee6ff, toneMapped: false });
  const strips = new THREE.InstancedMesh(stripGeo, stripMat, total);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();

  let idx = 0;
  for (const s of [edgeOffset, -edgeOffset]) {
    for (let i = 0; i < track.count; i += step) {
      const p1 = track.pointAt(i);
      const t1 = track.tangentAt(i);
      const p2 = track.pointAt(i + step);
      const t2 = track.tangentAt(i + step);
      const ax = p1.x + t1.z * s;
      const az = p1.z - t1.x * s;
      const bx = p2.x + t2.z * s;
      const bz = p2.z - t2.x * s;
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(-dz, dx);
      q.setFromAxisAngle(UP, yaw);

      pos.set((ax + bx) / 2, 0.575, (az + bz) / 2);
      scl.set(len * 1.18 + 0.3, 1.15, 0.5);
      m.compose(pos, q, scl);
      bodies.setMatrixAt(idx, m);

      pos.y = 1.26;
      scl.set(len * 1.18 + 0.3, 0.14, 0.62);
      m.compose(pos, q, scl);
      strips.setMatrixAt(idx, m);
      idx++;
    }
  }
  group.add(bodies, strips);
}

function buildCone(): THREE.Group {
  const g = new THREE.Group();
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff7a2f, roughness: 0.5 });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 14), coneMat);
  cone.position.y = 0.75;
  cone.castShadow = true;
  g.add(cone);
  const band = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.98, 14),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  );
  band.position.y = 0.75;
  g.add(band);
  return g;
}

function buildBarrel(): THREE.Group {
  const g = new THREE.Group();
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x2b4f9e, roughness: 0.45, metalness: 0.4 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.3, 14), barrelMat);
  barrel.position.y = 0.65;
  barrel.castShadow = true;
  g.add(barrel);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.3, 14),
    new THREE.MeshBasicMaterial({ color: 0x35e6ff, toneMapped: false })
  );
  band.position.y = 0.78;
  g.add(band);
  return g;
}
