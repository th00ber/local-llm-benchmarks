/**
 * Environment: ground plane, sky dome, distant city, billboards, light poles,
 * obstacles (cones + energy pylons). All procedural.
 */

import * as THREE from "three";
import type { Centerline } from "./trackGeometry";
import { ROAD_HALF, WALL_OFFSET } from "./trackView";

export const SKY_COLOR_HORIZON = 0xff9d6b; // early-morning glow
export const SKY_COLOR_ZENITH = 0x213247;

export interface Obstacle {
  x: number;
  y: number;
  radius: number;
  mesh: THREE.Object3D;
}

export interface Scenery {
  group: THREE.Group;
  obstacles: Obstacle[];
}

/** Deterministic pseudo-random generator (seeded). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSkyDome(radius: number): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#0b1524");
  grad.addColorStop(0.45, "#1d2c40");
  grad.addColorStop(0.72, "#4b3b52");
  grad.addColorStop(0.88, "#c06a45");
  grad.addColorStop(1, "#ffc98a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), mat);
  dome.position.y = -20;
  return dome;
}

function makeGround(): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#12161d";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "#1d2735";
  ctx.lineWidth = 1;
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
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(30, 30);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 1, metalness: 0.05 });
  const g = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), mat);
  g.rotation.x = -Math.PI / 2;
  g.receiveShadow = true;
  g.position.set(95, 0, 130);
  return g;
}

function makeBillboard(text: string, color: string): THREE.Group {
  const group = new THREE.Group();
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#060a12";
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = color;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.fillStyle = color;
  ctx.font = "bold 64px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  panel.position.y = 8;
  group.add(panel);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.7 });
  for (const s of [-4, 4]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8, 0.4), postMat);
    post.position.set(0, 4, s);
    post.castShadow = true;
    group.add(post);
  }
  return group;
}

function makeCone(): THREE.Group {
  const g = new THREE.Group();
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xff6622, emissiveIntensity: 0.9, roughness: 0.6 });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.4, 14), coneMat);
  cone.position.y = 0.7;
  cone.castShadow = true;
  g.add(cone);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.15, 1.4), coneMat);
  base.position.y = 0.08;
  g.add(base);
  return g;
}

function makePylon(): THREE.Group {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff3366, emissiveIntensity: 2.6 });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 3.2, 8), coreMat);
  core.position.y = 1.6;
  core.castShadow = true;
  g.add(core);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x0a0f16, metalness: 0.7, roughness: 0.3 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.12, 8, 24), ringMat);
  ring.position.y = 1.6;
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const light = new THREE.PointLight(0xff3366, 60, 25, 2);
  light.position.y = 1.6;
  g.add(light);
  return g;
}

/**
 * Build all environment objects around the centerline.
 * Obstacles are placed ON the road so they affect driving.
 */
export function buildScenery(cl: Centerline): Scenery {
  const group = new THREE.Group();
  const rnd = mulberry32(1337);
  const center = { x: 95, y: 130 };

  group.add(makeSkyDome(1200));
  group.add(makeGround());

  // Distant city: instanced boxes ringed around the track
  const cityMat = new THREE.MeshStandardMaterial({ color: 0x0d1220, roughness: 0.85, metalness: 0.25 });
  const count = 160;
  const cityMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), cityMat, count);
  const windowMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x88bbff, emissiveIntensity: 1.1 });
  const windowMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), windowMat, count);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + rnd() * 0.05;
    const rad = 320 + rnd() * 380;
    const x = center.x + Math.cos(ang) * rad;
    const y = center.y + Math.sin(ang) * rad * 0.75;
    const h = 15 + rnd() * 45;
    const w = 10 + rnd() * 22;
    const d = 10 + rnd() * 22;
    m4.compose(new THREE.Vector3(x, h / 2, y), q, new THREE.Vector3(w, h, d));
    cityMesh.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(x + w * 0.52, h * 0.75, y), q, new THREE.Vector3(0.3, h * 0.3, d * 0.9));
    windowMesh.setMatrixAt(i, m4);
  }
  cityMesh.instanceMatrix.needsUpdate = true;
  windowMesh.instanceMatrix.needsUpdate = true;
  cityMesh.castShadow = false;
  group.add(cityMesh, windowMesh);

  // Light poles outside the barriers
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1c2636, metalness: 0.5, roughness: 0.5 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xaad4ff, emissiveIntensity: 2.2 });
  const poleGeo = new THREE.BoxGeometry(0.3, 6, 0.3);
  const bulbGeo = new THREE.BoxGeometry(0.8, 0.2, 0.4);
  const nPoles = Math.floor(cl.n / 30);
  for (let i = 0; i < nPoles; i++) {
    const idx = Math.floor((i / nPoles) * cl.n) % cl.n;
    const p = cl.pts[idx];
    const n = cl.normals[idx];
    const pos = { x: p.x + n.x * (WALL_OFFSET + 2.2), y: p.y + n.y * (WALL_OFFSET + 2.2) };
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(pos.x, 3, pos.y);
    pole.castShadow = true;
    group.add(pole);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    const inward = { x: -n.x, y: -n.y };
    bulb.position.set(pos.x + inward.x * 0.8, 5.9, pos.y + inward.y * 0.8);
    group.add(bulb);
  }

  // Billboards
  const bb1 = makeBillboard("NEON RUSH", "#22ccff");
  bb1.position.set(cl.pts[10].x, 0, cl.pts[10].y + ROAD_HALF + 14);
  bb1.rotation.y = -Math.PI / 2;
  group.add(bb1);

  const idx3 = Math.floor(0.45 * cl.n);
  const p3 = cl.pts[idx3];
  const n3 = cl.normals[idx3];
  const bb2 = makeBillboard("GO!", "#ff3366");
  bb2.position.set(p3.x + n3.x * (WALL_OFFSET + 8), 0, p3.y + n3.y * (WALL_OFFSET + 8));
  bb2.rotation.y = Math.atan2(n3.y, n3.x) + Math.PI / 2;
  group.add(bb2);

  // Obstacles on the road (positions given as fraction of loop + lateral offset)
  const obstacles: Obstacle[] = [];
  const placements: Array<[number, number, "cone" | "pylon"]> = [
    [0.055, 2.5, "cone"],
    [0.075, -2.5, "cone"],
    [0.13, 0, "pylon"],
    [0.33, 3, "cone"],
    [0.47, -3, "cone"],
    [0.62, 0, "pylon"],
    [0.86, 2, "cone"],
    [0.92, -2, "cone"],
  ];
  for (const [frac, lat, kind] of placements) {
    const idx = Math.floor(frac * cl.n) % cl.n;
    const p = cl.pts[idx];
    const n = cl.normals[idx];
    const obj = kind === "cone" ? makeCone() : makePylon();
    const x = p.x + n.x * lat;
    const y = p.y + n.y * lat;
    obj.position.set(x, 0, y);
    group.add(obj);
    obstacles.push({ x, y, radius: kind === "pylon" ? 1.6 : 1.2, mesh: obj });
  }

  return { group, obstacles };
}
