/**
 * The player car: a recognizable futuristic arcade car built from geometry.
 * Forward = +X. Scene space is (x, z); yaw = -heading makes the nose face the
 * direction of travel: nose after yaw -h is (cos h, -sin h) in (x, z), which
 * equals the physics direction (cos h, sin h) mapped into the scene.
 */

import * as THREE from "three";
import type { CarState } from "./physics";

export interface CarView {
  group: THREE.Group;
  frontWheelPivots: THREE.Group[];
  rearWheels: THREE.Mesh[];
  tailLightMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
}

const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.32, 24);
wheelGeo.rotateX(Math.PI / 2); // axis along Z (car width)
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0b0b12, roughness: 0.9 });
const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.34, 12);
rimGeo.rotateX(Math.PI / 2);
const rimMat = new THREE.MeshStandardMaterial({
  color: 0x111111,
  metalness: 0.8,
  roughness: 0.3,
  emissive: 0x2277ff,
  emissiveIntensity: 0.5,
});

function addMesh(parent: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rotX = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.x = rotX;
  m.castShadow = true;
  parent.add(m);
  return m;
}

export function createCarView(neonColor: number): CarView {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x14202e,
    metalness: 0.7,
    roughness: 0.25,
    emissive: 0x0a2233,
    emissiveIntensity: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x000000,
    emissive: neonColor,
    emissiveIntensity: 2.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x101820,
    metalness: 0.9,
    roughness: 0.15,
    emissive: 0x22aaff,
    emissiveIntensity: 0.35,
  });

  // Chassis (low wedge)
  addMesh(group, new THREE.BoxGeometry(3.9, 0.4, 1.7), bodyMat, 0, 0.5, 0);
  // Nose slope
  const nose = addMesh(group, new THREE.BoxGeometry(1.1, 0.28, 1.5), bodyMat, 1.8, 0.4, 0);
  nose.rotation.z = -0.15;
  // Cabin
  addMesh(group, new THREE.BoxGeometry(1.7, 0.42, 1.35), glassMat, -0.25, 0.92, 0);
  // Cabin roof fin
  addMesh(group, new THREE.BoxGeometry(1.2, 0.1, 0.9), bodyMat, -0.3, 1.16, 0);
  // Side neon stripes
  addMesh(group, new THREE.BoxGeometry(3.1, 0.06, 0.07), accentMat, 0.2, 0.5, 0.88);
  addMesh(group, new THREE.BoxGeometry(3.1, 0.06, 0.07), accentMat, 0.2, 0.5, -0.88);
  // Underglow
  addMesh(group, new THREE.BoxGeometry(3.4, 0.05, 1.5), accentMat, 0, 0.12, 0);
  // Spoiler
  addMesh(group, new THREE.BoxGeometry(0.5, 0.08, 1.7), bodyMat, -1.85, 1.05, 0);
  addMesh(group, new THREE.BoxGeometry(0.15, 0.45, 0.1), bodyMat, -1.85, 0.8, 0.6);
  addMesh(group, new THREE.BoxGeometry(0.15, 0.45, 0.1), bodyMat, -1.85, 0.8, -0.6);
  // Headlights (low, wide)
  const headMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffcc, emissiveIntensity: 3.5 });
  addMesh(group, new THREE.BoxGeometry(0.12, 0.12, 0.5), headMat, 2.35, 0.55, 0.5);
  addMesh(group, new THREE.BoxGeometry(0.12, 0.12, 0.5), headMat, 2.35, 0.55, -0.5);
  // Tail light strip
  const tailLightMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff2255, emissiveIntensity: 1.5 });
  addMesh(group, new THREE.BoxGeometry(0.1, 0.15, 1.4), tailLightMat, -1.95, 0.6, 0);
  // Brake light: brighter when braking (handled in main loop)
  const brakeLightMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff2255, emissiveIntensity: 0 });
  addMesh(group, new THREE.BoxGeometry(0.06, 0.1, 1.3), brakeLightMat, -2.02, 0.6, 0);

  // Headlight beams (two cone point lights, no shadow for perf)
  const hl = new THREE.PointLight(0xffe9b0, 90, 45, 2);
  hl.position.set(2.2, 0.6, 0);
  group.add(hl);

  // Wheels: front steerable pivots + rear wheels
  const frontWheelPivots: THREE.Group[] = [];
  const rearWheels: THREE.Mesh[] = [];
  const wheelOffsets: Array<[number, number, boolean]> = [
    [1.25, 0.95, true],
    [1.25, -0.95, true],
    [-1.25, 0.95, false],
    [-1.25, -0.95, false],
  ];
  for (const [wx, wz, front] of wheelOffsets) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0.45, wz);
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    pivot.add(wheel);
    pivot.add(rim);
    group.add(pivot);
    if (front) frontWheelPivots.push(pivot);
    else rearWheels.push(wheel);
  }

  return { group, frontWheelPivots, rearWheels, tailLightMat, brakeLightMat };
}

export function updateCarView(view: CarView, car: CarState, braking: boolean, dt: number): void {
  view.group.position.set(car.x, 0, car.y);
  view.group.rotation.y = -car.heading;
  for (const p of view.frontWheelPivots) p.rotation.y = -car.steerVisual;
  const roll = car.speed * dt * 2.2;
  for (const w of view.rearWheels) w.rotation.z -= roll;
  for (const p of view.frontWheelPivots) {
    // the wheel mesh is the first child of the pivot
    const w = p.children[0] as THREE.Mesh;
    w.rotation.z -= roll;
  }
  view.brakeLightMat.emissiveIntensity = braking ? 4.5 : 0;
  view.tailLightMat.emissiveIntensity = braking ? 4.5 : 1.5;
}
