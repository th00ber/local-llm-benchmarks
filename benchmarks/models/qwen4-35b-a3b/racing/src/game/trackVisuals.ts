import * as THREE from 'three';
import { CHECKPOINT_FRACTIONS, TRACK_HALF_WIDTH, TrackPath } from './track';

/* ------------------------------------------------------------------ */
/* Procedural textures                                                 */
/* ------------------------------------------------------------------ */

function makeAsphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#151221';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle noise.
  for (let i = 0; i < 900; i++) {
    const g = 18 + Math.random() * 22;
    ctx.fillStyle = `rgba(${g}, ${g}, ${g + 8}, 0.5)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Edge lines: cyan on the left (u=0), magenta on the right (u=1).
  ctx.fillStyle = '#00f0ff';
  ctx.fillRect(4, 0, 6, 256);
  ctx.fillStyle = '#ff5fd2';
  ctx.fillRect(246, 0, 6, 256);
  // Dashed white center line.
  ctx.fillStyle = 'rgba(230, 240, 255, 0.75)';
  for (let y = 0; y < 256; y += 64) {
    ctx.fillRect(125, y, 6, 34);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeOilTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(14, 7, 30, 0.98)');
  grad.addColorStop(0.55, 'rgba(10, 5, 24, 0.95)');
  grad.addColorStop(0.82, 'rgba(46, 16, 78, 0.6)');
  grad.addColorStop(1.0, 'rgba(46, 16, 78, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  // Iridescent sheen streaks.
  const sheen = ctx.createLinearGradient(20, 30, 100, 90);
  sheen.addColorStop(0, 'rgba(120, 60, 200, 0)');
  sheen.addColorStop(0.5, 'rgba(170, 100, 245, 0.5)');
  sheen.addColorStop(1, 'rgba(120, 60, 200, 0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.ellipse(64, 64, 44, 26, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Faint neon rim so the hazard reads clearly on dark asphalt.
  ctx.strokeStyle = 'rgba(168, 90, 255, 0.4)';
  ctx.lineWidth = 5;
  ctx.shadowColor = 'rgba(168, 90, 255, 0.8)';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();
  return new THREE.CanvasTexture(c);
}

function makeCheckerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const s = 16;
  for (let x = 0; x < 128 / s; x++) {
    for (let y = 0; y < 32 / s; y++) {
      // Muted white so the finish line does not bloom like a neon sign.
      ctx.fillStyle = (x + y) % 2 === 0 ? '#8fa2b8' : '#101018';
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Track geometry builders                                             */
/* ------------------------------------------------------------------ */

/** Flat ribbon that follows the track centerline. */
export function buildTrackSurface(path: TrackPath): THREE.Mesh {
  const hw = TRACK_HALF_WIDTH;
  const n = path.count;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const idx = i % n;
    const p = path.positionAt(idx);
    const s = path.sideAt(idx);
    const lx = p.x + s.x * hw;
    const lz = p.z + s.z * hw;
    const rx = p.x - s.x * hw;
    const rz = p.z - s.z * hw;
    positions.set([lx, 0, lz, rx, 0, rz], i * 6);
    const v = (i / n) * (path.length / 14); // tile texture along length
    uvs.set([0, v, 1, v], i * 4);
    if (i < n) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: makeAsphaltTexture(),
    roughness: 0.92,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.01;
  mesh.receiveShadow = true;
  return mesh;
}

/** Solid barrier wall along one side of the track (side = +1 left, -1 right). */
function buildWall(path: TrackPath, sideSign: 1 | -1): THREE.Mesh {
  const hw = TRACK_HALF_WIDTH + 0.6;
  const height = 1.15;
  const n = path.count;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const idx = i % n;
    const p = path.positionAt(idx);
    const s = path.sideAt(idx);
    const x = p.x + s.x * hw * sideSign;
    const z = p.z + s.z * hw * sideSign;
    positions.set([x, 0, z, x, height, z], i * 6);
    if (i < n) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0x141024,
    roughness: 0.6,
    metalness: 0.4,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Glowing neon strip along the top of a wall. */
function buildNeonStrip(path: TrackPath, sideSign: 1 | -1, color: number): THREE.Mesh {
  const hw = TRACK_HALF_WIDTH + 0.6;
  const n = path.count;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const indices: number[] = [];
  for (let i = 0; i <= n; i++) {
    const idx = i % n;
    const p = path.positionAt(idx);
    const s = path.sideAt(idx);
    const x = p.x + s.x * hw * sideSign;
    const z = p.z + s.z * hw * sideSign;
    positions.set([x, 1.15, z, x, 1.32, z], i * 6);
    if (i < n) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false, side: THREE.DoubleSide });
  return new THREE.Mesh(geo, mat);
}

export interface CheckpointGate {
  /** Material of the gate's glowing bar — turn green once passed. */
  barMaterial: THREE.MeshBasicMaterial;
  reset(): void;
}

function buildGate(
  path: TrackPath,
  fraction: number,
  color: number,
  pillarColor: number,
): { group: THREE.Group; barMaterial: THREE.MeshBasicMaterial } {
  const i = path.indexAtFraction(fraction);
  const p = path.positionAt(i);
  const s = path.sideAt(i);
  const tan = path.tangentAt(i);

  const group = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({
    color: pillarColor,
    roughness: 0.4,
    metalness: 0.6,
    emissive: pillarColor,
    emissiveIntensity: 0.25,
  });
  const barMaterial = new THREE.MeshBasicMaterial({ color, toneMapped: false });

  const halfSpan = TRACK_HALF_WIDTH + 1.6;
  for (const sign of [1, -1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7.5, 0.7), pillarMat);
    pillar.position.set(p.x + s.x * halfSpan * sign, 3.75, p.z + s.z * halfSpan * sign);
    pillar.castShadow = true;
    group.add(pillar);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 0.7, 0.55, 0.55), barMaterial);
  bar.position.set(p.x, 7.5, p.z);
  bar.rotation.y = Math.atan2(tan.x, tan.z);
  bar.castShadow = true;
  group.add(bar);

  // Thin glowing line across the road under the gate.
  const lineMat = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.85 });
  const lineGeo = new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 2, 0.8);
  lineGeo.rotateX(-Math.PI / 2); // lie flat: width along local X, depth along local Z
  const line = new THREE.Mesh(lineGeo, lineMat);
  // Rotate around Y so local X spans the road (perpendicular to the tangent).
  line.rotation.y = Math.atan2(tan.x, tan.z);
  line.position.set(p.x, 0.03, p.z);
  group.add(line);

  return { group, barMaterial };
}

export interface StartFinish {
  group: THREE.Group;
}

function buildStartFinish(path: TrackPath): StartFinish {
  const group = new THREE.Group();
  const i = 0;
  const p = path.positionAt(i);
  const tan = path.tangentAt(i);

  // Checkered line across the track.
  const checkerGeo = new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 2, 2.4);
  checkerGeo.rotateX(-Math.PI / 2); // lie flat: width along local X, depth along local Z
  const checker = new THREE.Mesh(
    checkerGeo,
    new THREE.MeshBasicMaterial({ map: makeCheckerTexture() }),
  );
  // Rotate around Y so the strip spans the road, perpendicular to the tangent.
  checker.rotation.y = Math.atan2(tan.x, tan.z);
  checker.position.set(p.x, 0.035, p.z);
  group.add(checker);

  // Start arch.
  const s = path.sideAt(i);
  const halfSpan = TRACK_HALF_WIDTH + 1.8;
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x00f0ff,
    roughness: 0.3,
    metalness: 0.7,
    emissive: 0x00f0ff,
    emissiveIntensity: 0.5,
  });
  for (const sign of [1, -1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9, 0.9), pillarMat);
    pillar.position.set(p.x + s.x * halfSpan * sign, 4.5, p.z + s.z * halfSpan * sign);
    pillar.castShadow = true;
    group.add(pillar);
  }
  const banner = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 0.9, 1.1, 0.7), pillarMat);
  banner.position.set(p.x, 9, p.z);
  banner.rotation.y = Math.atan2(tan.x, tan.z);
  banner.castShadow = true;
  group.add(banner);

  return { group };
}

/* ------------------------------------------------------------------ */
/* Obstacles                                                           */
/* ------------------------------------------------------------------ */

export type ObstacleKind = 'cone' | 'pylon' | 'oil';

export interface ObstacleSpec {
  kind: ObstacleKind;
  fraction: number;
  /** Lateral offset from centerline (positive = left). */
  lateral: number;
  radius: number;
}

/**
 * Hand-placed hazards spread around the circuit. Fractions avoid the
 * checkpoint gates (0.2 / 0.4 / 0.6 / 0.8) and the start line (0.0).
 */
export const OBSTACLE_SPECS: readonly ObstacleSpec[] = [
  { kind: 'cone', fraction: 0.09, lateral: -3.5, radius: 1.0 },
  { kind: 'cone', fraction: 0.12, lateral: 1.5, radius: 1.0 },
  { kind: 'cone', fraction: 0.15, lateral: -2.0, radius: 1.0 },
  { kind: 'oil', fraction: 0.30, lateral: 1.0, radius: 3.2 },
  { kind: 'pylon', fraction: 0.49, lateral: -2.5, radius: 1.6 },
  { kind: 'cone', fraction: 0.55, lateral: 2.5, radius: 1.0 },
  { kind: 'cone', fraction: 0.58, lateral: 4.5, radius: 1.0 },
  { kind: 'pylon', fraction: 0.69, lateral: 2.5, radius: 1.6 },
  { kind: 'oil', fraction: 0.90, lateral: -1.5, radius: 3.2 },
];

export interface Obstacle {
  kind: ObstacleKind;
  position: THREE.Vector3;
  radius: number;
  object: THREE.Object3D;
  /** Runtime state for knocked cones. */
  hit: boolean;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  fallen: boolean;
}

export function buildObstacles(path: TrackPath): Obstacle[] {
  const obstacles: Obstacle[] = [];
  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xff7a1a,
    emissive: 0xff5500,
    emissiveIntensity: 0.6,
    roughness: 0.5,
  });
  const coneStripeMat = new THREE.MeshBasicMaterial({ color: 0xfff2cc, toneMapped: false });
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x1a1030,
    roughness: 0.4,
    metalness: 0.6,
    emissive: 0xff2255,
    emissiveIntensity: 0.35,
  });
  const oilMat = new THREE.MeshBasicMaterial({
    map: makeOilTexture(),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });

  for (const spec of OBSTACLE_SPECS) {
    const i = path.indexAtFraction(spec.fraction);
    const p = path.positionAt(i);
    const s = path.sideAt(i);
    const pos = new THREE.Vector3(p.x + s.x * spec.lateral, 0, p.z + s.z * spec.lateral);

    let object: THREE.Object3D;
    if (spec.kind === 'cone') {
      const g = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 12), coneMat);
      cone.position.y = 0.7;
      cone.castShadow = true;
      g.add(cone);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.22, 12), coneStripeMat);
      stripe.position.y = 0.85;
      g.add(stripe);
      object = g;
    } else if (spec.kind === 'pylon') {
      const g = new THREE.Group();
      const block = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 2.2), pylonMat);
      block.position.y = 1.3;
      block.castShadow = true;
      g.add(block);
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.25, 2.4),
        new THREE.MeshBasicMaterial({ color: 0xff2255, toneMapped: false }),
      );
      cap.position.y = 2.7;
      g.add(cap);
      object = g;
    } else {
      // Bake the flat orientation into the geometry: with Euler order XYZ,
      // setting rotation.y on top of rotation.x = -PI/2 would tip the disc
      // vertical. A pre-rotated geometry keeps the generic yaw correct.
      const discGeo = new THREE.CircleGeometry(spec.radius, 32);
      discGeo.rotateX(-Math.PI / 2);
      const disc = new THREE.Mesh(discGeo, oilMat);
      disc.renderOrder = 2;
      // Hug the asphalt: just above the road surface (y=0.01), no depth write
      // so it never z-fights or appears to float. Stored in pos.y so
      // resetObstacles() restores the same height.
      pos.y = 0.03;
      object = disc;
    }
    object.position.copy(pos);
    obstacles.push({
      kind: spec.kind,
      position: pos.clone(),
      radius: spec.radius,
      object,
      hit: false,
      velocity: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      fallen: false,
    });
  }
  return obstacles;
}

/** Animate knocked cones (simple gravity + tumble). */
export function updateObstacles(obstacles: Obstacle[], dt: number): void {
  for (const o of obstacles) {
    if (o.kind !== 'cone' || !o.hit || o.fallen) continue;
    o.velocity.y -= 25 * dt;
    o.object.position.addScaledVector(o.velocity, dt);
    o.object.rotation.x += o.spin.x * dt;
    o.object.rotation.z += o.spin.z * dt;
    if (o.object.position.y <= 0.15) {
      o.object.position.y = 0.15;
      o.object.rotation.x = Math.PI / 2;
      o.fallen = true;
    }
  }
}

export function resetObstacles(obstacles: Obstacle[]): void {
  for (const o of obstacles) {
    o.hit = false;
    o.fallen = false;
    o.velocity.set(0, 0, 0);
    o.object.rotation.set(0, 0, 0);
    o.object.position.copy(o.position);
  }
}

/* ------------------------------------------------------------------ */
/* Assembled track                                                     */
/* ------------------------------------------------------------------ */

export interface TrackVisuals {
  group: THREE.Group;
  gates: CheckpointGate[];
}

export function buildTrack(path: TrackPath): TrackVisuals {
  const group = new THREE.Group();
  group.add(buildTrackSurface(path));
  group.add(buildWall(path, 1));
  group.add(buildWall(path, -1));
  group.add(buildNeonStrip(path, 1, 0x00f0ff));
  group.add(buildNeonStrip(path, -1, 0xff5fd2));
  group.add(buildStartFinish(path).group);

  const gates: CheckpointGate[] = [];
  for (const fraction of CHECKPOINT_FRACTIONS) {
    const { group: gateGroup, barMaterial } = buildGate(path, fraction, 0xff5fd2, 0x241a40);
    group.add(gateGroup);
    const initial = barMaterial.color.getHex();
    gates.push({
      barMaterial,
      reset() {
        barMaterial.color.setHex(initial);
      },
    });
  }

  return { group, gates };
}