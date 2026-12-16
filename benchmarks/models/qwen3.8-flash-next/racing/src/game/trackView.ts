/**
 * Track meshes: road ribbon, barrier walls, neon edge strips, dashed center
 * line, start/finish gantry with checkered strip, checkpoint gates.
 */

import * as THREE from "three";
import type { Centerline, Vec2 } from "./trackGeometry";

export const ROAD_HALF = 10; // meters, half width of driving surface
export const WALL_OFFSET = ROAD_HALF + 0.6;

export interface TrackView {
  group: THREE.Group;
  gates: THREE.Group[]; // one per checkpoint, index = checkpoint number - 1
  gateCoreMats: THREE.MeshStandardMaterial[];
}

const COL_ROAD = 0x1a1e26;
const COL_EDGE = 0x22ccff;
const COL_CENTER = 0x2a2f3a;
const COL_GATE = 0x22ccff;
const COL_GATE_DONE = 0x22ff88;
const COL_FINISH = 0xffffff;

function offsetPoint(p: Vec2, n: Vec2, d: number): Vec2 {
  return { x: p.x + n.x * d, y: p.y + n.y * d };
}

/** Ribbon mesh between inner and outer offsets of the centerline. */
function ribbon(cl: Centerline, inner: number, outer: number, y: number, cols: number, _rows: number): THREE.BufferGeometry {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < cols; i++) {
    const idx = Math.floor((i / cols) * cl.n) % cl.n;
    const p = cl.pts[idx];
    const n = cl.normals[idx];
    const a = offsetPoint(p, n, inner);
    const b = offsetPoint(p, n, outer);
    vertices.push(a.x, y, a.y, b.x, y, b.y);
  }
  for (let i = 0; i < cols; i++) {
    const i2 = (i + 1) % cols;
    const a = i * 2;
    const b = i * 2 + 1;
    const c = i2 * 2;
    const d = i2 * 2 + 1;
    indices.push(a, b, d, a, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function wallGeometry(cl: Centerline, offset: number, height: number, flip: boolean): THREE.BufferGeometry {
  // vertical ribbon on one side
  const vertices: number[] = [];
  const indices: number[] = [];
  const cols = cl.n;
  for (let i = 0; i < cols; i++) {
    const p = cl.pts[i];
    const n = cl.normals[i];
    const o = flip ? -offset : offset;
    const base = offsetPoint(p, n, o);
    vertices.push(base.x, 0.02, base.y);
    vertices.push(base.x, height, base.y);
  }
  for (let i = 0; i < cols; i++) {
    const i2 = (i + 1) % cols;
    const a = i * 2;
    const b = i * 2 + 1;
    const c = i2 * 2;
    const d = i2 * 2 + 1;
    if (flip) indices.push(a, c, d, a, d, b);
    else indices.push(a, b, d, a, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a gantry (arch) over the road at centerline index `idx`.
 * Returns the group and the core material (for color feedback).
 */
function buildGantry(cl: Centerline, idx: number, label: string): { group: THREE.Group; coreMat: THREE.MeshStandardMaterial } {
  const p = cl.pts[idx];
  const n = cl.normals[idx];
  void n;
  const t = cl.tangents[idx];
  const group = new THREE.Group();
  const yaw = Math.atan2(t.y, t.x);
  group.position.set(p.x, 0, p.y);
  group.rotation.y = yaw;

  const coreMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: COL_GATE, emissiveIntensity: 1.6 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x121826, metalness: 0.6, roughness: 0.4 });

  const pillarGeo = new THREE.BoxGeometry(0.6, 5.5, 0.6);
  for (const side of [1, -1]) {
    const m = new THREE.Mesh(pillarGeo, pillarMat);
    m.position.set(0, 2.75, side * (ROAD_HALF + 0.2));
    m.castShadow = true;
    group.add(m);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 5.2, 0.12), coreMat);
    glow.position.set(0.35, 2.6, side * (ROAD_HALF + 0.2));
    group.add(glow);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, (ROAD_HALF + 0.2) * 2 + 0.6), pillarMat);
  beam.position.set(0, 5.9, 0);
  beam.castShadow = true;
  group.add(beam);
  const beamGlow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, (ROAD_HALF + 0.2) * 2 - 1), coreMat);
  beamGlow.position.set(0.45, 5.7, 0);
  group.add(beamGlow);

  // Label plane on the beam
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#050a12";
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = "#22ccff";
  ctx.font = "bold 80px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 256, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const labelMat = new THREE.MeshBasicMaterial({ map: tex });
  const labelPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.2), labelMat);
  labelPlane.position.set(0.8, 5.9, 0);
  labelPlane.rotation.y = -Math.PI / 2;
  group.add(labelPlane);

  return { group, coreMat };
}

export function buildTrackView(cl: Centerline): TrackView {
  const group = new THREE.Group();

  // Road surface
  const roadMat = new THREE.MeshStandardMaterial({ color: COL_ROAD, roughness: 0.85, metalness: 0.15 });
  const road = new THREE.Mesh(ribbon(cl, -ROAD_HALF, ROAD_HALF, 0.02, cl.n, 1), roadMat);
  road.receiveShadow = true;
  group.add(road);

  // Neon edge strips (both sides)
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: COL_EDGE, emissiveIntensity: 2.4 });
  for (const side of [1, -1]) {
    const off = side > 0 ? [ROAD_HALF - 0.7, ROAD_HALF - 0.35] : [-ROAD_HALF + 0.35, -ROAD_HALF + 0.7];
    const strip = new THREE.Mesh(ribbon(cl, off[0], off[1], 0.06, cl.n, 1), edgeMat);
    group.add(strip);
  }

  // Dashed center line
  const centerMat = new THREE.MeshStandardMaterial({ color: COL_CENTER, roughness: 0.6, metalness: 0.2, emissive: 0x111820, emissiveIntensity: 0.5 });
  const dashGeo = new THREE.PlaneGeometry(2.6, 0.3);
  const dashMesh = new THREE.InstancedMesh(dashGeo, centerMat, Math.floor(cl.n / 6));
  const m4 = new THREE.Matrix4();
  let count = 0;
  for (let i = 0; i < cl.n; i += 6) {
    const p = cl.pts[i];
    const t = cl.tangents[i];
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(t.x, 0, t.y));
    const scale = new THREE.Vector3(1, 1, 1);
    const pos = new THREE.Vector3(p.x, 0.055, p.y);
    m4.compose(pos, q, scale);
    dashMesh.setMatrixAt(count++, m4);
  }
  dashMesh.instanceMatrix.needsUpdate = true;
  group.add(dashMesh);

  // Barrier walls (both sides, two-sided material for robustness)
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x16202e,
    roughness: 0.6,
    metalness: 0.3,
    side: THREE.DoubleSide,
  });
  const wallL = new THREE.Mesh(wallGeometry(cl, WALL_OFFSET, 1.3, true), wallMat);
  const wallR = new THREE.Mesh(wallGeometry(cl, WALL_OFFSET, 1.3, false), wallMat);
  group.add(wallL, wallR);
  // Neon rail on top of walls
  const railMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x0088ff, emissiveIntensity: 1.5 });
  for (const side of [1, -1]) {
    const off = side > 0 ? WALL_OFFSET : -WALL_OFFSET;
    const rail = new THREE.Mesh(ribbon(cl, off - 0.15, off + 0.15, 1.32, cl.n, 1), railMat);
    group.add(rail);
  }

  // Start/finish: checkered strip
  const checker = document.createElement("canvas");
  checker.width = 64;
  checker.height = 16;
  const cctx = checker.getContext("2d")!;
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 4; j++) {
      cctx.fillStyle = (i + j) % 2 === 0 ? "#e8e8e8" : "#111111";
      cctx.fillRect(i * 4, j * 4, 4, 4);
    }
  }
  const checkerTex = new THREE.CanvasTexture(checker);
  checkerTex.colorSpace = THREE.SRGBColorSpace;
  const finishGeo = new THREE.PlaneGeometry(ROAD_HALF * 2, 3.5);
  finishGeo.rotateX(-Math.PI / 2);
  finishGeo.rotateZ(-Math.PI / 2); // length along track tangent
  const finishMat = new THREE.MeshBasicMaterial({ map: checkerTex });
  const finish = new THREE.Mesh(finishGeo, finishMat);
  const p0 = cl.pts[0];
  const t0 = cl.tangents[0];
  finish.position.set(p0.x + t0.x * 2.5, 0.07, p0.y + t0.y * 2.5);
  finish.rotation.y = Math.atan2(t0.y, t0.x);
  group.add(finish);

  // Start/finish gantry
  const gantry = buildGantry(cl, 0, "START / FINISH");
  gantry.coreMat.emissive.set(COL_FINISH);
  group.add(gantry.group);

  // Checkpoint gates (fraction of the loop)
  const gates: THREE.Group[] = [];
  const gateCoreMats: THREE.MeshStandardMaterial[] = [];
  const cpFractions = [0.2, 0.4, 0.6, 0.8];
  for (let k = 0; k < cpFractions.length; k++) {
    const idx = Math.floor(cpFractions[k] * cl.n) % cl.n;
    const g = buildGantry(cl, idx, `CP ${k + 1}`);
    gates.push(g.group);
    gateCoreMats.push(g.coreMat);
    group.add(g.group);
  }

  return { group, gates, gateCoreMats };
}

export function setGateState(mats: THREE.MeshStandardMaterial[], k: number, passed: boolean): void {
  mats[k].emissive.set(passed ? COL_GATE_DONE : COL_GATE);
}

export function resetGates(mats: THREE.MeshStandardMaterial[]): void {
  for (const m of mats) m.emissive.set(COL_GATE);
}
