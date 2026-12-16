import * as THREE from 'three';
import { HALF_WIDTH, pointAt, SAMPLE_COUNT } from './track';
import type { TrackData } from './track';

export type ObstacleKind = 'pillar' | 'oil' | 'bump';

export interface Obstacle {
  kind: ObstacleKind;
  x: number;
  z: number;
  u: number;
  lateral: number;
  radius: number;
}

export interface ObstacleVisuals {
  group: THREE.Group;
  obstacles: Obstacle[];
}

function lateralShift(data: TrackData, u: number, lateral: number): { x: number; z: number } {
  const p = pointAt(data, u);
  const rx = -p.fz;
  const rz = p.fx;
  return { x: p.x + rx * lateral, z: p.z + rz * lateral };
}

export function buildObstacles(scene: THREE.Scene, data: TrackData): ObstacleVisuals {
  const group = new THREE.Group();
  const obstacles: Obstacle[] = [];

  // solid neon pillars (collide with bounce + speed loss)
  const pillarUs: Array<[number, number]> = [
    [0.13, -4.2],
    [0.47, 4.4],
    [0.86, -3.6],
  ];
  const pillarMat = new THREE.MeshStandardMaterial({
    color: '#1c1030', emissive: '#ff3d81', emissiveIntensity: 1.8, roughness: 0.3, metalness: 0.5,
  });
  for (const [u, lat] of pillarUs) {
    const { x, z } = lateralShift(data, u, lat);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 4.6, 8), pillarMat);
    pillar.position.set(x, 2.3, z);
    pillar.castShadow = true;
    group.add(pillar);
    const cap = new THREE.Mesh(
      new THREE.TorusGeometry(1.2, 0.18, 8, 20),
      new THREE.MeshStandardMaterial({ color: '#0ff3ff', emissive: '#0ff3ff', emissiveIntensity: 2.6 })
    );
    cap.rotation.x = Math.PI / 2;
    cap.position.set(x, 4.65, z);
    group.add(cap);
    obstacles.push({ kind: 'pillar', x, z, u, lateral: lat, radius: 1.9 });
  }

  // oil slicks (reduce grip while inside)
  const oilUs: Array<[number, number]> = [
    [0.32, 3.4],
    [0.68, -3.2],
  ];
  const oilMat = new THREE.MeshStandardMaterial({
    color: '#05070d', roughness: 0.05, metalness: 0.9, emissive: '#301a4d', emissiveIntensity: 0.8,
  });
  for (const [u, lat] of oilUs) {
    const { x, z } = lateralShift(data, u, lat);
    const slick = new THREE.Mesh(new THREE.CircleGeometry(2.9, 24), oilMat);
    slick.rotation.x = -Math.PI / 2;
    slick.position.set(x, 0.055, z);
    group.add(slick);
    obstacles.push({ kind: 'oil', x, z, u, lateral: lat, radius: 2.9 });
  }

  // speed bumps (crossing cuts speed)
  const bumpUs: Array<[number, number]> = [
    [0.56, 0],
    [0.93, 2.2],
  ];
  const bumpMat = new THREE.MeshStandardMaterial({
    color: '#13131f', emissive: '#d9f36b', emissiveIntensity: 1.1, roughness: 0.5, metalness: 0.3,
  });
  for (const [u, lat] of bumpUs) {
    const { x, z } = lateralShift(data, u, lat);
    const p = pointAt(data, u);
    const bump = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.32, 0.9), bumpMat);
    bump.position.set(x, 0.18, z);
    bump.rotation.y = Math.atan2(p.fx, p.fz);
    bump.castShadow = true;
    group.add(bump);
    obstacles.push({ kind: 'bump', x, z, u, lateral: lat, radius: 2.6 });
  }

  scene.add(group);
  return { group, obstacles };
}

/**
 * Check obstacle effects. Returns an optional event the caller can show.
 * `oilCooldown` prevents repeated log spam.
 */
export function collideObstacles(
  obstacles: Obstacle[],
  carX: number,
  carZ: number,
): { hitPillars: number; oil: boolean; bump: boolean } {
  let hitPillars = 0;
  let oil = false;
  let bump = false;
  for (const o of obstacles) {
    const dx = carX - o.x;
    const dz = carZ - o.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < o.radius * o.radius) {
      if (o.kind === 'pillar') hitPillars++;
      else if (o.kind === 'oil') oil = true;
      else if (o.kind === 'bump') bump = true;
    }
  }
  return { hitPillars, oil, bump };
}

export function trackUofIndex(index: number): number {
  return index / SAMPLE_COUNT;
}

export { HALF_WIDTH };
